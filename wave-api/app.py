import os
import re
import time
import shutil
import tempfile
import threading
import subprocess
import json
import yt_dlp
from pathlib import Path
from urllib.parse import urlparse

from flask import Flask, request, jsonify, send_file, after_this_request
from flask_cors import CORS
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.middleware.proxy_fix import ProxyFix

from audio_filters import build_resample_filter, resolve_output_channel_layout

app = Flask(__name__)
# Railway terminates HTTPS in front of Gunicorn; trust one proxy hop for the client IP.
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)
app.config["MAX_CONTENT_LENGTH"] = int(os.getenv("MAX_UPLOAD_BYTES", str(1024 * 1024 * 1024)))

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
    expose_headers=["Content-Disposition", "X-WaveForge-Engine"],
)

RATE_LOCK = threading.Lock()
RATE_BUCKETS = {}
INFO_RATE_BUCKETS = {}
MAX_DURATION = int(os.getenv("MAX_DURATION_SECONDS", "600"))
MAX_OUTPUT_BYTES = int(os.getenv("MAX_OUTPUT_BYTES", str(1024 * 1024 * 1024)))
MAX_UPLOAD_BYTES = app.config["MAX_CONTENT_LENGTH"]
YTDLP = os.getenv("YTDLP_BIN", "yt-dlp")


def resolve_binary_path(env_name, executable):
    """Resolve media tools to absolute paths before passing them to yt-dlp/FFmpeg."""
    configured = os.getenv(env_name, "").strip()
    if configured:
        expanded = os.path.expanduser(configured)
        if os.path.isdir(expanded):
            return expanded
        return shutil.which(expanded) or expanded
    return shutil.which(executable) or executable


# yt-dlp treats a bare value such as "ffmpeg" as a filesystem location rather
# than reliably resolving it through PATH. Resolve Debian's installed binaries
# (normally /usr/bin/ffmpeg and /usr/bin/ffprobe) to absolute paths.
FFMPEG = resolve_binary_path("FFMPEG_LOCATION", "ffmpeg")
FFPROBE = resolve_binary_path("FFPROBE_LOCATION", "ffprobe")

FORMATS = {
    "wav": {"mime": "audio/wav", "extension": "wav"},
    "mp3": {"mime": "audio/mpeg", "extension": "mp3"},
    "m4a": {"mime": "audio/mp4", "extension": "m4a"},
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


def rate_allowed(ip, limit=4, bucket=None):
    now = time.time()
    target = RATE_BUCKETS if bucket is None else bucket
    with RATE_LOCK:
        hits = [stamp for stamp in target.get(ip, []) if now - stamp < 3600]
        if len(hits) >= limit:
            target[ip] = hits
            return False
        hits.append(now)
        target[ip] = hits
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
        "maxUploadBytes": MAX_UPLOAD_BYTES,
        "maxOutputMegabytes": round(MAX_OUTPUT_BYTES / (1024 * 1024)),
        "formats": list(FORMATS.keys()),
        "audioFormats": ["mp3", "m4a", "wav"],
        "audioQualities": [128, 192, 256, 320],
        "service": "WaveForge Media Downloader",
        "enhancementAvailable": bool(shutil.which(FFMPEG) and shutil.which(FFPROBE)),
        "enhancementEngine": "ffmpeg",
    })


def ytdlp_options(workdir=None):
    """Shared YouTube extractor settings for current player challenges."""
    options = {
        "quiet": True,
        "no_warnings": False,
        "noplaylist": True,
        "socket_timeout": 30,
        "retries": 5,
        "fragment_retries": 5,
        "extractor_retries": 3,
        "ffmpeg_location": FFMPEG,
        # The container ships Node.js 22 (yt-dlp's supported Node runtime).
        "js_runtimes": {"node": {"path": "/usr/local/bin/node"}},
        "remote_components": ["ejs:github"],
    }
    if workdir is not None:
        options.update({
            "paths": {"home": str(workdir)},
            "outtmpl": {"default": str(workdir / "media.%(ext)s")},
            "overwrites": False,
            "continuedl": True,
        })
    return options


