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

from common import (
    add_bevel,
    add_subsurf,
    apply_transforms,
    cone,
    cube,
    cylinder,
    finish_object,
    join_objects,
    make_material,
    make_pbr_material,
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
        "tile": make_pbr_material("CityTile", MAPS["tile"], metallic=0.05, roughness=0.42, tint=(0.78, 0.80, 0.74)),
        "lantern": make_pbr_material("CityLantern", MAPS["lantern"], metallic=0.0, roughness=0.62, tint=(1.0, 0.86, 0.55), emission_strength=1.8),
        "jade": make_pbr_material("CityJade", MAPS["jade"], metallic=0.05, roughness=0.28, tint=(0.85, 1.0, 0.9)),
        "celadon": make_pbr_material("CityCeladon", MAPS["celadon"], metallic=0.04, roughness=0.22, tint=(0.78, 0.96, 0.86)),
        "rope": make_pbr_material("CityRope", MAPS["lacquer"], metallic=0.0, roughness=0.86, tint=(0.55, 0.42, 0.28)),
        "brass": make_pbr_material("CityBrass", MAPS["bronze"], metallic=0.9, roughness=0.28, tint=(1.05, 0.88, 0.45)),
        "plaque": make_pbr_material("CityPlaque", MAPS["plaque"], metallic=0.02, roughness=0.7, tint=(1, 1, 1)),
        "wood": make_pbr_material("CityWood", MAPS["lacquer"], metallic=0.02, roughness=0.62, tint=(0.62, 0.44, 0.28)),
        "bristle": make_material("CityBristle", (0.55, 0.46, 0.32), roughness=0.92),
        "mural": make_pbr_material("CityMural", MAPS.get("mural", MAPS["plaque"]), metallic=0.0, roughness=0.78, tint=(1, 1, 1)),
        "mirror": make_material("CityMirrorFace", (0.78, 0.62, 0.32), metallic=1.0, roughness=0.06),
        "neoprene": make_material("CityNeoprene", (0.07, 0.08, 0.09), roughness=0.78),
        "leather": make_material("CityLeather", (0.12, 0.09, 0.07), roughness=0.62),
        "gold": make_material("CityKintsugi", (0.86, 0.68, 0.22), metallic=1.0, roughness=0.28),
        "plaster": make_material("CityPlaster", (0.62, 0.56, 0.46), roughness=0.86),
        "soffit": make_material("CitySoffit", (0.55, 0.42, 0.30), roughness=0.7),
        "silt": make_material("CitySilt", (0.28, 0.26, 0.18), roughness=0.94),
        "silver": make_material("CitySilverFish", (0.62, 0.66, 0.68), metallic=0.35, roughness=0.32),
        "jelly": make_material("CityJelly", (0.72, 0.86, 0.9), roughness=0.18, alpha=0.42, transmission=0.55),
        "crab": make_material("CityCrab", (0.42, 0.22, 0.14), roughness=0.62),
        "star": make_material("CitySeaStar", (0.55, 0.28, 0.16), roughness=0.7),
        "barnacle": make_material("CityBarnacle", (0.72, 0.7, 0.62), roughness=0.78),
        "shark": make_material("CityShark", (0.18, 0.22, 0.24), roughness=0.55),
    }


def _finish(obj: bpy.types.Object, mat: bpy.types.Material, bevel: float = 0.012) -> bpy.types.Object:
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    return finish_object(obj, mat)


def dougong(name: str, loc: Sequence[float], scale: float, mat: bpy.types.Material) -> bpy.types.Object:
    parts = []
    x, y, z = loc
    parts.append(_finish(cube(f"{name}-dou", (0.26 * scale, 0.26 * scale, 0.12 * scale), (x, y, z)), mat, 0.006))
    parts.append(_finish(cube(f"{name}-gong", (0.78 * scale, 0.12 * scale, 0.08 * scale), (x, y, z + 0.10 * scale)), mat, 0.005))
    parts.append(_finish(cube(f"{name}-gong2", (0.12 * scale, 0.62 * scale, 0.08 * scale), (x, y, z + 0.18 * scale)), mat, 0.005))
    parts.append(_finish(cube(f"{name}-sheng", (0.18 * scale, 0.18 * scale, 0.08 * scale), (x, y, z + 0.26 * scale)), mat, 0.005))
    for i, dx in enumerate((-0.28, 0.28)):
        parts.append(_finish(cube(f"{name}-arm-{i}", (0.10 * scale, 0.10 * scale, 0.10 * scale), (x + dx * scale, y, z + 0.16 * scale)), mat, 0.004))
    return join_objects(name, parts)


