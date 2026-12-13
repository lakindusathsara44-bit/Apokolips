# Apokolips Wave API

Flask media backend for WaveForge. Uses the yt-dlp source maintained in [lakindusathsara44-bit/yt-dlp](https://github.com/lakindusathsara44-bit/yt-dlp) and FFmpeg to extract, transcode and deliver authorized audio.

## Supported outputs
- **MP3** — selectable 128, 192, 256 or 320 kbps.
- **M4A** — selectable audio bitrate.
- **WAV** — uncompressed PCM audio.
- **MP4** — video up to 720p with audio (API compatibility).

## Usage and safeguards
- Accepts HTTPS YouTube video URLs only; playlists and other sites are rejected.
- The requester must confirm that they own the content or have permission to download and convert it.
- Live streams, videos without a known duration, private/unavailable videos, and age-restricted videos are not supported.
- Maximum video duration: 10 minutes.
- Maximum output size: 1 GiB by default (configurable with `MAX_OUTPUT_BYTES`). WAV files larger than 100 MB are supported.
- Maximum uploaded audio size: 1 GiB by default (configurable with `MAX_UPLOAD_BYTES`).
- The Docker image installs yt-dlp directly from the Apokolips GitHub fork (master branch), with its default dependencies; Node.js is installed as the JavaScript runtime for supported YouTube player challenges. Some videos may still require YouTube verification and cannot be processed.
- `POST /api/info` returns a video's title, uploader, thumbnail and duration for the WaveForge preview. Metadata requests have a separate 20-per-hour per-IP limit.
- `POST /api/convert` accepts `format` values `mp3`, `m4a`, `wav` or `mp4`. MP3/M4A accept an optional `audioQuality` of `128`, `192`, `256` or `320` kbps.
- Four conversion attempts per source IP per hour (in-memory; resets on restart).
- Temporary files are removed after every response, including failed conversions. Large outputs are written to temporary disk files and sent as attachments rather than buffered in Python memory.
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
- MAX_OUTPUT_BYTES=1073741824 (1 GiB default)
- MAX_UPLOAD_BYTES=1073741824 (1 GiB default)

## Local run
```bash
docker build -t apokolips-wave-api .
docker run --rm -p 10000:10000 apokolips-wave-api
```

Health check: /health. API status: /api/status.

Convert with JSON:
```json
{"url":"https://www.youtube.com/watch?v=VIDEO_ID","format":"mp3","audioQuality":"192","rightsConfirmed":true}
```


## Optional advanced audio enhancement
WaveForge can optionally upload a user-selected audio file to /api/enhance for FFmpeg processing. The browser remains the default processing path; server upload happens only when the user explicitly enables the advanced server-processing checkbox.

The endpoint:
- Accepts user-supplied audio files only (not remote media URLs).
- Supports WAV, MP3, M4A, AAC, OGG, FLAC, WMA, AIFF, Opus, WebM and MP4 audio streams.
- Applies optional FFT spectral denoising (afftdn), EQ, bass/treble adjustment, stereo width, compression, limiting and EBU R128 loudness normalization according to the submitted settings.
- Uses FFmpeg high-quality libswresample settings and triangular high-pass dither for integer PCM output.
- Returns 16-bit PCM, 24-bit PCM or 32-bit float WAV at the requested sample rate and channel mode.
- Stores temporary input/output only for the duration of the request and removes the temporary directory after the response.
- Enforces upload/output size limits and the existing per-IP conversion rate limit.

Set `MAX_UPLOAD_BYTES` to change the upload cap (default 1 GiB). `MAX_OUTPUT_BYTES` controls the maximum returned file size (default 1 GiB). Server processing is optional; if the endpoint is not configured or unavailable, the browser can still perform local enhancement.

Quality note: Upsampling and higher bit-depth output do not recreate information absent from the source. Keep the source sample rate for faithful conversion. Noise reduction, EQ, compression and loudness normalization intentionally change the signal; use them only when they improve the particular recording.
