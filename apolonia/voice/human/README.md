# APOLONIA Human Interaction v2.0

This is an additive enhancement. The current SVG companion, /api/chat flow, browser speech recognition, speech synthesis, and conversation controls remain the compatibility path.

## Included in this branch

- Existing animated SVG companion remains the default and fallback.
- Optional Three.js GLB/GLTF loader for a licensed realistic human model.
- Conversation state and phoneme events are bridged to facial-expression and lip-sync adapters.
- Camera access is opt-in; local preview only by default.
- A still frame is uploaded only after the user presses the capture button.
- Optional WebRTC Realtime voice uses a short-lived client secret minted by the server. No permanent API key is embedded in the browser.

## Realistic female 3D model currently configured

The page is configured to load **Amara - 3D Person, Standing, office** from Innerscene:
- Asset page: https://www.innerscene.com/tools/library/3d-parts/amara-3d-person-standing-office-2a16c294
- License: CC0 public-domain dedication; the asset page states commercial use, modification and redistribution are allowed without attribution.
- Format / size: GLB, approximately 16.6 MB.
- Source description: adult woman in office clothing, static mesh, no armature or animation.

The GLB is hosted by the asset provider and is loaded over HTTPS. The Three.js loader uses a reduced pixel ratio for mobile GPUs. If the provider URL or CORS policy changes, the existing SVG companion remains the fallback.

**Important animation limitation:** this particular CC0 model is static and does not contain facial morph targets or a skeleton. It provides the realistic human appearance, but mouth/face movement requires a separate rigged model with ARKit-style morph targets or compatible visemes. The avatar engine already supports those morph targets when a suitable licensed model is supplied; do not claim facial lip-sync works with the current static asset.

## Replace or upgrade the avatar

Set window.APOLONIA_HUMAN_MODEL_URL to an approved HTTPS GLB/GLTF URL. For full interaction, choose a clothed adult female model with:
- a facial rig / morph targets (jawOpen, mouthSmile, browInnerUp, or ARKit visemes),
- a skeleton and at least one idle/breathing animation,
- optimized textures and geometry suitable for mobile (preferably under 8 MB).

Keep the provider's license and attribution record with the asset.

## Backend routes added in this branch

The Netlify Functions in netlify/functions provide:
- /api/vision — accepts one user-captured JPEG/PNG/WEBP image and sends it to Groq's vision-capable Qwen model. The image is processed for the request and is not saved by this function.
- /api/realtime/session — validates and bounds conversation context, creates an OpenAI GA Realtime client secret with a 5-minute expiry, and returns only the short-lived secret. The permanent API key remains in Netlify environment variables.

Both routes restrict browser origins to the Apokolips / Constantine origins and apply per-IP rate limits. Groq vision uses the existing GROQ_API_KEY used by /api/chat; OpenAI Realtime uses OPENAI_API_KEY. The API project must deploy this branch's netlify/functions files before the updated vision route becomes live.

## Memory synchronization

The voice page keeps up to eight recent user/assistant turns in local browser storage under apolonia:conversation-context:v1, records completed Realtime audio transcripts, and sends recent context to /api/realtime/session. The page includes a Clear saved context control. The server sanitizes the payload and places it inside an explicitly untrusted conversation-context section of the Realtime session instructions. It never accepts client-supplied system instructions. The main text-chat UI can synchronize its history by calling window.ApoloniaMemorySync.setContext({ summary, messages }) before opening the voice page.

The bridge exposes window.ApoloniaMemorySync.setContext({ summary, messages }) and getContext(). The Apokolips text-chat UI can call setContext with its existing conversation history before opening the voice page. The current legacy voice page automatically supplies its own in-memory recent turns. This is context hand-off, not a permanent cross-device memory database; persistent cross-device memory requires authenticated user identity and a protected database.

## Camera vision backend contract

Configure window.APOLONIA_VISION_PATH if the route differs from /api/vision.

The browser sends one JPEG data URL only after explicit user action. The server route must validate origin, payload size and MIME type, forward the image to a vision-capable model, and return JSON with a reply string (or description string). Do not store image payloads by default. Do not create a continuous camera upload loop.

## Realtime voice backend contract

Configure window.APOLONIA_REALTIME_TOKEN_PATH if the route differs from /api/realtime/session.

The browser sends a POST request and expects JSON containing client_secret.value (a short-lived token) and optionally model (default gpt-realtime). The server must mint this short-lived client secret using its server-side OpenAI API key. Never return or expose the permanent API key. Apply authentication, rate limits and a privacy-preserving safety identifier server-side. The browser uses the ephemeral secret for the WebRTC SDP exchange with https://api.openai.com/v1/realtime/calls. The recommended browser WebRTC flow uses a server-minted short-lived credential; the permanent API key stays on the server. See the official guide: https://developers.openai.com/api/docs/guides/voice-webrtc.

The Realtime button is optional and independent of the existing speech-recognition + /api/chat + speech-synthesis flow. Starting Realtime ends an already active legacy voice session to prevent two microphone owners at once. Realtime sessions do not automatically inherit the legacy /api/chat conversation history or its system instructions. The server-side session configuration must explicitly apply APOLONIA's approved personality/instructions and, if desired, a privacy-reviewed conversation summary. Do not assume that browser-local legacy history is shared with the Realtime model.

