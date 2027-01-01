"""Procedural Chinese sunken-city architecture for 《深蓝漂流》 v9.

Stone 牌坊, 歇山/庑殿 halls with colonnade and 斗拱, walkable palace interior,
fractured artifact pieces, and a scaled soft brush. All geometry is original.
"""

from __future__ import annotations

import math
import os
from typing import Sequence

import bmesh
import bpy

from common import (
    add_bevel,
    cone,
    cube,
    cylinder,
    finish_object,
    join_objects,
    make_material,
    make_pbr_material,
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
        "lacquer": make_pbr_material("CityLacquer", MAPS["lacquer"], metallic=0.06, roughness=0.52, tint=(0.92, 0.55, 0.42)),
        "tile": make_pbr_material("CityTile", MAPS["tile"], metallic=0.05, roughness=0.4, tint=(0.72, 0.84, 0.78)),
        "lantern": make_pbr_material("CityLantern", MAPS["lantern"], metallic=0.0, roughness=0.62, tint=(1.0, 0.86, 0.55), emission_strength=1.8),
        "jade": make_pbr_material("CityJade", MAPS["jade"], metallic=0.05, roughness=0.28, tint=(0.85, 1.0, 0.9)),
        "celadon": make_pbr_material("CityCeladon", MAPS["celadon"], metallic=0.04, roughness=0.24, tint=(0.9, 1.0, 0.95)),
        "rope": make_pbr_material("CityRope", MAPS["lacquer"], metallic=0.0, roughness=0.86, tint=(0.55, 0.42, 0.28)),
        "brass": make_pbr_material("CityBrass", MAPS["bronze"], metallic=0.9, roughness=0.28, tint=(1.05, 0.88, 0.45)),
        "plaque": make_pbr_material("CityPlaque", MAPS["plaque"], metallic=0.02, roughness=0.7, tint=(1, 1, 1)),
        "wood": make_pbr_material("CityWood", MAPS["lacquer"], metallic=0.02, roughness=0.62, tint=(0.62, 0.44, 0.28)),
        "bristle": make_material("CityBristle", (0.55, 0.46, 0.32), roughness=0.92),
        "mural": make_pbr_material("CityMural", MAPS.get("mural", MAPS["plaque"]), metallic=0.0, roughness=0.78, tint=(1, 1, 1)),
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


def curved_roof(
    name: str,
    width: float,
    depth: float,
    rise: float,
    eave: float,
    mat: bpy.types.Material,
    loc: Sequence[float] = (0, 0, 0),
    hip: bool = True,
) -> bpy.types.Object:
    segs_x = 28
    segs_y = 20
    mesh = bpy.data.meshes.new(name + "Mesh")
    verts = []
    faces = []
    hw = width * 0.5
    hd = depth * 0.5
    for iy in range(segs_y + 1):
        v = iy / segs_y
        y = -hd + depth * v
        for ix in range(segs_x + 1):
            u = ix / segs_x
            x = -hw + width * u
            nx = abs(x) / max(hw, 1e-4)
            ny = abs(y) / max(hd, 1e-4)
            if hip:
                ridge = 1.0 - max(ny, nx * 0.15)
            else:
                ridge = 1.0 - ny * 0.88
            z = rise * (ridge ** 0.92)
            edge = max(nx, ny)
            # 飞檐: eaves lift early, corners kick higher
            z += eave * (edge ** 1.7)
            z += eave * 1.55 * ((nx * ny) ** 1.15)
            z -= 0.04 * math.sin(nx * math.pi) * (1.0 - ny)
            # tile course ripples
            z += 0.028 * math.sin((x + 8) * 11.0) * (0.35 + 0.65 * ny)
            z += 0.016 * math.sin((y + 4) * 13.0)
            verts.append((x + loc[0], y + loc[1], z + loc[2]))
    for iy in range(segs_y):
        for ix in range(segs_x):
            a = iy * (segs_x + 1) + ix
            b = a + 1
            c = a + (segs_x + 1)
            d = c + 1
            faces.append((a, b, d, c))
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    solid = obj.modifiers.new("Solid", "SOLIDIFY")
    solid.thickness = 0.07
    return _finish(obj, mat, 0.0)


def roof_ornaments(prefix: str, width: float, z: float, tile, bronze) -> None:
    ridge = cube(f"{prefix}-zhengji", (width * 0.58, 0.18, 0.22), (0, 0, z))
    _finish(ridge, tile, 0.008)
    for sx in (-1, 1):
        chi = uv_sphere(f"{prefix}-chiwen-{sx}", 0.22, (sx * width * 0.30, 0, z + 0.28), 10, 8)
        chi.scale = (0.7, 0.55, 1.35)
        _finish(chi, bronze, 0.0)
        horn = cone(f"{prefix}-horn-{sx}", 0.07, 0.28, (sx * width * 0.30, 0.08, z + 0.52), verts=6)
        _finish(horn, bronze, 0.0)
        for i, t in enumerate((0.16, 0.24, 0.32, 0.40)):
            beast = cone(f"{prefix}-beast-{sx}-{i}", 0.055, 0.18, (sx * width * t, 0.04, z - 0.06 - i * 0.05), verts=6)
            _finish(beast, tile, 0.0)
        hip = cube(f"{prefix}-chui-{sx}", (0.12, width * 0.02 + 1.8, 0.12), (sx * width * 0.40, 0, z - 0.42), (0.55 * sx, 0, 0))
        _finish(hip, tile, 0.004)


def lattice_panel(name: str, w: float, h: float, loc, mat, broken: bool = False) -> None:
    frame = cube(f"{name}-frame", (w, 0.06, h), loc)
    _finish(frame, mat, 0.004)
    cols = 4
    rows = 5
    for i in range(cols):
        x = loc[0] - w * 0.4 + i * (w * 0.8 / max(1, cols - 1))
        bar = cube(f"{name}-v{i}", (0.025, 0.03, h * 0.86), (x, loc[1] + 0.02, loc[2]))
        _finish(bar, mat, 0.0)
    for j in range(rows):
        if broken and j == 2:
            continue
        z = loc[2] - h * 0.38 + j * (h * 0.76 / max(1, rows - 1))
        bar = cube(f"{name}-h{j}", (w * 0.86, 0.03, 0.025), (loc[0], loc[1] + 0.02, z))
        _finish(bar, mat, 0.0)


def framed_wall(name: str, length: float, height: float, loc, axis: str, stone, lacquer, wood, openings: int = 3) -> None:
    """Stone plinth + timber frame + lattice bays, so a wall never reads as a blank slab."""
    x, y, z = loc
    if axis == "x":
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
    count = 9
    for i in range(count):
        x = -width * 0.42 + i * (width * 0.84 / (count - 1))
        _finish(cube(f"{prefix}-chuan-{i}", (0.07, depth * 0.92, 0.08), (x, 0, z)), mat, 0.0)
    for j, y in enumerate((-depth * 0.28, 0.0, depth * 0.28)):
        _finish(cube(f"{prefix}-lin-{j}", (width * 0.9, 0.1, 0.1), (0, y, z + 0.08)), mat, 0.0)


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
    lattice_panel("door-l", 1.2, 2.35, (-0.72, d * 0.46, 1.95), wood, broken=False)
    lattice_panel("door-r", 1.2, 2.35, (0.72, d * 0.46, 1.95), wood, broken=True)
    lattice_panel("win-l", 1.35, 1.25, (-2.7, d * 0.46, 2.35), wood, broken=True)
    lattice_panel("win-r", 1.35, 1.25, (2.7, d * 0.46, 2.35), wood, broken=False)
    for i, x in enumerate(xs):
        dougong(f"dg-f-{i}", (x, d * 0.50, 0.72 + h + 0.08), 1.15, wood)
        dougong(f"dg-b-{i}", (x, -d * 0.48, 0.72 + h + 0.08), 1.15, wood)
    for sx in (-1, 1):
        dougong(f"dg-c-{sx}", (sx * w * 0.46, d * 0.40, 0.72 + h + 0.08), 1.05, wood)
    roof_z = 0.72 + h + 0.55
    rafters("hall", w, d, roof_z - 0.08, wood)
    curved_roof("roof", w + 3.0, d + 2.8, 1.95, 0.78, tile, (0, 0, roof_z), hip=(kind != "xieshan"))
    if kind == "xieshan":
        for sx in (-1, 1):
            gable = cube(f"gable-{sx}", (0.12, d * 0.38, 1.25), (sx * w * 0.46, 0, roof_z + 0.78))
            _finish(gable, lacquer, 0.006)
            curved_roof(f"xie-{sx}", 2.1, d * 0.72, 0.55, 0.28, tile, (sx * (w * 0.42), 0, roof_z + 0.12), hip=True)
            dougong(f"dg-xie-{sx}", (sx * w * 0.42, 0, roof_z + 0.05), 0.9, wood)
    roof_ornaments("hall", w, roof_z + 1.95, tile, bronze)
    for i, (x, y) in enumerate(((-1.6, 1.1), (2.2, -0.7), (0.3, 1.8))):
        hole = cube(f"missing-{i}", (0.55, 0.4, 0.04), (x, y, roof_z + 1.05))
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
    curved_roof("roof-c", 4.6, 2.6, 0.95, 0.42, tile, (0, 0, 6.25), hip=True)
    curved_roof("roof-l", 3.2, 2.1, 0.7, 0.34, tile, (-3.15, 0, 5.95), hip=True)
    curved_roof("roof-r", 3.2, 2.1, 0.7, 0.34, tile, (3.15, 0, 5.95), hip=True)
    roof_ornaments("pf", 4.0, 7.2, tile, bronze)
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
    lattice_panel("pdoor-l", 1.25, 2.55, (-0.78, d * 0.48, 2.0), wood, False)
    lattice_panel("pdoor-r", 1.25, 2.55, (0.78, d * 0.48, 2.0), wood, True)
    lattice_panel("pwin-l", 1.5, 1.3, (-3.3, d * 0.48, 2.4), wood, True)
    lattice_panel("pwin-r", 1.5, 1.3, (3.3, d * 0.48, 2.4), wood, False)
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
    # throne / altar
    _finish(cube("altar", (2.4, 1.2, 0.45), (0, -3.2, 1.0)), stone, 0.01)
    _finish(cube("throne", (1.3, 0.7, 0.7), (0, -3.3, 1.55)), lacquer, 0.01)
    _finish(cube("screen", (2.8, 0.12, 2.2), (0, -4.2, 2.0)), wood, 0.008)
    # murals
    _finish(cube("mural-l", (0.05, 2.6, 1.9), (-w * 0.44, -0.2, 2.45)), m["mural"], 0.0)
    _finish(cube("mural-r", (0.05, 2.6, 1.9), (w * 0.44, -0.2, 2.45)), m["mural"], 0.0)
    _finish(cube("mural-back", (3.2, 0.05, 1.6), (0, -d * 0.44, 2.7)), m["mural"], 0.0)
    # hanging lanterns
    for i, (x, y) in enumerate(((-2.2, -1.2), (2.2, -1.2), (0.0, 1.4), (-3.4, 1.6), (3.4, 1.6))):
        body = cylinder(f"plantern-{i}", 0.16, 0.28, (x, y, 3.5), verts=10)
        _finish(body, m["lantern"], 0.0)
        _finish(cylinder(f"pcord-{i}", 0.015, 0.7, (x, y, 4.0), verts=6), m["rope"], 0.0)
    roof_z = 0.65 + h + 0.55
    rafters("palace", w, d, roof_z - 0.1, wood)
    curved_roof("proof", w + 3.2, d + 3.0, 2.05, 0.82, tile, (0, 0, roof_z), hip=True)
    roof_ornaments("palace", w, roof_z + 2.05, tile, bronze)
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
        curved_roof(f"roof-{level}", radius * 2.7, radius * 2.7, 0.72, 0.38, tile, (0, 0, z + height + 0.05), hip=True)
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
    curved_roof("roof", 7.2, 7.2, 1.15, 0.48, tile, (0, 0, 5.95), hip=True)
    _finish(cylinder("bell", 0.85, 1.35, (0, 0, 4.35), verts=18, radius2=0.62), bronze, 0.01)
    _finish(torus("lip", 0.86, 0.08, (0, 0, 3.7), rot=(math.pi / 2, 0, 0), major_seg=20, minor_seg=8), bronze, 0.0)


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


def build_bronze_bell() -> None:
    m = mats()
    bronze, wood = m["bronze"], m["wood"]
    _finish(cylinder("bell", 0.62, 1.05, (0, 0, 0.62), verts=22, radius2=0.34), bronze, 0.008)
    _finish(torus("lip", 0.64, 0.07, (0, 0, 0.12), rot=(math.pi / 2, 0, 0), major_seg=22, minor_seg=8), bronze, 0.0)
    _finish(cylinder("shoulder", 0.36, 0.16, (0, 0, 1.18), verts=16), bronze, 0.0)
    _finish(torus("niu", 0.12, 0.035, (0, 0, 1.38), rot=(0, math.pi / 2, 0), major_seg=12, minor_seg=8), bronze, 0.0)
    _finish(cube("yong", (0.08, 0.08, 0.22), (0, 0, 1.28)), bronze, 0.0)
    _finish(cube("beam", (0.12, 0.9, 0.1), (0, 0, 1.62)), wood, 0.004)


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


def build_ding() -> None:
    m = mats()
    bronze = m["bronze"]
    bowl = uv_sphere("bowl", 0.55, (0, 0, 0.7), 20, 14)
    bowl.scale = (1.0, 1.0, 0.72)
    _finish(bowl, bronze, 0.0)
    _finish(torus("rim", 0.52, 0.05, (0, 0, 0.95), rot=(math.pi / 2, 0, 0), major_seg=18, minor_seg=8), bronze, 0.0)
    for i in range(3):
        ang = i * math.tau / 3
        _finish(cylinder(f"leg-{i}", 0.07, 0.55, (math.cos(ang) * 0.32, math.sin(ang) * 0.32, 0.28), verts=8), bronze, 0.0)
    for i, x in enumerate((-0.42, 0.42)):
        _finish(torus(f"handle-{i}", 0.16, 0.035, (x, 0, 1.05), rot=(0, math.pi / 2, 0), major_seg=12, minor_seg=8), bronze, 0.0)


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
    elif piece == 0:
        _bisect_keep(obj, (0.0, 0.0, 0.62), (0.0, 0.0, 1.0), True)
    elif piece == 1:
        _bisect_keep(obj, (0.0, 0.0, 0.0), (1.0, 0.15, 0.0), False)
    else:
        _bisect_keep(obj, (0.0, 0.0, 0.38), (0.0, 0.0, -1.0), True)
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


def build_celadon_vase() -> None:
    m = mats()
    cel = m["celadon"]
    body = uv_sphere("body", 0.32, (0, 0, 0.42), 18, 14)
    body.scale = (0.85, 0.85, 1.25)
    _finish(body, cel, 0.0)
    _finish(cylinder("neck", 0.1, 0.28, (0, 0, 0.88), verts=12, radius2=0.14), cel, 0.0)
    _finish(torus("lip", 0.14, 0.025, (0, 0, 1.02), rot=(math.pi / 2, 0, 0), major_seg=14, minor_seg=8), cel, 0.0)
    _finish(cylinder("foot", 0.16, 0.08, (0, 0, 0.04), verts=12), cel, 0.0)


def build_jade_bi() -> None:
    m = mats()
    jade = m["jade"]
    _finish(cylinder("bi", 0.42, 0.06, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=32), jade, 0.0)
    _finish(cylinder("hole", 0.12, 0.08, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=16), jade, 0.0)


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
    lacquer, stone, rope, brass, tile = m["lacquer"], m["stone"], m["rope"], m["brass"], m["tile"]
    _finish(cube("hull", (8.4, 2.8, 1.1), (0, 0, 0.4)), lacquer, 0.03)
    _finish(cone("bow", 1.3, 2.2, (4.6, 0, 0.45), rot=(0, math.pi / 2, 0), verts=8), lacquer, 0.0)
    _finish(cube("deck", (7.6, 2.5, 0.12), (0, 0, 0.98)), stone, 0.01)
    _finish(cube("cabin", (3.2, 2.1, 1.6), (-0.6, 0, 1.85)), lacquer, 0.02)
    curved_roof("cabin-roof", 3.8, 2.6, 0.55, 0.28, tile, (-0.6, 0, 2.7), hip=True)
    _finish(cylinder("mast", 0.09, 4.6, (1.6, 0, 3.2), verts=8), lacquer, 0.0)
    _finish(cube("rail-l", (7.4, 0.08, 0.35), (0, 1.2, 1.2)), rope, 0.0)
    _finish(cube("rail-r", (7.4, 0.08, 0.35), (0, -1.2, 1.2)), rope, 0.0)
    _finish(cylinder("winch", 0.28, 0.4, (2.8, 0, 1.25), rot=(math.pi / 2, 0, 0), verts=12), brass, 0.0)


def build_bagua_ring() -> None:
    m = mats()
    stone, bronze = m["stone"], m["bronze"]
    _finish(torus("ring", 1.15, 0.16, (0, 0, 0), rot=(math.pi / 2, 0, 0), major_seg=28, minor_seg=10), stone, 0.0)
    _finish(cylinder("hub", 0.22, 0.28, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=12), bronze, 0.0)
    for i in range(8):
        ang = i * math.pi / 4
        _finish(cube(f"mark-{i}", (0.08, 0.22, 0.06), (math.cos(ang) * 1.15, math.sin(ang) * 1.15, 0.12), (0, 0, ang)), bronze, 0.0)


def build_bronze_mirror() -> None:
    m = mats()
    bronze, stone = m["bronze"], m["stone"]
    _finish(cylinder("disc", 0.72, 0.07, (0, 0, 0.15), rot=(math.pi / 2, 0, 0), verts=28), bronze, 0.0)
    _finish(torus("rim", 0.72, 0.045, (0, 0, 0.15), major_seg=28, minor_seg=8), bronze, 0.0)
    _finish(uv_sphere("boss", 0.08, (0, -0.05, 0.15), 10, 8), bronze, 0.0)
    _finish(cylinder("stand", 0.07, 0.85, (0, 0, -0.4), verts=8), stone, 0.0)
    _finish(cube("base", (0.62, 0.62, 0.12), (0, 0, -0.86)), stone, 0.01)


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
    curved_roof("gate-roof", 7.4, 2.4, 0.85, 0.4, tile, (0, 0, 5.15), hip=True)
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
]
