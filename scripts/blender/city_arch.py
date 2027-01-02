"""Procedural Chinese sunken-city architecture for 《深蓝漂流》 v10.

Solid roof volumes with 檐椽/飞椽 and ridges, framed 槛墙/隔扇, 曾侯乙-style
编钟, thin-disc 铜镜, and restoration vessels. All geometry is original.
"""

from __future__ import annotations

import math
import os
from typing import Sequence

import bmesh
import bpy
from mathutils import Vector

from common import (
    add_bevel,
    add_subsurf,
    apply_transforms,
    cone,
    cube,
    curve_tube,
    cylinder,
    finish_object,
    join_objects,
    make_material,
    make_pbr_material,
    set_active,
    shade_smooth,
    torus,
    uv_sphere,
)
from city_pbr import bake_city, bake_plaque


MAPS: dict[str, dict[str, str]] = {}


def mats() -> dict[str, bpy.types.Material]:
    global MAPS
    if not MAPS:
        MAPS = bake_city()
        MAPS["plaque"] = bake_plaque()
        from city_pbr import bake_mural

        MAPS["mural"] = bake_mural()
    return {
        "stone": make_pbr_material("CityStone", MAPS["stone"], metallic=0.04, roughness=0.82, tint=(0.78, 0.82, 0.74)),
        "bronze": make_pbr_material("CityBronze", MAPS["bronze"], metallic=0.82, roughness=0.42, tint=(0.85, 0.95, 0.82)),
        "lacquer": make_pbr_material("CityLacquer", MAPS["lacquer"], metallic=0.06, roughness=0.54, tint=(0.71, 0.35, 0.26)),
        "tile": make_pbr_material("CityTile", MAPS["tile"], metallic=0.02, roughness=0.62, tint=(0.52, 0.62, 0.54)),
        "lantern": make_pbr_material("CityLantern", MAPS["lantern"], metallic=0.0, roughness=0.62, tint=(1.0, 0.86, 0.55), emission_strength=1.8),
        "jade": make_material("CityJade", (0.42, 0.66, 0.52), roughness=0.28),
        "celadon": make_pbr_material("CityCeladon", MAPS["celadon"], metallic=0.04, roughness=0.22, tint=(0.78, 0.96, 0.86)),
        "rope": make_pbr_material("CityRope", MAPS["lacquer"], metallic=0.0, roughness=0.86, tint=(0.55, 0.42, 0.28)),
        "brass": make_pbr_material("CityBrass", MAPS["bronze"], metallic=0.9, roughness=0.28, tint=(1.05, 0.88, 0.45)),
        "plaque": make_pbr_material("CityPlaque", MAPS["plaque"], metallic=0.02, roughness=0.7, tint=(1, 1, 1)),
        "wood": make_pbr_material("CityWood", MAPS["lacquer"], metallic=0.02, roughness=0.62, tint=(0.62, 0.44, 0.28)),
        "bristle": make_material("CityBristle", (0.72, 0.68, 0.58), roughness=1.0),
        "throne": make_material("CityThrone", (0.08, 0.05, 0.03), roughness=0.62),
        "mural": make_pbr_material("CityMural", MAPS.get("mural", MAPS["plaque"]), metallic=0.0, roughness=0.78, tint=(1, 1, 1)),
        "mirror": make_material("CityMirrorFace", (0.78, 0.62, 0.32), metallic=1.0, roughness=0.06),
        "neoprene": make_material("CityNeoprene", (0.10, 0.12, 0.13), roughness=0.74),
        "leather": make_material("CityLeather", (0.12, 0.09, 0.07), roughness=0.62),
        "gold": make_material("CityKintsugi", (0.86, 0.68, 0.22), metallic=1.0, roughness=0.28),
        "plaster": make_material("CityPlaster", (0.62, 0.56, 0.46), roughness=0.86),
        "soffit": make_material("CitySoffit", (0.55, 0.42, 0.30), roughness=0.7),
        "silt": make_material("CitySilt", (0.07, 0.06, 0.045), roughness=0.98),
        "silver": make_material("CitySilverFish", (0.55, 0.64, 0.70), metallic=0.42, roughness=0.28),
        "skyline": make_material("CitySkyline", (0.10, 0.16, 0.18), roughness=0.94),
        "fracture": make_material("CityFracture", (0.42, 0.38, 0.28), roughness=0.72),
        "jelly": make_material("CityJelly", (0.72, 0.86, 0.9), roughness=0.18, alpha=0.42, transmission=0.55),
        "crab": make_material("CityCrab", (0.42, 0.22, 0.14), roughness=0.62),
        "star": make_material("CitySeaStar", (0.55, 0.28, 0.16), roughness=0.7),
        "barnacle": make_material("CityBarnacle", (0.72, 0.7, 0.62), roughness=0.78),
        "shark": make_material("CityShark", (0.18, 0.22, 0.24), roughness=0.55),
    }


def _finish(obj: bpy.types.Object, mat: bpy.types.Material, bevel: float = 0.012) -> bpy.types.Object:
    # Tiny trim bevels explode vertex counts on lattice, dougong, and tile courses.
    if bevel >= 0.008:
        add_bevel(obj, width=bevel, segments=1)
    return finish_object(obj, mat)


def dougong(name: str, loc: Sequence[float], scale: float, mat: bpy.types.Material) -> bpy.types.Object:
    """Layered 斗拱: 栌斗, crossing 栱, 升, and projecting arms that read under the eave."""
    parts = []
    x, y, z = loc
    parts.append(_finish(cube(f"{name}-dou", (0.42 * scale, 0.42 * scale, 0.18 * scale), (x, y, z)), mat, 0.006))
    parts.append(_finish(cube(f"{name}-gong", (1.28 * scale, 0.18 * scale, 0.13 * scale), (x, y, z + 0.16 * scale)), mat, 0.005))
    parts.append(_finish(cube(f"{name}-gong2", (0.18 * scale, 1.08 * scale, 0.13 * scale), (x, y, z + 0.30 * scale)), mat, 0.005))
    parts.append(_finish(cube(f"{name}-gong3", (0.96 * scale, 0.16 * scale, 0.11 * scale), (x, y, z + 0.44 * scale)), mat, 0.004))
    parts.append(_finish(cube(f"{name}-sheng", (0.26 * scale, 0.26 * scale, 0.13 * scale), (x, y, z + 0.56 * scale)), mat, 0.005))
    for i, dx in enumerate((-0.46, 0.46)):
        parts.append(_finish(cube(f"{name}-arm-{i}", (0.15 * scale, 0.15 * scale, 0.15 * scale), (x + dx * scale, y, z + 0.28 * scale)), mat, 0.004))
        parts.append(_finish(cube(f"{name}-rise-{i}", (0.13 * scale, 0.13 * scale, 0.22 * scale), (x + dx * scale * 0.72, y, z + 0.42 * scale)), mat, 0.003))
        parts.append(_finish(cube(f"{name}-cap-{i}", (0.18 * scale, 0.18 * scale, 0.10 * scale), (x + dx * scale, y, z + 0.54 * scale)), mat, 0.003))
    for i, dy in enumerate((-0.38, 0.38)):
        parts.append(_finish(cube(f"{name}-out-{i}", (0.14 * scale, 0.14 * scale, 0.14 * scale), (x, y + dy * scale, z + 0.38 * scale)), mat, 0.003))
        parts.append(_finish(cube(f"{name}-jump-{i}", (0.12 * scale, 0.28 * scale, 0.10 * scale), (x, y + dy * scale * 1.15, z + 0.50 * scale)), mat, 0.003))
    return join_objects(name, parts)


def seat_roof(support_z: float, eave: float, thickness: float) -> float:
    """Place a curved roof so the mid-eave underside sits on the bracket tops."""
    return support_z - eave + thickness * 0.35


def _roof_z(x: float, y: float, hw: float, hd: float, rise: float, eave: float, hip: bool, tile_amp: float = 0.038) -> float:
    """Song concave pitch: steep near the ridge, flattening, then 起翘 at the corners."""
    nx = abs(x) / max(hw, 1e-4)
    ny = abs(y) / max(hd, 1e-4)
    if hip:
        t = max(ny, nx * 0.92)
    else:
        t = ny
    t = min(1.0, t)
    # concave: stays high near the ridge, drops through the middle slope
    z = rise * ((1.0 - t) ** 1.35)
    # 举折: a second, shallower break halfway down the slope
    z += rise * 0.18 * math.sin(min(1.0, t) * math.pi) * (1.0 - t)
    edge = max(nx, ny)
    z += eave * (edge ** 1.42)
    z += eave * 0.48 * ((nx * ny) ** 0.9)
    z += tile_amp * 0.28 * math.sin((x + 8.0) * 11.0) * (0.35 + 0.65 * ny)
    z += tile_amp * 0.12 * math.sin((y + 4.0) * 12.0)
    return z


def curved_roof(
    name: str,
    width: float,
    depth: float,
    rise: float,
    eave: float,
    mat: bpy.types.Material,
    loc: Sequence[float] = (0, 0, 0),
    hip: bool = True,
    thickness: float = 0.28,
    tile_amp: float = 0.022,
    underside: bpy.types.Material | None = None,
    segs: tuple[int, int] = (22, 16),
) -> bpy.types.Object:
    """Solid roof volume: tiled top, boarded underside, closed eave rim."""
    segs_x, segs_y = segs
    mesh = bpy.data.meshes.new(name + "Mesh")
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, ...]] = []
    hw = width * 0.5
    hd = depth * 0.5
    top_n = (segs_x + 1) * (segs_y + 1)
    for layer in (0.0, -thickness):
        for iy in range(segs_y + 1):
            y = -hd + depth * (iy / segs_y)
            for ix in range(segs_x + 1):
                x = -hw + width * (ix / segs_x)
                z = _roof_z(x, y, hw, hd, rise, eave, hip, tile_amp) + layer
                if layer < 0:
                    z -= 0.012 * abs(math.sin((x + 3.0) * 9.0))
                verts.append((x + loc[0], y + loc[1], z + loc[2]))
    for iy in range(segs_y):
        for ix in range(segs_x):
            a = iy * (segs_x + 1) + ix
            b = a + 1
            c = a + (segs_x + 1)
            d = c + 1
            faces.append((a, b, d, c))
            faces.append((top_n + a, top_n + c, top_n + d, top_n + b))
    def rim(i0: int, i1: int) -> None:
        faces.append((i0, i1, top_n + i1, top_n + i0))
    for ix in range(segs_x):
        rim(ix, ix + 1)
        rim(segs_y * (segs_x + 1) + ix + 1, segs_y * (segs_x + 1) + ix)
    for iy in range(segs_y):
        rim((iy + 1) * (segs_x + 1), iy * (segs_x + 1))
        rim(iy * (segs_x + 1) + segs_x, (iy + 1) * (segs_x + 1) + segs_x)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    finished = _finish(obj, mat, 0.0)
    soffit = underside
    if underside is not None and underside.name in {"CityWood", "CityLacquer", "CityStone"}:
        soffit = mats().get("soffit", underside)
    if soffit is not None:
        finished.data.materials.append(soffit)
        for poly in finished.data.polygons:
            if poly.normal.z < -0.25:
                poly.material_index = 1
    return finished


def roof_ornaments(prefix: str, width: float, depth: float, z: float, tile, bronze) -> None:
    _finish(cube(f"{prefix}-zhengji", (width * 0.62, 0.26, 0.34), (0, 0, z)), tile, 0.008)
    _finish(cube(f"{prefix}-ji-cap", (width * 0.58, 0.14, 0.10), (0, 0, z + 0.20)), tile, 0.004)
    for sx in (-1, 1):
        body = uv_sphere(f"{prefix}-chiwen-{sx}", 0.42, (sx * width * 0.30, 0, z + 0.52), 12, 8)
        body.scale = (0.78, 0.52, 2.15)
        apply_transforms(body)
        _finish(body, bronze, 0.0)
        _finish(cone(f"{prefix}-horn-{sx}", 0.11, 0.78, (sx * width * 0.30, -0.08, z + 1.05), rot=(0.55, 0, 0), verts=7), bronze, 0.0)
        _finish(cube(f"{prefix}-chi-tail-{sx}", (0.16, 0.28, 0.1), (sx * width * 0.26, 0.12, z + 0.08)), bronze, 0.004)
        for i, t in enumerate((0.14, 0.20, 0.26, 0.32, 0.38)):
            beast = uv_sphere(f"{prefix}-beast-{sx}-{i}", 0.055, (sx * width * t, 0.02, z - 0.02 - i * 0.07), 8, 6)
            beast.scale = (0.7, 0.55, 1.15)
            apply_transforms(beast)
            _finish(beast, tile, 0.0)
        _finish(cube(f"{prefix}-chui-{sx}", (0.14, 0.14, depth * 0.42), (sx * width * 0.46, 0, z - 0.55), (0.62 * sx, 0, 0)), tile, 0.004)
        _finish(cube(f"{prefix}-qiang-{sx}", (0.1, depth * 0.28, 0.1), (sx * width * 0.42, depth * 0.18, z - 0.72), (0.4, 0.35 * sx, 0)), tile, 0.003)


def eave_course(prefix: str, width: float, depth: float, z: float, tile, wood, step: float = 0.52) -> None:
    """筒瓦 / 板瓦 drip ends and 飞椽 tips so tile rows read from below."""
    count = max(8, int(width / step))
    for i in range(count):
        x = -width * 0.46 + i * (width * 0.92 / max(1, count - 1))
        for sy, y in ((1, depth * 0.48), (-1, -depth * 0.48)):
            barrel = cylinder(f"{prefix}-tong-{sy}-{i}", 0.055, 0.22, (x, y, z), rot=(math.pi / 2, 0, 0), verts=6)
            apply_transforms(barrel)
            _finish(barrel, tile, 0.0)
            _finish(cube(f"{prefix}-ban-{sy}-{i}", (0.16, 0.18, 0.035), (x + 0.09, y, z - 0.04)), tile, 0.0)
            _finish(cube(f"{prefix}-fei-{sy}-{i}", (0.045, 0.28, 0.045), (x, y + sy * 0.08, z - 0.08)), wood, 0.0)
    side = max(6, int(depth / 0.58))
    for i in range(side):
        y = -depth * 0.4 + i * (depth * 0.8 / max(1, side - 1))
        for sx, x in ((1, width * 0.48), (-1, -width * 0.48)):
            barrel = cylinder(f"{prefix}-side-{sx}-{i}", 0.05, 0.18, (x, y, z), rot=(0, math.pi / 2, 0), verts=7)
            apply_transforms(barrel)
            _finish(barrel, tile, 0.0)


def lattice_panel(name: str, w: float, h: float, loc, mat, broken: bool = False, axis: str = "x") -> None:
    x, y, z = loc
    if axis == "x":
        _finish(cube(f"{name}-frame", (w, 0.07, h), (x, y, z)), mat, 0.004)
        _finish(cube(f"{name}-open", (w * 0.82, 0.02, h * 0.78), (x, y + 0.02, z)), mats()["soffit"], 0.0)
        _finish(cube(f"{name}-void", (w * 0.78, 0.012, h * 0.72), (x, y - 0.03, z)), mats()["silt"], 0.0)
        cols, rows = 4, 5
        for i in range(cols):
            px = x - w * 0.34 + i * (w * 0.68 / max(1, cols - 1))
            _finish(cube(f"{name}-v{i}", (0.055, 0.055, h * 0.74), (px, y + 0.05, z)), mat, 0.0)
        for j in range(rows):
            if broken and j == 2:
                continue
            pz = z - h * 0.32 + j * (h * 0.64 / max(1, rows - 1))
            _finish(cube(f"{name}-h{j}", (w * 0.74, 0.045, 0.04), (x, y + 0.04, pz)), mat, 0.0)
    else:
        _finish(cube(f"{name}-frame", (0.07, w, h), (x, y, z)), mat, 0.004)
        cols, rows = 4, 5
        for i in range(cols):
            py = y - w * 0.34 + i * (w * 0.68 / max(1, cols - 1))
            _finish(cube(f"{name}-v{i}", (0.03, 0.028, h * 0.74), (x + 0.03, py, z)), mat, 0.0)
        for j in range(rows):
            if broken and j == 2:
                continue
            pz = z - h * 0.32 + j * (h * 0.64 / max(1, rows - 1))
            _finish(cube(f"{name}-h{j}", (0.03, w * 0.74, 0.028), (x + 0.03, y, pz)), mat, 0.0)


def fallen_lattice(name: str, loc, mat, yaw: float = 0.4) -> None:
    x, y, z = loc
    _finish(cube(f"{name}-fallen", (1.15, 0.06, 1.7), (x, y, z), (1.25, 0.1, yaw)), mat, 0.003)
    _finish(cube(f"{name}-shard", (0.42, 0.05, 0.7), (x + 0.55, y + 0.2, z - 0.02), (1.4, 0.2, yaw + 0.5)), mat, 0.0)


