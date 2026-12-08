import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from audio_filters import build_resample_filter, resolve_output_channel_layout


class AudioFilterTests(unittest.TestCase):
    def test_keep_mode_uses_detected_layout(self):
        self.assertEqual(resolve_output_channel_layout("keep", 2, "stereo"), "stereo")

    def test_keep_mode_infers_missing_mono_and_stereo_layouts(self):
        self.assertEqual(resolve_output_channel_layout("keep", 1, "unknown"), "mono")
        self.assertEqual(resolve_output_channel_layout("keep", 2, "unknown"), "stereo")

    def test_explicit_channel_modes_override_source_layout(self):
        self.assertEqual(resolve_output_channel_layout("mono", 2, "stereo"), "mono")
        self.assertEqual(resolve_output_channel_layout("stereo", 1, "mono"), "stereo")

    def test_keep_mode_preserves_supported_multichannel_layout(self):
        self.assertEqual(resolve_output_channel_layout("keep", 6, "5.1"), "5.1")

    def test_resample_filter_declares_output_channel_layout(self):
        self.assertIn(":ochl=stereo", build_resample_filter(48000, "stereo"))

    def test_rejects_untrusted_channel_layout_filter_syntax(self):
        with self.assertRaises(ValueError):
            build_resample_filter(48000, "stereo:ar=96000")

    def test_rejects_unknown_multichannel_layout(self):
        with self.assertRaises(ValueError):
            resolve_output_channel_layout("keep", 12, "unknown")

    @unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg is required for integration test")
    def test_ffmpeg_resampling_succeeds_with_explicit_layout(self):
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / "source.wav"
            output = Path(temp) / "output.wav"
            subprocess.run([
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-f", "lavfi", "-i", "sine=frequency=440:duration=0.25:sample_rate=44100",
                "-ac", "2", str(source),
            ], check=True, capture_output=True, text=True)
            result = subprocess.run([
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-i", str(source), "-map", "0:a:0", "-vn",
                "-af", "alimiter=limit=0.95:attack=5:release=80,loudnorm=I=-16.0:TP=-1.5:LRA=11," + build_resample_filter(48000, "stereo"),
                "-ar", "48000", "-c:a", "pcm_s24le", "-f", "wav", str(output),
            ], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertGreater(output.stat().st_size, 44)


if __name__ == "__main__":
    unittest.main()
