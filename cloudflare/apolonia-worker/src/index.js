import chat from "./handlers/chat.mjs";
import vision from "./handlers/vision.mjs";
import visionTest from "./handlers/vision-test.mjs";
import realtimeSession from "./handlers/realtime-session.mjs";
import voiceSpeech from "./handlers/voice-speech.mjs";
import liveAvatar from "./handlers/liveavatar.mjs";

const ALLOWED_ORIGINS = new Set([
  "https://apokolips.xyz",
  "https://www.apokolips.xyz",
  "https://constantine.apokolips.xyz",
  "https://www.constantine.apokolips.xyz"
]);

const ROUTES = new Map([
  ["/api/chat", { handler: chat, limiter: "CHAT_LIMITER" }],
  ["/api/voice/chat", { handler: chat, limiter: "CHAT_LIMITER" }],
  ["/api/vision", { handler: vision, limiter: "VISION_LIMITER" }],
  ["/api/vision-test", { handler: visionTest, limiter: "VISION_LIMITER" }],
  ["/api/realtime/session", { handler: realtimeSession, limiter: "REALTIME_LIMITER" }],
  ["/api/voice/speech", { handler: voiceSpeech, limiter: "VOICE_LIMITER" }],
  ["/api/liveavatar/session", { handler: liveAvatar, limiter: "REALTIME_LIMITER" }],
  ["/api/liveavatar/stop", { handler: liveAvatar, limiter: "REALTIME_LIMITER" }]
]);

function rateLimitResponse(origin) {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers.Vary = "Origin";
  }
  return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
    status: 429,
    headers
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const route = ROUTES.get(url.pathname);
    if (!route) return new Response("Not found", { status: 404 });

    const origin = request.headers.get("Origin") || "";
    if (request.method === "POST" && env[route.limiter]) {
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const { success } = await env[route.limiter].limit({ key: clientIp });
      if (!success) return rateLimitResponse(origin);
    }

    const context = { ip: request.headers.get("CF-Connecting-IP") || "" };
    return route.handler(request, env, context);
  }
};
