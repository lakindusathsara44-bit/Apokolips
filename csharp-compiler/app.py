import io
import os
import subprocess
import tarfile
from flask import Flask, jsonify, request
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 272 * 1024

ALLOWED_ORIGINS = {
    "https://apokolips.xyz",
    "https://www.apokolips.xyz",
}
RUNNER_IMAGE = os.environ.get("RUNNER_IMAGE", "apokolips-csharp-runner:latest")
MAX_SOURCE = 256 * 1024
MAX_STDIN = 8 * 1024
MAX_OUTPUT = 64 * 1024
HOST_TIMEOUT = 20

limiter = Limiter(
    get_remote_address,
    app=app,
    default_limits=["60 per hour"],
    storage_uri=os.environ.get("RATELIMIT_STORAGE_URI", "memory://"),
)

@app.after_request
def add_cors_headers(response):
    origin = request.headers.get("Origin", "")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Max-Age"] = "600"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response

@app.get("/health")
def health():
    try:
        image_check = subprocess.run(
            ["docker", "image", "inspect", RUNNER_IMAGE],
            capture_output=True,
            timeout=3,
            check=False,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return jsonify(status="not_ready", error="Docker or the C# runner image is unavailable."), 503
    if image_check.returncode != 0:
        return jsonify(status="not_ready", error="Build the Mono runner image before accepting jobs."), 503
    return jsonify(status="ok", compiler="Microsoft Roslyn · C# 4.0 language mode on .NET 10")

PROJECT_FILE = """<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <LangVersion>4</LangVersion>
    <ImplicitUsings>disable</ImplicitUsings>
    <Nullable>disable</Nullable>
    <NuGetAudit>false</NuGetAudit>
    <RestoreIgnoreFailedSources>true</RestoreIgnoreFailedSources>
    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>
  </PropertyGroup>
  <ItemGroup>
    <Compile Include="Program.cs" />
  </ItemGroup>
</Project>"""

def make_job_archive(source, stdin_text):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w") as archive:
        for name, content in (
            ("Program.cs", source),
            ("Program.csproj", PROJECT_FILE),
            ("stdin.txt", stdin_text),
        ):
            data = content.encode("utf-8")
            info = tarfile.TarInfo(name=name)
            info.size = len(data)
            info.mode = 0o600
            archive.addfile(info, io.BytesIO(data))
    buffer.seek(0)
    return buffer.getvalue()

@app.route("/run", methods=["POST", "OPTIONS"])
@limiter.limit("10 per minute")
def run_program():
    if request.method == "OPTIONS":
        return ("", 204)

    origin = request.headers.get("Origin")
    if origin and origin not in ALLOWED_ORIGINS:
        return jsonify(error="Origin is not allowed."), 403

    uploaded = request.files.get("file")
    if uploaded is None or not uploaded.filename:
        return jsonify(error="Upload one .cs source file."), 400
    if not uploaded.filename.lower().endswith(".cs"):
        return jsonify(error="Only .cs files are accepted."), 400

    source_bytes = uploaded.stream.read(MAX_SOURCE + 1)
    if not source_bytes:
        return jsonify(error="The source file is empty."), 400
    if len(source_bytes) > MAX_SOURCE:
        return jsonify(error="Source file exceeds the 256 KB limit."), 413

    try:
        source = source_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        return jsonify(error="Save the C# file as UTF-8 and upload it again."), 400

    stdin_text = request.form.get("stdin", "")
    if len(stdin_text.encode("utf-8")) > MAX_STDIN:
        return jsonify(error="Standard input exceeds the 8 KB limit."), 413

    archive = make_job_archive(source, stdin_text)
    shell_script = (
        "set +e; "
        "mkdir -p /tmp/job /tmp/dotnet-home /tmp/nuget; "
        "tar -xf - -C /tmp/job; "
        "export HOME=/tmp/dotnet-home DOTNET_CLI_HOME=/tmp/dotnet-home "
        "DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 DOTNET_NOLOGO=1 "
        "DOTNET_CLI_TELEMETRY_OPTOUT=1 NUGET_PACKAGES=/tmp/nuget; "
        "dotnet build /tmp/job/Program.csproj --configuration Release "
        "--output /tmp/job/out --nologo --verbosity minimal "
        "> /tmp/job/compile.txt 2>&1; "
        "compile_status=$?; "
        "printf '\\n@@COMPILER@@\\n'; "
        "head -c 65536 /tmp/job/compile.txt; "
        "if [ \"$compile_status\" -ne 0 ]; then exit 42; fi; "
        "timeout 5s dotnet /tmp/job/out/Program.dll "
        "< /tmp/job/stdin.txt > /tmp/job/stdout.txt 2> /tmp/job/stderr.txt; "
        "run_status=$?; "
        "printf '\\n@@STDOUT@@\\n'; "
        "head -c 65536 /tmp/job/stdout.txt; "
        "printf '\\n@@STDERR@@\\n'; "
        "head -c 65536 /tmp/job/stderr.txt; "
        "exit $run_status"
    )
    command = [
        "docker", "run", "--rm", "-i",
        "--network", "none",
        "--memory", "512m",
        "--cpus", "1.0",
        "--pids-limit", "64",
        "--read-only",
        "--tmpfs", "/tmp:rw,nosuid,nodev,size=96m,uid=65534,gid=65534,mode=1777",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "--user", "65534:65534",
        "--ulimit", "cpu=12:12",
        "--ulimit", "nofile=128:128",
        RUNNER_IMAGE,
        "sh", "-c", shell_script,
    ]

    try:
        result = subprocess.run(
            command,
            input=archive,
            capture_output=True,
            timeout=HOST_TIMEOUT,
            check=False,
        )
    except FileNotFoundError:
        return jsonify(error="Docker CLI is missing on the compiler host."), 503
    except subprocess.TimeoutExpired:
        return jsonify(error="Compilation service timed out."), 408

    raw = result.stdout.decode("utf-8", errors="replace")[:(MAX_OUTPUT * 3) + 4096]
    docker_error = result.stderr.decode("utf-8", errors="replace")[:MAX_OUTPUT]

    if "@@COMPILER@@" not in raw:
        return jsonify(error="The isolated compiler container could not start.",
                       stderr=docker_error, status="error"), 503

    after_compile = raw.split("@@COMPILER@@", 1)[1]
    if "@@STDOUT@@" in after_compile:
        compile_output, after_stdout = after_compile.split("@@STDOUT@@", 1)
        stdout, stderr = after_stdout.split("@@STDERR@@", 1) if "@@STDERR@@" in after_stdout else (after_stdout, "")
    else:
        compile_output, stdout, stderr = after_compile, "", ""

    compile_output = compile_output.strip()[:MAX_OUTPUT]
    stdout = stdout.strip()[:MAX_OUTPUT]
    stderr = stderr.strip()[:MAX_OUTPUT]

    if result.returncode == 42:
        return jsonify(status="compile_error", compile_output=compile_output,
                       stdout="", stderr="", exit_code=42), 200

    if result.returncode == 124:
        stderr = (stderr + "\nProgram exceeded the 5 second execution limit.").strip()

    return jsonify(
        status="success" if result.returncode == 0 else "runtime_error",
        compile_output=compile_output,
        stdout=stdout,
        stderr=stderr or docker_error,
        exit_code=result.returncode,
    ), 200

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")), debug=False)