def explain_ytdlp_error(error):
    """Turn common extractor failures into useful, non-misleading messages."""
    detail = str(error).lower()
    if "sign in to confirm your age" in detail or "age-restricted" in detail:
        return "This video is age-restricted. WaveForge does not sign in or bypass age restrictions."
    if "private video" in detail or "video unavailable" in detail or "has been removed" in detail:
        return "This video is private, deleted, region-restricted, or otherwise unavailable to yt-dlp."
    if "confirm you're not a bot" in detail or "not a bot" in detail or "automated queries" in detail:
        return "YouTube temporarily blocked automated access to this video. Please try again later."
    if "javascript runtime" in detail or "js challenge" in detail or "nsig extraction failed" in detail:
        return "YouTube's player verification could not be completed. The server's JavaScript extraction runtime may need an update."
    if "po token" in detail or "proof of origin" in detail:
        return "YouTube requires an additional verification token for this video. This video is not currently supported."
    return "yt-dlp could not extract this video. It may be unavailable, restricted, or temporarily unsupported."


@app.post("/api/info")
def media_info():
    """Return safe, limited metadata for a single public YouTube video."""
    payload = request.get_json(silent=True) or {}
    url = str(payload.get("url", "")).strip()
    if not valid_youtube_url(url):
        return jsonify({"error": "Enter a valid HTTPS YouTube video URL."}), 400

    client_ip = request.remote_addr or "unknown"
    if not rate_allowed(client_ip, limit=20, bucket=INFO_RATE_BUCKETS):
        return jsonify({"error": "Too many preview requests. Please wait and try again."}), 429

    try:
        with yt_dlp.YoutubeDL(ytdlp_options()) as ydl:
            metadata = ydl.extract_info(url, download=False)
        if not isinstance(metadata, dict):
            return jsonify({"error": "YouTube returned incomplete video information."}), 422

        duration = metadata.get("duration")
        if metadata.get("is_live") or not isinstance(duration, (int, float)):
            return jsonify({"error": "Live streams and videos without a known duration are not supported."}), 422
        if duration > MAX_DURATION:
            return jsonify({"error": f"Video is too long. Maximum supported duration is {MAX_DURATION // 60} minutes."}), 413

        return jsonify({
            "id": str(metadata.get("id") or ""),
            "title": str(metadata.get("title") or "Untitled audio")[:200],
            "uploader": str(metadata.get("uploader") or metadata.get("channel") or "YouTube")[:120],
            "thumbnail": str(metadata.get("thumbnail") or ""),
            "durationSeconds": int(duration),
            "webpageUrl": str(metadata.get("webpage_url") or url),
        })
    except (yt_dlp.utils.DownloadError, yt_dlp.utils.ExtractorError) as error:
        app.logger.warning("yt-dlp metadata lookup failed: %s", str(error)[-1200:])
        return jsonify({"error": explain_ytdlp_error(error)}), 422
    except Exception:
        app.logger.exception("WaveForge metadata lookup error")
        return jsonify({"error": "Could not load this video's information. Please try again."}), 500


