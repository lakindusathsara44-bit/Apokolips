const ALLOWED_ORIGINS = new Set([
  "https://apokolips.xyz",
  "https://www.apokolips.xyz",
  "https://constantine.apokolips.xyz",
  "https://www.constantine.apokolips.xyz"
]);

const LIVEAVATAR_API = "https://api.liveavatar.com";
const POSE_2_AVATAR_ID = "47b9f63c-f41c-4459-af1e-ccda66224b46";

function json(payload, status, origin) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    }
  });
}

async function stopUpstreamSession(sessionToken) {
  if (!sessionToken) return;
  try {
    await fetch(LIVEAVATAR_API + "/v1/sessions", {
      method: "DELETE",
      headers: { Authorization: "Bearer " + sessionToken },
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    // LiveAvatar also expires abandoned sessions after its inactivity timeout.
  }
}

export default async (request, env) => {
  const origin = request.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return json({ error: "Origin not allowed." }, 403, "null");

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Vary": "Origin"
      }
    });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);

  const path = new URL(request.url).pathname;
  if (path === "/api/liveavatar/stop") {
    let payload;
    try { payload = await request.json(); }
    catch { return json({ error: "A valid JSON body is required." }, 400, origin); }

    const sessionToken = typeof payload?.session_token === "string" ? payload.session_token.trim() : "";
    if (sessionToken.length < 20 || sessionToken.length > 4096) {
      return json({ error: "A valid session token is required." }, 400, origin);
    }

    try {
      const upstream = await fetch(LIVEAVATAR_API + "/v1/sessions", {
        method: "DELETE",
        headers: { Authorization: "Bearer " + sessionToken },
        signal: AbortSignal.timeout(12000)
      });
      if (!upstream.ok && upstream.status !== 404 && upstream.status !== 410) {
        console.error("APOLONIA_LIVEAVATAR_STOP_ERROR", JSON.stringify({ status: upstream.status }));
        return json({ error: "LiveAvatar could not close the session cleanly." }, 502, origin);
      }
      return json({ stopped: true }, 200, origin);
    } catch {
      return json({ error: "Could not reach LiveAvatar to close the session." }, 502, origin);
    }
  }

  if (path !== "/api/liveavatar/session") return json({ error: "Not found." }, 404, origin);

  const apiKey = env.LIVEAVATAR_API_KEY;
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    return json({ error: "LiveAvatar is not configured on the server." }, 503, origin);
  }

  let sessionToken = "";
  try {
    const tokenResponse = await fetch(LIVEAVATAR_API + "/v1/sessions/token", {
      method: "POST",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        mode: "LITE",
        avatar_id: POSE_2_AVATAR_ID,
        is_sandbox: false
      }),
      signal: AbortSignal.timeout(20000)
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok) {
      console.error("APOLONIA_LIVEAVATAR_TOKEN_ERROR", JSON.stringify({
        status: tokenResponse.status,
        code: tokenData?.code || null
      }));
      return json({
        error: tokenResponse.status === 429
          ? "LiveAvatar is temporarily rate-limited. Please try again shortly."
          : "LiveAvatar could not create a session. Check the LiveAvatar account and API key."
      }, tokenResponse.status === 429 ? 429 : 502, origin);
    }

    sessionToken = tokenData?.data?.session_token || "";
    const sessionId = tokenData?.data?.session_id || "";
    if (!sessionToken || !sessionId) {
      return json({ error: "LiveAvatar returned an incomplete session token." }, 502, origin);
    }

    const startResponse = await fetch(LIVEAVATAR_API + "/v1/sessions/start", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + sessionToken,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(30000)
    });
    const startData = await startResponse.json().catch(() => ({}));
    if (!startResponse.ok) {
      console.error("APOLONIA_LIVEAVATAR_START_ERROR", JSON.stringify({
        status: startResponse.status,
        code: startData?.code || null
      }));
      await stopUpstreamSession(sessionToken);
      return json({
        error: "LiveAvatar created a token but could not start the video session."
      }, startResponse.status === 429 ? 429 : 502, origin);
    }

    const livekitUrl = startData?.data?.livekit_url || "";
    const livekitClientToken = startData?.data?.livekit_client_token || "";
    if (!livekitUrl || !livekitClientToken) {
      await stopUpstreamSession(sessionToken);
      return json({ error: "LiveAvatar returned incomplete video connection details." }, 502, origin);
    }

    return json({
      session_id: sessionId,
      session_token: sessionToken,
      livekit_url: livekitUrl,
      livekit_client_token: livekitClientToken,
      ws_url: startData?.data?.ws_url || "",
      avatar_id: POSE_2_AVATAR_ID,
      mode: "LITE"
    }, 200, origin);
  } catch {
    if (sessionToken) await stopUpstreamSession(sessionToken);
    return json({ error: "Could not connect to LiveAvatar. Please try again." }, 502, origin);
  }
};