def _roof_z(x: float, y: float, hw: float, hd: float, rise: float, eave: float, hip: bool, tile_amp: float = 0.038) -> float:
    nx = abs(x) / max(hw, 1e-4)
    ny = abs(y) / max(hd, 1e-4)
    ridge = (1.0 - max(ny, nx * 0.15)) if hip else (1.0 - ny * 0.88)
    z = rise * (max(ridge, 0.0) ** 0.92)
    edge = max(nx, ny)
    z += eave * (edge ** 1.7)
    z += eave * 1.55 * ((nx * ny) ** 1.15)
    z -= 0.04 * math.sin(nx * math.pi) * (1.0 - ny)
    z += tile_amp * math.sin((x + 8.0) * 13.5) * (0.35 + 0.65 * ny)
    z += tile_amp * 0.52 * math.sin((y + 4.0) * 15.0)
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
    tile_amp: float = 0.038,
    underside: bpy.types.Material | None = None,
) -> bpy.types.Object:
    """Solid roof volume: tiled top, boarded underside, closed eave rim."""
    segs_x = 30
    segs_y = 22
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
    _finish(cube(f"{prefix}-zhengji", (width * 0.62, 0.22, 0.28), (0, 0, z)), tile, 0.008)
    _finish(cube(f"{prefix}-ji-cap", (width * 0.58, 0.12, 0.08), (0, 0, z + 0.16)), tile, 0.004)
    for sx in (-1, 1):
        body = uv_sphere(f"{prefix}-chiwen-{sx}", 0.2, (sx * width * 0.30, 0, z + 0.22), 12, 8)
        body.scale = (0.85, 0.48, 1.15)
        apply_transforms(body)
        _finish(body, bronze, 0.0)
        _finish(cone(f"{prefix}-horn-{sx}", 0.055, 0.34, (sx * width * 0.30, -0.06, z + 0.52), rot=(0.45, 0, 0), verts=7), bronze, 0.0)
        _finish(cube(f"{prefix}-chi-tail-{sx}", (0.16, 0.28, 0.1), (sx * width * 0.26, 0.12, z + 0.08)), bronze, 0.004)
        for i, t in enumerate((0.14, 0.20, 0.26, 0.32, 0.38)):
            beast = uv_sphere(f"{prefix}-beast-{sx}-{i}", 0.055, (sx * width * t, 0.02, z - 0.02 - i * 0.07), 8, 6)
            beast.scale = (0.7, 0.55, 1.15)
            apply_transforms(beast)
            _finish(beast, tile, 0.0)
        _finish(cube(f"{prefix}-chui-{sx}", (0.14, 0.14, depth * 0.42), (sx * width * 0.46, 0, z - 0.55), (0.62 * sx, 0, 0)), tile, 0.004)
        _finish(cube(f"{prefix}-qiang-{sx}", (0.1, depth * 0.28, 0.1), (sx * width * 0.42, depth * 0.18, z - 0.72), (0.4, 0.35 * sx, 0)), tile, 0.003)