def framed_wall(name: str, length: float, height: float, loc, axis: str, stone, lacquer, wood, openings: int = 3, doorway: float = 0.0) -> None:
    """Stone plinth + timber frame + lattice bays, so a wall never reads as a blank slab."""
    x, y, z = loc
    if axis == "x":
        if doorway > 0.2:
            side = (length - doorway) * 0.5
            _finish(cube(f"{name}-body-l", (side, 0.16, height - 0.08), (x - (doorway + side) * 0.5, y - 0.04, z)), lacquer, 0.008)
            _finish(cube(f"{name}-body-r", (side, 0.16, height - 0.08), (x + (doorway + side) * 0.5, y - 0.04, z)), lacquer, 0.008)
            _finish(cube(f"{name}-lintel", (doorway + 0.2, 0.18, 0.42), (x, y - 0.04, z + height * 0.5 - 0.28)), lacquer, 0.006)
        else:
            _finish(cube(f"{name}-body", (length, 0.16, height - 0.08), (x, y - 0.04, z)), lacquer, 0.008)
        _finish(cube(f"{name}-plinth", (length, 0.28, 0.85), (x, y, z - height * 0.5 + 0.42)), stone, 0.01)
        _finish(cube(f"{name}-head", (length, 0.22, 0.28), (x, y, z + height * 0.5 - 0.2)), lacquer, 0.006)
        span = length / openings
        for i in range(openings + 1):
            px = x - length * 0.5 + i * span
            _finish(cube(f"{name}-post-{i}", (0.16, 0.2, height - 0.7), (px, y, z + 0.1)), wood, 0.004)
        for i in range(openings):
            px = x - length * 0.5 + span * (i + 0.5)
            lattice_panel(f"{name}-bay-{i}", span * 0.72, height * 0.48, (px, y + 0.04, z + 0.15), wood, broken=(i % 2 == 1))
            _finish(cube(f"{name}-sill-{i}", (span * 0.78, 0.16, 0.7), (px, y, z - height * 0.18)), lacquer, 0.004)
    else:
        _finish(cube(f"{name}-body", (0.16, length, height - 0.08), (x - 0.04, y, z)), lacquer, 0.008)
        _finish(cube(f"{name}-plinth", (0.28, length, 0.85), (x, y, z - height * 0.5 + 0.42)), stone, 0.01)
        _finish(cube(f"{name}-head", (0.22, length, 0.28), (x, y, z + height * 0.5 - 0.2)), lacquer, 0.006)
        span = length / openings
        for i in range(openings + 1):
            py = y - length * 0.5 + i * span
            _finish(cube(f"{name}-post-{i}", (0.2, 0.16, height - 0.7), (x, py, z + 0.1)), wood, 0.004)
        for i in range(openings):
            py = y - length * 0.5 + span * (i + 0.5)
            # lattice_panel is authored on X; rotate by placing a thin framed bay
            _finish(cube(f"{name}-bay-{i}", (0.06, span * 0.7, height * 0.46), (x + 0.04, py, z + 0.12)), wood, 0.003)
            for k in range(3):
                _finish(cube(f"{name}-lv-{i}-{k}", (0.04, 0.038, height * 0.42), (x + 0.08, py - span * 0.22 + k * span * 0.22, z + 0.12)), wood, 0.0)


def rafters(prefix: str, width: float, depth: float, z: float, mat) -> None:
    """檐椽 / 飞椽 sit below the roof underside so they read from below."""
    count = 15
    for i in range(count):
        x = -width * 0.44 + i * (width * 0.88 / (count - 1))
        _finish(cube(f"{prefix}-chuan-{i}", (0.065, depth * 0.96, 0.08), (x, 0, z)), mat, 0.0)
        _finish(cube(f"{prefix}-yan-{i}", (0.05, 0.38, 0.05), (x, depth * 0.52, z - 0.04), (0.22, 0, 0)), mat, 0.0)
        _finish(cube(f"{prefix}-yanb-{i}", (0.05, 0.38, 0.05), (x, -depth * 0.52, z - 0.04), (-0.22, 0, 0)), mat, 0.0)
    for j, y in enumerate((-depth * 0.32, 0.0, depth * 0.32)):
        _finish(cube(f"{prefix}-lin-{j}", (width * 0.92, 0.12, 0.12), (0, y, z + 0.08)), mat, 0.0)
    boards = 8
    for i in range(boards):
        y = -depth * 0.4 + i * (depth * 0.8 / max(boards - 1, 1))
        _finish(cube(f"{prefix}-wang-{i}", (width * 0.9, 0.16, 0.025), (0, y, z + 0.055)), mat, 0.0)


def build_hall(kind: str = "xieshan") -> None:
    m = mats()
    stone, lacquer, tile, wood, bronze = m["stone"], m["lacquer"], m["tile"], m["wood"], m["bronze"]
    w, d, h = (10.4, 7.2, 3.6) if kind == "xieshan" else (12.2, 8.0, 4.0)
    podium = cube("podium", (w + 2.4, d + 2.6, 0.72), (0, 0, 0.36))
    _finish(podium, stone, 0.02)
    stone_edging("hall", w + 2.4, d + 2.6, 0.74, stone)
    for i, z in enumerate((0.16, 0.36, 0.56)):
        step = cube(f"step-{i}", (2.8, 0.46, 0.16), (0, d * 0.5 + 1.35 - i * 0.3, z))
        _finish(step, stone, 0.008)
    for sx in (-1, 1):
        rail = cube(f"baluster-{sx}", (w + 2.0, 0.10, 0.12), (0, sx * (d * 0.5 + 1.05), 1.18))
        _finish(rail, stone, 0.006)
        for i in range(8):
            post = cube(f"balpost-{sx}-{i}", (0.10, 0.10, 0.58), (-w * 0.44 + i * (w * 0.88 / 7), sx * (d * 0.5 + 1.05), 0.92))
            _finish(post, stone, 0.004)
    wall_z = 0.72 + h * 0.5
    framed_wall("back", w * 0.92, h, (0, -d * 0.46, wall_z), "x", stone, lacquer, wood, 4)
    framed_wall("side-l", d * 0.86, h, (-w * 0.46, 0, wall_z), "y", stone, lacquer, wood, 3)
    framed_wall("side-r", d * 0.86, h, (w * 0.46, 0, wall_z), "y", stone, lacquer, wood, 3)
    framed_wall("front", w * 0.92, h, (0, d * 0.46, wall_z), "x", stone, lacquer, wood, 4)
    xs = [-w * 0.40, -w * 0.20, 0.0, w * 0.20, w * 0.40]
    for i, x in enumerate(xs):
        for sy, y in enumerate((-d * 0.50, d * 0.52)):
            col = cylinder(f"col-{i}-{sy}", 0.20, h + 0.18, (x, y, 0.72 + h * 0.5), verts=16)
            _finish(col, lacquer, 0.008)
            base = cylinder(f"colbase-{i}-{sy}", 0.30, 0.20, (x, y, 0.84), verts=12)
            _finish(base, stone, 0.006)
            _finish(cylinder(f"colcap-{i}-{sy}", 0.24, 0.1, (x, y, 0.72 + h + 0.02), verts=12), wood, 0.0)
    beam = cube("efang", (w * 0.94, 0.2, 0.26), (0, d * 0.40, 0.72 + h - 0.02))
    _finish(beam, lacquer, 0.008)
    beam_b = cube("efang-b", (w * 0.94, 0.2, 0.26), (0, -d * 0.38, 0.72 + h - 0.02))
    _finish(beam_b, lacquer, 0.008)
    pupai_fang("hall-f", w * 0.96, d * 0.40, 0.72 + h + 0.08, wood, lacquer)
    pupai_fang("hall-b", w * 0.96, -d * 0.38, 0.72 + h + 0.08, wood, lacquer)
    _finish(cube("xiao-efang", (w * 0.9, 0.14, 0.14), (0, d * 0.40, 0.72 + h - 0.38)), wood, 0.004)
    for i, x in enumerate(xs[:-1]):
        mx = (xs[i] + xs[i + 1]) * 0.5
        que = cube(f"queti-{i}", (0.55, 0.08, 0.2), (mx, d * 0.42, 0.72 + h - 0.32))
        _finish(que, wood, 0.004)
        _finish(cube(f"queti-b-{i}", (0.55, 0.08, 0.2), (mx, -d * 0.40, 0.72 + h - 0.32)), wood, 0.004)
    lattice_panel("door-l", 1.15, 2.15, (-0.7, d * 0.50, 2.05), wood, broken=False)
    lattice_panel("door-r", 1.15, 2.15, (0.7, d * 0.50, 2.05), wood, broken=True)
    lattice_panel("win-l", 1.25, 1.15, (-2.65, d * 0.50, 2.55), wood, broken=True)
    lattice_panel("win-r", 1.25, 1.15, (2.65, d * 0.50, 2.55), wood, broken=False)
    fallen_lattice("fall-a", (-1.8, d * 0.18, 0.82), wood, 0.5)
    fallen_lattice("fall-b", (2.4, -0.4, 0.8), wood, -0.7)
    efang_top = 0.72 + h + 0.12
    for i, x in enumerate(xs):
        dougong(f"dg-f-{i}", (x, d * 0.52, efang_top), 0.92, wood)
        dougong(f"dg-b-{i}", (x, -d * 0.50, efang_top), 0.92, wood)
    for sx in (-1, 1):
        dougong(f"dg-c-{sx}", (sx * w * 0.46, d * 0.42, efang_top), 0.88, wood)
    dougong_top = efang_top + 0.56
    roof_eave = 0.92
    roof_thick = 0.24
    roof_z = seat_roof(dougong_top, roof_eave, roof_thick)
    _finish(cube("bearing-f", (w * 0.96, 0.28, 0.22), (0, d * 0.48, dougong_top + 0.02)), wood, 0.004)
    _finish(cube("bearing-b", (w * 0.96, 0.28, 0.22), (0, -d * 0.46, dougong_top + 0.02)), wood, 0.004)
    _finish(cube("liaoyan-f", (w * 0.98, 0.22, 0.18), (0, d * 0.52, dougong_top - 0.02)), wood, 0.004)
    _finish(cube("liaoyan-b", (w * 0.98, 0.22, 0.18), (0, -d * 0.50, dougong_top - 0.02)), wood, 0.004)
    rafters("hall", w + 1.6, d + 1.4, roof_z - 0.44, wood)
    for i, x in enumerate(xs):
        _finish(cube(f"brace-f-{i}", (0.1, 0.1, 0.42), (x, d * 0.52, dougong_top + 0.08)), wood, 0.0)
        _finish(cube(f"brace-b-{i}", (0.1, 0.1, 0.42), (x, -d * 0.50, dougong_top + 0.08)), wood, 0.0)
    _finish(cube("fascia-f", (w + 2.4, 0.16, 0.22), (0, d * 0.62, roof_z + 0.16)), wood, 0.004)
    curved_roof("roof", w + 3.4, d + 3.0, 2.72, 0.92, tile, (0, 0, roof_z), hip=(kind != "xieshan"), thickness=roof_thick, underside=wood)
    eave_course("hall", w + 2.4, d + 2.2, roof_z + roof_eave - 0.04, tile, wood)
    if kind == "xieshan":
        for sx in (-1, 1):
            gable = cube(f"gable-{sx}", (0.16, d * 0.42, 1.45), (sx * w * 0.46, 0, roof_z + 0.85))
            _finish(gable, lacquer, 0.006)
            _finish(cube(f"gable-base-{sx}", (0.2, d * 0.5, 0.7), (sx * w * 0.46, 0, roof_z + 0.28)), stone, 0.006)
            curved_roof(f"xie-{sx}", 2.2, d * 0.74, 0.42, 0.18, tile, (sx * (w * 0.42), 0, roof_z + 0.08), hip=True, thickness=0.2, underside=wood)
            dougong(f"dg-xie-{sx}", (sx * w * 0.42, 0, roof_z + 0.02), 0.9, wood)
    roof_ornaments("hall", w, d, roof_z + 2.62, tile, bronze)
    for i, (x, y) in enumerate(((-1.6, 1.1), (2.2, -0.7), (0.3, 1.8), (-2.4, -1.4))):
        hole = cube(f"missing-{i}", (0.86, 0.62, 0.08), (x, y, roof_z + 0.92))
        _finish(hole, m["soffit"], 0.0)
    underwater_wear(
        "hall",
        ((-w * 0.42, d * 0.52, 0.78, 0.16), (w * 0.38, -d * 0.5, 0.78, 0.14), (0.2, d * 0.55, 0.76, 0.12)),
        stone,
        m["silt"],
        m["barnacle"],
    )
    if kind == "xieshan":
        # partly collapsed south-east corner: dropped eave, snapped column, spilled tiles
        _finish(cube("collapse-eave", (3.2, 2.4, 0.22), (w * 0.42, d * 0.58, roof_z - 0.15), (0.72, 0.38, 0.78)), tile, 0.004)
        _finish(cylinder("collapse-col", 0.18, 2.4, (w * 0.38, d * 0.62, 1.15), rot=(1.35, 0.35, 0.55), verts=10), lacquer, 0.0)
        _finish(cube("collapse-gap", (2.2, 1.6, 0.72), (w * 0.40, d * 0.54, roof_z + 0.18)), m["soffit"], 0.0)
        for i, (x, y) in enumerate(((w * 0.48, d * 0.62), (w * 0.36, d * 0.70), (w * 0.52, d * 0.44))):
            _finish(cube(f"spill-tile-{i}", (0.28, 0.18, 0.04), (x, y, 0.78), (0.4, 0.2, i * 0.5)), tile, 0.0)
        _finish(cube("collapse-dougong", (0.4, 0.3, 0.18), (w * 0.44, d * 0.50, 0.86), (0.6, 0.3, 0.2)), wood, 0.0)


def build_paifang() -> None:
    m = mats()
    stone, tile, bronze, plaque = m["stone"], m["tile"], m["bronze"], m["plaque"]
    xs = (-4.4, -1.5, 1.5, 4.4)
    for i, x in enumerate(xs):
        for sy in (-1, 1):
            clamp = cube(f"clamp-{i}-{sy}", (0.72, 0.42, 1.35), (x, sy * 0.48, 0.68))
            _finish(clamp, stone, 0.018)
            _finish(cube(f"clamp-cap-{i}-{sy}", (0.78, 0.48, 0.12), (x, sy * 0.48, 1.38)), stone, 0.008)
        pillar = cube(f"pillar-{i}", (0.48, 0.48, 5.4), (x, 0, 2.85))
        _finish(pillar, stone, 0.014)
        _finish(cube(f"cap-{i}", (0.66, 0.66, 0.2), (x, 0, 5.6)), stone, 0.008)
        _finish(cube(f"ludou-{i}", (0.38, 0.38, 0.16), (x, 0, 5.78)), stone, 0.006)
    fang = cube("efang", (9.6, 0.32, 0.36), (0, 0, 4.7))
    _finish(fang, stone, 0.01)
    _finish(cube("ziban-frame", (2.9, 0.16, 1.15), (0, 0.2, 4.7)), stone, 0.008)
    board = cube("ziban", (2.55, 0.08, 0.95), (0, 0.3, 4.7))
    _finish(board, plaque, 0.004)
    fang2 = cube("efang2", (9.8, 0.34, 0.3), (0, 0, 5.55))
    _finish(fang2, stone, 0.01)
    _finish(cube("huaban", (2.2, 0.1, 0.42), (0, 0.16, 5.2)), stone, 0.006)
    for i, x in enumerate((-2.95, 0.0, 2.95)):
        dougong(f"dg-{i}", (x, 0, 5.85), 0.78, stone)
        dougong(f"dg-b-{i}", (x, -0.15, 5.85), 0.62, stone)
    rafters("pf-c", 4.2, 2.2, 5.52, stone)
    rafters("pf-l", 2.8, 1.8, 5.28, stone)
    rafters("pf-r", 2.8, 1.8, 5.28, stone)
    _finish(cube("pf-fascia-c", (4.7, 2.7, 0.16), (0, 0, 6.08)), stone, 0.004)
    curved_roof("roof-c", 4.6, 2.6, 0.95, 0.42, tile, (0, 0, 5.92), hip=True, thickness=0.34, underside=stone)
    curved_roof("roof-l", 3.2, 2.1, 0.7, 0.34, tile, (-3.15, 0, 5.62), hip=True, thickness=0.28, underside=stone)
    curved_roof("roof-r", 3.2, 2.1, 0.7, 0.34, tile, (3.15, 0, 5.62), hip=True, thickness=0.28, underside=stone)
    eave_course("pf-c", 4.4, 2.4, 6.05, tile, stone)
    eave_course("pf-l", 3.0, 1.9, 5.74, tile, stone)
    eave_course("pf-r", 3.0, 1.9, 5.74, tile, stone)
    roof_ornaments("pf", 4.0, 2.4, 6.86, tile, bronze)
    for i, (x, z) in enumerate(((-4.4, 1.6), (4.4, 2.0), (-1.5, 1.1), (1.5, 2.4))):
        nub = uv_sphere(f"coral-{i}", 0.2, (x + 0.22, 0.3, z), 8, 6)
        _finish(nub, m["jade"], 0.0)
        _finish(uv_sphere(f"silt-{i}", 0.16, (x - 0.18, -0.26, z * 0.4), 7, 5), stone, 0.0)


