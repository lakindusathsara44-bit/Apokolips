import os
import re
import time
import shutil
import tempfile
import threading
import subprocess
import json
from pathlib import Path
from urllib.parse import urlparse

from flask import Flask, request, jsonify, send_file, after_this_request
from flask_cors import CORS
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.middleware.proxy_fix import ProxyFix

app = Flask(__name__)
# Railway terminates HTTPS in front of Gunicorn; trust one proxy hop for the client IP.
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024

ALLOWED_ORIGINS = [
    item.strip()
    for item in os.getenv(
        "ALLOWED_ORIGINS",
        "https://apokolips.xyz,https://www.apokolips.xyz"
    ).split(",")
    if item.strip()
]
CORS(
    app,
    resources={r"/api/*": {"origins": ALLOWED_ORIGINS}},
    methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
    expose_headers=["Content-Disposition"],
)

RATE_LOCK = threading.Lock()
RATE_BUCKETS = {}
MAX_DURATION = int(os.getenv("MAX_DURATION_SECONDS", "600"))
MAX_OUTPUT_BYTES = int(os.getenv("MAX_OUTPUT_BYTES", str(100 * 1024 * 1024)))
YTDLP = os.getenv("YTDLP_BIN", "yt-dlp")
FFMPEG = os.getenv("FFMPEG_LOCATION", "ffmpeg")

FORMATS = {
    "wav": {"mime": "audio/wav", "extension": "wav"},
    "mp3": {"mime": "audio/mpeg", "extension": "mp3"},
    "mp4": {"mime": "video/mp4", "extension": "mp4"},
}


def valid_youtube_url(raw):
    try:
        parsed = urlparse(raw.strip())
        host = (parsed.hostname or "").lower()
        allowed_host = (
            host == "youtube.com"
            or host.endswith(".youtube.com")
            or host == "youtu.be"
            or host == "www.youtube-nocookie.com"
        )
        return parsed.scheme == "https" and allowed_host
    except Exception:
        return False


def rate_allowed(ip):
    now = time.time()
    with RATE_LOCK:
        hits = [stamp for stamp in RATE_BUCKETS.get(ip, []) if now - stamp < 3600]
        if len(hits) >= 4:
            RATE_BUCKETS[ip] = hits
            return False
        hits.append(now)
        RATE_BUCKETS[ip] = hits
        return True


def run_ytdlp(args, timeout):
    command = [
        YTDLP,
        "--no-warnings",
        "--no-playlist",
        "--ffmpeg-location",
        FFMPEG,
    ] + args
    return subprocess.run(
        command,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )


@app.get("/health")
def health():
    return jsonify({"status": "ok", "service": "apokolips-wave-api"})


@app.get("/api/status")
def status():
    return jsonify({
        "available": True,
        "maxDurationSeconds": MAX_DURATION,
        "maxOutputBytes": MAX_OUTPUT_BYTES,
        "formats": list(FORMATS.keys()),
        "service": "WaveForge Media Converter",
    })


@app.post("/api/convert")
def convert():
    payload = request.get_json(silent=True) or {}
    url = str(payload.get("url", "")).strip()
    output_format = str(payload.get("format", "wav")).lower().strip()
    rights_confirmed = payload.get("rightsConfirmed") is True

    if not rights_confirmed:
        return jsonify({
            "error": "Confirm that you own this content or have permission to download and convert it."
        }), 400
    if not valid_youtube_url(url):
        return jsonify({
            "error": "Enter a valid HTTPS YouTube video URL. Playlists and other sites are not supported."
        }), 400
    if output_format not in FORMATS:
        return jsonify({"error": "Choose MP4, MP3, or WAV output."}), 400

    client_ip = request.remote_addr or "unknown"
    if not rate_allowed(client_ip):
        return jsonify({
            "error": "Rate limit reached. Please wait before trying again (4 conversions per hour)."
        }), 429

    workdir = Path(tempfile.mkdtemp(prefix="wave-"))

    @after_this_request
    def cleanup(response):
        shutil.rmtree(workdir, ignore_errors=True)
        return response

    try:
        info = run_ytdlp(
            ["--dump-single-json", "--skip-download", "--no-playlist", url],
            35,
        )
        if info.returncode != 0:
            return jsonify({
                "error": "Could not read this video. It may be private, unavailable, age-restricted, or unsupported."
            }), 422

        metadata = json.loads(info.stdout)
        duration = metadata.get("duration")
        if metadata.get("is_live") or not isinstance(duration, (int, float)):
            return jsonify({
                "error": "Live streams and videos without a known duration cannot be converted."
            }), 422
        if duration > MAX_DURATION:
            return jsonify({
                "error": f"Video is too long. Maximum supported duration is {MAX_DURATION // 60} minutes."
            }), 413

        output_template = str(workdir / "media.%(ext)s")
        common = [
            "--output", output_template,
            "--no-part",
            "--no-keep-video",
        ]

        if output_format == "mp4":
            conversion_args = [
                "--format", "bestvideo[height<=720]+bestaudio/best[height<=720]",
                "--merge-output-format", "mp4",
            ]
        elif output_format == "mp3":
            conversion_args = [
                "--extract-audio",
                "--audio-format", "mp3",
                "--audio-quality", "192K",
                "--format", "bestaudio/best",
            ]
        else:
            conversion_args = [
                "--extract-audio",
                "--audio-format", "wav",
                "--format", "bestaudio/best",
            ]

        result = run_ytdlp(conversion_args + common + [url], 210)
        if result.returncode != 0:
            return jsonify({
                "error": "Media conversion failed. Try another permitted video or a different output format."
            }), 422

        expected_path = workdir / f"media.{FORMATS[output_format]['extension']}"
        if not expected_path.is_file():
            candidates = [
                path for path in workdir.glob("media.*")
                if path.is_file() and path.suffix.lower() == f".{FORMATS[output_format]['extension']}"
            ]
            if not candidates:
                return jsonify({"error": "The converter did not produce an output file."}), 500
            expected_path = candidates[0]

        output_path = expected_path
        if output_path.stat().st_size > MAX_OUTPUT_BYTES:
            return jsonify({
                "error": "Converted file exceeds the 100 MB download limit."
            }), 413

        safe_title = re.sub(
            r"[^\w .()-]",
            "",
            str(metadata.get("title") or "waveforge-media"),
        )[:90].strip() or "waveforge-media"
        file_info = FORMATS[output_format]

        return send_file(
            output_path,
            mimetype=file_info["mime"],
            as_attachment=True,
            download_name=f"{safe_title}.{file_info['extension']}",
            conditional=True,
        )

    except subprocess.TimeoutExpired:
        return jsonify({"error": "Conversion took too long. Try a shorter video."}), 504
    except (ValueError, json.JSONDecodeError):
        app.logger.exception("Could not parse media metadata")
        return jsonify({"error": "The video information could not be processed."}), 422
    except Exception:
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