def eave_course(prefix: str, width: float, depth: float, z: float, tile, wood) -> None:
    """筒瓦 / 板瓦 drip ends and 飞椽 tips so tile rows read from below."""
    count = max(8, int(width / 0.52))
    for i in range(count):
        x = -width * 0.46 + i * (width * 0.92 / max(1, count - 1))
        for sy, y in ((1, depth * 0.48), (-1, -depth * 0.48)):
            barrel = cylinder(f"{prefix}-tong-{sy}-{i}", 0.055, 0.22, (x, y, z), rot=(math.pi / 2, 0, 0), verts=8)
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
        _finish(cube(f"{name}-open", (w * 0.82, 0.02, h * 0.78), (x, y + 0.02, z)), mat, 0.0)
        cols, rows = 4, 5
        for i in range(cols):
            px = x - w * 0.34 + i * (w * 0.68 / max(1, cols - 1))
            _finish(cube(f"{name}-v{i}", (0.028, 0.03, h * 0.74), (px, y + 0.03, z)), mat, 0.0)
        for j in range(rows):
            if broken and j == 2:
                continue
            pz = z - h * 0.32 + j * (h * 0.64 / max(1, rows - 1))
            _finish(cube(f"{name}-h{j}", (w * 0.74, 0.03, 0.028), (x, y + 0.03, pz)), mat, 0.0)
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
                _finish(cube(f"{name}-lv-{i}-{k}", (0.03, 0.025, height * 0.4), (x + 0.07, py - span * 0.22 + k * span * 0.22, z + 0.12)), wood, 0.0)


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
        for sy, y in enumerate((-d * 0.38, d * 0.40)):
            col = cylinder(f"col-{i}-{sy}", 0.22, h + 0.08, (x, y, 0.72 + h * 0.5), verts=16)
            _finish(col, lacquer, 0.008)
            base = cylinder(f"colbase-{i}-{sy}", 0.32, 0.18, (x, y, 0.82), verts=12)
            _finish(base, stone, 0.006)
            _finish(cylinder(f"colcap-{i}-{sy}", 0.26, 0.1, (x, y, 0.72 + h - 0.02), verts=12), wood, 0.0)
    beam = cube("efang", (w * 0.94, 0.2, 0.26), (0, d * 0.40, 0.72 + h - 0.02))
    _finish(beam, lacquer, 0.008)
    beam_b = cube("efang-b", (w * 0.94, 0.2, 0.26), (0, -d * 0.38, 0.72 + h - 0.02))
    _finish(beam_b, lacquer, 0.008)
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
        dougong(f"dg-f-{i}", (x, d * 0.50, efang_top), 1.15, wood)
        dougong(f"dg-b-{i}", (x, -d * 0.48, efang_top), 1.15, wood)
    for sx in (-1, 1):
        dougong(f"dg-c-{sx}", (sx * w * 0.46, d * 0.40, efang_top), 1.05, wood)
    dougong_top = efang_top + 0.34
    roof_z = dougong_top - 0.42
    _finish(cube("bearing-f", (w * 0.96, 0.28, 0.22), (0, d * 0.48, dougong_top + 0.02)), wood, 0.004)
    _finish(cube("bearing-b", (w * 0.96, 0.28, 0.22), (0, -d * 0.46, dougong_top + 0.02)), wood, 0.004)
    _finish(cube("liaoyan-f", (w * 0.98, 0.22, 0.18), (0, d * 0.52, dougong_top - 0.02)), wood, 0.004)
    _finish(cube("liaoyan-b", (w * 0.98, 0.22, 0.18), (0, -d * 0.50, dougong_top - 0.02)), wood, 0.004)
    rafters("hall", w + 1.6, d + 1.4, roof_z - 0.44, wood)
    for i, x in enumerate(xs):
        _finish(cube(f"brace-f-{i}", (0.1, 0.1, 0.42), (x, d * 0.52, dougong_top + 0.08)), wood, 0.0)
        _finish(cube(f"brace-b-{i}", (0.1, 0.1, 0.42), (x, -d * 0.50, dougong_top + 0.08)), wood, 0.0)
    _finish(cube("fascia-f", (w + 2.4, 0.16, 0.22), (0, d * 0.62, roof_z + 0.16)), wood, 0.004)
    curved_roof("roof", w + 3.0, d + 2.8, 1.85, 0.28, tile, (0, 0, roof_z), hip=(kind != "xieshan"), thickness=0.36, underside=wood)
    eave_course("hall", w + 2.6, d + 2.4, roof_z + 0.12, tile, wood)
    if kind == "xieshan":
        for sx in (-1, 1):
            gable = cube(f"gable-{sx}", (0.16, d * 0.42, 1.45), (sx * w * 0.46, 0, roof_z + 0.85))
            _finish(gable, lacquer, 0.006)
            _finish(cube(f"gable-base-{sx}", (0.2, d * 0.5, 0.7), (sx * w * 0.46, 0, roof_z + 0.28)), stone, 0.006)
            curved_roof(f"xie-{sx}", 2.2, d * 0.74, 0.5, 0.24, tile, (sx * (w * 0.42), 0, roof_z + 0.18), hip=True, thickness=0.2, underside=wood)
            dougong(f"dg-xie-{sx}", (sx * w * 0.42, 0, roof_z + 0.02), 0.9, wood)
    roof_ornaments("hall", w, d, roof_z + 1.85, tile, bronze)
    for i, (x, y) in enumerate(((-1.6, 1.1), (2.2, -0.7), (0.3, 1.8))):
        hole = cube(f"missing-{i}", (0.55, 0.4, 0.08), (x, y, roof_z + 1.15))
        _finish(hole, stone, 0.0)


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
        dougong(f"dg-{i}", (x, 0, 5.85), 1.15, stone)
        dougong(f"dg-b-{i}", (x, -0.15, 5.85), 0.9, stone)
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
    for i, z in enumerate((0.16, 0.34, 0.52)):
        _finish(cube(f"step-{i}", (3.0, 0.4, 0.16), (0, d * 0.5 + 1.3 - i * 0.3, z)), stone, 0.006)
    wall_z = 0.65 + h * 0.5
    framed_wall("p-back", w * 0.92, h, (0, -d * 0.46, wall_z), "x", stone, lacquer, wood, 5)
    framed_wall("p-side-l", d * 0.9, h, (-w * 0.46, 0, wall_z), "y", stone, lacquer, wood, 4)
    framed_wall("p-side-r", d * 0.9, h, (w * 0.46, 0, wall_z), "y", stone, lacquer, wood, 4)
    # open front colonnade, lattice only in the side bays
    framed_wall("p-front", w * 0.92, h, (0, d * 0.46, wall_z), "x", stone, lacquer, wood, 5, doorway=2.6)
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
    _finish(cube("throne-seat", (1.35, 0.78, 0.16), (0, -3.25, 1.6)), lacquer, 0.006)
    _finish(cube("throne-back", (1.35, 0.12, 1.15), (0, -3.58, 2.2)), lacquer, 0.006)
    _finish(cube("throne-arm-l", (0.12, 0.7, 0.42), (-0.62, -3.25, 1.86)), lacquer, 0.004)
    _finish(cube("throne-arm-r", (0.12, 0.7, 0.42), (0.62, -3.25, 1.86)), lacquer, 0.004)
    _finish(cube("screen", (3.0, 0.12, 2.4), (0, -4.2, 2.25)), wood, 0.008)
    _finish(cube("screen-frame", (3.2, 0.08, 2.55), (0, -4.26, 2.25)), lacquer, 0.004)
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
    for i, (x, y, s) in enumerate(((-3.2, 2.2, 0.7), (3.4, 1.4, 0.55), (1.6, -2.4, 0.62), (-1.2, -1.8, 0.48))):
        pile = uv_sphere(f"silt-{i}", s, (x, y, 0.78), 10, 6)
        pile.scale = (1.3, 1.0, 0.28)
        apply_transforms(pile)
        _finish(pile, m["silt"], 0.0)
    # hanging lanterns
    for i, (x, y) in enumerate(((-2.2, -1.2), (2.2, -1.2), (0.0, 1.4), (-3.4, 1.6), (3.4, 1.6))):
        body = cylinder(f"plantern-{i}", 0.16, 0.28, (x, y, 3.5), verts=10)
        _finish(body, m["lantern"], 0.0)
        _finish(cylinder(f"pcord-{i}", 0.015, 0.7, (x, y, 4.0), verts=6), m["rope"], 0.0)
    efang_top = 0.65 + h + 0.08
    for ix, x in enumerate((-4.2, -1.4, 1.4, 4.2)):
        dougong(f"pdg-f-{ix}", (x, d * 0.48, efang_top), 1.05, wood)
        dougong(f"pdg-b-{ix}", (x, -d * 0.46, efang_top), 1.05, wood)
    dougong_top = efang_top + 0.32
    roof_z = dougong_top - 0.18
    _finish(cube("p-liaoyan", (w * 0.98, 0.22, 0.18), (0, d * 0.50, dougong_top - 0.02)), wood, 0.004)
    rafters("palace", w + 1.8, d + 1.6, roof_z - 0.46, wood)
    curved_roof("proof", w + 3.2, d + 3.0, 1.95, 0.30, tile, (0, 0, roof_z), hip=True, thickness=0.38, underside=wood)
    eave_course("palace", w + 2.8, d + 2.6, roof_z + 0.12, tile, wood)
    roof_ornaments("palace", w, d, roof_z + 1.95, tile, bronze)
    for i, (x, y) in enumerate(((-1.6, 0.8), (1.8, -1.1), (0.2, 2.2))):
        _finish(cube(f"hole-{i}", (0.85, 0.7, 0.05), (x, y, roof_z + 1.15)), stone, 0.0)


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
    m = mats()
    stone, lacquer, tile = m["stone"], m["lacquer"], m["tile"]
    _finish(cylinder("podium", 3.2, 0.5, (0, 0, 0.25), verts=8), stone, 0.02)
    z = 0.5
    for level in range(5):
        radius = 2.35 - level * 0.28
        height = 2.15 - level * 0.08
        _finish(cylinder(f"body-{level}", radius, height, (0, 0, z + height * 0.5), verts=8), lacquer, 0.015)
        for k in range(8):
            ang = k * math.pi / 4
            dougong(f"dg-{level}-{k}", (math.cos(ang) * (radius + 0.05), math.sin(ang) * (radius + 0.05), z + height - 0.08), 0.72, lacquer)
        curved_roof(f"roof-{level}", radius * 2.7, radius * 2.7, 0.72, 0.38, tile, (0, 0, z + height + 0.02), hip=True, thickness=0.22, underside=lacquer)
        if level % 2 == 0:
            eave_course(f"pagoda-{level}", radius * 2.5, radius * 2.5, z + height + 0.16, tile, lacquer)
        z += height + 0.55
    _finish(cone("finial", 0.18, 1.1, (0, 0, z + 0.4), verts=8), m["brass"], 0.0)