def build_palace_hall() -> None:
    """Enterable 庑殿: hollow walls, column grid, throne, lanterns, mural planes."""
    m = mats()
    stone, lacquer, tile, wood, bronze = m["stone"], m["lacquer"], m["tile"], m["wood"], m["bronze"]
    w, d, h = 14.0, 10.0, 4.4
    podium = cube("podium", (w + 2.4, d + 2.6, 0.65), (0, 0, 0.32))
    _finish(podium, stone, 0.02)
    stone_edging("palace", w + 2.4, d + 2.6, 0.68, stone)
    for i, z in enumerate((0.16, 0.34, 0.52)):
        _finish(cube(f"step-{i}", (3.0, 0.4, 0.16), (0, d * 0.5 + 1.3 - i * 0.3, z)), stone, 0.006)
    wall_z = 0.65 + h * 0.5
    framed_wall("p-back", w * 0.92, h, (0, -d * 0.46, wall_z), "x", stone, lacquer, wood, 5)
    framed_wall("p-side-l", d * 0.9, h, (-w * 0.46, 0, wall_z), "y", stone, lacquer, wood, 4)
    framed_wall("p-side-r", d * 0.9, h, (w * 0.46, 0, wall_z), "y", stone, lacquer, wood, 4)
    # open front colonnade, lattice only in the side bays
    framed_wall("p-front", w * 0.92, h, (0, d * 0.46, wall_z), "x", stone, lacquer, wood, 5, doorway=2.6)
    for i, x in enumerate((-5.4, -2.7, 0.0, 2.7, 5.4)):
        for sy, y in ((1, d * 0.52), (-1, -d * 0.52)):
            _finish(cylinder(f"pcol-{i}-{sy}", 0.24, h + 0.12, (x, y, 0.65 + h * 0.5), verts=14), lacquer, 0.006)
            _finish(cylinder(f"pbase-{i}-{sy}", 0.34, 0.18, (x, y, 0.78), verts=12), stone, 0.004)
    lattice_panel("pdoor-l", 1.2, 2.35, (-0.78, d * 0.50, 2.05), wood, False)
    lattice_panel("pdoor-r", 1.2, 2.35, (0.78, d * 0.50, 2.05), wood, True)
    lattice_panel("pwin-l", 1.4, 1.2, (-3.3, d * 0.50, 2.5), wood, True)
    lattice_panel("pwin-r", 1.4, 1.2, (3.3, d * 0.50, 2.5), wood, False)
    fallen_lattice("pfall", (2.6, 1.4, 0.78), wood, 0.35)
    # floor tiles
    for ix in range(-4, 5):
        for iy in range(-3, 4):
            tile_m = cube(f"floor-{ix}-{iy}", (1.15, 1.15, 0.06), (ix * 1.2, iy * 1.2, 0.70))
            _finish(tile_m, stone, 0.003)
    # column grid
    for ix, x in enumerate((-4.2, -1.4, 1.4, 4.2)):
        for iy, y in enumerate((-2.8, 0.0, 2.8)):
            col = cylinder(f"icol-{ix}-{iy}", 0.22, h - 0.2, (x, y, 0.7 + h * 0.48), verts=14)
            _finish(col, lacquer, 0.008)
            _finish(cylinder(f"ibase-{ix}-{iy}", 0.30, 0.14, (x, y, 0.78), verts=12), stone, 0.004)
            dougong(f"idg-{ix}-{iy}", (x, y, 0.65 + h - 0.15), 0.8, wood)
    plaster = m["plaster"]
    # 槛墙 stone wainscot, timber posts, plastered upper walls
    for name, loc, axis, length in (
        ("kan-back", (0, -d * 0.42, 1.15), "x", w * 0.86),
        ("kan-l", (-w * 0.42, 0, 1.15), "y", d * 0.82),
        ("kan-r", (w * 0.42, 0, 1.15), "y", d * 0.82),
    ):
        if axis == "x":
            _finish(cube(f"{name}-stone", (length, 0.22, 0.95), loc), stone, 0.008)
            _finish(cube(f"{name}-plaster", (length, 0.12, 2.15), (loc[0], loc[1] + 0.02, 2.7)), plaster, 0.004)
            _finish(cube(f"{name}-efang", (length, 0.18, 0.16), (loc[0], loc[1], 3.85)), wood, 0.004)
        else:
            _finish(cube(f"{name}-stone", (0.22, length, 0.95), loc), stone, 0.008)
            _finish(cube(f"{name}-plaster", (0.12, length, 2.15), (loc[0], loc[1], 2.7)), plaster, 0.004)
            _finish(cube(f"{name}-efang", (0.18, length, 0.16), (loc[0], loc[1], 3.85)), wood, 0.004)
    # 须弥座 altar
    _finish(cube("xumi-base", (3.1, 1.7, 0.16), (0, -3.2, 0.82)), stone, 0.006)
    _finish(cube("xumi-lower", (2.85, 1.5, 0.14), (0, -3.2, 0.96)), stone, 0.005)
    _finish(cube("xumi-waist", (2.45, 1.22, 0.28), (0, -3.2, 1.16)), stone, 0.005)
    for i, x in enumerate((-0.9, -0.3, 0.3, 0.9)):
        _finish(cube(f"xumi-carve-{i}", (0.28, 1.26, 0.16), (x, -3.2, 1.16)), stone, 0.003)
    _finish(cube("xumi-upper", (2.9, 1.52, 0.12), (0, -3.2, 1.36)), stone, 0.005)
    _finish(cube("xumi-top", (3.15, 1.72, 0.1), (0, -3.2, 1.46)), stone, 0.005)
    dark = m["throne"]
    wood = m["wood"]
    # Carved 须弥座: wide stone foot, waisted middle, projecting cap. Reads as a seat, not a slab.
    _finish(cube("throne-xumi-foot", (3.35, 2.05, 0.16), (0, -3.05, 1.54)), stone, 0.006)
    _finish(cube("throne-xumi-base", (3.05, 1.78, 0.14), (0, -3.05, 1.68)), stone, 0.005)
    _finish(cube("throne-xumi-waist", (2.42, 1.28, 0.36), (0, -3.05, 1.92)), stone, 0.005)
    for i, x in enumerate((-0.84, -0.28, 0.28, 0.84)):
        _finish(cube(f"throne-xumi-carve-{i}", (0.26, 1.34, 0.18), (x, -3.05, 1.92)), stone, 0.003)
        _finish(cube(f"throne-xumi-panel-{i}", (0.18, 0.04, 0.22), (x, -2.36, 1.92)), wood, 0.002)
    _finish(cube("throne-xumi-neck", (2.78, 1.52, 0.10), (0, -3.05, 2.14)), stone, 0.004)
    _finish(cube("throne-xumi-top", (3.22, 1.88, 0.12), (0, -3.05, 2.24)), stone, 0.005)
    _finish(cube("throne-seat", (2.15, 1.18, 0.10), (0, -2.92, 2.36)), dark, 0.005)
    _finish(cube("throne-cushion", (1.28, 0.62, 0.05), (0, -2.82, 2.44)), m["rope"], 0.003)
    _finish(cube("throne-back", (1.72, 0.16, 1.95), (0, -3.52, 3.42)), dark, 0.005)
    _finish(cube("throne-back-carve", (1.18, 0.05, 1.38), (0, -3.42, 3.44)), wood, 0.003)
    _finish(cube("throne-crest", (2.42, 0.24, 0.26), (0, -3.56, 4.48)), wood, 0.004)
    _finish(cube("throne-cloud-l", (0.52, 0.14, 0.36), (-0.86, -3.46, 4.02)), wood, 0.003)
    _finish(cube("throne-cloud-r", (0.52, 0.14, 0.36), (0.86, -3.46, 4.02)), wood, 0.003)
    _finish(cube("throne-wing-l", (0.18, 0.16, 1.55), (-1.22, -3.46, 3.22)), wood, 0.003)
    _finish(cube("throne-wing-r", (0.18, 0.16, 1.55), (1.22, -3.46, 3.22)), wood, 0.003)
    for sx, name in ((-1, "l"), (1, "r")):
        _finish(cube(f"throne-arm-{name}", (0.28, 1.72, 0.18), (sx * 1.28, -2.68, 3.02)), wood, 0.003)
        _finish(cube(f"throne-post-{name}", (0.18, 0.18, 0.86), (sx * 1.28, -1.92, 2.64)), wood, 0.003)
        _finish(cube(f"throne-scroll-{name}", (0.32, 0.32, 0.18), (sx * 1.24, -1.92, 2.98)), wood, 0.003)
        _finish(cube(f"throne-rail-{name}", (0.12, 0.12, 0.58), (sx * 1.18, -3.32, 3.08)), wood, 0.003)
    _finish(cube("screen", (3.55, 0.14, 3.35), (0, -4.22, 3.15)), wood, 0.006)
    _finish(cube("screen-frame", (3.92, 0.10, 3.58), (0, -4.32, 3.15)), wood, 0.004)
    _finish(cube("screen-panel", (2.85, 0.04, 2.48), (0, -4.10, 3.15)), m["plaster"], 0.0)
    _finish(cube("screen-carve", (1.95, 0.03, 1.62), (0, -4.04, 3.15)), m["brass"], 0.0)
    _finish(cube("screen-foot", (3.72, 0.46, 0.24), (0, -4.22, 1.42)), stone, 0.004)
    _finish(cube("screen-rail", (3.68, 0.10, 0.14), (0, -4.14, 4.82)), wood, 0.003)
    # faded tide-rite murals on the plaster
    _finish(cube("mural-l", (0.04, 2.4, 1.7), (-w * 0.40, -0.2, 2.65)), m["mural"], 0.0)
    _finish(cube("mural-r", (0.04, 2.4, 1.7), (w * 0.40, -0.2, 2.65)), m["mural"], 0.0)
    _finish(cube("mural-back", (3.4, 0.04, 1.55), (0, -d * 0.38, 2.95)), m["mural"], 0.0)
    _finish(cube("mural-back-l", (2.2, 0.04, 1.35), (-3.4, -d * 0.38, 2.7)), m["mural"], 0.0)
    _finish(cube("mural-back-r", (2.2, 0.04, 1.35), (3.4, -d * 0.38, 2.7)), m["mural"], 0.0)
    # 天花 coffers
    for ix in range(-2, 3):
        for iy in range(-1, 2):
            _finish(cube(f"coffer-{ix}-{iy}", (1.45, 1.45, 0.06), (ix * 1.7, iy * 1.7, 4.55)), wood, 0.002)
            _finish(cube(f"coffer-in-{ix}-{iy}", (1.15, 1.15, 0.04), (ix * 1.7, iy * 1.7, 4.62)), plaster, 0.0)
    for i, x in enumerate((-4.05, -1.35, 1.35, 4.05)):
        _finish(cube(f"tianhua-beam-x-{i}", (0.12, d * 0.82, 0.12), (x, 0, 4.48)), wood, 0.003)
    for i, y in enumerate((-2.7, 0.0, 2.7)):
        _finish(cube(f"tianhua-beam-y-{i}", (w * 0.82, 0.12, 0.12), (0, y, 4.48)), wood, 0.003)
    # fallen beams and silt
    _finish(cylinder("fallen-beam-a", 0.11, 3.4, (-2.4, 1.6, 0.92), rot=(1.2, 0.2, 0.4), verts=10), wood, 0.0)
    _finish(cylinder("fallen-beam-b", 0.09, 2.6, (2.8, -0.6, 0.88), rot=(1.35, -0.15, -0.7), verts=10), wood, 0.0)
    for i, (x, y, s) in enumerate(((-3.2, 2.2, 0.42), (3.4, 1.4, 0.34), (1.6, -2.4, 0.38), (-1.2, -1.8, 0.30), (2.4, 2.6, 0.26))):
        pile = uv_sphere(f"silt-{i}", s, (x, y, 0.73), 9, 6)
        pile.scale = (1.55 + (i % 3) * 0.32, 0.95 + (i % 2) * 0.22, 0.028)
        pile.rotation_euler = (0.02 * i, 0.05 * (i - 2), 0.55 * i)
        apply_transforms(pile)
        _finish(pile, m["silt"], 0.0)
        lump = uv_sphere(f"silt-lump-{i}", s * 0.38, (x + 0.22, y - 0.16, 0.735), 7, 5)
        lump.scale = (1.55, 0.85, 0.12)
        apply_transforms(lump)
        _finish(lump, m["silt"], 0.0)
    # hanging lanterns
    for i, (x, y) in enumerate(((-2.2, -1.2), (2.2, -1.2), (0.0, 1.4), (-3.4, 1.6), (3.4, 1.6))):
        body = cylinder(f"plantern-{i}", 0.16, 0.28, (x, y, 3.5), verts=10)
        _finish(body, m["lantern"], 0.0)
        _finish(cylinder(f"pcord-{i}", 0.015, 0.7, (x, y, 4.0), verts=6), m["rope"], 0.0)
    pupai_fang("palace-f", w * 0.96, d * 0.46, 0.65 + h + 0.06, wood, lacquer)
    pupai_fang("palace-b", w * 0.96, -d * 0.44, 0.65 + h + 0.06, wood, lacquer)
    efang_top = 0.65 + h + 0.08
    for ix, x in enumerate((-5.4, -2.7, 0.0, 2.7, 5.4)):
        dougong(f"pdg-f-{ix}", (x, d * 0.50, efang_top), 0.94, wood)
        dougong(f"pdg-b-{ix}", (x, -d * 0.48, efang_top), 0.94, wood)
    dougong_top = efang_top + 0.58
    roof_eave = 0.96
    roof_thick = 0.26
    roof_z = seat_roof(dougong_top, roof_eave, roof_thick)
    _finish(cube("p-liaoyan", (w * 0.98, 0.22, 0.18), (0, d * 0.50, dougong_top - 0.02)), wood, 0.004)
    rafters("palace", w + 1.8, d + 1.6, roof_z - 0.46, wood)
    curved_roof("proof", w + 3.6, d + 3.2, 2.95, 0.96, tile, (0, 0, roof_z), hip=True, thickness=roof_thick, underside=wood)
    eave_course("palace", w + 2.6, d + 2.4, roof_z + roof_eave - 0.04, tile, wood)
    roof_ornaments("palace", w, d, roof_z + 2.82, tile, bronze)
    for i, (x, y) in enumerate(((-1.6, 0.8), (1.8, -1.1), (0.2, 2.2), (-2.8, -1.6))):
        _finish(cube(f"hole-{i}", (0.95, 0.75, 0.08), (x, y, roof_z + 0.88)), m["soffit"], 0.0)
    # partly collapsed south-east corner
    _finish(cube("p-collapse", (2.6, 1.8, 0.18), (w * 0.42, d * 0.48, roof_z + 0.12), (0.5, 0.22, 0.48)), tile, 0.004)
    _finish(cylinder("p-fallen-col", 0.2, 2.4, (w * 0.40, d * 0.42, 1.15), rot=(1.2, 0.2, 0.4), verts=10), lacquer, 0.0)
    underwater_wear(
        "palace",
        ((-w * 0.44, d * 0.52, 0.70, 0.18), (w * 0.40, d * 0.50, 0.70, 0.15), (0.0, -d * 0.52, 0.70, 0.14)),
        stone,
        m["silt"],
        m["barnacle"],
    )


def build_city_wall() -> None:
    m = mats()
    stone = m["stone"]
    _finish(cube("wall", (14.0, 1.6, 4.2), (0, 0, 2.1)), stone, 0.03)
    for i in range(9):
        _finish(cube(f"merlon-{i}", (0.7, 1.7, 0.7), (-6.2 + i * 1.55, 0, 4.55)), stone, 0.015)
    _finish(cube("walk", (14.0, 1.9, 0.18), (0, 0, 4.28)), stone, 0.01)


def build_bridge() -> None:
    m = mats()
    stone = m["stone"]
    _finish(cube("deck", (8.4, 2.4, 0.28), (0, 0, 1.55)), stone, 0.015)
    for i in range(11):
        t = i / 10
        ang = math.pi * t
        x = math.cos(ang) * 3.3
        z = 0.35 + math.sin(ang) * 1.35
        _finish(cube(f"voussoir-{i}", (0.55, 2.3, 0.38), (x, 0, z), (0, ang - math.pi / 2, 0)), stone, 0.01)
    for sx in (-1, 1):
        _finish(cube(f"rail-{sx}", (8.2, 0.12, 0.55), (0, sx * 1.15, 1.95)), stone, 0.01)
        for i in range(5):
            _finish(cube(f"post-{sx}-{i}", (0.14, 0.14, 0.7), (-3.2 + i * 1.6, sx * 1.15, 2.05)), stone, 0.008)


