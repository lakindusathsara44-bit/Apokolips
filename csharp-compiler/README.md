# Apokolips C# Lab — compiler service

This folder contains the Python API and isolated .NET SDK runner for the upload-only C# Lab page.

## What it does

- Accepts one UTF-8 .cs file (256 KB maximum).
- Accepts optional standard input for Console.ReadLine() (8 KB maximum).
- Compiles with Microsoft Roslyn in C# 4 language mode, aimed at Visual Studio 2010-era console exercises.
- Runs the executable in a disposable Docker container with no network, read-only root filesystem, non-root user, dropped Linux capabilities, memory/CPU/process limits and a five-second program timeout.
- Returns compiler diagnostics, stdout, stderr and exit code separately.

This uses Microsoft's current Roslyn compiler with <LangVersion>4</LangVersion> and targets the .NET 10 runtime. It accepts C# 4.0-era language syntax, but it is not the original Visual Studio 2010 compiler or the .NET Framework 4.0 runtime. Framework-specific APIs, Windows Forms, WPF, Windows-only APIs, multi-file projects and NuGet package restores are not supported.

## Host requirements

Use a dedicated Linux VM or server where you control Docker Engine. The web application must be able to access the host Docker socket. Do not deploy this API to ordinary GitHub Pages or a generic serverless Python host. Do not expose the Docker socket over TCP.

## Initial deployment

From the repository root on the Linux server:

1. Install Docker Engine and Docker Compose.
2. Build the isolated .NET SDK runner image:

   docker build -f csharp-compiler/Dockerfile.runner -t apokolips-csharp-runner:latest csharp-compiler

3. Start the API:

   cd csharp-compiler
   docker compose up -d --build

4. Configure a reverse proxy with HTTPS for csharp-api.apokolips.xyz. The supplied Caddyfile is an example; DNS must point to the server or its Cloudflare Tunnel.
5. Check https://csharp-api.apokolips.xyz/health. It should return JSON with status=ok.
6. The website page at https://www.apokolips.xyz/csharp-lab.html will automatically detect the API.

The compose file mounts /var/run/docker.sock into the API container. Access to this socket is effectively root-level access to the host. Keep the API host dedicated, patched and isolated; restrict SSH access, add firewall rules, monitor abuse, and do not run unrelated production workloads on it.

## Security notes

Docker isolation is stronger than executing uploaded code directly in the Flask process, but a public arbitrary-code execution service still carries host-kernel and container-escape risk. For a high-risk public service, place the runner on a dedicated VM and consider a stronger sandbox such as gVisor or Firecracker. The in-memory rate limiter is per process; configure Redis-backed rate limiting for multi-worker production. Add authentication or quotas if the service becomes abused.

## Local test

Build the .NET SDK runner image, then start the API using Docker Compose. Upload examples/HelloWorld.cs from the C# Lab page. For programs that call Console.ReadLine(), put the input lines into the Standard Input field before running.