def build_bell_tower() -> None:
    m = mats()
    stone, lacquer, tile, bronze = m["stone"], m["lacquer"], m["tile"], m["bronze"]
    _finish(cube("podium", (6.2, 6.2, 0.5), (0, 0, 0.25)), stone, 0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            _finish(cylinder(f"col-{sx}-{sy}", 0.2, 5.4, (sx * 2.2, sy * 2.2, 3.0), verts=10), lacquer, 0.01)
            dougong(f"dg-{sx}-{sy}", (sx * 2.2, sy * 2.2, 5.55), 0.8, lacquer)
    _finish(cube("beam", (5.2, 5.2, 0.22), (0, 0, 5.7)), lacquer, 0.01)
    curved_roof("roof", 7.2, 7.2, 1.15, 0.48, tile, (0, 0, 5.82), hip=True, thickness=0.26, underside=lacquer)
    eave_course("bt", 6.8, 6.8, 5.95, tile, lacquer)
    roof_ornaments("bt", 5.4, 5.4, 6.95, tile, bronze)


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


def build_fragment_from_vessel(kind: str, piece: int) -> None:
    if kind == "ding":
        build_ding()
        mat_name = "ding"
    elif kind == "vase":
        build_celadon_vase()
        mat_name = "vase"
    else:
        build_jade_bi()
        mat_name = "bi"
    obj = _join_scene(f"{mat_name}-src")
    # keep a curved slice so the fragment shows rim / belly / foot
    if kind == "bi":
        if piece == 0:
            _bisect_keep(obj, (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), False)
        else:
            _bisect_keep(obj, (0.0, 0.0, 0.0), (-1.0, 0.0, 0.0), False)
    elif kind == "ding" and piece == 0:
        _bisect_keep(obj, (0.0, 0.0, 0.78), (0.0, 0.0, 1.0), False)
    elif kind == "ding" and piece == 1:
        _bisect_keep(obj, (0.0, 0.0, 0.62), (0.2, 0.0, 1.0), False)
        _bisect_keep(obj, (0.0, 0.0, 0.42), (0.0, 0.0, -1.0), False)
    elif kind == "ding":
        _bisect_keep(obj, (0.0, 0.0, 0.7), (0.0, 0.0, -1.0), False)
        _bisect_keep(obj, (0.0, 0.0, 0.46), (0.0, 0.0, 1.0), False)
    elif piece == 0:
        _bisect_keep(obj, (0.0, 0.0, 0.72), (0.0, 0.0, 1.0), False)
    elif piece == 1:
        _bisect_keep(obj, (0.0, 0.0, 0.55), (0.15, 0.0, 1.0), False)
    else:
        _bisect_keep(obj, (0.0, 0.0, 0.58), (0.0, 0.0, -1.0), False)
    if len(obj.data.polygons) < 8:
        # retry the opposite half before falling back to a curved vessel slice
        if kind == "bi":
            _bisect_keep(obj, (0.0, 0.0, 0.0), (1.0 if piece == 0 else -1.0, 0.0, 0.0), True)
        elif piece == 0:
            _bisect_keep(obj, (0.0, 0.0, 0.55), (0.0, 0.0, 1.0), False)
        elif piece == 1:
            _bisect_keep(obj, (0.0, 0.0, 0.0), (-1.0, 0.2, 0.0), False)
        else:
            _bisect_keep(obj, (0.0, 0.0, 0.32), (0.0, 0.0, -1.0), False)
    if len(obj.data.polygons) < 8:
        if kind == "ding":
            build_ding()
        elif kind == "vase":
            build_celadon_vase()
        else:
            build_jade_bi()
        obj = _join_scene(f"{mat_name}-fallback")
        _bisect_keep(obj, (0.05, 0.0, 0.4), (0.7, 0.1, 0.4), False)
    obj.name = f"fragment-{mat_name}-{piece}"
    shade_smooth(obj, 55.0)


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
        48,
        jade,
    )
    for ring, rad in enumerate((0.20, 0.30)):
        count = 10 + ring * 6
        for i in range(count):
            ang = i / count * math.tau
            for side in (-1, 1):
                grain = uv_sphere(
                    f"gu-{ring}-{i}-{side}",
                    0.011,
                    (math.cos(ang) * rad, math.sin(ang) * rad, side * 0.02),
                    6,
                    4,
                )
                _finish(grain, jade, 0.0)


