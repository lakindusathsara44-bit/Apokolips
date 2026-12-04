import os
import re
import time
import uuid
import shutil
import tempfile
import threading
import subprocess
from pathlib import Path
from urllib.parse import urlparse

from flask import Flask, request, jsonify, send_file, after_this_request
from flask_cors import CORS
from werkzeug.exceptions import RequestEntityTooLarge

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024
ALLOWED_ORIGINS = [x.strip() for x in os.getenv("ALLOWED_ORIGINS", "https://apokolips.xyz,https://www.apokolips.xyz").split(",") if x.strip()]
CORS(app, resources={r"/api/*": {"origins": ALLOWED_ORIGINS}}, methods=["GET", "POST", "OPTIONS"], allow_headers=["Content-Type"])
RATE_LOCK = threading.Lock()
RATE_BUCKETS = {}
MAX_DURATION = int(os.getenv("MAX_DURATION_SECONDS", "600"))
MAX_OUTPUT_BYTES = int(os.getenv("MAX_OUTPUT_BYTES", str(100 * 1024 * 1024)))
YTDLP = os.getenv("YTDLP_BIN", "yt-dlp")
FFMPEG = os.getenv("FFMPEG_LOCATION", "ffmpeg")

def valid_youtube_url(raw):
    try:
        parsed = urlparse(raw.strip())
        host = (parsed.hostname or "").lower()
        return parsed.scheme == "https" and (host == "youtube.com" or host.endswith(".youtube.com") or host == "youtu.be" or host == "www.youtube-nocookie.com")
    except Exception:
        return False

def rate_allowed(ip):
    now = time.time()
    with RATE_LOCK:
        hits = [t for t in RATE_BUCKETS.get(ip, []) if now - t < 3600]
        if len(hits) >= 4:
            RATE_BUCKETS[ip] = hits
            return False
        hits.append(now)
        RATE_BUCKETS[ip] = hits
        return True

def run_ytdlp(args, timeout):
    return subprocess.run([YTDLP, "--no-warnings", "--no-playlist", "--ffmpeg-location", FFMPEG] + args,
                          capture_output=True, text=True, timeout=timeout, check=False)

@app.get("/health")
def health():
    return jsonify({"status": "ok", "service": "apokolips-wave-api"})

@app.get("/api/status")
def status():
    return jsonify({"available": True, "maxDurationSeconds": MAX_DURATION, "formats": ["wav"], "service": "Wave Audio Converter"})

@app.post("/api/convert")
def convert():
    payload = request.get_json(silent=True) or {}
    url = str(payload.get("url", "")).strip()
    accepted = payload.get("rightsConfirmed") is True
    if not accepted:
        return jsonify({"error": "Confirm that you own this content or have permission to download and convert it."}), 400
    if not valid_youtube_url(url):
        return jsonify({"error": "Enter a valid HTTPS YouTube video URL. Playlists and other sites are not supported."}), 400
    if not rate_allowed(request.headers.get("X-Forwarded-For", request.remote_addr or "unknown").split(",")[0].strip()):
        return jsonify({"error": "Rate limit reached. Please wait before trying again (4 conversions per hour)."}), 429

    workdir = Path(tempfile.mkdtemp(prefix="wave-"))
    try:
        info = run_ytdlp(["--dump-single-json", "--skip-download", "--no-playlist", url], 35)
        if info.returncode != 0:
            return jsonify({"error": "Could not read this video. It may be private, unavailable, age-restricted, or unsupported."}), 422
        import json
        metadata = json.loads(info.stdout)
        duration = metadata.get("duration")
        if metadata.get("is_live") or not isinstance(duration, (int, float)):
            return jsonify({"error": "Live streams and videos without a known duration cannot be converted."}), 422
        if duration > MAX_DURATION:
            return jsonify({"error": f"Video is too long. Maximum supported duration is {MAX_DURATION // 60} minutes."}), 413
        output_template = str(workdir / "audio.%(ext)s")
        result = run_ytdlp(["--extract-audio", "--audio-format", "wav", "--audio-quality", "0",
                           "--format", "bestaudio/best", "--output", output_template,
                           "--no-part", "--no-keep-video", url], 210)
        if result.returncode != 0:
            return jsonify({"error": "Audio conversion failed. Please try another permitted video."}), 422
        candidates = list(workdir.glob("audio*.wav"))
        if not candidates:
            return jsonify({"error": "The converter did not produce a WAV file."}), 500
        wav_path = candidates[0]
        if wav_path.stat().st_size > MAX_OUTPUT_BYTES:
            return jsonify({"error": "Converted WAV exceeds the 100 MB download limit."}), 413
        safe_title = re.sub(r"[^\w .()-]", "", str(metadata.get("title") or "youtube-audio"))[:90].strip() or "youtube-audio"
        @after_this_request
        def cleanup(response):
            shutil.rmtree(workdir, ignore_errors=True)
            return response
        return send_file(wav_path, mimetype="audio/wav", as_attachment=True,
                         download_name=f"{safe_title}.wav", conditional=True)
    except subprocess.TimeoutExpired:
        shutil.rmtree(workdir, ignore_errors=True)
        return jsonify({"error": "Conversion took too long. Try a shorter video."}), 504
    except Exception:
        shutil.rmtree(workdir, ignore_errors=True)
        app.logger.exception("Wave conversion error")
        return jsonify({"error": "Unexpected conversion error. Please try again later."}), 500

@app.errorhandler(RequestEntityTooLarge)
def too_large(_error):
    return jsonify({"error": "Request is too large."}), 413

@app.after_request
def security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "10000")))
