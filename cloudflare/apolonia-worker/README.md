# Apolonia AI — Cloudflare Workers backend

This Cloudflare Worker is the API implementation referenced by the current Apokolips frontend source. `index.html` sets both the chat and vision API base URLs to `https://apolonia-ai-worker.lakindus78.workers.dev`. The legacy Netlify function copies remain in `netlify/functions/` for reference and compatibility; they are not the URL currently configured by the frontend.

## Routes

| Route | Handler | Provider |
| --- | --- | --- |
| `POST /api/chat` | `src/handlers/chat.mjs` | Existing Groq → Gemini → OpenRouter → OpenAI fallback chain |
| `POST /api/vision` | `src/handlers/vision.mjs` | Groq vision |
| `POST /api/vision-test` | `src/handlers/vision-test.mjs` | Token-protected browser smoke-test proxy to the same Groq vision handler |
| `POST /api/realtime/session` | `src/handlers/realtime-session.mjs` | OpenAI Realtime client-secret creation |
| `POST /api/voice/speech` | `src/handlers/voice-speech.mjs` | Gemini TTS |
| `POST /api/liveavatar/session` | `src/handlers/liveavatar.mjs` | LiveAvatar LITE session (Pose 1) |
| `POST /api/liveavatar/stop` | `src/handlers/liveavatar.mjs` | Stops the current LiveAvatar session |

The handlers are ported from the current Netlify function sources. Provider request formats, prompts, response shapes, validation, and the normal Vision CORS allow-list are retained. The only runtime-specific change in the handlers is replacing `Netlify.env.get("NAME")` with Cloudflare's per-request `env.NAME` binding.

## Safety boundary

- No production domain route is configured in `wrangler.jsonc`; `workers_dev` is enabled for isolated testing only.
- The existing Netlify backend remains the production API until the Worker has been deployed, tested, and explicitly approved for cutover.
- The Apokolips frontend API base URL is deliberately unchanged in this PR.
- No browser storage, conversation-memory key, recent-message cap, memory synchronization code, clear-memory control, or Realtime context handoff is modified.
- Do not put provider API keys in source control, `vars`, or this file.

## Configure secrets

From this directory, authenticate with Wrangler and add secrets interactively:

```sh
npx --yes wrangler@4.36.0 login
npx --yes wrangler@4.36.0 secret put GROQ_API_KEY
npx --yes wrangler@4.36.0 secret put GEMINI_API_KEY
npx --yes wrangler@4.36.0 secret put OPENROUTER_API_KEY
npx --yes wrangler@4.36.0 secret put OPENAI_API_KEY
npx --yes wrangler@4.36.0 secret put OPENAI_API_KEY_2
npx --yes wrangler@4.36.0 secret put VISION_TEST_TOKEN
npx --yes wrangler@4.36.0 secret put LIVEAVATAR_API_KEY
```

If a provider is not configured, its existing fallback behaviour remains in effect. `GROQ_VISION_MODEL` is a non-secret variable already defined in `wrangler.jsonc`.

## Local validation

```sh
npx --yes wrangler@4.36.0 deploy --dry-run
npx --yes wrangler@4.36.0 dev
```

Use the local Worker URL to verify all routes, preflight handling, allowed/disallowed origins, invalid payloads, provider fallbacks, and rate-limit responses. Never test with production API keys in a shared environment.

## Deployment and production verification

1. Deploy to the account's `workers.dev` hostname first.
2. Add the required provider secrets and the temporary Vision test token in the Cloudflare Worker environment.
3. Verify chat, vision, realtime token creation, Gemini speech, CORS, and per-route rate limits. Gemini speech remains unavailable until its provider secret is configured.
4. Only after explicit approval, attach an API custom domain such as `api.apokolips.xyz` and update the frontend API base URL in a separate, reviewed change.
5. Keep the Netlify production backend available during the rollback window. Do not delete its project or secrets as part of this migration.

## Git-connected deployment trigger

Cloudflare Workers Builds may be connected to a repository branch. Confirm the configured deployment branch in Cloudflare before assuming that a push or pull request has deployed the Worker. This Worker intentionally has no package manifest and uses `npx wrangler@4.36.0` for CLI operations.

## Isolated Vision smoke test

The normal `/api/vision` route keeps its strict Apokolips-origin allow-list. Do not add Hoppscotch or other test origins to that list.

A separate `/api/vision-test` route is provided for manual browser testing. This isolated route allows browser-based API clients from different origins, but it still requires the bearer token, enforces a small request-size limit, and has a strict rate limit. It forwards the request internally to the normal Vision handler using the approved Apokolips origin. The wildcard CORS policy applies only to this temporary, token-protected test route; it does not weaken the normal Vision route. Remove this test route after verification if it is no longer needed.

Before using the test route, configure a Worker secret named `VISION_TEST_TOKEN`. Use a long, random value (at least 32 random bytes); do not commit it, put it in a Worker variable, or share it in chat. The secret must be configured on the deployed Worker.

In Hoppscotch, send:
- Method: `POST`
- URL: `https://apolonia-ai-worker.lakindus78.workers.dev/api/vision-test`
- Headers: `Content-Type: application/json` and `Authorization: Bearer <your VISION_TEST_TOKEN>`
- JSON body: `{"question":"Describe this image briefly.","image":"data:image/png;base64,<BASE64_IMAGE_DATA>"}`

A successful response returns `provider: "groq-vision"` and the configured model. A `401` means the token is missing or does not match; a `413` means the image payload is too large; a `429` indicates rate limiting. For other errors, inspect the response body and Worker logs. The route does not change the frontend API URL or the production Netlify backend.


## LiveAvatar Pose 1

The LiveAvatar integration runs in LITE mode so Apolonia keeps its existing AI providers and conversation flow. The API key remains a Worker secret named `LIVEAVATAR_API_KEY`; never add it to source control or browser code.

- `POST /api/liveavatar/session` creates a LITE session for the first supplied avatar ID and starts its LiveKit room.
- `POST /api/liveavatar/stop` closes a session using its short-lived session token.
- The frontend starts the avatar only when the APOLONIA panel is opened and requests session teardown when the panel is hidden, limiting unnecessary credit use.
- The browser receives only session-scoped LiveKit connection details, the session token required for teardown, and the session control WebSocket URL; the account API key never leaves the Worker.
- When LiveAvatar reports the control WebSocket as connected, the frontend sends the documented `session.keep_alive` heartbeat every two minutes and closes the socket when the session ends.
- The first implementation displays the live idle video stream. Automatic selection among the remaining six avatar IDs and speech/lip-sync audio streaming are separate follow-up work; do not imply those are enabled yet.
- The frontend loads the pinned LiveKit browser UMD client from jsDelivr (`livekit-client@2.25.0`) on demand when the APOLONIA avatar starts, avoiding an extra SDK download on normal page visits.
