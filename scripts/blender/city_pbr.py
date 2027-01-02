"""Procedural PBR maps for the sunken city of 澜城.

All maps are original project-authored textures (no third-party downloads).
They are packed into the exported GLBs.
"""

from __future__ import annotations

import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CACHE_DIR = os.path.join(os.path.dirname(__file__), "tex_cache_city")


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


def fbm(size: int, seed: int, octaves: int = 5, freq: float = 4.0):
    np = _np()
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 0.5
    f = freq
    total = 0.0
    for i in range(octaves):
        acc += value_noise(size, f, seed + i * 17) * amp
        total += amp
        amp *= 0.5
        f *= 2.03
    return acc / max(total, 1e-6)


def height_to_normal(height, strength: float = 4.0):
    np = _np()
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([(nx * inv) * 0.5 + 0.5, (ny * inv) * 0.5 + 0.5, (nz * inv) * 0.5 + 0.5], axis=-1)
    return (np.clip(rgb, 0, 1) * 255).astype(np.uint8)


def save_rgb(path: str, rgb) -> None:
    Image = _image()
    Image.fromarray(rgb, mode="RGB").save(path, quality=72, optimize=True)


def save_gray(path: str, gray) -> None:
    np = _np()
    Image = _image()
    arr = np.clip(gray, 0, 1)
    Image.fromarray((arr * 255).astype(np.uint8), mode="L").save(path, quality=88, optimize=True)


def _pack(name: str, albedo, height, roughness, metallic=None) -> dict[str, str]:
    np = _np()
    os.makedirs(CACHE_DIR, exist_ok=True)
    maps = {
        "albedo": os.path.join(CACHE_DIR, f"{name}_albedo.jpg"),
        "normal": os.path.join(CACHE_DIR, f"{name}_normal.jpg"),
        "roughness": os.path.join(CACHE_DIR, f"{name}_roughness.jpg"),
    }
    save_rgb(maps["albedo"], (np.clip(albedo, 0, 1) * 255).astype(np.uint8))
    save_rgb(maps["normal"], height_to_normal(height))
    save_gray(maps["roughness"], roughness)
    if metallic is not None:
        maps["metallic"] = os.path.join(CACHE_DIR, f"{name}_metallic.jpg")
        save_gray(maps["metallic"], metallic)
    return maps


def weathered_stone(size: int = 256) -> dict[str, str]:
    np = _np()
    n = fbm(size, 11, 6, 5.0)
    cracks = np.clip(1.0 - np.abs(fbm(size, 29, 4, 9.0) - 0.5) * 6.0, 0, 1)
    moss = np.clip(fbm(size, 41, 4, 3.2) - 0.48, 0, 1) * 1.6
    silt = fbm(size, 7, 3, 2.0)
    base = np.stack(
        [
            0.46 + n * 0.16 - cracks * 0.12,
            0.44 + n * 0.14 - cracks * 0.10 + moss * 0.08,
            0.38 + n * 0.10 - cracks * 0.08 + moss * 0.04,
        ],
        axis=-1,
    )
    base[..., 1] += moss * 0.12
    base *= 0.86 + silt[..., None] * 0.18
    height = n * 0.55 + cracks * 0.25 + moss * 0.08
    rough = np.clip(0.62 + n * 0.22 + cracks * 0.12 - moss * 0.08, 0.35, 0.95)
    return _pack("weathered_stone", base, height, rough)


def verdigris_bronze(size: int = 256) -> dict[str, str]:
    np = _np()
    n = fbm(size, 53, 5, 6.0)
    patina = np.clip(fbm(size, 71, 5, 3.4) - 0.28, 0, 1)
    pits = np.clip(fbm(size, 19, 3, 14.0) - 0.62, 0, 1)
    bronze = np.stack([0.42 + n * 0.12, 0.28 + n * 0.08, 0.14 + n * 0.04], axis=-1)
    green = np.stack([0.18 + n * 0.06, 0.42 + n * 0.10, 0.32 + n * 0.08], axis=-1)
    albedo = bronze * (1.0 - patina[..., None] * 0.82) + green * (patina[..., None] * 0.82)
    albedo *= 1.0 - pits[..., None] * 0.25
    height = n * 0.35 + patina * 0.4 + pits * 0.2
    rough = np.clip(0.28 + patina * 0.48 + pits * 0.18 + n * 0.08, 0.18, 0.92)
    metal = np.clip(0.92 - patina * 0.55 - pits * 0.2, 0.25, 0.98)
    return _pack("verdigris_bronze", albedo, height, rough, metal)