@app.post("/api/convert")
def convert():
    payload = request.get_json(silent=True) or {}
    url = str(payload.get("url", "")).strip()
    output_format = str(payload.get("format", "mp3")).lower().strip()
    audio_quality = str(payload.get("audioQuality", "192")).strip()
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
        return jsonify({"error": "Choose MP3, M4A, WAV, or MP4 output."}), 400
    if output_format in ("mp3", "m4a") and audio_quality not in {"128", "192", "256", "320"}:
        return jsonify({"error": "Choose a supported audio quality: 128, 192, 256, or 320 kbps."}), 400

    client_ip = request.remote_addr or "unknown"
    if not rate_allowed(client_ip):
        return jsonify({
            "error": "Rate limit reached. Please wait before trying again (4 conversions per hour)."
        }), 429

    workdir = Path(tempfile.mkdtemp(prefix="wave-"))

    @after_this_request
    def cleanup(response):
        # send_file opens the file before the response is returned; removing the
        # temporary directory here prevents media from being retained on disk.
        shutil.rmtree(workdir, ignore_errors=True)
        return response

    try:
        # First inspect metadata without downloading the media.
        with yt_dlp.YoutubeDL(ytdlp_options()) as ydl:
            metadata = ydl.extract_info(url, download=False)

        if not isinstance(metadata, dict):
            return jsonify({"error": "YouTube returned incomplete video information."}), 422

        duration = metadata.get("duration")
        if metadata.get("is_live") or not isinstance(duration, (int, float)):
            return jsonify({
                "error": "Live streams and videos without a known duration cannot be converted."
            }), 422
        if duration > MAX_DURATION:
            return jsonify({
                "error": f"Video is too long. Maximum supported duration is {MAX_DURATION // 60} minutes."
            }), 413

        download_options = ytdlp_options(workdir)
        if output_format == "mp4":
            download_options.update({
                "format": "bestvideo[height<=720]+bestaudio/best[height<=720]",
                "merge_output_format": "mp4",
            })
        elif output_format in ("mp3", "m4a"):
            download_options.update({
                "format": "bestaudio/best",
                "postprocessors": [{
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": output_format,
                    "preferredquality": audio_quality,
                }],
            })
        else:
            download_options.update({
                "format": "bestaudio/best",
                "postprocessors": [{
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "wav",
                }],
            })

        # yt-dlp downloads to a temporary file; FFmpeg performs the requested
        # conversion without loading the full media into Python memory.
        with yt_dlp.YoutubeDL(download_options) as ydl:
            download_code = ydl.download([url])
        if download_code not in (None, 0):
            app.logger.warning("yt-dlp returned non-zero download status: %s", download_code)
            return jsonify({
                "error": "yt-dlp could not complete this download. Check that the video is available and try again."
            }), 422

        extension = FORMATS[output_format]["extension"]
        candidates = [
            path for path in workdir.glob("media.*")
            if path.is_file() and path.suffix.lower() == f".{extension}"
        ]
        if not candidates:
            app.logger.error("yt-dlp completed without producing a %s output", extension)
            return jsonify({"error": "The converter finished without producing the requested output file."}), 500

        output_path = max(candidates, key=lambda path: path.stat().st_size)
        output_size = output_path.stat().st_size
        if output_size <= 0:
            return jsonify({"error": "The converter produced an empty file. Please try again."}), 500
        if output_size > MAX_OUTPUT_BYTES:
            limit_mb = MAX_OUTPUT_BYTES // (1024 * 1024)
            return jsonify({
                "error": f"The converted file is larger than this server's configured {limit_mb} MB output limit."
            }), 413

        safe_title = re.sub(
            r"[^\w .()-]",
            "",
            str(metadata.get("title") or "waveforge-media"),
        )[:90].strip() or "waveforge-media"
        file_info = FORMATS[output_format]

        response = send_file(
            output_path,
            mimetype=file_info["mime"],
            as_attachment=True,
            download_name=f"{safe_title}.{file_info['extension']}",
            conditional=True,
        )
        response.headers["X-WaveForge-File-Size"] = str(output_size)
        response.headers["Access-Control-Expose-Headers"] = "Content-Disposition, X-WaveForge-File-Size"
        return response

    except yt_dlp.utils.DownloadError as error:
        app.logger.warning("yt-dlp extraction/download failed: %s", str(error)[-1800:])
        return jsonify({"error": explain_ytdlp_error(error)}), 422
    except yt_dlp.utils.ExtractorError as error:
        app.logger.warning("yt-dlp extractor failed: %s", str(error)[-1800:])
        return jsonify({"error": explain_ytdlp_error(error)}), 422
    except subprocess.TimeoutExpired:
        app.logger.warning("WaveForge FFmpeg conversion timed out")
        return jsonify({"error": "Conversion took too long. Try a shorter video."}), 504
    except (ValueError, json.JSONDecodeError):
        app.logger.exception("Could not parse media metadata")
        return jsonify({"error": "The video information could not be processed."}), 422
    except Exception:
        app.logger.exception("WaveForge media conversion error")
        return jsonify({"error": "Unexpected conversion error. Please try again later."}), 500