def build_lantern() -> None:
    m = mats()
    paper, brass, rope = m["lantern"], m["brass"], m["rope"]
    _finish(cylinder("paper", 0.22, 0.42, (0, 0, 0.0), verts=12), paper, 0.0)
    _finish(cylinder("cap-t", 0.16, 0.06, (0, 0, 0.24), verts=10), brass, 0.0)
    _finish(cylinder("cap-b", 0.16, 0.06, (0, 0, -0.24), verts=10), brass, 0.0)
    _finish(cylinder("cord", 0.015, 0.35, (0, 0, 0.44), verts=6), rope, 0.0)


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
    m = mats()
    wood, brass = m["wood"], m["brass"]
    _finish(cylinder("handle", 0.011, 0.22, (0, 0, -0.02), verts=12), wood, 0.0)
    _finish(cylinder("ferrule", 0.015, 0.032, (0, 0, 0.10), verts=12), brass, 0.0)
    tuft = uv_sphere("bristle", 0.026, (0, 0, 0.155), 12, 8)
    tuft.scale = (0.7, 0.7, 1.7)
    _finish(tuft, m["bristle"], 0.0)
    for i, ang in enumerate((0.0, 1.2, 2.4, 3.6, 4.8)):
        strand = cylinder(f"hair-{i}", 0.003, 0.07, (math.cos(ang) * 0.01, math.sin(ang) * 0.01, 0.17), verts=5)
        _finish(strand, m["bristle"], 0.0)