def rotten_lacquer(size: int = 256) -> dict[str, str]:
    np = _np()
    grain = fbm(size, 83, 4, 18.0)
    flake = np.clip(fbm(size, 97, 4, 5.5) - 0.52, 0, 1) * 2.0
    wood = np.stack([0.42 + grain * 0.10, 0.30 + grain * 0.06, 0.20 + grain * 0.04], axis=-1)
    lacquer = np.stack([0.78 + grain * 0.10, 0.72 + grain * 0.08, 0.66 + grain * 0.07], axis=-1)
    albedo = lacquer * (1.0 - flake[..., None] * 0.7) + wood * (flake[..., None] * 0.7)
    height = grain * 0.25 + flake * 0.45
    rough = np.clip(0.32 + flake * 0.4 + grain * 0.12, 0.22, 0.9)
    return _pack("rotten_lacquer", albedo, height, rough)


def glazed_tile(size: int = 256) -> dict[str, str]:
    np = _np()
    ys = np.linspace(0, 1, size, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, 1, size, endpoint=False, dtype=np.float32)
    y, x = np.meshgrid(ys, xs, indexing="ij")
    row = np.floor(y * 10.0)
    col = np.floor(x * 8.0 + (row % 2) * 0.5)
    tile_u = (x * 8.0 + (row % 2) * 0.5) % 1.0
    tile_v = (y * 10.0) % 1.0
    ridge = np.exp(-((tile_u - 0.5) ** 2) * 18.0)
    grout = ((tile_u < 0.08) | (tile_u > 0.92) | (tile_v < 0.09) | (tile_v > 0.91)).astype(np.float32)
    n = fbm(size, 101, 4, 8.0)
    broken = (fbm(size, 113, 3, 4.0) > 0.72).astype(np.float32)
    glaze = np.stack(
        [
            0.34 + n * 0.05 + ridge * 0.08,
            0.40 + n * 0.06 + ridge * 0.08,
            0.36 + n * 0.05 + ridge * 0.07,
        ],
        axis=-1,
    )
    clay = np.stack([0.38 + n * 0.08, 0.28 + n * 0.05, 0.20 + n * 0.04], axis=-1)
    albedo = glaze * (1.0 - broken[..., None] * 0.65) + clay * (broken[..., None] * 0.65)
    albedo = albedo * (1.0 - grout[..., None] * 0.45) + np.array([0.22, 0.22, 0.20]) * grout[..., None]
    height = ridge * 0.85 + (1.0 - grout) * 0.28 + n * 0.08 - broken * 0.15
    rough = np.clip(0.22 + grout * 0.4 + broken * 0.35 + n * 0.08, 0.16, 0.88)
    return _pack("glazed_tile", albedo, height, rough)


def paper_lantern(size: int = 256) -> dict[str, str]:
    np = _np()
    n = fbm(size, 131, 4, 6.0)
    fiber = fbm(size, 137, 3, 22.0)
    albedo = np.stack(
        [
            0.86 + n * 0.08,
            0.62 + n * 0.08 + fiber * 0.04,
            0.28 + n * 0.05,
        ],
        axis=-1,
    )
    height = n * 0.2 + fiber * 0.15
    rough = np.clip(0.55 + n * 0.2, 0.4, 0.85)
    return _pack("paper_lantern", albedo, height, rough)


def jade_stone(size: int = 256) -> dict[str, str]:
    np = _np()
    n = fbm(size, 151, 5, 4.0)
    veins = np.clip(1.0 - np.abs(fbm(size, 163, 3, 7.0) - 0.5) * 5.0, 0, 1)
    albedo = np.stack(
        [
            0.42 + n * 0.10 + veins * 0.08,
            0.62 + n * 0.12 + veins * 0.10,
            0.48 + n * 0.08,
        ],
        axis=-1,
    )
    height = n * 0.3 + veins * 0.2
    rough = np.clip(0.22 + n * 0.18, 0.12, 0.5)
    return _pack("jade_stone", albedo, height, rough)


def celadon(size: int = 256) -> dict[str, str]:
    np = _np()
    n = fbm(size, 173, 4, 5.0)
    crackle = np.clip(1.0 - np.abs(fbm(size, 181, 3, 16.0) - 0.5) * 8.0, 0, 1)
    albedo = np.stack(
        [
            0.55 + n * 0.08 - crackle * 0.08,
            0.70 + n * 0.08 - crackle * 0.04,
            0.62 + n * 0.06,
        ],
        axis=-1,
    )
    height = n * 0.15 + crackle * 0.25
    rough = np.clip(0.18 + crackle * 0.22 + n * 0.08, 0.1, 0.55)
    return _pack("celadon", albedo, height, rough)