@app.post("/api/enhance")
def enhance_audio():
    """Optional, explicitly requested FFmpeg enhancement for user-uploaded audio."""
    uploaded = request.files.get("file")
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "Choose an audio file to enhance."}), 400

    filename = Path(uploaded.filename).name
    extension = Path(filename).suffix.lower()
    allowed_extensions = {
        ".wav", ".mp3", ".m4a", ".aac", ".ogg", ".oga", ".flac",
        ".wma", ".aiff", ".aif", ".opus", ".webm", ".mp4"
    }
    if extension not in allowed_extensions:
        return jsonify({"error": "This audio file type is not supported."}), 415

    try:
        settings = json.loads(request.form.get("settings", "{}"))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid enhancement settings."}), 400
    if not isinstance(settings, dict):
        return jsonify({"error": "Invalid enhancement settings."}), 400

    try:
        bit_depth = int(request.form.get("bitDepth", "24"))
        sample_rate = int(request.form.get("sampleRate", "48000"))
        channels = request.form.get("channels", "keep")
        target_db = float(settings.get("targetDb", -16))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid output settings."}), 400

    if bit_depth not in (16, 24, 32):
        return jsonify({"error": "Choose 16-bit, 24-bit, or 32-bit float output."}), 400
    if sample_rate not in (8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000, 64000, 88200, 96000, 176400, 192000):
        return jsonify({"error": "Unsupported sample rate."}), 400
    if channels not in ("keep", "mono", "stereo"):
        return jsonify({"error": "Choose keep, mono, or stereo channels."}), 400
    if not -24 <= target_db <= -10:
        return jsonify({"error": "Normalization target must be between -24 and -10 dB."}), 400

    client_ip = request.remote_addr or "unknown"
    if not rate_allowed(client_ip):
        return jsonify({"error": "Rate limit reached. Please wait before trying again (4 conversions per hour)."}), 429

    if not shutil.which(FFMPEG) or not shutil.which(FFPROBE):
        return jsonify({"error": "The server is missing FFmpeg or FFprobe; advanced enhancement is temporarily unavailable."}), 503

    workdir = Path(tempfile.mkdtemp(prefix="wave-enhance-"))

    @after_this_request
    def cleanup(response):
        shutil.rmtree(workdir, ignore_errors=True)
        return response

    try:
        source_path = workdir / ("source" + extension)
        output_path = workdir / "enhanced.wav"
        uploaded.save(source_path)
        if not source_path.is_file() or source_path.stat().st_size == 0:
            return jsonify({"error": "The uploaded audio file is empty."}), 400

        # Probe the uploaded stream and choose a concrete output layout. FFmpeg's
        # aresample filter can fail to negotiate an output layout for some MP3
        # streams when the layout is left implicit (Railway logs: Parsed_aresample
        # -> format_out_0_0 "Cannot select channel layout").
        probe = subprocess.run(
            [
                FFPROBE, "-v", "error", "-select_streams", "a:0",
                "-show_entries", "stream=channels,channel_layout",
                "-of", "json", str(source_path),
            ],
            capture_output=True, text=True, timeout=30, check=False,
        )
        if probe.returncode != 0:
            app.logger.warning("FFprobe could not inspect uploaded audio: %s", (probe.stderr or "")[-800:])
            return jsonify({"error": "The uploaded file's audio stream could not be inspected."}), 422
        try:
            streams = json.loads(probe.stdout).get("streams", [])
            if not streams:
                return jsonify({"error": "The uploaded file does not contain an audio stream."}), 415
            input_stream = streams[0]
            output_layout = resolve_output_channel_layout(
                channels,
                input_stream.get("channels"),
                input_stream.get("channel_layout"),
            )
        except (ValueError, TypeError, IndexError, AttributeError):
            app.logger.warning("Could not resolve an output channel layout from FFprobe metadata: %s", probe.stdout[-500:])
            return jsonify({"error": "Could not determine a supported audio channel layout for this file."}), 422
        filters = []
        if settings.get("noise") is True:
            # FFmpeg afftdn is spectral denoising; use a restrained reduction amount.
            filters.append("afftdn=nr=8:nf=-50:tn=1")

        eq = settings.get("eq", [])
        if isinstance(eq, list):
            frequencies = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
            for frequency, raw_gain in zip(frequencies, eq[:10]):
                try:
                    gain = max(-12.0, min(12.0, float(raw_gain)))
                except (TypeError, ValueError):
                    continue
                if abs(gain) >= 0.1:
                    filters.append(f"equalizer=f={frequency}:width_type=o:width=1:g={gain:.2f}")

        try:
            bass = max(-12.0, min(12.0, float(settings.get("bass", 0))))
            treble = max(-12.0, min(12.0, float(settings.get("treble", 0))))
            width = max(0.0, min(150.0, float(settings.get("width", 100))))
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid EQ or stereo settings."}), 400

        if abs(bass) >= 0.1:
            filters.append(f"bass=g={bass:.2f}:f=120")
        if abs(treble) >= 0.1:
            filters.append(f"treble=g={treble:.2f}:f=8500")
        if channels == "stereo" and abs(width - 100) >= 0.1:
            filters.append(f"extrastereo=m={width / 100:.3f}")
        if settings.get("compressor") is True:
            filters.append("acompressor=threshold=0.125:ratio=2.5:attack=12:release=220")
        if settings.get("limiter") is True:
            filters.append("alimiter=limit=0.95:attack=5:release=80")
        if settings.get("normalize") is True:
            filters.append(f"loudnorm=I={target_db:.1f}:TP=-1.5:LRA=11")

        # High-quality libswresample settings with triangular high-pass dither.
        # Always declare the output channel layout so FFmpeg does not have to
        # infer it from filters or potentially incomplete source metadata.
        filters.append(build_resample_filter(sample_rate, output_layout))

        codec = {16: "pcm_s16le", 24: "pcm_s24le", 32: "pcm_f32le"}[bit_depth]
        command = [
            FFMPEG, "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(source_path), "-map", "0:a:0", "-vn",
        ]
        if filters:
            command += ["-af", ",".join(filters)]
        command += ["-ar", str(sample_rate), "-c:a", codec, "-f", "wav", str(output_path)]

        result = subprocess.run(
            command, capture_output=True, text=True, timeout=240, check=False
        )
        if result.returncode != 0 or not output_path.is_file():
            app.logger.warning("FFmpeg enhancement failed: %s", (result.stderr or "")[-1200:])
            return jsonify({"error": "Advanced audio enhancement failed. Try browser processing or another file."}), 422

        if output_path.stat().st_size > MAX_OUTPUT_BYTES:
            return jsonify({"error": f"Enhanced WAV exceeds the configured {MAX_OUTPUT_BYTES // (1024 * 1024)} MB output limit."}), 413

        safe_name = re.sub(r"[^\w .()-]", "", Path(filename).stem)[:80].strip() or "waveforge-enhanced"
        response = send_file(
            output_path,
            mimetype="audio/wav",
            as_attachment=True,
            download_name=f"{safe_name}-enhanced.wav",
            conditional=True,
        )
        # The browser verifies this exposed header before calling the result server-enhanced.
        response.headers["X-WaveForge-Engine"] = "ffmpeg"
        response.headers["Access-Control-Expose-Headers"] = "Content-Disposition, X-WaveForge-Engine"
        return response
    except subprocess.TimeoutExpired:
        return jsonify({"error": "Advanced enhancement took too long. Try a shorter audio file."}), 504
    except Exception:
        app.logger.exception("WaveForge advanced enhancement error")
        return jsonify({"error": "Unexpected audio enhancement error. Please try again later."}), 500


@app.errorhandler(RequestEntityTooLarge)
def too_large(_error):
    return jsonify({"error": f"Upload exceeds the configured {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit."}), 413


@app.after_request
def security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "10000")))
