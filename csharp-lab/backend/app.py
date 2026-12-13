import os
import re
import shutil
import tempfile
import subprocess
from pathlib import Path
from collections import defaultdict, deque
from time import time
from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 256 * 1024
CORS(app, origins=["https://apokolips.xyz", "https://www.apokolips.xyz"])
RATE = defaultdict(deque)
RATE_LIMIT = 8
RATE_WINDOW = 60
MAX_OUTPUT = 48 * 1024
RUNNER_IMAGE = os.environ.get("CSHARP_RUNNER_IMAGE", "apokolips-csharp-runner:vs2010")

@app.get("/health")
def health():
    return jsonify(status="ok", compiler="Mono mcs", language_mode="C# 4", runner=RUNNER_IMAGE)

@app.post("/run")
def run_program():
    ip = request.headers.get("CF-Connecting-IP", request.remote_addr or "unknown")
    now = time()
    recent = RATE[ip]
    while recent and now - recent[0] > RATE_WINDOW:
        recent.popleft()
    if len(recent) >= RATE_LIMIT:
        return jsonify(error="Rate limit reached. Try again in a minute."), 429
    recent.append(now)

    uploaded = request.files.get("file")
    if uploaded is None or not uploaded.filename:
        return jsonify(error="Upload one .cs source file."), 400
    if Path(uploaded.filename).suffix.lower() != ".cs":
        return jsonify(error="Only .cs files are accepted."), 400
    raw = uploaded.read()
    if not raw or len(raw) > 256 * 1024:
        return jsonify(error="Source file is empty or exceeds 256 KB."), 400
    try:
        source = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return jsonify(error="Save the source file as UTF-8 and upload again."), 400

    stdin_text = request.form.get("stdin", "")
    if len(stdin_text.encode("utf-8")) > 16 * 1024:
        return jsonify(error="Standard input exceeds 16 KB."), 400

    work = Path(tempfile.mkdtemp(prefix="apokolips-csharp-"))
    try:
        (work / "Program.cs").write_text(source, encoding="utf-8")
        command = [
            "docker", "run", "--rm",
            "--network", "none",
            "--memory", "128m", "--memory-swap", "128m",
            "--cpus", "0.50", "--pids-limit", "48",
            "--read-only", "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges",
            "--user", "10001:10001",
            "--tmpfs", "/tmp:rw,noexec,nosuid,size=16m",
            "-v", str(work) + ":/work:ro",
            "-w", "/work",
            RUNNER_IMAGE,
            "sh", "-lc",
            "mcs -langversion:4 -out:/tmp/Program.exe /work/Program.cs && timeout 4s mono /tmp/Program.exe"
        ]
        try:
            result = subprocess.run(
                command, input=stdin_text, capture_output=True, text=True,
                timeout=7, check=False
            )
        except FileNotFoundError:
            return jsonify(error="Docker is not installed on the compiler host."), 503
        except subprocess.TimeoutExpired:
            return jsonify(status="error", output="", errors="Execution timed out (7 second limit)."), 408

        stdout = (result.stdout or "")[:MAX_OUTPUT]
        stderr = (result.stderr or "")[:MAX_OUTPUT]
        if result.returncode == 0:
            return jsonify(status="success", output=stdout, errors="", compiler="Mono mcs · C# 4")
        return jsonify(status="error", output=stdout, errors=stderr or "Compilation or execution failed.",
                       returncode=result.returncode, compiler="Mono mcs · C# 4"), 422
    finally:
        shutil.rmtree(work, ignore_errors=True)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "8080")), debug=False)