def build_pagoda() -> None:
    """藏经阁：五层宋式楼阁，平坐、格扇、斗拱与起翘檐角。"""
    m = mats()
    stone, lacquer, tile, wood = m["stone"], m["lacquer"], m["tile"], m["wood"]
    _finish(cube("podium", (7.0, 7.0, 0.68), (0, 0, 0.34)), stone, 0.02)
    stone_edging("pg", 7.0, 7.0, 0.70, stone)
    for i, zstep in enumerate((0.16, 0.36, 0.54)):
        _finish(cube(f"pg-step-{i}", (2.4, 0.40, 0.16), (0, 3.65 - i * 0.26, zstep)), stone, 0.006)
    z = 0.68
    for level in range(5):
        half = 2.42 - level * 0.26
        height = 2.15 - level * 0.07
        _finish(cube(f"body-{level}", (half * 1.62, half * 1.62, height), (0, 0, z + height * 0.5)), lacquer, 0.012)
        _finish(cube(f"pingzuo-{level}", (half * 2.28, half * 2.28, 0.12), (0, 0, z + 0.06)), wood, 0.004)
        pupai_fang(f"pg-f-{level}", half * 1.9, half * 0.92, z + height - 0.08, wood, lacquer)
        pupai_fang(f"pg-b-{level}", half * 1.9, -half * 0.92, z + height - 0.08, wood, lacquer)
        for sx in (-1, 1):
            for sy in (-1, 1):
                _finish(cylinder(f"pcol-{level}-{sx}-{sy}", 0.11, height - 0.16, (sx * half * 0.84, sy * half * 0.84, z + height * 0.5), verts=10), lacquer, 0.004)
                _finish(cylinder(f"pbase-{level}-{sx}-{sy}", 0.16, 0.12, (sx * half * 0.84, sy * half * 0.84, z + 0.14), verts=8), stone, 0.0)
                dougong(f"dg-{level}-{sx}-{sy}", (sx * half * 0.84, sy * half * 0.84, z + height - 0.02), 0.58, wood)
            lattice_panel(f"pwin-{level}-x-{sx}", half * 0.92, height * 0.52, (sx * half * 0.84, 0, z + height * 0.52), wood, broken=(level == 2 and sx > 0), axis="y")
            lattice_panel(f"pwin-{level}-y-{sx}", half * 0.92, height * 0.52, (0, sx * half * 0.84, z + height * 0.52), wood, broken=(level == 1 and sx < 0))
            dougong(f"dg-mid-{level}-{sx}", (sx * half * 0.84, 0, z + height - 0.02), 0.54, wood)
            dougong(f"dg-side-{level}-{sx}", (0, sx * half * 0.84, z + height - 0.02), 0.54, wood)
        roof_eave = 0.52
        roof_thick = 0.16
        roof_z = seat_roof(z + height + 0.34, roof_eave, roof_thick)
        curved_roof(f"roof-{level}", half * 3.25, half * 3.25, 1.08, 0.52, tile, (0, 0, roof_z), hip=True, thickness=roof_thick, underside=wood, segs=(14, 10))
        eave_course(f"pagoda-{level}", half * 2.85, half * 2.85, roof_z + roof_eave - 0.03, tile, wood, step=0.72)
        if level == 1:
            _finish(cube("pg-missing", (0.9, 0.65, 0.07), (half * 0.45, half * 0.35, roof_z + 0.36)), m["soffit"], 0.0)
        z += height + 0.86
    roof_ornaments("pagoda", 3.2, 3.2, z - 0.05, tile, m["bronze"])
    underwater_wear("pagoda", ((1.7, 1.5, 0.72, 0.18), (-1.6, -1.3, 0.72, 0.16)), stone, m["silt"], m["barnacle"])
    _finish(cube("pg-collapse", (1.8, 1.4, 0.16), (2.6, 2.4, 1.85), (0.42, 0.22, 0.55)), tile, 0.004)
    _finish(cone("finial", 0.16, 1.15, (0, 0, z + 0.55), verts=8), m["brass"], 0.0)


def build_bell_tower() -> None:
    """钟楼：宋式两层，下层格扇，上层敞口悬钟，斗拱与起翘檐角清楚。"""
    m = mats()
    stone, lacquer, tile, bronze, wood = m["stone"], m["lacquer"], m["tile"], m["bronze"], m["wood"]
    _finish(cube("podium", (7.2, 7.2, 0.78), (0, 0, 0.39)), stone, 0.02)
    stone_edging("bt", 7.2, 7.2, 0.80, stone)
    for i, z in enumerate((0.16, 0.38, 0.58)):
        _finish(cube(f"bt-step-{i}", (2.4, 0.42, 0.16), (0, 3.75 - i * 0.28, z)), stone, 0.006)
    # lower storey: red columns, lattice screens, 阑额
    for sx in (-1, 1):
        for sy in (-1, 1):
            _finish(cylinder(f"col-{sx}-{sy}", 0.22, 3.15, (sx * 2.35, sy * 2.35, 2.36), verts=12), lacquer, 0.01)
            _finish(cylinder(f"colbase-{sx}-{sy}", 0.34, 0.18, (sx * 2.35, sy * 2.35, 0.90), verts=12), stone, 0.006)
            dougong(f"dg-low-{sx}-{sy}", (sx * 2.35, sy * 2.35, 3.88), 0.72, wood)
    for y in (-2.35, 2.35):
        pupai_fang(f"bt-low-{y}", 5.3, y, 3.72, wood, lacquer)
        lattice_panel(f"bt-screen-{y}", 2.15, 1.55, (0, y, 2.35), wood, broken=(y < 0))
    for x in (-2.35, 2.35):
        _finish(cube(f"bt-side-{x}", (0.18, 4.5, 2.35), (x, 0, 2.15)), lacquer, 0.006)
        lattice_panel(f"bt-sidewin-{x}", 1.7, 1.25, (x, 0, 2.45), wood, broken=(x > 0), axis="y")
    _finish(cube("pingzuo", (6.3, 6.3, 0.16), (0, 0, 4.28)), wood, 0.004)
    # upper bell chamber, open between columns
    for sx in (-1, 1):
        for sy in (-1, 1):
            _finish(cylinder(f"ucol-{sx}-{sy}", 0.18, 2.35, (sx * 2.05, sy * 2.05, 5.55), verts=12), lacquer, 0.008)
            dougong(f"dg-{sx}-{sy}", (sx * 2.05, sy * 2.05, 6.62), 0.78, wood)
            dougong(f"dg2-{sx}-{sy}", (sx * 2.05, sy * 2.05, 7.18), 0.62, wood)
    for y in (-2.05, 2.05):
        pupai_fang(f"bt-up-{y}", 4.7, y, 6.52, wood, lacquer)
    _finish(cube("beam", (4.9, 4.9, 0.20), (0, 0, 6.62)), lacquer, 0.008)
    bt_eave = 0.68
    bt_thick = 0.22
    bt_roof_z = seat_roof(7.52, bt_eave, bt_thick)
    curved_roof("roof", 8.8, 8.8, 1.92, 0.68, tile, (0, 0, bt_roof_z), hip=True, thickness=bt_thick, underside=wood)
    eave_course("bt", 8.0, 8.0, bt_roof_z + bt_eave - 0.04, tile, wood)
    roof_ornaments("bt", 6.0, 6.0, bt_roof_z + 1.56, tile, bronze)
    _finish(cube("bt-missing", (1.05, 0.75, 0.08), (1.6, -1.2, bt_roof_z + 0.78)), m["soffit"], 0.0)
    underwater_wear("bt", ((-2.6, 2.8, 0.82, 0.18), (2.7, -2.6, 0.82, 0.16)), stone, m["silt"], m["barnacle"])
    # partly collapsed north-west eave
    _finish(cube("bt-collapse", (2.2, 1.8, 0.18), (-2.9, -2.8, bt_roof_z + 0.18), (0.48, -0.28, -0.55)), tile, 0.004)
    _finish(cylinder("bt-fallen-col", 0.16, 2.0, (-3.0, -3.1, 1.15), rot=(1.2, 0.15, -0.5), verts=10), lacquer, 0.0)
    _finish(cube("bt-gap", (1.5, 1.2, 0.48), (-2.7, -2.6, bt_roof_z + 0.42)), m["soffit"], 0.0)


def build_stone_lion() -> None:
    m = mats()
    stone = m["stone"]
    _finish(cube("base", (1.3, 0.9, 0.45), (0, 0, 0.22)), stone, 0.02)
    body = uv_sphere("body", 0.48, (0.05, 0, 0.85), 14, 10)
    body.scale = (1.25, 0.85, 0.9)
    _finish(body, stone, 0.0)
    _finish(uv_sphere("head", 0.32, (0.48, 0, 1.18), 12, 10), stone, 0.0)
    _finish(torus("mane", 0.28, 0.1, (0.38, 0, 1.12), rot=(0, math.pi / 2, 0), major_seg=14, minor_seg=8), stone, 0.0)


def build_stele() -> None:
    m = mats()
    stone = m["stone"]
    turtle = uv_sphere("bixi", 0.7, (0, 0, 0.38), 14, 10)
    turtle.scale = (1.35, 1.05, 0.55)
    _finish(turtle, stone, 0.0)
    _finish(cube("slab", (0.22, 1.15, 2.4), (0, 0, 1.7)), stone, 0.012)
    _finish(cube("cap", (0.32, 1.28, 0.22), (0, 0, 2.95)), stone, 0.01)


def _mesh_obj(name: str, verts, faces) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_bronze_bell() -> None:
    """曾侯乙式合瓦钟：透镜截面、三十六枚、篆带与鼓部、甬钮。"""
    m = mats()
    bronze = m["bronze"]
    segs_u = 28
    segs_v = 16
    verts = []
    faces = []
    height = 1.18
    for iv in range(segs_v + 1):
        t = iv / segs_v
        z = 0.08 + height * t
        # mouth wider, shoulder narrower; lens (合瓦) cross-section
        flare = 0.58 - 0.22 * t + 0.06 * math.sin(t * math.pi)
        thin = 0.30 - 0.10 * t
        for iu in range(segs_u):
            ang = iu / segs_u * math.tau
            # almond: |cos| boosted so the two faces stay broad and the sides pinch
            cx = math.cos(ang)
            sy = math.sin(ang)
            pinch = 0.72 + 0.28 * abs(cx)
            x = flare * cx * pinch
            y = thin * sy
            # 鼓部 slight swell near the mouth
            if t < 0.22:
                x *= 1.0 + 0.06 * (0.22 - t)
                y *= 1.0 + 0.04 * (0.22 - t)
            verts.append((x, y, z))
    for iv in range(segs_v):
        for iu in range(segs_u):
            a = iv * segs_u + iu
            b = iv * segs_u + (iu + 1) % segs_u
            c = (iv + 1) * segs_u + iu
            d = (iv + 1) * segs_u + (iu + 1) % segs_u
            faces.append((a, c, d, b))
    # close the crown
    crown = len(verts)
    verts.append((0, 0, 0.08 + height))
    top = segs_v * segs_u
    for iu in range(segs_u):
        faces.append((top + iu, crown, top + (iu + 1) % segs_u))
    bell = _mesh_obj("bell-body", verts, faces)
    _finish(bell, bronze, 0.0)
    # inner shell so the mouth reads as a cast cavity
    inner_verts = []
    inner_faces = []
    for iv in range(segs_v):
        t = iv / segs_v
        z = 0.1 + (height - 0.08) * t
        flare = 0.50 - 0.20 * t
        thin = 0.24 - 0.08 * t
        for iu in range(segs_u):
            ang = iu / segs_u * math.tau
            cx = math.cos(ang)
            pinch = 0.72 + 0.28 * abs(cx)
            inner_verts.append((flare * cx * pinch, thin * math.sin(ang), z))
    for iv in range(segs_v - 1):
        for iu in range(segs_u):
            a = iv * segs_u + iu
            b = iv * segs_u + (iu + 1) % segs_u
            c = (iv + 1) * segs_u + iu
            d = (iv + 1) * segs_u + (iu + 1) % segs_u
            inner_faces.append((a, b, d, c))
    inner = _mesh_obj("bell-inner", inner_verts, inner_faces)
    _finish(inner, bronze, 0.0)
    # 36枚: 4 bands × 9, split across the two broad faces
    idx = 0
    for band, z in enumerate((0.38, 0.58, 0.78, 0.98)):
        t = (z - 0.08) / height
        flare = 0.58 - 0.22 * t
        thin = 0.30 - 0.10 * t
        for k in range(9):
            side = -1 if k < 4 else 1
            u = (k % 5) / 4.0
            x = (u - 0.5) * flare * 1.15
            y = side * thin * 0.92
            stud = uv_sphere(f"mei-{idx}", 0.038, (x, y, z), 8, 6)
            _finish(stud, bronze, 0.0)
            idx += 1
    for z, rad in ((0.48, 0.5), (0.68, 0.46), (0.88, 0.42)):
        band = torus(f"zhuan-{z}", rad, 0.018, (0, 0, z), rot=(math.pi / 2, 0, 0), major_seg=20, minor_seg=6)
        band.scale = (1.0, 0.58, 1.0)
        apply_transforms(band)
        _finish(band, bronze, 0.0)
    _finish(cube("gu", (0.42, 0.08, 0.16), (0, 0.22, 0.28)), bronze, 0.0)
    yong = cylinder("yong", 0.07, 0.42, (0, 0, 1.42), verts=10)
    _finish(yong, bronze, 0.0)
    niu = torus("niu", 0.09, 0.022, (0, 0, 1.66), rot=(0, math.pi / 2, 0), major_seg=12, minor_seg=6)
    _finish(niu, bronze, 0.0)
    _finish(cube("xuan", (0.16, 0.05, 0.05), (0, 0, 1.28)), bronze, 0.0)


def build_bell_rack() -> None:
    m = mats()
    lacquer, bronze, wood = m["lacquer"], m["bronze"], m["wood"]
    for sx in (-1, 1):
        _finish(cube(f"post-{sx}", (0.18, 0.18, 3.4), (sx * 3.3, 0, 1.7)), lacquer, 0.008)
        _finish(cube(f"base-{sx}", (0.55, 0.7, 0.16), (sx * 3.3, 0, 0.08)), lacquer, 0.006)
        figure = uv_sphere(f"figure-{sx}", 0.16, (sx * 3.3, 0.16, 1.15), 10, 8)
        figure.scale = (0.7, 0.55, 1.4)
        apply_transforms(figure)
        _finish(figure, bronze, 0.0)
        _finish(cube(f"figure-arm-{sx}", (0.08, 0.28, 0.08), (sx * 3.15, 0.28, 1.35)), bronze, 0.0)
    _finish(cube("beam-hi", (6.9, 0.16, 0.16), (0, 0, 3.15)), lacquer, 0.006)
    _finish(cube("beam-lo", (6.9, 0.14, 0.14), (0, 0, 2.15)), lacquer, 0.006)
    _finish(cube("lintel", (7.1, 0.2, 0.1), (0, 0, 3.32)), wood, 0.004)


def build_mallet() -> None:
    m = mats()
    _finish(cylinder("shaft", 0.025, 0.7, (0, 0, 0.2), verts=8), m["wood"], 0.0)
    head = uv_sphere("head", 0.09, (0, 0, 0.58), 10, 8)
    _finish(head, m["leather"], 0.0)


def _join_scene(name: str) -> bpy.types.Object:
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    return join_objects(name, meshes)


def _bisect_keep(obj: bpy.types.Object, plane_co, plane_no, clear_inner: bool) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(
        bm,
        geom=geom,
        dist=0.0001,
        plane_co=plane_co,
        plane_no=plane_no,
        clear_inner=clear_inner,
        clear_outer=not clear_inner,
    )
    if not bm.faces:
        bm.free()
        return
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def _soften(obj: bpy.types.Object, mat, levels: int = 2) -> bpy.types.Object:
    add_subsurf(obj, levels)
    finished = _finish(obj, mat, 0.0)
    shade_smooth(finished, 50.0)
    return finished


def _apply_mods(obj: bpy.types.Object) -> None:
    set_active(obj)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            pass


