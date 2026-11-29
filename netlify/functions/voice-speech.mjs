const ALLOWED_ORIGINS = new Set([
  "https://apokolips.xyz",
  "https://www.apokolips.xyz",
  "https://constantine.apokolips.xyz",
  "https://www.constantine.apokolips.xyz"
]);

const json = (payload, status, origin) => new Response(JSON.stringify(payload), {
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

export default async (request) => {
  const origin = request.headers.get("origin") || "";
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

  const length = Number(request.headers.get("content-length") || 0);
  if (length > 16_000) return json({ error: "Speech text is too large." }, 413, origin);

  let payload;
  try { payload = await request.json(); }
  catch { return json({ error: "A valid JSON body is required." }, 400, origin); }

  const text = typeof payload?.text === "string" ? payload.text.trim() : "";
  if (!text || text.length > 4_000) {
    return json({ error: "Speech text must contain 1–4000 characters." }, 400, origin);
  }

  const apiKey = Netlify.env.get("GEMINI_API_KEY");
  if (!apiKey) return json({ error: "Gemini speech is not configured." }, 503, origin);

  const model = "gemini-3.8-flash-tts";
  let upstream;
  try {
    upstream = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Kore" }
              }
            }
          }
        }),
        signal: AbortSignal.timeout(25_000)
      }
    );
  } catch (error) {
    console.error("APOLONIA_GEMINI_TTS_NETWORK_ERROR", JSON.stringify({
      name: error?.name || "unknown_error"
    }));
    return json({ error: "Gemini speech could not be reached." }, 502, origin);
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    console.error("APOLONIA_GEMINI_TTS_PROVIDER_ERROR", JSON.stringify({
      status: upstream.status,
      code: data?.error?.status || data?.error?.code || null
    }));
    return json({
      error: upstream.status === 429
        ? "Gemini speech is temporarily rate-limited."
        : "Gemini speech could not generate audio."
    }, upstream.status === 429 ? 429 : 502, origin);
  }

  const audioPart = (data?.candidates?.[0]?.content?.parts || [])
    .find(part => typeof part?.inlineData?.data === "string");
  if (!audioPart) return json({ error: "Gemini returned no audio." }, 502, origin);

  return json({
    audio: audioPart.inlineData.data,
    mimeType: audioPart.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000",
    provider: "gemini-tts",
    model
  }, 200, origin);
};

export const config = {
  path: "/api/voice/speech",
  method: ["POST", "OPTIONS"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 }
};
