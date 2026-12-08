"""Explicit channel-layout handling for WaveForge's FFmpeg enhancement path."""

import re

_FALLBACK_LAYOUTS = {
    1: "mono",
    2: "stereo",
    3: "2.1",
    4: "4.0",
    5: "5.0",
    6: "5.1",
    7: "6.1",
    8: "7.1",
}


def resolve_output_channel_layout(channel_mode, input_channels, input_layout=None):
    """Resolve a concrete FFmpeg layout instead of leaving it implicit."""
    if channel_mode in ("mono", "stereo"):
        return channel_mode
    if channel_mode != "keep":
        raise ValueError("Unsupported channel mode.")

    layout = str(input_layout or "").strip()
    if layout and layout.lower() not in ("unknown", "none", "n/a"):
        return layout

    try:
        count = int(input_channels)
    except (TypeError, ValueError):
        count = 0
    if count not in _FALLBACK_LAYOUTS:
        raise ValueError("Could not determine a supported audio channel layout.")
    return _FALLBACK_LAYOUTS[count]


def build_resample_filter(sample_rate, channel_layout):
    """Build a high-quality resampler with an explicit output channel layout."""
    if not isinstance(sample_rate, int) or sample_rate <= 0:
        raise ValueError("Sample rate must be a positive integer.")
    if not channel_layout or not re.fullmatch(r"[A-Za-z0-9_.()+-]+", str(channel_layout)):
        raise ValueError("A valid output channel layout is required.")
    return (
        f"aresample={sample_rate}:resampler=swr:filter_size=64:"
        f"phase_shift=10:cutoff=0.97:dither_method=triangular_hp:"
        f"ochl={channel_layout}"
    )
