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

Never commit secrets to Git.

## Local run
```sh
cd mcp-server
npm install
MCP_ACCESS_TOKEN=replace-me GITHUB_TOKEN=github_pat_xxx npm start
```

Health: `/health`  
MCP endpoint: `/mcp` (Streamable HTTP, bearer authentication)

## Render deployment
Create a Node web service from this repository:
- Root directory: repository root
- Build command: `cd mcp-server && npm install`
- Start command: `cd mcp-server && npm start`
- Region: Singapore
- Plan: Free for initial testing (may spin down when idle)
- Add `MCP_ACCESS_TOKEN` and `GITHUB_TOKEN` as secret environment variables.

The MCP service is independent of GitHub Pages and WaveForge. Do not point the main website or existing WaveForge service at this server.