## Backend routes in this branch

The following Netlify Functions are implemented in `netlify/functions/` and become live on the Apolonia API project after this branch is merged and its connected Netlify production deploy succeeds:

- `vision.mjs` → `POST /api/vision`: validates a single JPEG/PNG/WEBP data URL, forwards it to Groq Chat Completions using the vision-capable `qwen/qwen3.8-27b` model by default, returns a short visual answer, and does not persist the image. Set `GROQ_VISION_MODEL` to override the model. Netlify rate-limits the route by IP and domain.
- `realtime-session.mjs` → `POST /api/realtime/session`: accepts bounded recent conversation context, sanitizes it, applies fixed server-side Apolonia instructions, requests a GA Realtime client secret with a 300-second expiry, and returns only the ephemeral credential and model name. Netlify rate-limits the route by IP and domain. A privacy-preserving HMAC safety identifier is derived server-side from the request IP.

Both routes allow only the Apokolips and Constantine HTTPS origins. Groq vision uses the same server-side `GROQ_API_KEY` already used by `/api/chat`; OpenAI Realtime uses `OPENAI_API_KEY`. Permanent API keys are never returned to the browser. Do not copy any key into the repository or frontend.

## Memory synchronization

The voice page stores up to eight recent user/assistant turns in browser local storage under `apolonia:conversation-context:v1`. The `Clear saved context` control removes this local history. `window.ApoloniaMemorySync.setContext({ summary, messages })` lets the main text-chat UI pass a bounded conversation history to the voice page. The Realtime client sends that context to `/api/realtime/session`; the server validates roles and lengths, wraps it as untrusted historical context, and combines it with fixed server-side instructions. Client-supplied system prompts are never accepted.

Completed user speech transcripts and Apolonia's completed audio transcripts are also appended to the local memory bridge while Realtime mode is active. This is a same-browser context hand-off, not a permanent cross-device memory database. Cross-device memory requires authenticated users and a protected database with explicit retention and deletion controls.

## Privacy and security

- Camera is off until the user explicitly enables it.
- Microphone and camera permissions are browser-controlled.
- No video stream is uploaded continuously.
- A still image is uploaded only after the user chooses to analyze it.
- Realtime uses a short-lived token; permanent API keys remain server-side.
- Serve the site over HTTPS.


## External asset and API references

- Innerscene CC0 Amara model: https://www.innerscene.com/tools/library/3d-parts/amara-3d-person-standing-office-2a16c294
- OpenAI Realtime WebRTC: https://developers.openai.com/api/docs/guides/voice-webrtc
- OpenAI Realtime client secrets: https://developers.openai.com/api/reference/resources/realtime/subresources/client_secrets/methods/create
- OpenAI image input: https://developers.openai.com/api/docs/guides/images-vision


## Verification status

The frontend and backend source files are committed to the feature branch. The Netlify deploy preview is ready, but provider smoke tests, camera/microphone browser tests, external GLB CORS checks and a successful production deploy are still required before declaring this production-ready. The production API remains unchanged until this PR is merged and deployed.


## Hybrid provider architecture (2026-11)

- Text chat: Groq is the primary provider in `/api/chat`; the existing Gemini and OpenAI fallback order remains unchanged.
- Image vision: Groq is the provider in `/api/vision`, using `qwen/qwen3.8-27b` by default. The optional `GROQ_VISION_MODEL` environment variable can override the model.
- Natural real-time speech: OpenAI Realtime remains in `/api/realtime/session` and the browser WebRTC client. Its short-lived client-secret flow is unchanged.
- Conversation memory: unchanged. The existing `apolonia:conversation-context:v1` localStorage key, eight-message limit, `ApoloniaMemorySync` bridge, clear-memory control, and bounded Realtime context hand-off are preserved. No new database, account system, or cross-device memory is introduced.
- The browser still uploads a still image only after the user explicitly requests analysis. The vision function does not write the image to application storage.

The Groq vision endpoint uses the documented OpenAI-compatible Chat Completions API with a vision-capable model. Provider-side processing and retention are governed by Groq's service terms; the function itself does not persist the submitted image.


## Additional free-tier providers (additive)

- Text chat: optional OpenRouter fallback is checked after Groq and Gemini and before the existing OpenAI fallback keys. It uses the OpenAI-compatible `openrouter/free` router. Configure `OPENROUTER_API_KEY` as a server-side Netlify Functions secret to enable it; free model availability and request limits are provider-controlled.
- Voice output: `POST /api/voice/speech` uses the existing server-side `GEMINI_API_KEY` with the Gemini 3.8 Flash TTS model and the Kore prebuilt voice. The browser plays the returned PCM audio and falls back to the device's SpeechSynthesis engine if Gemini TTS is unavailable.
- Native real-time voice: the existing OpenAI Realtime WebRTC button and short-lived client-secret endpoint remain unchanged. Gemini TTS is a speech-output fallback for the standard turn-based voice flow, not a replacement for full-duplex Realtime.
- The existing browser speech recognition, eight-turn local context, `ApoloniaMemorySync` bridge, and clear-memory action are preserved. No memory migration or new database is introduced.
- Gemini free-tier usage may be subject to rate limits and Google's data-use terms. Do not send sensitive content unless the applicable provider terms and user consent permit it.
