"""Procedural PBR texture baker for hero GLB assets.

Generates seamless albedo / normal / roughness / metallic / emissive maps with
NumPy + Pillow, then writes compressed PNG/JPEG files that Blender packs into
the exported .glb.
"""

from __future__ import annotations

import os
from typing import Iterable

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CACHE_DIR = os.path.join(os.path.dirname(__file__), "tex_cache")


def _np():
    import numpy as np

    return np


def _image():
    from PIL import Image

    return Image


def _rng(seed: int):
    return _np().random.default_rng(seed)


def _fade(t):
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def value_noise(size: int, freq: float, seed: int):
    np = _np()
    rng = _rng(seed)
    gw = max(2, int(freq) + 2)
    grid = rng.random((gw, gw), dtype=np.float32)
    ys = np.linspace(0, freq, size, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, freq, size, endpoint=False, dtype=np.float32)
    y, x = np.meshgrid(ys, xs, indexing="ij")
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    fx = _fade(x - x0)
    fy = _fade(y - y0)
    x1 = np.clip(x0 + 1, 0, gw - 1)
    y1 = np.clip(y0 + 1, 0, gw - 1)
    x0 = np.clip(x0, 0, gw - 1)
    y0 = np.clip(y0, 0, gw - 1)
    n00 = grid[y0, x0]
    n10 = grid[y0, x1]
    n01 = grid[y1, x0]
    n11 = grid[y1, x1]
    nx0 = n00 * (1 - fx) + n10 * fx
    nx1 = n01 * (1 - fx) + n11 * fx
    return nx0 * (1 - fy) + nx1 * fy


def fbm(size: int, freq: float, octaves: int, seed: int):
    np = _np()
    total = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    f = freq
    for i in range(octaves):
        total += value_noise(size, f, seed + i * 19) * amp
        norm += amp
        amp *= 0.5
        f *= 2.03
    return total / max(norm, 1e-6)


