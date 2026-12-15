# Apokolips Developer MCP

Remote Model Context Protocol server for the Apokolips GitHub repository.

## Tools
- `get_repository_status` — repository and latest commit information
- `list_repository_files` — browse repository paths
- `read_repository_file` — read text files from main
- `list_github_workflows` — inspect GitHub Actions workflows
- `create_development_branch` — create a non-production branch
- `commit_file_to_branch` — create/update a file on a non-main branch
- `open_pull_request` — propose changes without merging
- `trigger_github_workflow` — dispatch a workflow with explicit confirmation

All write operations use the configured GitHub token. The server rejects direct writes to `main`; production changes must go through a pull request.

## Environment variables
- `MCP_ACCESS_TOKEN` — required bearer token for the MCP endpoint
- `GITHUB_TOKEN` — fine-grained GitHub token for `lakindusathsara44-bit/Apokolips`; grant Contents, Pull requests, Actions and Metadata permissions as needed
- `GITHUB_OWNER` — optional, defaults to `lakindusathsara44-bit`
- `GITHUB_REPO` — optional, defaults to `Apokolips`
- `PORT` — supplied by the host

Never commit secrets to Git. Add secrets only through the hosting provider's environment-variable settings.

## Local run
```sh
cd mcp-server
npm install
MCP_ACCESS_TOKEN=replace-me GITHUB_TOKEN=github_pat_xxx npm start
```

Health: `/health`  
MCP endpoint: `/mcp` (Streamable HTTP, bearer authentication)

## Railway deployment
Create a **separate Railway service** from this GitHub repository. Do not modify or replace the existing WaveForge service.

- Repository: `lakindusathsara44-bit/Apokolips`
- Branch: `main` (after this change is merged)
- Root Directory: `/mcp-server`
- Builder: Dockerfile (Railway should detect `mcp-server/Dockerfile` from the service root)
- Healthcheck Path: `/health`
- Generate a public HTTPS domain for the service.

Add these variables in the Railway service's Variables tab:
- `MCP_ACCESS_TOKEN` — a long, random secret used as the bearer token by Claude
- `GITHUB_TOKEN` — a fine-grained GitHub token limited to this repository, with only the required Contents, Pull requests, Actions and Metadata permissions

After deployment, the remote MCP URL is `https://YOUR-RAILWAY-DOMAIN/mcp`. Keep the token private and enter it into Claude's connector authentication settings; never paste it into chat or commit it to Git.

The MCP service is independent of GitHub Pages and WaveForge.