def bake_plaque() -> dict[str, str]:
    np = _np()
    Image = _image()
    from PIL import ImageDraw, ImageFont

    size = 256
    img = Image.new("RGB", (size, size), (168, 164, 148))
    draw = ImageDraw.Draw(img)
    font_path = "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc"
    try:
        font = ImageFont.truetype(font_path, 84)
        small = ImageFont.truetype(font_path, 22)
    except Exception:
        font = ImageFont.load_default()
        small = font
    draw.rectangle((10, 10, size - 10, size - 10), outline=(48, 44, 36), width=8)
    draw.rectangle((22, 22, size - 22, size - 22), outline=(96, 90, 74), width=3)
    draw.text((size * 0.16, size * 0.22), "澜城", fill=(28, 24, 18), font=font)
    draw.text((size * 0.20, size * 0.70), "潮落三更", fill=(52, 46, 36), font=small)
    os.makedirs(CACHE_DIR, exist_ok=True)
    albedo = os.path.join(CACHE_DIR, "plaque_albedo.jpg")
    img.save(albedo, quality=74)
    n = fbm(size, 201, 4, 6.0)
    height = n * 0.25
    rough = np.clip(0.62 + n * 0.15, 0.4, 0.9)
    maps = {
        "albedo": albedo,
        "normal": os.path.join(CACHE_DIR, "plaque_normal.jpg"),
        "roughness": os.path.join(CACHE_DIR, "plaque_roughness.jpg"),
    }
    save_rgb(maps["normal"], height_to_normal(height, 2.0))
    save_gray(maps["roughness"], rough)
    return maps


def bake_mural() -> dict[str, str]:
    np = _np()
    Image = _image()
    from PIL import ImageDraw

    size = 512
    img = Image.new("RGB", (size, size), (132, 108, 82))
    draw = ImageDraw.Draw(img)
    draw.rectangle((18, 18, size - 18, size - 18), outline=(78, 58, 40), width=14)
    # tide band
    draw.rectangle((40, 340, 472, 470), fill=(46, 78, 86))
    for i, y in enumerate((360, 390, 420, 450)):
        draw.arc((30, y - 18, 250, y + 28), 200, 340, fill=(78, 112, 108), width=4)
        draw.arc((240, y - 12, 490, y + 30), 200, 340, fill=(70, 104, 102), width=4)
    # ding, bell, and officiant silhouettes for the tide rite
    draw.ellipse((70, 210, 170, 300), fill=(92, 78, 48))
    draw.rectangle((108, 168, 132, 214), fill=(92, 78, 48))
    draw.polygon([(210, 300), (250, 150), (290, 300)], fill=(86, 52, 40))
    draw.ellipse((232, 128, 268, 164), fill=(168, 132, 64))
    draw.rectangle((330, 190, 372, 310), fill=(74, 58, 46))
    draw.ellipse((322, 150, 380, 200), fill=(74, 58, 46))
    draw.ellipse((400, 168, 448, 214), fill=(168, 132, 64))
    draw.polygon([(424, 214), (404, 310), (444, 310)], fill=(92, 78, 48))
    # faded wash so the rite reads as old plaster, not a poster
    wash = Image.new("RGB", (size, size), (150, 132, 108))
    img = Image.blend(img, wash, 0.28)
    os.makedirs(CACHE_DIR, exist_ok=True)
    albedo = os.path.join(CACHE_DIR, "mural_albedo.jpg")
    img.save(albedo, quality=74)
    n = fbm(size, 211, 4, 5.0)
    maps = {
        "albedo": albedo,
        "normal": os.path.join(CACHE_DIR, "mural_normal.jpg"),
        "roughness": os.path.join(CACHE_DIR, "mural_roughness.jpg"),
    }
    save_rgb(maps["normal"], height_to_normal(n * 0.2, 2.0))
    save_gray(maps["roughness"], np.clip(0.7 + n * 0.12, 0.5, 0.92))
    return maps


def bake_city() -> dict[str, dict[str, str]]:
    return {
        "stone": weathered_stone(),
        "bronze": verdigris_bronze(),
        "lacquer": rotten_lacquer(),
        "tile": glazed_tile(),
        "lantern": paper_lantern(),
        "jade": jade_stone(),
        "celadon": celadon(),
    }


if __name__ == "__main__":
    baked = bake_city()
    for key, maps in baked.items():
        print(key, {k: os.path.getsize(v) for k, v in maps.items()})
