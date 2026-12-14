# Vox-Apokolips

A dedicated Apokolips sub-site at `/vox-apokolips/` for six Mimvox-powered workflows:

1. Voice Generator — uses Mimvox's documented OpenAI-compatible `POST /v1/audio/speech` endpoint.
2. Voice Cloning — UI for selecting recordings and a training preset; training must be submitted through the Mimvox engine API.
3. Multilingual Voice — uses the same speech endpoint with language/model support determined by the installed Mimvox engine.
4. Video Dubbing — workflow UI for Mimvox Edit's translate/dub/re-speak operations.
5. Audiobook Maker — workflow UI for Mimvox Book's document import and chapter narration.
6. Voice Editing — workflow UI for Mimvox Edit's conversion and audio operations.

## Integration status

The first implementation is a static front-end and interaction prototype. The Voice Generator and Multilingual Voice attempt the documented local speech endpoint at `http://127.0.0.1:8765/v1/audio/speech`. The remaining workflows currently provide their input UI and guide users to the corresponding Mimvox workflow; they do **not** yet submit jobs to Mimvox.

Mimvox is a desktop/local engine. A browser-hosted page cannot securely expose a Mimvox token or reliably reach every visitor's local machine. For reliable website use, add a private server-side integration/proxy with authentication, job tracking, upload handling, progress events and output downloads. Do not put the Mimvox API token in client-side JavaScript.

Before implementing the remaining RPC calls, inspect the exact OpenAPI schema from the installed Mimvox version at `/openapi.json` or `/docs`; do not guess RPC method names or payloads. The Mimvox API is disabled by default and must be enabled in Settings > API.

## Legal and hardware

Mimvox's source project is PolyForm Noncommercial and its OmniVoice model weights are CC BY-NC 4.0. Commercial use needs permission from the relevant rights holders. Clone only the user's own voice or a voice with explicit permission. Mimvox documents a GPU with 8 GB VRAM as recommended; CPU-only use is slow. Confirm model-specific RAM/VRAM requirements before hosting.

Official docs: https://github.com/tarpetos/mimvox#local-api-and-mcp
