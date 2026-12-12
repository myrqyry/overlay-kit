#!/usr/bin/env python3
"""Prepare local, pre-composited emote frames; never fetch remote artwork."""
import argparse
import hashlib
import json
import math
import shutil
import sys
import warnings
from pathlib import Path

from PIL import Image

MAX_BYTES = 32 * 1024 * 1024
MAX_FRAME_PIXELS = 1024 * 1024
MAX_DECODE_PIXELS = 64 * 1024 * 1024
MAX_FRAMES = 512
FORMATS = {"GIF", "PNG", "WEBP"}


def prepare(source: Path, output: Path, size: int, limit: int, half: bool, source_url=None):
    if output.exists():
        raise ValueError("Output already exists; choose a fresh directory")
    if not source.is_file() or not 0 < source.stat().st_size <= MAX_BYTES:
        raise ValueError("Expected a local image of at most 32 MiB")
    # Read one bounded immutable snapshot so its hash matches the decoded bytes.
    import io
    with source.open("rb") as stream:
        data = stream.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise ValueError("Input size exceeds budget")
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data), formats=list(FORMATS)) as image:
            sw, sh = image.size
            if sw * sh > MAX_FRAME_PIXELS:
                raise ValueError("Source frame exceeds 1 megapixel")
            count = getattr(image, "n_frames", 1)
            first = int(bool(image.info.get("default_image", False)))
            total = count - first
            if total < 1 or total > MAX_FRAMES or sw * sh * count > MAX_DECODE_PIXELS:
                raise ValueError("Source animation exceeds decode budget")
            loop = image.info.get("loop")
            if loop is not None and (not isinstance(loop, int) or loop < 0):
                raise ValueError("Invalid source loop metadata")
            scale = min(1, size / max(sw, sh))
            w, h = max(1, round(sw * scale)), max(1, round(sh * scale))
            kept = (total + 1) // 2 if half else total
            # One transparent gutter pixel on every side limits interpolation bleed.
            cellw, cellh = w + 2, h + 2
            maxcols, maxrows = limit // cellw, limit // cellh
            if not maxcols or not maxrows or kept > maxcols * maxrows:
                raise ValueError("Frames do not fit the requested atlas")
            cols = min(maxcols, max(1, math.ceil(math.sqrt(kept * cellh / cellw))))
            cols = max(cols, math.ceil(kept / maxrows))
            rows = math.ceil(kept / cols)
            atlas = Image.new("RGBA", (cols * cellw, rows * cellh))
            frames = []
            for i in range(total):
                # Sequential seek retains GIF/APNG disposal/compositing semantics.
                image.seek(first + i)
                # WebP exposes the current duration only after decoding.
                image.load()
                duration = image.info.get("duration", 100)
                if not isinstance(duration, (int, float)) or not math.isfinite(duration) or duration <= 0:
                    duration = 100
                duration = max(1, round(duration))
                if duration > 600_000:
                    raise ValueError("Frame duration exceeds budget")
                if half and i % 2:
                    frames[-1]["durationMs"] += duration
                    continue
                n = len(frames)
                x, y = (n % cols) * cellw + 1, (n // cols) * cellh + 1
                frame = image.convert("RGBA")
                if frame.size != (w, h):
                    frame = frame.resize((w, h), Image.Resampling.LANCZOS)
                atlas.paste(frame, (x, y))
                frames.append({"x": x, "y": y, "durationMs": duration})
            manifest = {
                "version": 1, "sourceSha256": hashlib.sha256(data).hexdigest(),
                "sourceFormat": image.format, "sourceFrames": total,
                "halfFrames": half, "loop": loop,
                "image": "atlas.png", "width": atlas.width, "height": atlas.height,
                "frameWidth": w, "frameHeight": h,
                "durationMs": sum(f["durationMs"] for f in frames), "frames": frames,
            }
    if source_url is not None:
        manifest["sourceUrl"] = source_url
    # Only ever own a freshly created directory; do not replace existing assets.
    output.mkdir()
    try:
        atlas.save(output / "atlas.png")
        (output / "atlas.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    except BaseException:
        shutil.rmtree(output)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--size", type=int, default=128, help="Maximum frame dimension (no upscaling)")
    parser.add_argument("--atlas-limit", type=int, default=2048, help="Maximum atlas dimension")
    parser.add_argument("--half-frames", action="store_true")
    parser.add_argument("--cache-source-url", help="Register exact original artwork URL in the supplied local cache directory")
    args = parser.parse_args()
    if args.cache_source_url is not None:
        from urllib.parse import urlsplit
        url = urlsplit(args.cache_source_url)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.port or url.fragment or len(args.cache_source_url) > 700:
            parser.error("Expected an exact HTTPS artwork URL without credentials or fragment")
        name = hashlib.sha256(args.cache_source_url.encode("utf-8")).hexdigest()
        args.output = args.output / (name + ("-half" if args.half_frames else "-full"))
    if not 1 <= args.size <= 512 or not 16 <= args.atlas_limit <= 4096:
        parser.error("Size must be 1–512 and atlas limit 16–4096")
    try:
        prepare(args.source, args.output, args.size, args.atlas_limit, args.half_frames, args.cache_source_url)
    except (OSError, ValueError, Image.DecompressionBombWarning, Image.DecompressionBombError) as error:
        print("Emote atlas:", error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