def build_diver_glove() -> None:
    """Five-finger neoprene glove curled around a tool handle. Smooth, not boxed."""
    m = mats()
    neo, leather, brass = m["neoprene"], m["leather"], m["brass"]
    palm = cube("palm", (0.074, 0.092, 0.034), (0.0, 0.0, 0.0))
    _soften(palm, neo, 2)
    back = cube("back", (0.066, 0.08, 0.012), (0.0, -0.004, 0.018))
    _soften(back, leather, 2)
    fingers = ((-0.027, 0.046), (-0.009, 0.054), (0.009, 0.052), (0.027, 0.042))
    for i, (x, length) in enumerate(fingers):
        prox = cylinder(f"finger-{i}", 0.0092, length * 0.55, (x, 0.05, -0.002), rot=(0.62, 0, 0), verts=12)
        apply_transforms(prox)
        _soften(prox, neo, 1)
        mid = cylinder(f"finger-mid-{i}", 0.0082, length * 0.42, (x, 0.072, -0.018), rot=(1.15, 0, 0), verts=12)
        apply_transforms(mid)
        _soften(mid, neo, 1)
        tip = uv_sphere(f"tip-{i}", 0.008, (x, 0.078, -0.034), 10, 8)
        _soften(tip, leather, 1)
    thumb = cylinder("thumb", 0.0105, 0.04, (-0.044, 0.01, -0.004), rot=(0.35, 0.15, 0.95), verts=12)
    apply_transforms(thumb)
    _soften(thumb, neo, 1)
    thumb_tip = uv_sphere("thumb-tip", 0.011, (-0.056, 0.028, -0.02), 10, 8)
    _soften(thumb_tip, leather, 1)
    cuff = cylinder("cuff", 0.047, 0.026, (0.0, -0.064, 0.0), rot=(math.pi / 2, 0, 0), verts=24)
    apply_transforms(cuff)
    _finish(cuff, brass, 0.0)
    shade_smooth(cuff)
    wrist = cylinder("wrist", 0.038, 0.034, (0.0, -0.044, 0.0), rot=(math.pi / 2, 0, 0), verts=18)
    apply_transforms(wrist)
    _soften(wrist, neo, 1)


