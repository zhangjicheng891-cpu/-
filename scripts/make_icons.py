#!/usr/bin/env python3
"""Generate a procedural deep-sea crest icon for 深蓝漂流."""

from __future__ import annotations

import math
import struct
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "build-assets"


def crest(size: int = 1024) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = cy = size / 2
    for i in range(size // 2, 0, -1):
        t = i / (size / 2)
        r = int(4 + 10 * t)
        g = int(18 + 70 * (1 - t) + 40 * t)
        b = int(28 + 90 * (1 - t) + 50 * t)
        draw.ellipse((cx - i, cy - i, cx + i, cy + i), fill=(r, g, b, 255))

    overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for k, rad in enumerate((0.42, 0.33, 0.24)):
        rr = size * rad
        od.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), outline=(90, 230, 240, 90 - k * 18), width=max(4, size // 90))

    # stylized diving crest / wave
    wave = []
    for x in range(int(size * 0.18), int(size * 0.82)):
        nx = (x / size - 0.5) * 2
        y = cy + math.sin(nx * 3.2) * size * 0.045 + size * 0.16
        wave.append((x, y))
    od.line(wave, fill=(180, 245, 255, 220), width=max(8, size // 64))

    # beacon diamond
    d = size * 0.11
    diamond = [(cx, cy - d * 1.35), (cx + d, cy), (cx, cy + d * 1.35), (cx - d, cy)]
    od.polygon(diamond, fill=(62, 224, 234, 235))
    inner = size * 0.045
    od.ellipse((cx - inner, cy - inner, cx + inner, cy + inner), fill=(240, 250, 255, 255))

    glow = overlay.filter(ImageFilter.GaussianBlur(radius=size * 0.012))
    img = Image.alpha_composite(img, glow)
    img = Image.alpha_composite(img, overlay)

    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    pad = size * 0.04
    md.rounded_rectangle((pad, pad, size - pad, size - pad), radius=size * 0.22, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, mask=mask)
    return out


def write_ico(png_path: Path, ico_path: Path) -> None:
    img = Image.open(png_path).convert("RGBA")
    sizes = [16, 32, 48, 64, 128, 256]
    img.save(ico_path, format="ICO", sizes=[(s, s) for s in sizes])


def write_icns_png_fallback(png_path: Path, icns_path: Path) -> None:
    # electron-builder can convert PNG; keep a copy named icon.icns only if iconutil exists.
    # On Linux we still write a PNG-backed placeholder next to the source icon.
    data = png_path.read_bytes()
    # Minimal ICNS with one 512px PNG chunk (ic09) so mac builders have a file to consume.
    chunk_type = b"ic09"
    chunk = chunk_type + struct.pack(">I", len(data) + 8) + data
    icns = b"icns" + struct.pack(">I", len(chunk) + 8) + chunk
    icns_path.write_bytes(icns)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    icon = crest(1024)
    png = OUT / "icon.png"
    icon.save(png)
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(OUT / "icon-512.png")
    write_ico(png, OUT / "icon.ico")
    write_icns_png_fallback(png, OUT / "icon.icns")
    print(f"wrote icons in {OUT}")


if __name__ == "__main__":
    main()