def _fuse_mesh(obj: bpy.types.Object, voxel: float = 0.0032) -> bpy.types.Object:
    """Voxel-remesh overlapping parts into one continuous sculpted surface."""
    _apply_mods(obj)
    set_active(obj)
    remesh = obj.modifiers.new("Fuse", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = voxel
    remesh.adaptivity = 0.0
    bpy.ops.object.modifier_apply(modifier="Fuse")
    smooth = obj.modifiers.new("Smooth", "SMOOTH")
    smooth.factor = 0.35
    smooth.iterations = 3
    bpy.ops.object.modifier_apply(modifier="Smooth")
    shade_smooth(obj, 55.0)
    return obj


def _paint_countershade(obj: bpy.types.Object, dorsal, ventral) -> None:
    mesh = obj.data
    if not mesh.vertex_colors:
        mesh.vertex_colors.new(name="Col")
    layer = mesh.vertex_colors.active
    # After the fish is laid on its side, Blender Z is up.
    zs = [v.co.z for v in mesh.vertices]
    zmin, zmax = min(zs), max(zs)
    span = max(1e-5, zmax - zmin)
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            z = mesh.vertices[mesh.loops[li].vertex_index].co.z
            t = (z - zmin) / span
            layer.data[li].color = (
                ventral[0] + (dorsal[0] - ventral[0]) * t,
                ventral[1] + (dorsal[1] - ventral[1]) * t,
                ventral[2] + (dorsal[2] - ventral[2]) * t,
                1.0,
            )


def underwater_wear(prefix: str, spots, stone, silt, barnacle) -> None:
    for i, (x, y, z, s) in enumerate(spots):
        cap = uv_sphere(f"{prefix}-silt-{i}", s, (x, y, z), 8, 5)
        cap.scale = (1.55, 1.2, 0.12)
        apply_transforms(cap)
        _finish(cap, silt, 0.0)
        for k in range(3):
            ang = i * 0.7 + k * 2.1
            _finish(
                cone(
                    f"{prefix}-barn-{i}-{k}",
                    0.085 * s * 10,
                    0.13 * s * 10,
                    (x + math.cos(ang) * s * 0.7, y + math.sin(ang) * s * 0.55, z + 0.04),
                    verts=7,
                ),
                barnacle,
                0.0,
            )
        _finish(cube(f"{prefix}-chip-{i}", (s * 0.7, s * 0.45, 0.04), (x + 0.08, y - 0.05, z + 0.03), (0.2, 0.1, 0.4)), stone, 0.0)


def pupai_fang(prefix: str, width: float, y: float, z: float, wood, lacquer) -> None:
    _finish(cube(f"{prefix}-lan-e", (width, 0.16, 0.18), (0, y, z)), lacquer, 0.005)
    _finish(cube(f"{prefix}-pupai", (width * 1.02, 0.28, 0.10), (0, y, z + 0.14)), wood, 0.004)


def stone_edging(prefix: str, w: float, d: float, z: float, stone) -> None:
    _finish(cube(f"{prefix}-edge-f", (w, 0.16, 0.10), (0, d * 0.5, z)), stone, 0.004)
    _finish(cube(f"{prefix}-edge-b", (w, 0.16, 0.10), (0, -d * 0.5, z)), stone, 0.004)
    _finish(cube(f"{prefix}-edge-l", (0.16, d, 0.10), (-w * 0.5, 0, z)), stone, 0.004)
    _finish(cube(f"{prefix}-edge-r", (0.16, d, 0.10), (w * 0.5, 0, z)), stone, 0.004)


def _lathe(name: str, profile: Sequence[tuple[float, float]], segs: int, mat) -> bpy.types.Object:
    verts = []
    faces = []
    for radius, z in profile:
        for i in range(segs):
            ang = i / segs * math.tau
            verts.append((math.cos(ang) * radius, math.sin(ang) * radius, z))
    rings = len(profile)
    for r in range(rings - 1):
        for i in range(segs):
            a = r * segs + i
            b = r * segs + (i + 1) % segs
            c = (r + 1) * segs + i
            d = (r + 1) * segs + (i + 1) % segs
            faces.append((a, b, d, c))
    obj = _mesh_obj(name, verts, faces)
    finished = _finish(obj, mat, 0.0)
    shade_smooth(finished, 60.0)
    return finished


def build_ding() -> None:
    m = mats()
    bronze = m["bronze"]
    _lathe(
        "belly",
        (
            (0.10, 0.40),
            (0.28, 0.44),
            (0.46, 0.54),
            (0.56, 0.68),
            (0.58, 0.80),
            (0.52, 0.92),
            (0.46, 1.00),
            (0.48, 1.04),
        ),
        48,
        bronze,
    )
    rim = torus("rim", 0.48, 0.028, (0, 0, 1.05), rot=(math.pi / 2, 0, 0), major_seg=48, minor_seg=10)
    apply_transforms(rim)
    _finish(rim, bronze, 0.0)
    shade_smooth(rim)
    band = torus("taotie-band", 0.575, 0.018, (0, 0, 0.78), rot=(math.pi / 2, 0, 0), major_seg=48, minor_seg=8)
    apply_transforms(band)
    _finish(band, bronze, 0.0)
    for i in range(6):
        ang = i * math.tau / 6
        eye = uv_sphere(f"taotie-eye-{i}", 0.026, (math.cos(ang) * 0.59, math.sin(ang) * 0.59, 0.78), 8, 6)
        _finish(eye, bronze, 0.0)
        brow = cube(f"taotie-brow-{i}", (0.07, 0.018, 0.016), (math.cos(ang) * 0.59, math.sin(ang) * 0.59, 0.83), (0, 0, ang))
        _finish(brow, bronze, 0.002)
    for i in range(3):
        ang = i * math.tau / 3 + 0.2
        for k, (rad, z, thick) in enumerate(((0.30, 0.34, 0.055), (0.34, 0.22, 0.048), (0.32, 0.12, 0.052), (0.36, 0.05, 0.07))):
            x, y = math.cos(ang) * rad, math.sin(ang) * rad
            joint = uv_sphere(f"leg-{i}-{k}", thick, (x, y, z), 10, 6)
            _finish(joint, bronze, 0.0)
    for i, x in enumerate((-0.42, 0.42)):
        _finish(cylinder(f"ear-l-{i}", 0.022, 0.22, (x, -0.05, 1.16), verts=12), bronze, 0.0)
        _finish(cylinder(f"ear-r-{i}", 0.022, 0.22, (x, 0.05, 1.16), verts=12), bronze, 0.0)
        ear = torus(f"handle-{i}", 0.07, 0.02, (x, 0, 1.28), rot=(0, math.pi / 2, 0), major_seg=20, minor_seg=8)
        apply_transforms(ear)
        _finish(ear, bronze, 0.0)
        shade_smooth(ear)


def _arc_slice(name: str, r_outer: float, r_inner: float, thick: float, a0: float, a1: float, segs: int, mat, fracture) -> None:
    verts = []
    faces = []
    rings = 4
    for iz, z in enumerate((-thick * 0.5, thick * 0.5)):
        for ir, rad in enumerate((r_inner, r_outer)):
            for i in range(segs + 1):
                t = i / segs
                ang = a0 + (a1 - a0) * t
                jag = 0.004 * math.sin(i * 1.7 + ir) if i in (0, segs) else 0.0
                verts.append((math.cos(ang) * (rad + jag), math.sin(ang) * (rad + jag), z))
    def vid(iz, ir, i):
        return iz * (2 * (segs + 1)) + ir * (segs + 1) + i
    for i in range(segs):
        faces.append((vid(0, 0, i), vid(0, 1, i), vid(0, 1, i + 1), vid(0, 0, i + 1)))
        faces.append((vid(1, 0, i), vid(1, 0, i + 1), vid(1, 1, i + 1), vid(1, 1, i)))
        faces.append((vid(0, 1, i), vid(1, 1, i), vid(1, 1, i + 1), vid(0, 1, i + 1)))
        faces.append((vid(0, 0, i), vid(0, 0, i + 1), vid(1, 0, i + 1), vid(1, 0, i)))
    faces.append((vid(0, 0, 0), vid(1, 0, 0), vid(1, 1, 0), vid(0, 1, 0)))
    faces.append((vid(0, 0, segs), vid(0, 1, segs), vid(1, 1, segs), vid(1, 0, segs)))
    obj = _mesh_obj(name, verts, faces)
    _finish(obj, mat, 0.0)
    shade_smooth(obj, 70.0)
    # fracture faces are the slice ends already on the mesh
    if obj.data.materials.find(fracture.name) < 0:
        obj.data.materials.append(fracture)
    for poly in obj.data.polygons:
        if abs(poly.normal.z) < 0.35 and poly.center.length > 0.01:
            # end caps sit on the cut planes
            n = poly.normal
            radial = math.atan2(poly.center.y, poly.center.x)
            if min(abs(radial - a0), abs(radial - a1), abs(abs(radial - a0) - math.tau), abs(abs(radial - a1) - math.tau)) < 0.35:
                poly.material_index = 1


def _partial_shell(name: str, profile: Sequence[tuple[float, float]], a0: float, a1: float, segs: int, thick: float, mat, fracture) -> bpy.types.Object:
    """Solid vessel-wall shard with thickness and pale fracture faces. Not a banana slice."""
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, ...]] = []
    rings = len(profile)
    for side, rad_off in ((0, 0.0), (1, -thick)):
        for r, z in profile:
            rad = max(0.02, r + rad_off)
            for i in range(segs + 1):
                t = i / segs
                ang = a0 + (a1 - a0) * t
                jag = 0.01 * math.sin(i * 1.7 + r * 9.0) if i in (0, segs) else 0.0
                verts.append((math.cos(ang) * (rad + jag), math.sin(ang) * (rad + jag), z))
    def vid(side: int, ring: int, i: int) -> int:
        return side * rings * (segs + 1) + ring * (segs + 1) + i
    for ring in range(rings - 1):
        for i in range(segs):
            faces.append((vid(0, ring, i), vid(0, ring, i + 1), vid(0, ring + 1, i + 1), vid(0, ring + 1, i)))
            faces.append((vid(1, ring, i), vid(1, ring + 1, i), vid(1, ring + 1, i + 1), vid(1, ring, i + 1)))
    for i in range(segs):
        faces.append((vid(0, 0, i), vid(1, 0, i), vid(1, 0, i + 1), vid(0, 0, i + 1)))
        faces.append((vid(0, rings - 1, i), vid(0, rings - 1, i + 1), vid(1, rings - 1, i + 1), vid(1, rings - 1, i)))
    for ring in range(rings - 1):
        faces.append((vid(0, ring, 0), vid(0, ring + 1, 0), vid(1, ring + 1, 0), vid(1, ring, 0)))
        faces.append((vid(0, ring, segs), vid(1, ring, segs), vid(1, ring + 1, segs), vid(0, ring + 1, segs)))
    obj = _mesh_obj(name, verts, faces)
    _finish(obj, mat, 0.0)
    if obj.data.materials.find(fracture.name) < 0:
        obj.data.materials.append(fracture)
    for poly in obj.data.polygons:
        c = poly.center
        ang = math.atan2(c.y, c.x)
        on_cut = min(abs(ang - a0), abs(ang - a1)) < 0.18
        on_rim = abs(c.z - profile[0][1]) < 0.012 or abs(c.z - profile[-1][1]) < 0.012
        if on_cut or (on_rim and abs(poly.normal.z) > 0.55):
            poly.material_index = 1
    shade_smooth(obj, 42.0)
    return obj


def _wall_shard(name: str, profile: Sequence[tuple[float, float]], a0: float, a1: float, thick: float, mat, fracture) -> bpy.types.Object:
    """Short curved wall shard with a jagged lip and pale fracture faces. Not a C-ring."""
    segs = 18
    rings = len(profile)
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, ...]] = []
    for side, rad_off in ((0, 0.0), (1, -thick)):
        for ring, (r, z) in enumerate(profile):
            for i in range(segs + 1):
                t = i / segs
                ang = a0 + (a1 - a0) * t
                jag = 0.0
                if ring in (0, rings - 1):
                    jag = 0.004 * math.sin(i * 1.6 + ring * 1.1)
                rad = max(0.03, r + rad_off + jag * 0.15)
                zz = z + (jag if ring == rings - 1 else -jag * 0.45 if ring == 0 else 0.0)
                verts.append((math.cos(ang) * rad, math.sin(ang) * rad, zz))

    def vid(side: int, ring: int, i: int) -> int:
        return side * rings * (segs + 1) + ring * (segs + 1) + i

    for ring in range(rings - 1):
        for i in range(segs):
            faces.append((vid(0, ring, i), vid(0, ring, i + 1), vid(0, ring + 1, i + 1), vid(0, ring + 1, i)))
            faces.append((vid(1, ring, i), vid(1, ring + 1, i), vid(1, ring + 1, i + 1), vid(1, ring, i + 1)))
    for i in range(segs):
        faces.append((vid(0, 0, i), vid(1, 0, i), vid(1, 0, i + 1), vid(0, 0, i + 1)))
        faces.append((vid(0, rings - 1, i), vid(0, rings - 1, i + 1), vid(1, rings - 1, i + 1), vid(1, rings - 1, i)))
    for ring in range(rings - 1):
        faces.append((vid(0, ring, 0), vid(0, ring + 1, 0), vid(1, ring + 1, 0), vid(1, ring, 0)))
        faces.append((vid(0, ring, segs), vid(1, ring, segs), vid(1, ring + 1, segs), vid(0, ring + 1, segs)))
    obj = _mesh_obj(name, verts, faces)
    _finish(obj, mat, 0.0)
    if obj.data.materials.find(fracture.name) < 0:
        obj.data.materials.append(fracture)
    for poly in obj.data.polygons:
        ang = math.atan2(poly.center.y, poly.center.x)
        on_cut = min(abs(ang - a0), abs(ang - a1)) < 0.16
        if on_cut:
            poly.material_index = 1
    shade_smooth(obj, 48.0)
    return obj


def build_ding_fragment(piece: int) -> None:
    """Short ding wall shards: rim, belly, or foot. Clean breaks, no legs or hanging beads."""
    m = mats()
    bronze, fracture = m["bronze"], m["fracture"]
    if piece == 0:
        _wall_shard("ding-rim", ((0.44, 0.00), (0.52, 0.035), (0.50, 0.09), (0.43, 0.13)), -0.42, 0.48, 0.070, bronze, fracture)
    elif piece == 1:
        _wall_shard("ding-belly", ((0.48, 0.00), (0.56, 0.05), (0.54, 0.11), (0.46, 0.16)), 0.55, 1.28, 0.072, bronze, fracture)
    else:
        _wall_shard("ding-foot", ((0.32, 0.00), (0.42, 0.04), (0.44, 0.10), (0.36, 0.14)), -1.18, -0.38, 0.068, bronze, fracture)


def build_bi_fragment(piece: int) -> None:
    """Broken jade disc sector with a round hole and clean radial cuts."""
    m = mats()
    if piece == 0:
        _arc_slice("bi-rim", 0.46, 0.17, 0.036, -0.55, 1.15, 40, m["jade"], m["fracture"])
    else:
        _arc_slice("bi-core", 0.34, 0.12, 0.040, 0.55, 2.15, 42, m["jade"], m["fracture"])


def build_fragment_from_vessel(kind: str, piece: int) -> None:
    if kind == "ding":
        build_ding_fragment(piece)
        return
    if kind == "bi":
        build_bi_fragment(piece)
        return
    build_vase_fragment(piece)


def build_vase_fragment(piece: int) -> None:
    """梅瓶 wall shards with pale fracture faces, never a nearly whole vessel."""
    m = mats()
    cel, fracture = m["celadon"], m["fracture"]
    if piece == 0:
        _partial_shell("vase-shoulder", ((0.16, 0.00), (0.28, 0.08), (0.31, 0.16), (0.24, 0.24)), -1.05, 1.15, 16, 0.028, cel, fracture)
    elif piece == 1:
        _partial_shell("vase-belly", ((0.27, 0.00), (0.31, 0.07), (0.28, 0.15), (0.20, 0.22)), 0.20, 2.20, 16, 0.028, cel, fracture)
    else:
        _partial_shell("vase-neck", ((0.10, 0.00), (0.08, 0.06), (0.09, 0.12), (0.11, 0.18)), -2.20, -0.20, 14, 0.024, cel, fracture)


def build_celadon_vase() -> None:
    """梅瓶轮廓：小口、短颈、丰肩、下收腹。"""
    m = mats()
    cel = m["celadon"]
    _lathe(
        "meiping",
        (
            (0.12, 0.00),
            (0.14, 0.04),
            (0.13, 0.10),
            (0.16, 0.18),
            (0.24, 0.32),
            (0.30, 0.46),
            (0.31, 0.58),
            (0.27, 0.70),
            (0.18, 0.82),
            (0.10, 0.90),
            (0.075, 0.96),
            (0.09, 1.02),
            (0.10, 1.05),
        ),
        64,
        cel,
    )
    lip = torus("lip", 0.095, 0.014, (0, 0, 1.05), rot=(math.pi / 2, 0, 0), major_seg=32, minor_seg=8)
    apply_transforms(lip)
    _finish(lip, cel, 0.0)
    shade_smooth(lip)


def build_jade_bi() -> None:
    m = mats()
    jade = m["jade"]
    _lathe(
        "bi",
        (
            (0.12, -0.018),
            (0.40, -0.018),
            (0.42, 0.0),
            (0.40, 0.018),
            (0.12, 0.018),
            (0.11, 0.0),
            (0.12, -0.018),
        ),
        64,
        jade,
    )
    shade_smooth([o for o in bpy.context.scene.objects if o.type == "MESH"][-1], 35.0)


