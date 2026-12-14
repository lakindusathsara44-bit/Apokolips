#!/usr/bin/env node
/**
 * Vox-Apokolips local companion bridge.
 * Keeps the Mimvox API token on the user's computer and exposes only
 * health, voice listing and speech generation to the Apokolips website.
 * Node.js 18+; no third-party dependencies.
 */
import http from "node:http";
import crypto from "node:crypto";

const HOST = "127.0.0.1";
const PORT = Number(process.env.VOX_BRIDGE_PORT || 8766);
const MIMVOX_URL = (process.env.MIMVOX_URL || "http://127.0.0.1:8765").replace(/\/$/, "");
const MIMVOX_API_TOKEN = process.env.MIMVOX_API_TOKEN || "";
const BRIDGE_KEY = process.env.VOX_BRIDGE_KEY || crypto.randomBytes(24).toString("base64url");
const ALLOWED_ORIGINS = new Set(["https://apokolips.xyz", "https://www.apokolips.xyz"]);
const MAX_BODY = 32 * 1024;
const MAX_AUDIO = 64 * 1024 * 1024;
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;
const requests = new Map();

function headers(origin) {
  const h = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "600",
    "Access-Control-Allow-Private-Network": "true",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}
function send(res, status, data, origin, extra = {}) {
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, { ...headers(origin), "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length, ...extra });
  res.end(body);
}
function allowed(req) {
  const origin = req.headers.origin;
  const host = req.headers.host || "";
  return ALLOWED_ORIGINS.has(origin) && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
}
function rateLimit(req) {
  const ip = req.socket.remoteAddress || "local";
  const now = Date.now();
  const old = requests.get(ip) || [];
  const fresh = old.filter(t => now - t < WINDOW_MS);
  if (fresh.length >= MAX_REQUESTS) return false;
  fresh.push(now);
  requests.set(ip, fresh);
  return true;
}
function auth(req) {
  const value = req.headers.authorization || "";
  return value === `Bearer ${BRIDGE_KEY}`;
}
async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error("Request body is too large.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}
async function mimvox(path, init = {}) {
  const h = new Headers(init.headers || {});
  if (MIMVOX_API_TOKEN) h.set("Authorization", `Bearer ${MIMVOX_API_TOKEN}`);
  return fetch(MIMVOX_URL + path, { ...init, headers: h, signal: AbortSignal.timeout(10 * 60 * 1000) });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (req.method === "OPTIONS") {
    if (!allowed(req)) return send(res, 403, { error: "Origin not allowed." }, origin);
    res.writeHead(204, headers(origin));
    return res.end();
  }
  if (!allowed(req)) return send(res, 403, { error: "Only the official Apokolips website may use this local bridge." }, origin);
  if (!rateLimit(req)) return send(res, 429, { error: "Too many requests. Please wait a moment." }, origin);
  if (!auth(req)) return send(res, 401, { error: "Enter the local bridge key shown in the terminal." }, origin);

  try {
    if (req.method === "GET" && req.url === "/health") {
      const upstream = await mimvox("/health");
      const payload = await upstream.json().catch(() => ({}));
      return send(res, upstream.ok ? 200 : 503, { connected: upstream.ok, mimvox: payload }, origin);
    }
    if (req.method === "GET" && req.url === "/voices") {
      const upstream = await mimvox("/v1/audio/voices");
      const payload = await upstream.json().catch(() => ({}));
      return send(res, upstream.status, payload, origin);
    }
    if (req.method === "POST" && req.url === "/speech") {
      const body = await readJson(req);
      const input = typeof body.input === "string" ? body.input.trim() : "";
      const voice = typeof body.voice === "string" ? body.voice.trim() : "";
      const format = ["mp3", "wav", "flac", "opus", "aac"].includes(body.response_format) ? body.response_format : "mp3";
      const speed = Number.isFinite(Number(body.speed)) ? Math.min(1.3, Math.max(0.8, Number(body.speed))) : 1;
      if (!input || input.length > 4096) return send(res, 400, { error: "Text must contain 1–4096 characters." }, origin);
      if (!voice) return send(res, 400, { error: "Choose a saved Mimvox voice name or ID." }, origin);
      const upstream = await mimvox("/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "mimvox", input, voice, response_format: format, speed })
      });
      if (!upstream.ok) {
        const error = await upstream.json().catch(() => ({}));
        return send(res, upstream.status, { error: error?.error?.message || error?.message || "Mimvox could not generate speech.", code: error?.error?.code || error?.code || "mimvox_error" }, origin);
      }
      const audio = Buffer.from(await upstream.arrayBuffer());
      if (audio.length > MAX_AUDIO) return send(res, 413, { error: "Generated audio exceeded the local bridge size limit." }, origin);
      res.writeHead(200, {
        ...headers(origin),
        "Content-Type": upstream.headers.get("content-type") || "audio/mpeg",
        "Content-Length": audio.length,
        "Content-Disposition": `attachment; filename="vox-apokolips.${format}"`
      });
      return res.end(audio);
    }
    return send(res, 404, { error: "Route not found." }, origin);
  } catch (error) {
    return send(res, 502, { error: error?.name === "TimeoutError" ? "Mimvox request timed out." : (error?.message || "Local bridge error.") }, origin);
  }
});

server.listen(PORT, HOST, () => {
  console.log("\nVox-Apokolips local bridge is running.");
  console.log(`Bridge: http://${HOST}:${PORT}`);
  console.log(`Mimvox: ${MIMVOX_URL}`);
  console.log("Paste this temporary bridge key into Vox-Apokolips:");
  console.log(BRIDGE_KEY);
  console.log("\nKeep this terminal open while using the website. Do not share the key.\n");
});
