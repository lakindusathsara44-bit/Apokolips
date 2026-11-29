const ALLOWED_ORIGINS = new Set([
  "https://apokolips.xyz",
  "https://www.apokolips.xyz",
  "https://constantine.apokolips.xyz",
  "https://www.constantine.apokolips.xyz"
]);

const corsHeaders = (origin) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
});

const json = (payload, status, headers) => new Response(JSON.stringify(payload), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers
  }
});

function extractReply(data) {
  if (typeof data?.output_text === "string") return data.output_text.trim();
  return (data?.output || [])
    .flatMap((item) => item.content || [])
    .filter((item) => item.type === "output_text")
    .map((item) => item.text || "")
    .join("\n")
    .trim();
}

export default async (request) => {
  const origin = request.headers.get("origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) {
    return json({ error: "Origin not allowed." }, 403, { "Vary": "Origin" });
  }

  const headers = corsHeaders(origin);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, headers);

  const length = Number(request.headers.get("content-length") || 0);
  if (length > 4_000_000) return json({ error: "Image request is too large." }, 413, headers);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "A valid JSON body is required." }, 400, headers);
  }

  const image = typeof payload?.image === "string" ? payload.image : "";
  const match = image.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match || image.length > 3_600_000) {
    return json({ error: "Send one JPEG, PNG or WEBP image under 2.7 MB." }, 400, headers);
  }

  const apiKey = Netlify.env.get("GROQ_API_KEY");
  if (!apiKey) {
    return json({ error: "Apolonia vision is not configured. Add GROQ_API_KEY to the server environment." }, 503, headers);
  }

  const model = Netlify.env.get("GROQ_VISION_MODEL") || "qwen/qwen3.8-27b";
  const question = typeof payload.question === "string" && payload.question.trim()
    ? payload.question.trim().slice(0, 500)
    : "Describe what you can see in this image.";

  let upstream;
  try {
    upstream = await fetch("https://api.groq.com/openai/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        instructions: "You are APOLONIA AI. Describe only visible, relevant details in the supplied image. Answer the user's question if one is supplied. Do not identify a person or infer sensitive traits. Be clear about uncertainty. Reply in the language of the question.",
        input: [{
          role: "user",
          content: [
            { type: "input_text", text: question },
            { type: "input_image", detail: "auto", image_url: image }
          ]
        }],
        max_output_tokens: 700,
        temperature: 0.2
      }),
      signal: AbortSignal.timeout(30000)
    });
  } catch (error) {
    return json({
      error: error?.name === "TimeoutError"
        ? "Image analysis timed out. Please try again."
        : "The Groq vision service could not be reached. Please try again."
    }, 502, headers);
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    // Keep provider diagnostics metadata-only; never log prompts, images, or secrets.
    console.error("APOLONIA_GROQ_VISION_ERROR", JSON.stringify({
      status: upstream.status,
      code: data?.error?.code || data?.error?.type || null,
      model
    }));
    return json({
      error: upstream.status === 429
        ? "Apolonia vision is busy right now. Please try again shortly."
        : "Apolonia could not analyze this image right now."
    }, upstream.status === 429 ? 429 : 502, headers);
  }

  const reply = extractReply(data);
  if (!reply) return json({ error: "The vision service returned an empty response." }, 502, headers);

  return json({ reply, provider: "groq-vision", model }, 200, headers);
};

export const config = {
  path: "/api/vision",
  method: ["POST", "OPTIONS"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 8 }
};