def height_to_normal(height, strength: float = 6.0):
    np = _np()
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([(nx * inv) * 0.5 + 0.5, (ny * inv) * 0.5 + 0.5, (nz * inv) * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def _save_rgb(path: str, rgb, jpeg: bool = False, quality: int = 86) -> None:
    np = _np()
    Image = _image()
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")
    if jpeg:
        img.save(path, format="JPEG", quality=quality, optimize=True, progressive=True)
    else:
        img.save(path, format="PNG", optimize=True, compress_level=9)


def _save_gray(path: str, gray) -> None:
    np = _np()
    Image = _image()
    g = np.clip(gray, 0, 255).astype(np.uint8)
    Image.fromarray(g, mode="L").save(path, format="PNG", optimize=True, compress_level=9)


def _uv_grid(size: int):
    np = _np()
    v = np.linspace(0, 1, size, endpoint=False, dtype=np.float32)
    u = np.linspace(0, 1, size, endpoint=False, dtype=np.float32)
    return np.meshgrid(u, v)


def bake_hull(size: int = 1024, seed: int = 11) -> dict[str, str]:
    np = _np()
    u, v = _uv_grid(size)
    n = fbm(size, 7.0, 5, seed)
    brush = fbm(size, 48.0, 3, seed + 3)
    grime = fbm(size, 5.5, 4, seed + 7)
    panel_u = np.abs((u * 7.0) % 1.0 - 0.5)
    panel_v = np.abs((v * 5.0) % 1.0 - 0.5)
    seam = ((panel_u > 0.455) | (panel_v > 0.455)).astype(np.float32)
    ru = (u * 7.0) % 1.0
    rv = (v * 5.0) % 1.0
    rivet = np.zeros_like(u)
    for cx, cy in ((0.12, 0.12), (0.88, 0.12), (0.12, 0.88), (0.88, 0.88)):
        rivet = np.maximum(rivet, (np.hypot(ru - cx, rv - cy) < 0.028).astype(np.float32))
    stripe = ((v > 0.455) & (v < 0.545)).astype(np.float32)
    hazard = (((u * 18.0 + v * 18.0) % 1.0) > 0.5).astype(np.float32)
    wear = np.clip((panel_u - 0.38) * 4.0, 0, 1) * np.clip((panel_v - 0.38) * 4.0, 0, 1)
    scorch = np.clip(fbm(size, 3.2, 4, seed + 21) - 0.58, 0, 1) * 1.8

    base = 0.78 + brush * 0.07 - seam * 0.22 - grime * 0.16 - scorch * 0.18
    r = base + 0.02
    g = base + 0.015
    b = base + 0.01
    r = np.where(stripe > 0.5, 0.92 * (0.55 + 0.45 * hazard), r)
    g = np.where(stripe > 0.5, 0.42 * (0.25 + 0.75 * (1.0 - hazard)), g)
    b = np.where(stripe > 0.5, 0.12 * (0.4 + 0.6 * (1.0 - hazard)), b)
    r = r + rivet * 0.14 + wear * 0.08
    g = g + rivet * 0.14 + wear * 0.07
    b = b + rivet * 0.13 + wear * 0.06
    albedo = np.stack([r, g, b], axis=-1) * 255.0

    height = 0.48 + brush * 0.06 - seam * 0.32 + rivet * 0.38 - grime * 0.05
    rough = 0.30 + grime * 0.38 + seam * 0.18 + scorch * 0.22 - rivet * 0.08
    metal = 0.62 + rivet * 0.25 - stripe * 0.35 - grime * 0.12
    emit = np.zeros((size, size, 3), dtype=np.float32)
    emit[..., 0] = stripe * hazard * 40
    emit[..., 1] = stripe * hazard * 16
    emit[..., 2] = stripe * hazard * 4

    return _write_set("hull", size, albedo, height, rough, metal, emit, nstr=9.5, jpeg_albedo=True)


def bake_chitin(size: int = 1024, seed: int = 29) -> dict[str, str]:
    np = _np()
    u, v = _uv_grid(size)
    n = fbm(size, 6.0, 5, seed)
    scales_u = np.abs(((u * 22.0 + np.sin(v * 18.0) * 0.35) % 1.0) - 0.5)
    scales_v = np.abs(((v * 16.0 + np.sin(u * 14.0) * 0.28) % 1.0) - 0.5)
    plate = np.clip(1.0 - (scales_u * 1.7 + scales_v * 1.9), 0, 1)
    ridge = np.clip(1.0 - scales_v * 3.4, 0, 1)
    belly = np.clip(1.0 - v * 1.15, 0, 1)
    vein = np.clip(np.sin((u * 9.0 + fbm(size, 4.0, 3, seed + 5) * 2.4) * np.pi * 2.0), 0, 1)
    vein *= np.clip(np.sin((v * 5.0 + n) * np.pi * 2.0) * 0.5 + 0.5, 0, 1)
    vein = np.power(vein, 3.2)

    r = 0.07 + n * 0.05 + plate * 0.04 + belly * 0.22
    g = 0.11 + n * 0.06 + plate * 0.05 + belly * 0.18
    b = 0.16 + n * 0.07 + plate * 0.04 + belly * 0.12
    r = r + vein * 0.04
    g = g + vein * 0.18
    b = b + vein * 0.22
    albedo = np.stack([r, g, b], axis=-1) * 255.0
    height = 0.35 + plate * 0.42 + ridge * 0.18 + n * 0.08
    rough = 0.38 + (1.0 - plate) * 0.28 + n * 0.1 - belly * 0.08
    metal = 0.18 + plate * 0.16
    emit = np.stack([vein * 18, vein * 210, vein * 230], axis=-1)
    return _write_set("chitin", size, albedo, height, rough, metal, emit, nstr=11.0, jpeg_albedo=True)


def bake_interior(size: int = 512, seed: int = 41) -> dict[str, str]:
    np = _np()
    u, v = _uv_grid(size)
    n = fbm(size, 8.0, 5, seed)
    brush = fbm(size, 36.0, 3, seed + 2)
    panel_u = np.abs((u * 6.0) % 1.0 - 0.5)
    panel_v = np.abs((v * 4.0) % 1.0 - 0.5)
    seam = ((panel_u > 0.46) | (panel_v > 0.46)).astype(np.float32)
    diamond = np.abs(np.sin(u * 42.0) * np.sin(v * 42.0))
    tread = (v > 0.72).astype(np.float32)
    rivet_u = (u * 6.0) % 1.0
    rivet_v = (v * 4.0) % 1.0
    rivet = ((np.hypot(rivet_u - 0.1, rivet_v - 0.1) < 0.03) | (np.hypot(rivet_u - 0.9, rivet_v - 0.9) < 0.03)).astype(
        np.float32
    )
    r = 0.16 + brush * 0.05 - seam * 0.06 + n * 0.03 + rivet * 0.08
    g = 0.18 + brush * 0.05 - seam * 0.06 + n * 0.03 + rivet * 0.08
    b = 0.20 + brush * 0.05 - seam * 0.05 + n * 0.03 + rivet * 0.08
    r = np.where(tread > 0.5, 0.10 + diamond * 0.08, r)
    g = np.where(tread > 0.5, 0.11 + diamond * 0.08, g)
    b = np.where(tread > 0.5, 0.12 + diamond * 0.08, b)
    mark = ((v > 0.18) & (v < 0.22) & (u > 0.08) & (u < 0.42)).astype(np.float32)
    r = np.where(mark > 0.5, 0.92, r)
    g = np.where(mark > 0.5, 0.62, g)
    b = np.where(mark > 0.5, 0.12, b)
    albedo = np.stack([r, g, b], axis=-1) * 255.0
    height = 0.42 + brush * 0.05 - seam * 0.28 + rivet * 0.3 + tread * diamond * 0.22
    rough = 0.42 + seam * 0.2 + n * 0.12 + tread * 0.18 - rivet * 0.1
    metal = 0.55 + rivet * 0.2 - tread * 0.4 - seam * 0.08
    emit = np.zeros((size, size, 3), dtype=np.float32)
    led = ((v > 0.70) & (v < 0.735)).astype(np.float32)
    emit[..., 0] = led * 255
    emit[..., 1] = led * 150
    emit[..., 2] = led * 40
    return _write_set("interior", size, albedo, height, rough, metal, emit, nstr=8.4, jpeg_albedo=True)


def bake_basalt(size: int = 512, seed: int = 53) -> dict[str, str]:
    np = _np()
    u, v = _uv_grid(size)
    n = fbm(size, 6.5, 5, seed)
    strata = np.sin((v * 16.0 + fbm(size, 3.0, 3, seed + 4) * 2.2) * np.pi * 2.0) * 0.5 + 0.5
    crack = np.abs(fbm(size, 12.0, 4, seed + 8) - 0.5)
    sulfur = np.clip(fbm(size, 4.5, 4, seed + 12) - 0.62, 0, 1) * 2.4
    scorch = np.clip(fbm(size, 3.0, 3, seed + 16) - 0.55, 0, 1)
    r = 0.16 + n * 0.08 + strata * 0.05 + sulfur * 0.55 - scorch * 0.06
    g = 0.13 + n * 0.06 + strata * 0.04 + sulfur * 0.38 - scorch * 0.05
    b = 0.12 + n * 0.05 + strata * 0.03 + sulfur * 0.08 - scorch * 0.04
    albedo = np.stack([r, g, b], axis=-1) * 255.0
    height = n * 0.5 + strata * 0.28 + (1.0 - crack) * 0.22 + sulfur * 0.1
    rough = 0.68 + crack * 0.22 - sulfur * 0.12
    metal = 0.06 + sulfur * 0.04
    fissure = np.clip(0.18 - crack, 0, 1) * 5.5
    emit = np.stack([fissure * 255, fissure * 90, fissure * 18], axis=-1)
    return _write_set("basalt", size, albedo, height, rough, metal, emit, nstr=12.0, jpeg_albedo=True)


def bake_gunmetal(size: int = 512, seed: int = 67) -> dict[str, str]:
    np = _np()
    u, v = _uv_grid(size)
    brush = fbm(size, 64.0, 3, seed)
    n = fbm(size, 9.0, 4, seed + 3)
    seam_u = np.abs((u * 8.0) % 1.0 - 0.5)
    seam = (seam_u > 0.47).astype(np.float32)
    screw = ((np.hypot((u * 8.0) % 1.0 - 0.5, (v * 8.0) % 1.0 - 0.5) < 0.045)).astype(np.float32)
    wear = np.clip(n - 0.62, 0, 1) * 1.6
    r = 0.22 + brush * 0.06 - seam * 0.08 + wear * 0.18
    g = 0.24 + brush * 0.06 - seam * 0.08 + wear * 0.16
    b = 0.26 + brush * 0.06 - seam * 0.07 + wear * 0.14
    albedo = np.stack([r, g, b], axis=-1) * 255.0
    height = 0.46 + brush * 0.08 - seam * 0.3 + screw * 0.34
    rough = 0.28 + n * 0.22 + seam * 0.16 + wear * 0.2
    metal = 0.82 - wear * 0.2
    emit = np.zeros((size, size, 3), dtype=np.float32)
    return _write_set("gunmetal", size, albedo, height, rough, metal, emit, nstr=8.0, jpeg_albedo=True)


def bake_rubber(size: int = 256, seed: int = 71) -> dict[str, str]:
    np = _np()
    n = fbm(size, 18.0, 4, seed)
    knurl = np.abs(np.sin(np.linspace(0, 48 * np.pi, size, endpoint=False, dtype=np.float32)))
    knurl = np.maximum.outer(knurl, knurl)
    r = 0.07 + n * 0.03
    g = 0.075 + n * 0.03
    b = 0.08 + n * 0.03
    albedo = np.stack([r, g, b], axis=-1) * 255.0
    height = 0.4 + knurl * 0.35 + n * 0.1
    rough = 0.78 + n * 0.12
    metal = np.full((size, size), 0.04, dtype=np.float32)
    emit = np.zeros((size, size, 3), dtype=np.float32)
    return _write_set("rubber", size, albedo, height, rough, metal, emit, nstr=7.0, jpeg_albedo=True)


def bake_pontoon(size: int = 512, seed: int = 83) -> dict[str, str]:
    np = _np()
    u, v = _uv_grid(size)
    n = fbm(size, 7.0, 4, seed)
    band = ((v > 0.42) & (v < 0.58)).astype(np.float32)
    strap = (np.abs((u * 5.0) % 1.0 - 0.5) > 0.42).astype(np.float32)
    r = 0.86 + n * 0.06
    g = 0.72 + n * 0.05
    b = 0.16 + n * 0.04
    r = np.where(band > 0.5, 0.18 + n * 0.04, r)
    g = np.where(band > 0.5, 0.19 + n * 0.04, g)
    b = np.where(band > 0.5, 0.20 + n * 0.04, b)
    r = np.where(strap > 0.5, 0.12, r)
    g = np.where(strap > 0.5, 0.12, g)
    b = np.where(strap > 0.5, 0.13, b)
    albedo = np.stack([r, g, b], axis=-1) * 255.0
    height = 0.45 + n * 0.08 + strap * 0.2
    rough = 0.46 + n * 0.18
    metal = 0.22 + band * 0.4
    emit = np.zeros((size, size, 3), dtype=np.float32)
    return _write_set("pontoon", size, albedo, height, rough, metal, emit, nstr=6.5, jpeg_albedo=True)


def bake_lcd(size: int = 512) -> dict[str, str]:
    np = _np()
    Image = _image()
    img = Image.new("RGB", (size, size), (4, 18, 24))
    px = img.load()
    for y in range(size):
        for x in range(size):
            if x % 32 == 0 or y % 32 == 0:
                px[x, y] = (18, 70, 78)
    # status bars and glyphs
    for i, (label_y, fill) in enumerate(((70, 0.82), (150, 0.64), (230, 0.91), (310, 0.47))):
        for y in range(label_y, label_y + 18):
            for x in range(36, 36 + int(420 * fill)):
                px[x, y] = (62, 224, 234) if i % 2 == 0 else (109, 255, 176)
        for y in range(label_y + 28, label_y + 40):
            for x in range(36, 456):
                px[x, y] = (20, 48, 56)
    for y in range(400, 470):
        for x in range(36, 200):
            px[x, y] = (240, 180, 70)
    arr = np.asarray(img, dtype=np.uint8)
    os.makedirs(CACHE_DIR, exist_ok=True)
    albedo_path = os.path.join(CACHE_DIR, "lcd_albedo.jpg")
    emit_path = os.path.join(CACHE_DIR, "lcd_emissive.jpg")
    Image.fromarray(arr, mode="RGB").save(albedo_path, format="JPEG", quality=88, optimize=True)
    Image.fromarray(arr, mode="RGB").save(emit_path, format="JPEG", quality=88, optimize=True)
    return {"albedo": albedo_path, "emissive": emit_path}


def _write_set(
    name: str,
    size: int,
    albedo,
    height,
    rough,
    metal,
    emit,
    *,
    nstr: float,
    jpeg_albedo: bool,
) -> dict[str, str]:
    os.makedirs(CACHE_DIR, exist_ok=True)
    paths = {
        "albedo": os.path.join(CACHE_DIR, f"{name}_albedo.{'jpg' if jpeg_albedo else 'png'}"),
        "normal": os.path.join(CACHE_DIR, f"{name}_normal.png"),
        "roughness": os.path.join(CACHE_DIR, f"{name}_roughness.png"),
        "metallic": os.path.join(CACHE_DIR, f"{name}_metallic.png"),
        "emissive": os.path.join(CACHE_DIR, f"{name}_emissive.jpg"),
    }
    _save_rgb(paths["albedo"], albedo, jpeg=jpeg_albedo, quality=86)
    np = _np()
    _save_rgb(paths["normal"], height_to_normal(height.astype(np.float32), nstr), jpeg=False)
    _save_gray(paths["roughness"], rough * 255.0)
    _save_gray(paths["metallic"], metal * 255.0)
    _save_rgb(paths["emissive"], emit, jpeg=True, quality=84)
    return paths


def _shrink_data_maps(paths: dict[str, str], size: int = 256) -> None:
    Image = _image()
    for key in ("normal", "roughness", "metallic"):
        path = paths.get(key)
        if not path or not os.path.isfile(path):
            continue
        img = Image.open(path)
        img = img.resize((size, size), Image.Resampling.LANCZOS)
        img.save(path, format="PNG", optimize=True, compress_level=9)


def bake_all() -> dict[str, dict[str, str]]:
    baked = {
        "hull": bake_hull(512),
        "chitin": bake_chitin(512),
        "interior": bake_interior(512),
        "basalt": bake_basalt(512),
        "gunmetal": bake_gunmetal(512),
        "rubber": bake_rubber(256),
        "pontoon": bake_pontoon(512),
        "lcd": bake_lcd(512),
    }
    for name, maps_ in baked.items():
        if name != "lcd":
            _shrink_data_maps(maps_, 256)
    return baked


_BAKED: dict[str, dict[str, str]] | None = None


def _cached_maps() -> dict[str, dict[str, str]] | None:
    expected = {
        "hull": ["albedo", "normal", "roughness", "metallic", "emissive"],
        "chitin": ["albedo", "normal", "roughness", "metallic", "emissive"],
        "interior": ["albedo", "normal", "roughness", "metallic", "emissive"],
        "basalt": ["albedo", "normal", "roughness", "metallic", "emissive"],
        "gunmetal": ["albedo", "normal", "roughness", "metallic", "emissive"],
        "rubber": ["albedo", "normal", "roughness", "metallic", "emissive"],
        "pontoon": ["albedo", "normal", "roughness", "metallic", "emissive"],
        "lcd": ["albedo", "emissive"],
    }
    out: dict[str, dict[str, str]] = {}
    for name, keys in expected.items():
        entry: dict[str, str] = {}
        for key in keys:
            candidates = [
                os.path.join(CACHE_DIR, f"{name}_{key}.jpg"),
                os.path.join(CACHE_DIR, f"{name}_{key}.png"),
            ]
            found = next((p for p in candidates if os.path.isfile(p)), None)
            if not found:
                return None
            entry[key] = found
        out[name] = entry
    return out


def maps() -> dict[str, dict[str, str]]:
    global _BAKED
    if _BAKED is None:
        cached = _cached_maps()
        _BAKED = cached if cached is not None else bake_all()
    return _BAKED


def cache_files() -> Iterable[str]:
    if not os.path.isdir(CACHE_DIR):
        return []
    return [os.path.join(CACHE_DIR, name) for name in os.listdir(CACHE_DIR)]


if __name__ == "__main__":
    baked = bake_all()
    for key, maps in baked.items():
        print(key, {k: os.path.getsize(v) for k, v in maps.items()})