def build_silver_fish() -> None:
    m = mats()
    body = uv_sphere("body", 0.09, (0, 0, 0), 14, 10)
    body.scale = (0.42, 1.15, 0.55)
    apply_transforms(body)
    _soften(body, m["silver"], 1)
    tail = cone("tail", 0.05, 0.08, (0, -0.12, 0), rot=(math.pi / 2, 0, 0), verts=8)
    _finish(tail, m["silver"], 0.0)
    _finish(cube("dorsal", (0.008, 0.05, 0.035), (0, 0.01, 0.045)), m["silver"], 0.0)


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
    m = mats()
    body = uv_sphere("body", 0.18, (0, 0, 0), 14, 8)
    body.scale = (0.38, 1.6, 0.42)
    apply_transforms(body)
    _soften(body, m["shark"], 1)
    _finish(cube("dorsal", (0.02, 0.12, 0.14), (0, 0.02, 0.12)), m["shark"], 0.0)
    tail = cone("tail", 0.08, 0.16, (0, -0.32, 0.02), rot=(math.pi / 2, 0, 0), verts=8)
    _finish(tail, m["shark"], 0.0)


def build_compass() -> None:
    m = mats()
    brass, lacquer, stone = m["brass"], m["lacquer"], m["stone"]
    _finish(cylinder("disc", 0.16, 0.03, (0, 0, 0), verts=24), brass, 0.0)
    _finish(cylinder("inner", 0.12, 0.02, (0, 0, 0.02), verts=20), stone, 0.0)
    _finish(cube("needle", (0.02, 0.18, 0.01), (0, 0, 0.035)), lacquer, 0.0)
    _finish(torus("ring", 0.16, 0.012, (0, 0, 0.01), rot=(math.pi / 2, 0, 0), major_seg=20, minor_seg=8), brass, 0.0)


def build_rubbing_kit() -> None:
    m = mats()
    _finish(cube("sheet", (0.16, 0.22, 0.006), (0, 0, 0.01)), m["lantern"], 0.0)
    _finish(cylinder("pad", 0.035, 0.03, (0.10, 0.08, 0.025), verts=10), m["lacquer"], 0.0)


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
]
