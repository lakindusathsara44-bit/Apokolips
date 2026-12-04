# Apokolips Wave API

Flask media-conversion backend for WaveForge. Uses yt-dlp to retrieve supported media streams and FFmpeg to mux or convert them.

## Supported outputs
- **MP4** — video up to 720p with audio.
- **MP3** — audio at 192 kbps.
- **WAV** — uncompressed PCM audio.

## Usage and safeguards
- Accepts HTTPS YouTube video URLs only; playlists and other sites are rejected.
- The requester must confirm that they own the content or have permission to download and convert it.
- Live streams, videos without a known duration, private/unavailable videos, and age-restricted videos are not supported.
- Maximum video duration: 10 minutes.
- Maximum output size: 100 MB.
- Four conversion attempts per source IP per hour (in-memory; resets on restart).
- Temporary files are removed after every response, including failed conversions.
- No media is stored permanently.
- CORS is limited to the Apokolips website origins by default.

Use this service only for content you own or are explicitly authorized to download. Respect platform terms and applicable copyright law.

## Railway deployment
1. Create a Railway project from GitHub repository lakindusathsara44-bit/Apokolips.
2. Set the service Root Directory to /wave-api.
3. Keep the Dockerfile builder. Railway will use Dockerfile and railway.json in this directory.
4. Generate a public domain in Railway.
5. Copy that HTTPS domain into wave-api-config.js as window.WAVE_API_BASE.
6. Redeploy the static website and test the domain's /health and /api/status endpoints.

No API key is required. Suggested optional environment variables:
- ALLOWED_ORIGINS=https://apokolips.xyz,https://www.apokolips.xyz
- MAX_DURATION_SECONDS=600
- MAX_OUTPUT_BYTES=104857600

## Local run
```bash
docker build -t apokolips-wave-api .
docker run --rm -p 10000:10000 apokolips-wave-api
```

Health check: /health. API status: /api/status.

Convert with JSON:
```json
{"url":"https://www.youtube.com/watch?v=VIDEO_ID","format":"wav","rightsConfirmed":true}
```
