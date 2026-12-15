import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const PORT = Number(process.env.PORT || 3000);
const OWNER = process.env.GITHUB_OWNER || "lakindusathsara44-bit";
const REPO = process.env.GITHUB_REPO || "Apokolips";
const API = "https://api.github.com";
const TOKEN = process.env.GITHUB_TOKEN || "";
const ACCESS = process.env.MCP_ACCESS_TOKEN || "";

function secureEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
function auth(req) {
  if (!ACCESS) return false;
  const value = req.headers.authorization || "";
  return value.startsWith("Bearer ") && secureEqual(value.slice(7), ACCESS);
}
async function gh(path, options = {}) {
  if (options.method && options.method !== "GET" && !TOKEN) {
    throw new Error("GitHub write access is not configured. Set GITHUB_TOKEN on the hosting service.");
  }
  const response = await fetch(API + path, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || `GitHub API error: ${response.status}`);
  return body;
}
const base = `/repos/${OWNER}/${REPO}`;
const text = value => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });
const safePath = value => {
  if (!value || value.startsWith("/") || value.split("/").some(part => part === "..") || /(^|\/)\.env($|\.)/.test(value)) {
    throw new Error("Invalid or restricted repository path.");
  }
  return value;
};

function makeServer() {
  const server = new McpServer({ name: "apokolips-developer", version: "1.0.0" });

  server.registerTool("get_repository_status", {
    description: "Get repository metadata, default branch, visibility and latest commit.",
    inputSchema: {}
  }, async () => {
    const [repo, commit] = await Promise.all([
      gh(base),
      gh(`${base}/commits/main`)
    ]);
    return text({ name: repo.full_name, description: repo.description, default_branch: repo.default_branch, private: repo.private, html_url: repo.html_url, latest_commit: commit.sha, latest_commit_message: commit.commit.message });
  });

  server.registerTool("list_repository_files", {
    description: "List files in the Apokolips repository. Optionally filter by a directory prefix.",
    inputSchema: { path: z.string().optional().describe("Optional directory prefix, such as assets/ or wave-api/") }
  }, async ({ path = "" }) => {
    const tree = await gh(`${base}/git/trees/main?recursive=1`);
    if (tree.truncated) throw new Error("Git tree is truncated; narrow the path prefix.");
    const prefix = path ? safePath(path).replace(/\/$/, "") + "/" : "";
    return text(tree.tree.filter(item => item.type === "blob" && item.path.startsWith(prefix)).map(item => item.path));
  });

  server.registerTool("read_repository_file", {
    description: "Read a text file from the main branch of the repository.",
    inputSchema: { path: z.string().describe("Repository-relative file path") }
  }, async ({ path }) => {
    const file = await gh(`${base}/contents/${encodeURIComponent(safePath(path)).replace(/%2F/g, "/")}?ref=main`);
    if (file.encoding !== "base64") throw new Error("This file is not available as base64 text.");
    const content = Buffer.from(file.content.replace(/\n/g, ""), "base64").toString("utf8");
    return text(content.length > 30000 ? content.slice(0, 30000) + "\n\n[Truncated at 30,000 characters]" : content);
  });

  server.registerTool("list_github_workflows", {
    description: "List GitHub Actions workflows available in the repository.",
    inputSchema: {}
  }, async () => {
    const result = await gh(`${base}/actions/workflows`);
    return text(result.workflows.map(w => ({ name: w.name, path: w.path, state: w.state, url: w.html_url })));
  });

  server.registerTool("create_development_branch", {
    description: "Create a new development branch from an existing branch or commit. Never changes the production branch.",
    inputSchema: { branch: z.string().regex(/^[A-Za-z0-9._/-]{1,100}$/), base_ref: z.string().default("main") }
  }, async ({ branch, base_ref }) => {
    if (branch === "main" || branch.startsWith("main/")) throw new Error("Choose a non-production branch name.");
    const ref = await gh(`${base}/git/ref/heads/${encodeURIComponent(base_ref)}`);
    const result = await gh(`${base}/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: ref.object.sha }) });
    return text({ created: result.ref, sha: result.object.sha });
  });

  server.registerTool("commit_file_to_branch", {
    description: "Create or update a text file on a non-main development branch. Does not commit directly to production.",
    inputSchema: {
      path: z.string(), content: z.string().max(1000000), message: z.string().min(3).max(200),
      branch: z.string().min(1).refine(v => v !== "main" && !v.startsWith("main/"), "Production branch is protected.")
    }
  }, async ({ path, content, message, branch }) => {
    const p = safePath(path);
    let sha;
    try {
      const old = await gh(`${base}/contents/${encodeURIComponent(p).replace(/%2F/g, "/")}?ref=${encodeURIComponent(branch)}`);
      sha = old.sha;
    } catch (error) {
      if (!String(error.message).includes("Not Found")) throw error;
    }
    const result = await gh(`${base}/contents/${encodeURIComponent(p).replace(/%2F/g, "/")}`, {
      method: "PUT",
      body: JSON.stringify({ message, content: Buffer.from(content, "utf8").toString("base64"), branch, ...(sha ? { sha } : {}) })
    });
    return text({ path: p, branch, commit: result.commit.sha, url: result.content.html_url });
  });

  server.registerTool("open_pull_request", {
    description: "Open a pull request from a development branch into main. Does not merge it.",
    inputSchema: { branch: z.string().min(1).refine(v => v !== "main"), title: z.string().min(3).max(200), body: z.string().max(10000).optional() }
  }, async ({ branch, title, body = "" }) => {
    const result = await gh(`${base}/pulls`, { method: "POST", body: JSON.stringify({ head: branch, base: "main", title, body }) });
    return text({ number: result.number, url: result.html_url, state: result.state });
  });

  server.registerTool("trigger_github_workflow", {
    description: "Trigger a GitHub Actions workflow on a specified branch. Requires explicit confirmation in the input.",
    inputSchema: { workflow_file: z.string().min(1), ref: z.string().min(1), confirm: z.literal("RUN_WORKFLOW") }
  }, async ({ workflow_file, ref }) => {
    const workflow = safePath(workflow_file);
    if (!workflow.startsWith(".github/workflows/") || !workflow.endsWith((".yml", ".yaml"))) throw new Error("Provide a workflow file under .github/workflows/.");
    await gh(`${base}/actions/workflows/${encodeURIComponent(workflow).replace(/%2F/g, "%2F")}/dispatches`, { method: "POST", body: JSON.stringify({ ref }) });
    return text({ accepted: true, workflow: workflow_file, ref });
  });

  return server;
}

const httpServer = http.createServer(async (req, res) => {
  if (req.url === "/health" && req.method === "GET") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "apokolips-developer-mcp" }));
    return;
  }
  if (req.url?.split("?")[0] !== "/mcp") {
    res.writeHead(404); res.end("Not found"); return;
  }
  if (!auth(req)) {
    res.writeHead(401, { "content-type": "application/json", "www-authenticate": "Bearer" });
    res.end(JSON.stringify({ error: "Unauthorized" }));
    return;
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  const server = makeServer();
  res.on("close", () => { transport.close(); server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res);
  } catch (error) {
    if (!res.headersSent) { res.writeHead(500, { "content-type": "application/json" }); res.end(JSON.stringify({ error: error.message })); }
  }
});

httpServer.listen(PORT, "0.0.0.0", () => console.log(`Apokolips Developer MCP listening on ${PORT}`));