def build_lantern() -> None:
    m = mats()
    paper, brass, rope = m["lantern"], m["brass"], m["rope"]
    _finish(cylinder("paper", 0.22, 0.42, (0, 0, 0.08), verts=12), paper, 0.0)
    _finish(cylinder("cap-t", 0.16, 0.06, (0, 0, 0.32), verts=10), brass, 0.0)
    _finish(cylinder("cap-b", 0.16, 0.06, (0, 0, -0.16), verts=10), brass, 0.0)
    _finish(cylinder("grip", 0.026, 0.22, (0, 0, -0.32), verts=10), brass, 0.0)
    _finish(cylinder("cord", 0.015, 0.28, (0, 0, 0.50), verts=6), rope, 0.0)


def build_diving_bell() -> None:
    m = mats()
    brass, rope, lacquer, stone = m["brass"], m["rope"], m["lacquer"], m["stone"]
    hull = uv_sphere("hull", 1.35, (0, 0, 1.5), 18, 12)
    hull.scale = (1.0, 1.0, 1.15)
    _finish(hull, brass, 0.0)
    _finish(cylinder("skirt", 1.28, 0.7, (0, 0, 0.45), verts=18), brass, 0.01)
    for i in range(4):
        ang = i * math.pi / 2
        _finish(cylinder(f"win-{i}", 0.22, 0.08, (math.cos(ang) * 1.22, math.sin(ang) * 1.22, 1.55), rot=(0, math.pi / 2, ang), verts=12), stone, 0.0)
    _finish(torus("ring", 0.22, 0.05, (0, 0, 3.05), rot=(math.pi / 2, 0, 0), major_seg=14, minor_seg=8), brass, 0.0)
    _finish(cylinder("cable", 0.05, 2.4, (0, 0, 4.3), verts=8), rope, 0.0)
    _finish(cube("seat", (0.7, 0.4, 0.12), (0, 0, 0.7)), lacquer, 0.01)


def build_research_junk() -> None:
    m = mats()
    lacquer, rope, brass, tile, wood = m["lacquer"], m["rope"], m["brass"], m["tile"], m["wood"]
    _finish(cube("hull", (8.4, 2.8, 1.15), (0, 0, 0.42)), lacquer, 0.03)
    for i, z in enumerate((0.02, 0.22, 0.42, 0.62, 0.82)):
        _finish(cube(f"plank-l-{i}", (8.15, 0.07, 0.16), (0, 1.435, z)), wood, 0.003)
        _finish(cube(f"plank-r-{i}", (8.15, 0.07, 0.16), (0, -1.435, z)), wood, 0.003)
    _finish(cube("keel", (8.2, 0.18, 0.16), (0, 0, -0.18)), wood, 0.004)
    _finish(cone("bow", 1.15, 2.4, (4.7, 0, 0.5), rot=(0, math.pi / 2, 0), verts=10), lacquer, 0.0)
    _finish(cube("deck", (7.6, 2.5, 0.12), (0, 0, 1.02)), wood, 0.01)
    for i in range(8):
        _finish(cube(f"deckplank-{i}", (7.4, 0.26, 0.045), (0, -1.05 + i * 0.3, 1.1)), wood, 0.0)
    _finish(cube("cabin", (3.2, 2.1, 1.55), (-0.6, 0, 1.88)), lacquer, 0.02)
    _finish(cube("cabin-beam", (3.45, 2.28, 0.14), (-0.6, 0, 2.68)), wood, 0.004)
    curved_roof("cabin-roof", 3.9, 2.7, 0.48, 0.22, tile, (-0.6, 0, 2.74), hip=True, thickness=0.24, tile_amp=0.012, underside=wood)
    eave_course("junk", 3.6, 2.4, 2.52, tile, wood)
    _finish(cube("junk-ridge", (2.2, 0.16, 0.18), (-0.6, 0, 3.22)), tile, 0.006)
    for sx in (-1, 1):
        _finish(cube(f"junk-chiwen-{sx}", (0.16, 0.12, 0.28), (-0.6 + sx * 1.05, 0, 3.38)), m["bronze"], 0.004)
    _finish(cylinder("mast", 0.13, 5.2, (1.7, 0, 3.55), verts=12), wood, 0.0)
    _finish(cube("yard", (0.1, 2.7, 0.1), (1.7, 0, 5.35)), wood, 0.0)
    _finish(cube("sail", (0.07, 2.2, 2.15), (1.86, 0, 4.2)), rope, 0.0)
    for i, z in enumerate((3.28, 3.78, 4.28, 4.78, 5.22)):
        _finish(cube(f"batten-{i}", (0.09, 2.28, 0.07), (1.91, 0, z)), wood, 0.0)
    for i, (x, y) in enumerate(((-2.4, 1.15), (0.4, 1.15), (2.6, -1.15), (-1.2, -1.15))):
        _finish(cylinder(f"rope-{i}", 0.03, 1.7, (x, y, 1.95), rot=(0.4, 0, 0.2 * i), verts=6), rope, 0.0)
    _finish(cylinder("stay", 0.018, 3.4, (0.4, 0, 3.3), rot=(0, 0.55, 0), verts=6), rope, 0.0)
    _finish(cube("rail-l", (7.4, 0.08, 0.42), (0, 1.22, 1.28)), wood, 0.0)
    _finish(cube("rail-r", (7.4, 0.08, 0.42), (0, -1.22, 1.28)), wood, 0.0)
    for i in range(7):
        _finish(cube(f"stanchion-l-{i}", (0.07, 0.07, 0.5), (-3.0 + i * 1.0, 1.22, 1.32)), wood, 0.0)
        _finish(cube(f"stanchion-r-{i}", (0.07, 0.07, 0.5), (-3.0 + i * 1.0, -1.22, 1.32)), wood, 0.0)
    _finish(cylinder("winch", 0.28, 0.4, (2.8, 0, 1.28), rot=(math.pi / 2, 0, 0), verts=12), brass, 0.0)
    for i, x in enumerate((-2.2, 2.0)):
        _finish(cylinder(f"jlamp-{i}", 0.14, 0.26, (x, 0.9, 1.72), verts=8), m["lantern"], 0.0)
        _finish(cylinder(f"jcord-{i}", 0.014, 0.48, (x, 0.9, 2.08), verts=6), rope, 0.0)


def build_bagua_ring() -> None:
    m = mats()
    stone, bronze = m["stone"], m["bronze"]
    _finish(torus("ring", 1.15, 0.16, (0, 0, 0), rot=(math.pi / 2, 0, 0), major_seg=28, minor_seg=10), stone, 0.0)
    _finish(cylinder("hub", 0.22, 0.28, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=12), bronze, 0.0)
    for i in range(8):
        ang = i * math.pi / 4
        _finish(cube(f"mark-{i}", (0.08, 0.22, 0.06), (math.cos(ang) * 1.15, math.sin(ang) * 1.15, 0.12), (0, 0, ang)), bronze, 0.0)


def build_bronze_mirror() -> None:
    """薄圆铜镜：抛光镜面、背面纽与同心纹、木雕镜架。"""
    m = mats()
    bronze, wood, face = m["bronze"], m["wood"], m["mirror"]
    disc = cylinder("disc", 0.46, 0.028, (0, 0, 1.15), rot=(math.pi / 2, 0, 0), verts=36)
    apply_transforms(disc)
    _finish(disc, bronze, 0.0)
    polish = cylinder("face", 0.42, 0.006, (0, -0.018, 1.15), rot=(math.pi / 2, 0, 0), verts=36)
    apply_transforms(polish)
    _finish(polish, face, 0.0)
    rim = torus("rim", 0.46, 0.018, (0, 0, 1.15), rot=(math.pi / 2, 0, 0), major_seg=32, minor_seg=8)
    apply_transforms(rim)
    _finish(rim, bronze, 0.0)
    niu = torus("niu", 0.055, 0.016, (0, 0.03, 1.15), rot=(math.pi / 2, 0, 0), major_seg=12, minor_seg=6)
    apply_transforms(niu)
    _finish(niu, bronze, 0.0)
    _finish(uv_sphere("niu-cap", 0.028, (0, 0.04, 1.15), 8, 6), bronze, 0.0)
    for i, rad in enumerate((0.12, 0.20, 0.28, 0.36)):
        ring = torus(f"relief-{i}", rad, 0.008, (0, 0.02, 1.15), rot=(math.pi / 2, 0, 0), major_seg=24, minor_seg=6)
        apply_transforms(ring)
        _finish(ring, bronze, 0.0)
    for i in range(8):
        ang = i * math.tau / 8
        _finish(cube(f"petal-{i}", (0.05, 0.012, 0.09), (math.cos(ang) * 0.24, 0.022, 1.15 + math.sin(ang) * 0.24), (0, 0, ang)), bronze, 0.0)
    for sx in (-1, 1):
        _finish(cube(f"upright-{sx}", (0.06, 0.08, 1.35), (sx * 0.52, 0.08, 0.78)), wood, 0.004)
        pivot = cylinder(f"pivot-{sx}", 0.035, 0.08, (sx * 0.48, 0.02, 1.15), rot=(0, math.pi / 2, 0), verts=8)
        apply_transforms(pivot)
        _finish(pivot, m["brass"], 0.0)
    _finish(cube("crossbar", (1.15, 0.08, 0.07), (0, 0.08, 0.18)), wood, 0.004)
    _finish(cube("foot", (1.25, 0.42, 0.08), (0, 0.06, 0.04)), wood, 0.006)
    _finish(cube("brace", (0.08, 0.28, 0.5), (0, 0.16, 0.32), (0.4, 0, 0)), wood, 0.003)


def build_restoration_table() -> None:
    m = mats()
    lacquer, stone, brass = m["lacquer"], m["stone"], m["brass"]
    _finish(cube("top", (2.4, 1.3, 0.1), (0, 0, 0.85)), lacquer, 0.01)
    for sx in (-1, 1):
        for sy in (-1, 1):
            _finish(cube(f"leg-{sx}-{sy}", (0.1, 0.1, 0.8), (sx * 1.05, sy * 0.52, 0.4)), lacquer, 0.008)
    _finish(cube("tray", (1.6, 0.9, 0.04), (0, 0, 0.92)), stone, 0.006)
    _finish(cylinder("lamp", 0.08, 0.3, (0.9, 0.4, 1.1), verts=8), brass, 0.0)


def build_museum_shelf() -> None:
    m = mats()
    lacquer, stone = m["lacquer"], m["stone"]
    _finish(cube("back", (3.2, 0.12, 2.2), (0, -0.4, 1.1)), lacquer, 0.01)
    for i, z in enumerate((0.35, 1.05, 1.75)):
        _finish(cube(f"shelf-{i}", (3.1, 0.7, 0.08), (0, 0, z)), stone, 0.008)


def build_brush() -> None:
    """Goat-hair brush: dense soft tuft, pale belly, blunt tip. Not a leaf or a second hand."""
    m = mats()
    wood, brass, hair = m["wood"], m["brass"], m["bristle"]
    _finish(cylinder("handle", 0.012, 0.22, (0, 0, -0.02), verts=12), wood, 0.0)
    _finish(cylinder("ferrule", 0.016, 0.036, (0, 0, 0.105), verts=14), brass, 0.0)
    # Soft volume under the hairs so the tuft stays a brush head when strands thin out.
    _lathe(
        "bristle-core",
        (
            (0.0062, 0.120),
            (0.0104, 0.138),
            (0.0122, 0.156),
            (0.0110, 0.174),
            (0.0076, 0.190),
            (0.0044, 0.202),
            (0.0026, 0.210),
        ),
        14,
        hair,
    )
    parts = [[o for o in bpy.context.scene.objects if o.name.startswith("bristle-core")][-1]]
    for i in range(220):
        ang = i * math.tau / 220 + (i % 5) * 0.011
        layer = i % 7
        root_r = 0.0050 + layer * 0.00072
        belly_r = 0.0116 + layer * 0.00055
        tip_r = 0.0024 + (i % 4) * 0.00035
        length = 0.078 + (i % 11) * 0.0014
        lean = ((i % 9) - 4) * 0.012
        strand = curve_tube(
            f"hair-{i}",
            (
                (math.cos(ang) * root_r, math.sin(ang) * root_r, 0.120),
                (math.cos(ang + lean * 0.25) * belly_r, math.sin(ang + lean * 0.25) * belly_r, 0.120 + length * 0.32),
                (math.cos(ang + lean) * belly_r * 0.70, math.sin(ang + lean) * belly_r * 0.70, 0.120 + length * 0.64),
                (math.cos(ang + lean * 0.35) * tip_r, math.sin(ang + lean * 0.35) * tip_r, 0.120 + length),
            ),
            0.00155,
            resolution=2,
            bevel_res=1,
            taper=(1.0, 1.08, 0.78, 0.42),
        )
        _finish(strand, hair, 0.0)
        parts.append(strand)
    joined = join_objects("bristle-tuft", parts)
    joined.name = "bristle-tuft"
    shade_smooth(joined, 62.0)


def _mb_ball(mb, co, radius: float, stiffness: float = 2.1) -> None:
    el = mb.elements.new(type="BALL")
    el.co = co
    el.radius = radius
    el.stiffness = stiffness


def _mb_capsule(mb, a, b, ra: float, rb: float, steps: int = 5) -> None:
    for i in range(steps + 1):
        t = i / steps
        co = tuple(a[k] + (b[k] - a[k]) * t for k in range(3))
        _mb_ball(mb, co, ra + (rb - ra) * t, 2.3)


def _grip_spec(kind: str) -> dict[str, float]:
    """Human-scale grip in the same units as the unscaled tool mesh. Handle runs along Blender Z."""
    if kind == "compass":
        return {"palm": 0.092, "finger": 0.0115, "wrist": 0.034, "handle": 0.028, "curl": 1.05}
    if kind == "rubbing":
        return {"palm": 0.086, "finger": 0.0110, "wrist": 0.032, "handle": 0.030, "curl": 1.12}
    if kind == "lantern":
        return {"palm": 0.084, "finger": 0.0108, "wrist": 0.031, "handle": 0.026, "curl": 1.14}
    return {"palm": 0.080, "finger": 0.0104, "wrist": 0.030, "handle": 0.014, "curl": 1.16}


def _keep_largest_island(obj: bpy.types.Object) -> None:
    """Drop remesh crumbs so the glove stays one continuous skin."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    seen: set[int] = set()
    islands: list[list] = []
    for vert in bm.verts:
        if vert.index in seen:
            continue
        stack = [vert]
        seen.add(vert.index)
        island = [vert]
        while stack:
            cur = stack.pop()
            for edge in cur.link_edges:
                other = edge.other_vert(cur)
                if other.index not in seen:
                    seen.add(other.index)
                    stack.append(other)
                    island.append(other)
        islands.append(island)
    islands.sort(key=len, reverse=True)
    drop = [vert for island in islands[1:] for vert in island]
    if drop:
        bmesh.ops.delete(bm, geom=drop, context="VERTS")
    bm.to_mesh(obj.data)
    obj.data.update()
    bm.free()


def _align_z(obj: bpy.types.Object, direction: Vector) -> None:
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.normalized().to_track_quat("Z", "Y")
    apply_transforms(obj)


def _bone(name: str, a, b, radius: float) -> list[bpy.types.Object]:
    """Capsule between two points: shaft plus joint spheres, ready to fuse."""
    start = Vector(a)
    end = Vector(b)
    delta = end - start
    length = max(delta.length, radius * 0.35)
    shaft = cylinder(name, radius, length, tuple((start + end) * 0.5), verts=10)
    _align_z(shaft, delta if delta.length > 1e-6 else Vector((0, 0, 1)))
    joint_a = uv_sphere(f"{name}-a", radius, tuple(start), 10, 8)
    joint_b = uv_sphere(f"{name}-b", radius * 0.92, tuple(end), 10, 8)
    return [shaft, joint_a, joint_b]


def _fuse_glove(name: str, parts: list[bpy.types.Object], mat, voxel: float) -> bpy.types.Object:
    glove = join_objects(name, parts)
    glove.name = name
    remesh = glove.modifiers.new("Remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = voxel
    remesh.use_smooth_shade = True
    set_active(glove)
    glove.select_set(True)
    bpy.ops.object.modifier_apply(modifier="Remesh")
    _keep_largest_island(glove)
    smooth = glove.modifiers.new("Smooth", "SMOOTH")
    smooth.factor = 0.32
    smooth.iterations = 3
    bpy.ops.object.modifier_apply(modifier="Smooth")
    dec = glove.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = 0.28
    bpy.ops.object.modifier_apply(modifier="Decimate")
    _keep_largest_island(glove)
    finish_object(glove, mat)
    shade_smooth(glove, 62.0)
    glove.name = name
    return glove


def _metaball_chain(mb, points: list[tuple[float, float, float]], radius: float, steps: int = 4) -> None:
    for i in range(len(points) - 1):
        a = points[i]
        b = points[i + 1]
        for s in range(steps + 1):
            t = s / steps
            co = tuple(a[k] + (b[k] - a[k]) * t for k in range(3))
            _mb_ball(mb, co, radius * (1.0 - 0.08 * t), 2.4)
        _mb_ball(mb, b, radius * 1.08, 2.6)


def _metaball_to_mesh(name: str, mb_obj: bpy.types.Object, mat) -> bpy.types.Object:
    set_active(mb_obj)
    mb_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    mesh = bpy.context.view_layer.objects.active
    mesh.name = name
    _keep_largest_island(mesh)
    finish_object(mesh, mat)
    shade_smooth(mesh, 50.0)
    return mesh


def _shaft_curl(handle: float, finger_r: float, angle: float, z: float) -> tuple[float, float, float]:
    """Point on a curl around a handle that runs along Blender Z. angle 0 is the palm side (-Y)."""
    radius = handle + finger_r * 1.02
    return (math.sin(angle) * radius, -math.cos(angle) * radius, z)


def _skin_sculpt(name: str, verts, edges, radii, root: int, mat) -> bpy.types.Object:
    """One continuous glove skin from a joint graph. Not a cluster of spheres."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, edges, [])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    skin = obj.modifiers.new("Skin", "SKIN")
    skin.use_smooth_shade = True
    skin.branch_smoothing = 0.0
    bpy.context.view_layer.update()
    data = obj.data.skin_vertices[0].data
    for i, (rx, ry) in enumerate(radii):
        data[i].radius = (rx, ry)
    data[root].use_root = True
    sub = obj.modifiers.new("Sub", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    set_active(obj)
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="Skin")
    bpy.ops.object.modifier_apply(modifier="Sub")
    finish_object(obj, mat)
    shade_smooth(obj, 42.0)
    obj.name = name
    return obj


