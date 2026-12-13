# Apokolips C# Compiler Lab

A compact upload-only C# compiler interface styled with Visual Studio 2010-era blue UI colours. It previews the uploaded .cs file, accepts optional standard input, and displays real compiler/runtime output.

## Frontend
GitHub Pages serves this directory at:
https://www.apokolips.xyz/csharp-lab/

The frontend currently expects the API at https://csharp-api.apokolips.xyz. That DNS/API endpoint is a deployment target only; it will not work until a compiler host is provisioned and the DNS record is connected.

## Backend
- Flask API in backend/app.py
- Mono mcs in C# 4 language mode (VS 2010-era syntax compatibility)
- One uploaded .cs file per run
- Optional stdin support for Console.ReadLine()
- 256 KB source limit, 16 KB stdin limit, rate limit, 7-second server timeout
- Docker runner: no network, read-only root, 128 MB memory, 0.5 CPU, PID limit, dropped capabilities

### Build runner image on a dedicated Linux VM with Docker Engine
```bash
cd csharp-lab/backend
docker build -f Dockerfile.runner -t apokolips-csharp-runner:vs2010 .
pip install -r requirements.txt
```

Run the Flask API behind a reverse proxy with TLS:
```bash
gunicorn --bind 127.0.0.1:8080 --workers 2 --threads 2 --timeout 10 app:app
```

The API process must be able to access the host Docker daemon. Treat Docker daemon access as root-equivalent. Use a dedicated VM, firewall the service, add monitoring and review the isolation before accepting public submissions. Do not run untrusted C# code directly in the Flask process. The Docker runner is a starter isolation layer, not a guarantee against all container escapes.

## Compatibility
C# 4 language mode is suitable for many VS 2010-era console exercises, but Mono is not Microsoft's original Visual Studio 2010 compiler or the .NET Framework 4.0 runtime. Windows Forms, WPF, .NET Framework-specific APIs, project/solution files and multi-file builds are not supported in this first version.
