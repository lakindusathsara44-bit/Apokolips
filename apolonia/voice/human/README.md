# APOLONIA Human Interaction v2.0

This is an additive enhancement. The current SVG companion, /api/chat flow, browser speech recognition, speech synthesis, and conversation controls remain the compatibility path.

## Included in this branch

- Existing animated SVG companion remains the default and fallback.
- Optional Three.js GLB/GLTF loader for a licensed realistic human model.
- Conversation state and phoneme events are bridged to facial-expression and lip-sync adapters.
- Camera access is opt-in; local preview only by default.
- A still frame is uploaded only after the user presses the capture button.
- Optional WebRTC Realtime voice uses a short-lived client secret minted by the server. No permanent API key is embedded in the browser.

## Enable the realistic 3D human

Host a licensed, optimized GLB/GLTF avatar over HTTPS. Prefer a model with facial morph targets (ARKit-style names such as jawOpen, mouthSmile, browInnerUp, or compatible visemes) and an idle animation.

Before loading the page, configure window.APOLONIA_HUMAN_MODEL_URL to the approved HTTPS model URL. The model must be supplied by the project owner or a properly licensed avatar provider. No third-party model is silently downloaded. If no model URL is configured or loading fails, the existing SVG avatar stays visible.

## Camera vision backend contract

Configure window.APOLONIA_VISION_PATH if the route differs from /api/vision.

The browser sends one JPEG data URL only after explicit user action. The server route must validate origin, payload size and MIME type, forward the image to a vision-capable model, and return JSON with a reply string (or description string). Do not store image payloads by default. Do not create a continuous camera upload loop.

## Realtime voice backend contract

Configure window.APOLONIA_REALTIME_TOKEN_PATH if the route differs from /api/realtime/session.

The browser sends a POST request and expects JSON containing client_secret.value (a short-lived token) and optionally model (default gpt-realtime). The server must mint this short-lived client secret using its server-side OpenAI API key. Never return or expose the permanent API key. Apply authentication, rate limits and a privacy-preserving safety identifier server-side. The browser uses the ephemeral secret for the WebRTC SDP exchange with https://api.openai.com/v1/realtime/calls. The recommended browser WebRTC flow uses a server-minted short-lived credential; the permanent API key stays on the server. See the official guide: https://developers.openai.com/api/docs/guides/voice-webrtc.

The Realtime button is optional and independent of the existing speech-recognition + /api/chat + speech-synthesis flow. Starting Realtime ends an already active legacy voice session to prevent two microphone owners at once. Realtime sessions do not automatically inherit the legacy /api/chat conversation history or its system instructions. The server-side session configuration must explicitly apply APOLONIA's approved personality/instructions and, if desired, a privacy-reviewed conversation summary. Do not assume that browser-local legacy history is shared with the Realtime model.

## Deployment checklist

1. Supply and license the realistic GLB avatar; configure its HTTPS URL.
2. Implement and secure the /api/vision route in the separately hosted Apolonia API service.
3. Implement and secure the /api/realtime/session token-minting route in that service.
4. Restrict CORS to the Apokolips production origin and approved development origin.
5. Test microphone/camera permissions, Android Chrome, desktop Chrome, denied permissions, offline mode and API errors.
6. Verify the SVG fallback and standard /api/chat voice mode when optional services are unavailable.

## Privacy and security

- Camera is off until the user explicitly enables it.
- Microphone and camera permissions are browser-controlled.
- No video stream is uploaded continuously.
- A still image is uploaded only after the user chooses to analyze it.
- Realtime uses a short-lived token; permanent API keys remain server-side.
- Serve the site over HTTPS.