def _hand_part(name: str, a, b, radius: float, mat) -> bpy.types.Object:
    start = Vector(a)
    end = Vector(b)
    delta = end - start
    length = max(delta.length, radius * 0.4)
    shaft = cylinder(name, radius, length, tuple((start + end) * 0.5), verts=10)
    _align_z(shaft, delta if delta.length > 1e-6 else Vector((0, 0, 1)))
    finish_object(shaft, mat)
    joint = uv_sphere(f"{name}-j", radius * 1.04, tuple(end), 10, 8)
    finish_object(joint, mat)
    return join_objects(name, [shaft, joint])


def _fuse_hand(name: str, parts: list[bpy.types.Object], mat) -> bpy.types.Object:
    glove = join_objects(name, parts)
    glove.name = name
    remesh = glove.modifiers.new("Remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.0026
    remesh.use_smooth_shade = True
    set_active(glove)
    glove.select_set(True)
    bpy.ops.object.modifier_apply(modifier="Remesh")
    _keep_largest_island(glove)
    smooth = glove.modifiers.new("Smooth", "SMOOTH")
    smooth.factor = 0.28
    smooth.iterations = 2
    bpy.ops.object.modifier_apply(modifier="Smooth")
    dec = glove.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = 0.32
    bpy.ops.object.modifier_apply(modifier="Decimate")
    _keep_largest_island(glove)
    finish_object(glove, mat)
    shade_smooth(glove, 46.0)
    glove.name = name
    return glove


def _skin_graph():
    verts: list[tuple[float, float, float]] = []
    edges: list[tuple[int, int]] = []
    radii: list[tuple[float, float]] = []

    def vert(co, rx: float, ry: float | None = None) -> int:
        verts.append(tuple(co))
        radii.append((rx, rx * 0.78 if ry is None else ry))
        return len(verts) - 1

    def edge(a: int, b: int) -> None:
        edges.append((a, b))

    return verts, edges, radii, vert, edge


def _tube_frame(tangent: Vector) -> tuple[Vector, Vector]:
    axis = tangent.normalized() if tangent.length > 1e-6 else Vector((0, 0, 1))
    up = Vector((0, 0, 1))
    if abs(axis.dot(up)) > 0.92:
        up = Vector((0, 1, 0))
    normal = axis.cross(up).normalized()
    bitangent = axis.cross(normal).normalized()
    return normal, bitangent


def _loft_tube(name: str, points: list[Vector], radii: list[tuple[float, float]], segs: int = 8) -> bpy.types.Object:
    """Elliptical rings along a finger or palm spine. Knuckles swell; tips taper."""
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, ...]] = []
    rings: list[list[int]] = []
    for i, point in enumerate(points):
        if i == 0:
            tangent = points[1] - points[0]
        elif i == len(points) - 1:
            tangent = points[-1] - points[-2]
        else:
            tangent = points[i + 1] - points[i - 1]
        normal, bitangent = _tube_frame(tangent)
        rx, ry = radii[i]
        ring = []
        for s in range(segs):
            ang = s / segs * math.tau
            co = point + normal * (math.cos(ang) * rx) + bitangent * (math.sin(ang) * ry)
            ring.append(len(verts))
            verts.append((co.x, co.y, co.z))
        rings.append(ring)
    for r in range(len(rings) - 1):
        for s in range(segs):
            a = rings[r][s]
            b = rings[r][(s + 1) % segs]
            c = rings[r + 1][s]
            d = rings[r + 1][(s + 1) % segs]
            faces.append((a, c, d, b))
    start = len(verts)
    verts.append(tuple(points[0]))
    end = len(verts)
    verts.append(tuple(points[-1]))
    for s in range(segs):
        faces.append((start, rings[0][(s + 1) % segs], rings[0][s]))
        faces.append((end, rings[-1][s], rings[-1][(s + 1) % segs]))
    return _mesh_obj(name, verts, faces)


def _fuse_sculpt(name: str, parts: list[bpy.types.Object], mat) -> bpy.types.Object:
    """Join lofted palm, fingers, and thumb. Keep finger gaps; do not voxel-fuse them shut."""
    glove = join_objects(name, parts)
    glove.name = name
    finish_object(glove, mat)
    shade_smooth(glove, 42.0)
    glove.name = name
    return glove


def _chain_parts(prefix: str, points: list[tuple[float, float, float]], radii: list[float]) -> list[bpy.types.Object]:
    parts: list[bpy.types.Object] = []
    for i in range(len(points) - 1):
        parts.extend(_bone(f"{prefix}-{i}", points[i], points[i + 1], radii[i]))
    tip = uv_sphere(f"{prefix}-tip", radii[-1] * 0.92, points[-1], 10, 8)
    parts.append(tip)
    return parts


def _knuckle_radii(base: float) -> list[tuple[float, float]]:
    """Proximal, knuckle swell, middle, knuckle, distal taper. Elliptical, not spheres."""
    scales = (1.02, 1.16, 0.94, 1.12, 0.88, 1.04, 0.78, 0.58)
    return [(base * s, base * s * 0.82) for s in scales]


def _weld_hand(name: str, parts: list[bpy.types.Object], mat) -> bpy.types.Object:
    """Join palm, wrist, fingers, and thumb. Finger gaps stay open so the grip reads as a hand."""
    glove = join_objects(name, parts)
    glove.name = name
    finish_object(glove, mat)
    shade_smooth(glove, 36.0)
    glove.name = name
    return glove


def _sculpt_shaft_grip(name: str, kind: str, mat) -> bpy.types.Object:
    """One welded glove: broad palm, wrist, four knuckled fingers curled on the handle, opposing thumb."""
    spec = _grip_spec(kind)
    finger_r = spec["finger"] * 0.78
    handle = spec["handle"]
    z0 = -0.32 if kind == "lantern" else (-0.02 if kind == "brush" else 0.0)
    palm_y = -(handle + 0.030)
    parts: list[bpy.types.Object] = []
    palm = _loft_tube(
        f"{name}-palm",
        [
            Vector((-0.046, palm_y + 0.004, z0 - 0.012)),
            Vector((-0.028, palm_y - 0.002, z0 - 0.002)),
            Vector((-0.008, palm_y - 0.006, z0 + 0.006)),
            Vector((0.012, palm_y - 0.006, z0 + 0.006)),
            Vector((0.030, palm_y - 0.002, z0 - 0.002)),
            Vector((0.046, palm_y + 0.004, z0 - 0.010)),
        ],
        [(0.010, 0.012), (0.015, 0.018), (0.018, 0.020), (0.018, 0.020), (0.015, 0.018), (0.010, 0.012)],
        segs=18,
    )
    parts.append(palm)
    wrist = _loft_tube(
        f"{name}-wrist",
        [
            Vector((0.0, palm_y + 0.004, z0 - 0.016)),
            Vector((0.0, palm_y + 0.003, z0 - 0.038)),
            Vector((0.0, palm_y + 0.002, z0 - 0.058)),
            Vector((0.0, palm_y + 0.001, z0 - 0.078)),
        ],
        [(0.022, 0.016), (0.020, 0.015), (0.019, 0.015), (0.018, 0.014)],
        segs=18,
    )
    parts.append(wrist)
    spreads = (-0.030, -0.010, 0.010, 0.030)
    reaches = (0.90, 1.0, 0.96, 0.84)
    for i, (sx, reach) in enumerate(zip(spreads, reaches)):
        radius = finger_r * (0.92 - i * 0.03)
        z = z0 + sx * 0.12
        points = [Vector((sx, palm_y + 0.004, z))]
        for angle in (0.35, 0.95 * reach, 1.55 * reach, 2.20 * reach, 2.85 * reach, 3.45 * reach, 4.05 * reach):
            points.append(Vector(_shaft_curl(handle, radius * 0.92, angle, z)))
        parts.append(_loft_tube(f"{name}-f{i}", points, _knuckle_radii(radius), segs=14))
    thumb_r = finger_r * 1.22
    thumb = _loft_tube(
        f"{name}-thumb",
        [
            Vector((-0.030, palm_y + 0.002, z0 + 0.002)),
            Vector((-(handle + 0.020), palm_y * 0.42, z0 + 0.012)),
            Vector((-(handle + 0.010), handle * 0.35, z0 + 0.022)),
            Vector((-handle * 0.20, handle + 0.004, z0 + 0.028)),
            Vector((handle * 0.42, handle * 0.22, z0 + 0.024)),
        ],
        _knuckle_radii(thumb_r)[:5],
        segs=14,
    )
    parts.append(thumb)
    return _weld_hand(name, parts, mat)


def _sculpt_compass_grip(name: str, mat) -> bpy.types.Object:
    """Palm cupped under the near rim, four fingers curled over the edge, thumb on the side."""
    parts: list[bpy.types.Object] = []
    palm = _loft_tube(
        f"{name}-palm",
        [
            Vector((-0.044, -0.118, -0.052)),
            Vector((-0.026, -0.132, -0.058)),
            Vector((-0.006, -0.142, -0.060)),
            Vector((0.014, -0.142, -0.060)),
            Vector((0.032, -0.130, -0.054)),
            Vector((0.046, -0.116, -0.046)),
        ],
        [(0.010, 0.011), (0.015, 0.016), (0.018, 0.018), (0.018, 0.018), (0.015, 0.016), (0.010, 0.011)],
        segs=16,
    )
    parts.append(palm)
    wrist = _loft_tube(
        f"{name}-wrist",
        [
            Vector((0.0, -0.112, -0.058)),
            Vector((0.0, -0.100, -0.086)),
            Vector((0.0, -0.090, -0.116)),
            Vector((0.0, -0.082, -0.146)),
        ],
        [(0.023, 0.018), (0.021, 0.017), (0.020, 0.016), (0.019, 0.015)],
        segs=16,
    )
    parts.append(wrist)
    for i, x in enumerate((-0.032, -0.011, 0.011, 0.032)):
        radius = 0.0082 * (1.02 - i * 0.03)
        points = [
            Vector((x, -0.136, -0.046)),
            Vector((x, -0.162, -0.028)),
            Vector((x, -0.176, -0.004)),
            Vector((x, -0.168, 0.020)),
            Vector((x * 0.98, -0.148, 0.036)),
            Vector((x * 0.96, -0.128, 0.032)),
            Vector((x * 0.94, -0.114, 0.016)),
            Vector((x * 0.92, -0.108, 0.002)),
        ]
        parts.append(_loft_tube(f"{name}-f{i}", points, _knuckle_radii(radius), segs=12))
    thumb = _loft_tube(
        f"{name}-thumb",
        [
            Vector((-0.030, -0.120, -0.050)),
            Vector((-0.050, -0.138, -0.024)),
            Vector((-0.056, -0.128, 0.004)),
            Vector((-0.042, -0.112, 0.020)),
            Vector((-0.026, -0.102, 0.010)),
        ],
        _knuckle_radii(0.0098)[:5],
        segs=12,
    )
    parts.append(thumb)
    return _weld_hand(name, parts, mat)


def _skin_shaft_grip(name: str, kind: str, mat) -> bpy.types.Object:
    """One continuous skin: palm, wrist cuff seat, four knuckled fingers, opposing thumb."""
    spec = _grip_spec(kind)
    handle = spec["handle"]
    finger_r = 0.0060 if kind == "brush" else 0.0064
    z0 = -0.32 if kind == "lantern" else (-0.018 if kind == "brush" else 0.0)
    palm_y = -(handle + 0.024)
    verts, edges, radii, vert, edge = _skin_graph()
    root = vert((0.0, palm_y + 0.008, z0 - 0.096), 0.0155, 0.0135)
    wrist = vert((0.0, palm_y + 0.006, z0 - 0.062), 0.0175, 0.0145)
    palm = vert((0.0, palm_y - 0.002, z0 - 0.006), 0.0235, 0.0155)
    edge(root, wrist)
    edge(wrist, palm)
    heel_l = vert((-0.030, palm_y + 0.001, z0 - 0.010), 0.0120, 0.0100)
    heel_r = vert((0.031, palm_y + 0.000, z0 - 0.008), 0.0115, 0.0096)
    edge(palm, heel_l)
    edge(palm, heel_r)
    thenar = vert((-0.018, palm_y - 0.006, z0 + 0.008), 0.0130, 0.0106)
    edge(palm, thenar)
    spreads = (-0.034, -0.012, 0.012, 0.034)
    reaches = (0.90, 1.0, 0.96, 0.84)
    for i, (sx, reach) in enumerate(zip(spreads, reaches)):
        radius = finger_r * (1.04 - i * 0.05)
        z = z0 + (0.022 - i * 0.015)
        prev = vert((sx, palm_y + 0.010, z), radius * 1.04, radius * 0.82)
        edge(palm, prev)
        for angle, scale in (
            (0.48, 1.12),
            (1.08 * reach, 0.88),
            (1.68 * reach, 1.10),
            (2.28 * reach, 0.84),
            (2.92 * reach, 1.04),
            (3.52 * reach, 0.74),
            (4.05 * reach, 0.54),
        ):
            nxt = vert(_shaft_curl(handle, radius, angle, z), radius * scale, radius * scale * 0.78)
            edge(prev, nxt)
            prev = nxt
    thumb_r = finger_r * 1.18
    prev = vert((-0.022, palm_y - 0.002, z0 + 0.006), thumb_r * 1.02, thumb_r * 0.84)
    edge(thenar, prev)
    for co, scale in (
        ((-(handle + 0.018), palm_y * 0.35, z0 + 0.016), 0.98),
        ((-(handle + 0.008), handle * 0.15, z0 + 0.024), 1.04),
        ((-handle * 0.15, handle + 0.006, z0 + 0.026), 0.86),
        ((handle * 0.55, handle * 0.18, z0 + 0.020), 0.64),
    ):
        nxt = vert(co, thumb_r * scale, thumb_r * scale * 0.80)
        edge(prev, nxt)
        prev = nxt
    glove = _skin_sculpt(name, verts, edges, radii, root, mat)
    glove.name = name
    return glove


def _skin_compass_grip(name: str, mat) -> bpy.types.Object:
    """Palm cupped under the near rim, fingers curled over the edge, thumb on the side."""
    verts, edges, radii, vert, edge = _skin_graph()
    root = vert((0.0, -0.078, -0.148), 0.0155, 0.0130)
    wrist = vert((0.004, -0.108, -0.108), 0.0175, 0.0145)
    palm = vert((0.006, -0.142, -0.062), 0.0240, 0.0155)
    edge(root, wrist)
    edge(wrist, palm)
    heel_l = vert((-0.022, -0.138, -0.058), 0.0125, 0.0105)
    heel_r = vert((0.030, -0.132, -0.054), 0.0120, 0.0100)
    edge(palm, heel_l)
    edge(palm, heel_r)
    for i, x in enumerate((-0.032, -0.011, 0.011, 0.032)):
        radius = 0.0060 * (1.04 - i * 0.035)
        prev = vert((x, -0.150, -0.046), radius * 1.05, radius * 0.82)
        edge(palm, prev)
        for co, scale in (
            ((x, -0.168, -0.028), 1.10),
            ((x, -0.178, -0.006), 0.90),
            ((x, -0.170, 0.016), 1.06),
            ((x * 0.98, -0.154, 0.030), 0.82),
            ((x * 0.96, -0.136, 0.026), 0.66),
            ((x * 0.94, -0.122, 0.012), 0.50),
        ):
            nxt = vert(co, radius * scale, radius * scale * 0.78)
            edge(prev, nxt)
            prev = nxt
    prev = vert((-0.020, -0.136, -0.052), 0.0086, 0.0070)
    edge(heel_l, prev)
    for co, scale in (
        ((-0.040, -0.150, -0.028), 1.02),
        ((-0.050, -0.142, -0.004), 0.92),
        ((-0.042, -0.126, 0.014), 0.74),
        ((-0.028, -0.114, 0.008), 0.56),
    ):
        nxt = vert(co, 0.0086 * scale, 0.0070 * scale)
        edge(prev, nxt)
        prev = nxt
    glove = _skin_sculpt(name, verts, edges, radii, root, mat)
    glove.name = name
    return glove


