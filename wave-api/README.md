# Apokolips Wave API

Private-purpose audio conversion API for the Wave page. It accepts HTTPS YouTube video URLs only when the requester confirms they own the content or have permission to download and convert it.

## Limits
- One video per request; playlists and live streams are rejected.
- Maximum duration: 10 minutes.
- Maximum output: 100 MB.
- Four conversion attempts per source IP per hour (in-memory; resets on restart).
- Temporary files are deleted after the response; no media is stored permanently.
- Only the Apokolips website origins are allowed by default.

## Local run
```bash
docker build -t apokolips-wave-api wave-api
docker run --rm -p 10000:10000 -e ALLOWED_ORIGINS=https://apokolips.xyz,https://www.apokolips.xyz apokolips-wave-api
```

Health check: `/health`. API status: `/api/status`. Convert: POST `/api/convert` with JSON `{"url":"https://www.youtube.com/watch?v=...","rightsConfirmed":true}`.

Use only for content you own or are explicitly authorized to download and convert. Respect platform terms and applicable copyright law.
