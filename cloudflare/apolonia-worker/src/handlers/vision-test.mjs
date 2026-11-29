import vision from "./vision.mjs";

const PRODUCTION_ORIGIN = "https://apokolips.xyz";

// This isolated, token-protected test route allows browser-based API clients
// from any origin. The normal /api/vision route keeps its strict allow-list.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};

const json = (payload, status) => new Response(JSON.stringify(payload), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...cors
  }
});

export default async (request, env, context) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const expected = env.VISION_TEST_TOKEN;
  const supplied = request.headers.get("Authorization") || "";
  if (!expected || supplied !== `Bearer ${expected}`) {
    return json({ error: "Invalid or missing test authorization." }, 401);
  }

  const body = await request.text();
  if (body.length > 3_800_000) return json({ error: "Test image payload is too large." }, 413);

  const forwardedHeaders = new Headers(request.headers);
  forwardedHeaders.set("Origin", PRODUCTION_ORIGIN);
  forwardedHeaders.delete("Authorization");
  const forwarded = new Request(request.url.replace("/api/vision-test", "/api/vision"), {
    method: "POST",
    headers: forwardedHeaders,
    body
  });

  const response = await vision(forwarded, env, context);
  const responseHeaders = new Headers(response.headers);
  responseHeaders.set("Access-Control-Allow-Origin", "*");
  responseHeaders.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  responseHeaders.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  responseHeaders.delete("Vary");
  responseHeaders.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, headers: responseHeaders });
};

export const config = {
  path: "/api/vision-test",
  method: ["POST", "OPTIONS"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 3 }
};