def _sculpt_glove(name: str, kind: str, mat) -> bpy.types.Object:
    if kind == "compass":
        return _skin_compass_grip(name, mat)
    return _skin_shaft_grip(name, kind, mat)


def build_diver_glove() -> None:
    """Four continuous grip poses, one per tool. Each pose is a single sculpted mesh plus a brass cuff."""
    m = mats()
    neo, brass = m["neoprene"], m["brass"]
    for kind in ("brush", "compass", "rubbing", "lantern"):
        glove = _sculpt_glove(f"glove_{kind}", kind, neo)
        if kind == "compass":
            cuff_r, cuff_loc, cuff_h = 0.020, (0.0, -0.078, -0.148), 0.018
        else:
            spec = _grip_spec(kind)
            cuff_r = 0.0185
            z0 = -0.32 if kind == "lantern" else (-0.018 if kind == "brush" else 0.0)
            palm_y = -(spec["handle"] + 0.024)
            cuff_loc = (0.0, palm_y + 0.008, z0 - 0.096)
            cuff_h = 0.018
        cuff = cylinder(f"cuff_{kind}", cuff_r, cuff_h, cuff_loc, verts=16)
        apply_transforms(cuff)
        _finish(cuff, brass, 0.0)
        shade_smooth(cuff)
        lip = torus(
            f"cufflip_{kind}",
            cuff_r,
            cuff_r * 0.16,
            (cuff_loc[0], cuff_loc[1], cuff_loc[2] + cuff_h * 0.42),
            major_seg=16,
            minor_seg=8,
        )
        _finish(lip, brass, 0.0)
        glove.name = f"glove_{kind}"


def _fin_blade(name: str, outline: Sequence[tuple[float, float, float]], thickness: float, mat) -> bpy.types.Object:
    """Thin tapered fin from a closed outline, extruded on X."""
    verts = []
    faces = []
    n = len(outline)
    for sx in (-0.5, 0.5):
        for x, y, z in outline:
            verts.append((x + sx * thickness, y, z))
    for i in range(1, n - 1):
        faces.append((0, i, i + 1))
        faces.append((n, n + i + 1, n + i))
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    obj = _mesh_obj(name, verts, faces)
    return _finish(obj, mat, 0.0)


def build_silver_fish() -> None:
    """Readable fish silhouette: elongated body, narrow peduncle, forked tail, counter-shading."""
    m = mats()
    _lathe(
        "fish-body",
        (
            (0.010, -0.26),
            (0.022, -0.16),
            (0.038, -0.04),
            (0.044, 0.06),
            (0.034, 0.16),
            (0.018, 0.24),
            (0.008, 0.30),
            (0.003, 0.34),
        ),
        12,
        m["silver"],
    )
    body = [o for o in bpy.context.scene.objects if o.name.startswith("fish-body")][-1]
    body.rotation_euler = (math.pi / 2, 0, 0)
    apply_transforms(body)
    body.scale = (0.55, 1.0, 1.15)
    apply_transforms(body)
    shade_smooth(body)
    parts = [body]
    parts.append(
        _fin_blade(
            "tail",
            ((0, -0.28, 0.0), (0, -0.52, 0.16), (0, -0.38, 0.0), (0, -0.52, -0.15)),
            0.006,
            m["silver"],
        )
    )
    parts.append(_fin_blade("dorsal", ((0, -0.02, 0.038), (0, 0.04, 0.092), (0, 0.14, 0.034)), 0.004, m["silver"]))
    parts.append(_fin_blade("pect-l", ((-0.014, 0.08, -0.004), (-0.058, 0.02, -0.014), (-0.016, -0.03, -0.006)), 0.003, m["silver"]))
    parts.append(_fin_blade("pect-r", ((0.014, 0.08, -0.004), (0.058, 0.02, -0.014), (0.016, -0.03, -0.006)), 0.003, m["silver"]))
    fish = join_objects("silver_fish", parts)
    fish.name = "silver_fish"
    _paint_countershade(fish, (0.22, 0.38, 0.48), (0.78, 0.86, 0.90))


def build_jellyfish() -> None:
    m = mats()
    bell = uv_sphere("bell", 0.16, (0, 0, 0.04), 16, 10)
    bell.scale = (1.0, 1.0, 0.62)
    apply_transforms(bell)
    _soften(bell, m["jelly"], 1)
    for i in range(6):
        ang = i * math.tau / 6
        _finish(
            cylinder(f"tent-{i}", 0.006, 0.22, (math.cos(ang) * 0.05, math.sin(ang) * 0.05, -0.1), verts=6),
            m["jelly"],
            0.0,
        )


def build_crab() -> None:
    m = mats()
    body = uv_sphere("carapace", 0.07, (0, 0, 0.03), 12, 8)
    body.scale = (1.25, 0.9, 0.45)
    apply_transforms(body)
    _soften(body, m["crab"], 1)
    for sx in (-1, 1):
        _finish(cylinder(f"claw-{sx}", 0.012, 0.05, (sx * 0.08, 0.05, 0.03), rot=(0.4, 0, sx * 0.6), verts=8), m["crab"], 0.0)
        for i in range(3):
            _finish(
                cylinder(f"leg-{sx}-{i}", 0.006, 0.07, (sx * 0.07, -0.02 + i * 0.025, 0.015), rot=(0.2, 0, sx * 1.1), verts=6),
                m["crab"],
                0.0,
            )


def build_sea_star() -> None:
    m = mats()
    _soften(uv_sphere("disk", 0.035, (0, 0, 0.012), 10, 6), m["star"], 1)
    for i in range(5):
        ang = i * math.tau / 5
        arm = uv_sphere(f"arm-{i}", 0.028, (math.cos(ang) * 0.05, math.sin(ang) * 0.05, 0.01), 8, 6)
        arm.scale = (1.6, 0.55, 0.35)
        arm.rotation_euler = (0, 0, ang)
        apply_transforms(arm)
        _soften(arm, m["star"], 1)


def build_barnacle() -> None:
    m = mats()
    for i, (x, y, s) in enumerate(((0, 0, 0.028), (0.03, 0.01, 0.02), (-0.02, 0.02, 0.018), (0.01, -0.025, 0.016))):
        _finish(cone(f"barn-{i}", s, s * 1.3, (x, y, s * 0.5), verts=8), m["barnacle"], 0.0)


def build_reef_shark() -> None:
    """Readable mid-distance shark: pointed snout, tall dorsal, crescent tail."""
    m = mats()
    _lathe(
        "shark-body",
        (
            (0.012, -0.42),
            (0.045, -0.28),
            (0.070, -0.08),
            (0.078, 0.08),
            (0.062, 0.24),
            (0.034, 0.38),
            (0.008, 0.48),
        ),
        12,
        m["shark"],
    )
    body = [o for o in bpy.context.scene.objects if o.name.startswith("shark-body")][-1]
    body.rotation_euler = (math.pi / 2, 0, 0)
    apply_transforms(body)
    body.scale = (0.72, 1.0, 0.62)
    apply_transforms(body)
    shade_smooth(body)
    parts = [body]
    parts.append(_fin_blade("dorsal", ((0, -0.04, 0.04), (0, 0.02, 0.18), (0, 0.12, 0.04)), 0.012, m["shark"]))
    parts.append(_fin_blade("pect-l", ((-0.04, 0.08, -0.01), (-0.20, 0.02, -0.03), (-0.05, -0.04, -0.015)), 0.010, m["shark"]))
    parts.append(_fin_blade("pect-r", ((0.04, 0.08, -0.01), (0.20, 0.02, -0.03), (0.05, -0.04, -0.015)), 0.010, m["shark"]))
    parts.append(_fin_blade("tail", ((0, -0.40, 0.0), (0, -0.54, 0.16), (0, -0.46, 0.0), (0, -0.50, -0.08)), 0.010, m["shark"]))
    shark = join_objects("reef_shark", parts)
    shark.name = "reef_shark"
    _paint_countershade(shark, (0.12, 0.16, 0.18), (0.55, 0.58, 0.56))


def _sky_roof(name: str, w: float, d: float, rise: float, loc, mat) -> None:
    curved_roof(name, w, d, rise, rise * 0.28, mat, loc, hip=True, thickness=0.14, tile_amp=0.0, underside=None, segs=(10, 8))


def build_skyline() -> None:
    """Cheap merged skyline just beyond the paifang: roofs, pagoda, city wall."""
    m = mats()
    sil = m["skyline"]
    # Blender +Y exports to Three −Z. Roofs sit in front of the wall so the gate view is layered.
    near = (
        (-12.5, 4.2, 8.6, 5.2, 4.4, 2.8),
        (-3.2, 5.0, 9.4, 5.6, 4.8, 3.0),
        (6.4, 4.6, 8.2, 5.0, 4.2, 2.7),
    )
    mid = (
        (-15.6, 9.4, 9.0, 5.4, 5.2, 3.6),
        (2.2, 10.2, 10.4, 6.0, 5.6, 3.8),
        (14.2, 9.6, 8.0, 4.8, 4.8, 3.4),
    )
    for band, roofs in (("near", near), ("mid", mid)):
        for i, (x, y, w, d, rise, body_h) in enumerate(roofs):
            _finish(cube(f"{band}-body-{i}", (w * 0.62, d * 0.55, body_h), (x, y, body_h * 0.5)), sil, 0.004)
            _sky_roof(f"{band}-roof-{i}", w, d, rise, (x, y, body_h + 0.15), sil)
            _finish(cube(f"{band}-ridge-{i}", (w * 0.42, 0.16, 0.26), (x, y, body_h + rise + 0.28)), sil, 0.0)
            for sx in (-1, 1):
                _finish(cube(f"{band}-chi-{i}-{sx}", (0.22, 0.14, 0.78), (x + sx * w * 0.20, y, body_h + rise + 0.62)), sil, 0.0)
    _finish(cube("wall-far", (46.0, 1.4, 4.6), (0, 16.8, 2.3)), sil, 0.008)
    for i in range(19):
        _finish(cube(f"merlon-far-{i}", (0.95, 1.5, 0.95), (-18.8 + i * 2.1, 16.8, 5.05)), sil, 0.0)
    z = 1.1
    for level in range(5):
        r = 2.15 - level * 0.24
        _finish(cube(f"pg-body-{level}", (r * 1.5, r * 1.5, 1.85), (11.4, 13.6, z + 0.95)), sil, 0.003)
        _sky_roof(f"pg-roof-{level}", r * 3.2, r * 3.2, 1.15, (11.4, 13.6, z + 1.9), sil)
        z += 2.25
    _finish(cone("pg-finial", 0.16, 1.55, (11.4, 13.6, z + 0.55), verts=6), sil, 0.0)
    _finish(cube("palace-body", (12.4, 7.2, 3.6), (-1.2, 14.8, 2.0)), sil, 0.006)
    _sky_roof("palace-roof", 15.2, 9.6, 5.4, (-1.2, 14.8, 3.7), sil)
    _finish(cube("palace-ridge", (7.2, 0.22, 0.32), (-1.2, 14.8, 8.4)), sil, 0.0)
    for sx in (-1, 1):
        _finish(cube(f"palace-chi-{sx}", (0.32, 0.18, 1.15), (-1.2 + sx * 3.3, 14.8, 8.95)), sil, 0.0)
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    joined = join_objects("skyline", meshes)
    joined.name = "skyline"


def build_compass() -> None:
    m = mats()
    brass, lacquer, stone = m["brass"], m["lacquer"], m["stone"]
    _finish(cylinder("disc", 0.16, 0.03, (0, 0, 0), verts=24), brass, 0.0)
    _finish(cylinder("inner", 0.12, 0.02, (0, 0, 0.02), verts=20), stone, 0.0)
    _finish(cube("needle", (0.02, 0.18, 0.01), (0, 0, 0.035)), lacquer, 0.0)
    _finish(torus("ring", 0.16, 0.012, (0, 0, 0.01), rot=(math.pi / 2, 0, 0), major_seg=20, minor_seg=8), brass, 0.0)


def build_rubbing_kit() -> None:
    m = mats()
    # Pad is the held cylinder, axis along Z, so the glove can wrap it.
    _finish(cylinder("pad", 0.028, 0.07, (0, 0, 0.0), verts=12), m["lacquer"], 0.0)
    _finish(cube("sheet", (0.15, 0.20, 0.006), (0.0, 0.12, 0.01)), m["lantern"], 0.0)


def build_roof_tile() -> None:
    _finish(cube("tile", (0.28, 0.18, 0.04), (0, 0, 0.02), (0.3, 0.1, 0.4)), mats()["tile"], 0.004)


def build_palace_gate() -> None:
    m = mats()
    stone, lacquer, tile = m["stone"], m["lacquer"], m["tile"]
    for sx in (-1, 1):
        _finish(cube(f"pier-{sx}", (1.4, 1.6, 4.6), (sx * 2.4, 0, 2.3)), stone, 0.02)
    _finish(cube("lintel", (6.4, 1.5, 0.7), (0, 0, 4.7)), stone, 0.02)
    curved_roof("gate-roof", 7.4, 2.4, 0.85, 0.4, tile, (0, 0, 5.08), hip=True, thickness=0.24, underside=stone)
    eave_course("gate", 7.0, 2.2, 5.2, tile, stone)
    roof_ornaments("gate", 5.2, 2.2, 5.9, tile, m["bronze"])
    lattice_panel("gdoor-l", 1.4, 3.0, (-0.8, 0.7, 1.7), lacquer, False)
    lattice_panel("gdoor-r", 1.4, 3.0, (0.8, 0.7, 1.7), lacquer, True)


JOBS = [
    ("city/hall_xieshan.glb", lambda: build_hall("xieshan")),
    ("city/hall_wudian.glb", lambda: build_hall("wudian")),
    ("city/palace_hall.glb", build_palace_hall),
    ("city/paifang.glb", build_paifang),
    ("city/city_wall.glb", build_city_wall),
    ("city/stone_bridge.glb", build_bridge),
    ("city/pagoda.glb", build_pagoda),
    ("city/bell_tower.glb", build_bell_tower),
    ("city/stone_lion.glb", build_stone_lion),
    ("city/stele.glb", build_stele),
    ("city/bronze_bell.glb", build_bronze_bell),
    ("city/bell_rack.glb", build_bell_rack),
    ("city/mallet.glb", build_mallet),
    ("city/diver_glove.glb", build_diver_glove),
    ("city/ding.glb", build_ding),
    ("city/lantern.glb", build_lantern),
    ("city/diving_bell.glb", build_diving_bell),
    ("city/research_junk.glb", build_research_junk),
    ("city/bagua_ring.glb", build_bagua_ring),
    ("city/bronze_mirror.glb", build_bronze_mirror),
    ("city/celadon_vase.glb", build_celadon_vase),
    ("city/jade_bi.glb", build_jade_bi),
    ("city/fragment_ding.glb", lambda: build_fragment_from_vessel("ding", 0)),
    ("city/fragment_ding_b.glb", lambda: build_fragment_from_vessel("ding", 1)),
    ("city/fragment_ding_c.glb", lambda: build_fragment_from_vessel("ding", 2)),
    ("city/fragment_vase.glb", lambda: build_fragment_from_vessel("vase", 0)),
    ("city/fragment_vase_b.glb", lambda: build_fragment_from_vessel("vase", 1)),
    ("city/fragment_vase_c.glb", lambda: build_fragment_from_vessel("vase", 2)),
    ("city/fragment_bi.glb", lambda: build_fragment_from_vessel("bi", 0)),
    ("city/fragment_bi_b.glb", lambda: build_fragment_from_vessel("bi", 1)),
    ("city/restoration_table.glb", build_restoration_table),
    ("city/museum_shelf.glb", build_museum_shelf),
    ("city/brush_tool.glb", build_brush),
    ("city/compass_tool.glb", build_compass),
    ("city/rubbing_kit.glb", build_rubbing_kit),
    ("city/roof_tile.glb", build_roof_tile),
    ("city/palace_gate.glb", build_palace_gate),
    ("city/silver_fish.glb", build_silver_fish),
    ("city/jellyfish.glb", build_jellyfish),
    ("city/crab.glb", build_crab),
    ("city/sea_star.glb", build_sea_star),
    ("city/barnacle.glb", build_barnacle),
    ("city/reef_shark.glb", build_reef_shark),
    ("city/skyline.glb", build_skyline),
]
