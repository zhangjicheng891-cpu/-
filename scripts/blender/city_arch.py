"""Procedural East-Asian sunken-city architecture for 《深蓝漂流》.

Builds recognizable 歇山/庑殿 roofs, 斗拱, 牌坊, walls, pagoda, bells, ding,
steles, lanterns, a diving bell and a research junk. All geometry is original.
"""

from __future__ import annotations

import math
from typing import Sequence

import bpy
from mathutils import Vector

from common import (
    add_bevel,
    assign_material,
    cone,
    cube,
    cylinder,
    finish_object,
    join_objects,
    make_pbr_material,
    torus,
    uv_sphere,
)
from city_pbr import bake_city


MAPS: dict[str, dict[str, str]] = {}


def mats() -> dict[str, bpy.types.Material]:
    global MAPS
    if not MAPS:
        MAPS = bake_city()
    return {
        "stone": make_pbr_material("CityStone", MAPS["stone"], metallic=0.04, roughness=0.78, tint=(0.92, 0.90, 0.84)),
        "bronze": make_pbr_material("CityBronze", MAPS["bronze"], metallic=0.82, roughness=0.42, tint=(0.85, 0.95, 0.82)),
        "lacquer": make_pbr_material("CityLacquer", MAPS["lacquer"], metallic=0.08, roughness=0.48, tint=(1.0, 0.72, 0.62)),
        "tile": make_pbr_material("CityTile", MAPS["tile"], metallic=0.06, roughness=0.38, tint=(0.78, 0.92, 0.86)),
        "lantern": make_pbr_material(
            "CityLantern",
            MAPS["lantern"],
            metallic=0.0,
            roughness=0.62,
            tint=(1.0, 0.86, 0.55),
            emission_strength=1.8,
        ),
        "jade": make_pbr_material("CityJade", MAPS["jade"], metallic=0.05, roughness=0.28, tint=(0.85, 1.0, 0.9)),
        "celadon": make_pbr_material("CityCeladon", MAPS["celadon"], metallic=0.04, roughness=0.24, tint=(0.9, 1.0, 0.95)),
        "rope": make_pbr_material("CityRope", MAPS["lacquer"], metallic=0.0, roughness=0.86, tint=(0.55, 0.42, 0.28)),
        "brass": make_pbr_material("CityBrass", MAPS["bronze"], metallic=0.9, roughness=0.28, tint=(1.05, 0.88, 0.45)),
    }


def _finish(obj: bpy.types.Object, mat: bpy.types.Material, bevel: float = 0.012) -> bpy.types.Object:
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    return finish_object(obj, mat)


def dougong(name: str, loc: Sequence[float], scale: float, mat: bpy.types.Material) -> bpy.types.Object:
    parts = []
    x, y, z = loc
    base = cube(f"{name}-dou", (0.28 * scale, 0.28 * scale, 0.16 * scale), (x, y, z))
    parts.append(base)
    arm = cube(f"{name}-gong", (0.72 * scale, 0.16 * scale, 0.10 * scale), (x, y, z + 0.12 * scale))
    parts.append(arm)
    arm2 = cube(f"{name}-gong2", (0.16 * scale, 0.62 * scale, 0.10 * scale), (x, y, z + 0.22 * scale))
    parts.append(arm2)
    cap = cube(f"{name}-sheng", (0.22 * scale, 0.22 * scale, 0.10 * scale), (x, y, z + 0.32 * scale))
    parts.append(cap)
    for p in parts:
        _finish(p, mat, 0.008)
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
    """Upturned-eave roof. hip=True approximates 庑殿, False approximates 歇山 gable."""
    segs_x = 18
    segs_y = 14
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
            ridge = 1.0 - (ny if hip else min(ny * 1.15, 1.0) * (0.35 + 0.65 * ny))
            if not hip:
                ridge = 1.0 - ny * 0.92
            z = rise * (ridge ** 1.15)
            edge = max(nx, ny)
            lift = eave * (edge ** 3.4)
            corner = eave * 0.85 * ((nx * ny) ** 1.6)
            z += lift + corner
            z -= 0.08 * math.sin(nx * math.pi) * (1.0 - ny)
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
    solid.thickness = 0.08
    return _finish(obj, mat, 0.0)


def build_hall(kind: str = "xieshan") -> None:
    m = mats()
    stone, lacquer, tile = m["stone"], m["lacquer"], m["tile"]
    w, d, h = (9.2, 6.4, 3.4) if kind == "xieshan" else (11.0, 7.2, 3.8)
    podium = cube("podium", (w + 1.4, d + 1.4, 0.55), (0, 0, 0.28))
    _finish(podium, stone, 0.02)
    body = cube("body", (w, d, h), (0, 0, 0.55 + h * 0.5))
    _finish(body, lacquer, 0.02)
    cols = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            col = cylinder(f"col-{sx}-{sy}", 0.22, h + 0.1, (sx * (w * 0.42), sy * (d * 0.42), 0.55 + h * 0.5), verts=12)
            cols.append(_finish(col, lacquer, 0.01))
        for i, yy in enumerate((-d * 0.18, d * 0.18)):
            col = cylinder(f"colf-{sx}-{i}", 0.18, h + 0.1, (sx * (w * 0.42), yy, 0.55 + h * 0.5), verts=12)
            cols.append(_finish(col, lacquer, 0.01))
    brackets = []
    for i, x in enumerate((-w * 0.38, -w * 0.12, w * 0.12, w * 0.38)):
        brackets.append(dougong(f"dg-f-{i}", (x, d * 0.48, 0.55 + h - 0.05), 1.0, lacquer))
        brackets.append(dougong(f"dg-b-{i}", (x, -d * 0.48, 0.55 + h - 0.05), 1.0, lacquer))
    roof = curved_roof("roof", w + 2.2, d + 2.0, 1.55, 0.55, tile, (0, 0, 0.55 + h + 0.28), hip=(kind != "xieshan"))
    if kind == "xieshan":
        gable_l = cube("gable-l", (0.12, d * 0.55, 1.1), (-w * 0.48, 0, 0.55 + h + 0.7))
        gable_r = cube("gable-r", (0.12, d * 0.55, 1.1), (w * 0.48, 0, 0.55 + h + 0.7))
        _finish(gable_l, lacquer, 0.01)
        _finish(gable_r, lacquer, 0.01)
    ridge = cube("ridge", (w * 0.72, 0.18, 0.16), (0, 0, 0.55 + h + 1.72))
    _finish(ridge, tile, 0.01)
    door = cube("door", (1.4, 0.12, 2.2), (0, d * 0.5 + 0.02, 1.7))
    _finish(door, lacquer, 0.01)


def build_paifang() -> None:
    m = mats()
    stone, lacquer, tile = m["stone"], m["lacquer"], m["tile"]
    for i, x in enumerate((-3.4, -1.15, 1.15, 3.4)):
        base = cube(f"base-{i}", (0.7, 0.7, 0.4), (x, 0, 0.2))
        _finish(base, stone, 0.02)
        col = cylinder(f"pillar-{i}", 0.22, 4.6, (x, 0, 2.5), verts=12)
        _finish(col, lacquer, 0.01)
    beam = cube("beam-low", (7.6, 0.28, 0.28), (0, 0, 3.55))
    beam2 = cube("beam-high", (7.8, 0.32, 0.32), (0, 0, 4.55))
    _finish(beam, lacquer, 0.015)
    _finish(beam2, lacquer, 0.015)
    plaque = cube("plaque", (1.8, 0.12, 0.7), (0, 0.18, 4.15))
    _finish(plaque, stone, 0.01)
    curved_roof("roof-c", 3.4, 1.8, 0.7, 0.32, tile, (0, 0, 4.85), hip=False)
    curved_roof("roof-l", 2.4, 1.5, 0.5, 0.26, tile, (-2.5, 0, 4.55), hip=False)
    curved_roof("roof-r", 2.4, 1.5, 0.5, 0.26, tile, (2.5, 0, 4.55), hip=False)


def build_city_wall() -> None:
    m = mats()
    stone = m["stone"]
    wall = cube("wall", (14.0, 1.6, 4.2), (0, 0, 2.1))
    _finish(wall, stone, 0.03)
    merlons = []
    for i in range(9):
        x = -6.2 + i * 1.55
        mer = cube(f"merlon-{i}", (0.7, 1.7, 0.7), (x, 0, 4.55))
        merlons.append(_finish(mer, stone, 0.015))
    walk = cube("walk", (14.0, 1.9, 0.18), (0, 0, 4.28))
    _finish(walk, stone, 0.01)


def build_bridge() -> None:
    m = mats()
    stone = m["stone"]
    deck = cube("deck", (8.4, 2.4, 0.28), (0, 0, 1.55))
    _finish(deck, stone, 0.015)
    # arch voussoirs
    for i in range(11):
        t = i / 10
        ang = math.pi * t
        x = math.cos(ang) * 3.3
        z = 0.35 + math.sin(ang) * 1.35
        block = cube(f"voussoir-{i}", (0.55, 2.3, 0.38), (x, 0, z), (0, ang - math.pi / 2, 0))
        _finish(block, stone, 0.01)
    for sx in (-1, 1):
        rail = cube(f"rail-{sx}", (8.2, 0.12, 0.55), (0, sx * 1.15, 1.95))
        _finish(rail, stone, 0.01)
        for i in range(5):
            post = cube(f"post-{sx}-{i}", (0.14, 0.14, 0.7), (-3.2 + i * 1.6, sx * 1.15, 2.05))
            _finish(post, stone, 0.008)


def build_pagoda() -> None:
    m = mats()
    stone, lacquer, tile = m["stone"], m["lacquer"], m["tile"]
    z = 0.0
    podium = cylinder("podium", 3.2, 0.5, (0, 0, 0.25), verts=8)
    _finish(podium, stone, 0.02)
    z = 0.5
    for level in range(5):
        radius = 2.35 - level * 0.28
        height = 2.15 - level * 0.08
        body = cylinder(f"body-{level}", radius, height, (0, 0, z + height * 0.5), verts=8)
        _finish(body, lacquer, 0.015)
        for k in range(8):
            ang = k * math.pi / 4
            dougong(
                f"dg-{level}-{k}",
                (math.cos(ang) * (radius + 0.05), math.sin(ang) * (radius + 0.05), z + height - 0.08),
                0.72,
                lacquer,
            )
        curved_roof(
            f"roof-{level}",
            radius * 2.7,
            radius * 2.7,
            0.72,
            0.38,
            tile,
            (0, 0, z + height + 0.05),
            hip=True,
        )
        z += height + 0.55
    finial = cone("finial", 0.18, 1.1, (0, 0, z + 0.4), verts=8)
    _finish(finial, m["brass"], 0.0)


def build_bell_tower() -> None:
    m = mats()
    stone, lacquer, tile, bronze = m["stone"], m["lacquer"], m["tile"], m["bronze"]
    podium = cube("podium", (6.2, 6.2, 0.5), (0, 0, 0.25))
    _finish(podium, stone, 0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            col = cylinder(f"col-{sx}-{sy}", 0.2, 5.4, (sx * 2.2, sy * 2.2, 3.0), verts=10)
            _finish(col, lacquer, 0.01)
    beam = cube("beam", (5.2, 5.2, 0.22), (0, 0, 5.7))
    _finish(beam, lacquer, 0.01)
    curved_roof("roof", 7.2, 7.2, 1.15, 0.48, tile, (0, 0, 5.95), hip=True)
    bell = cylinder("bell", 0.85, 1.35, (0, 0, 4.35), verts=18, radius2=0.62)
    _finish(bell, bronze, 0.01)
    lip = torus("lip", 0.86, 0.08, (0, 0, 3.7), rot=(math.pi / 2, 0, 0), major_seg=20, minor_seg=8)
    _finish(lip, bronze, 0.0)
    knob = uv_sphere("knob", 0.12, (0, 0, 5.15), 10, 8)
    _finish(knob, bronze, 0.0)


def build_stone_lion() -> None:
    m = mats()
    stone = m["stone"]
    base = cube("base", (1.3, 0.9, 0.45), (0, 0, 0.22))
    _finish(base, stone, 0.02)
    body = uv_sphere("body", 0.48, (0.05, 0, 0.85), 14, 10)
    body.scale = (1.25, 0.85, 0.9)
    _finish(body, stone, 0.0)
    head = uv_sphere("head", 0.32, (0.48, 0, 1.18), 12, 10)
    _finish(head, stone, 0.0)
    mane = torus("mane", 0.28, 0.1, (0.38, 0, 1.12), rot=(0, math.pi / 2, 0), major_seg=14, minor_seg=8)
    _finish(mane, stone, 0.0)
    for i, y in enumerate((-0.18, 0.18)):
        paw = uv_sphere(f"paw-{i}", 0.14, (0.42, y, 0.52), 8, 6)
        _finish(paw, stone, 0.0)
    tail = cylinder("tail", 0.07, 0.55, (-0.55, 0, 0.95), rot=(0.6, 0, 0.4), verts=8)
    _finish(tail, stone, 0.0)


def build_stele() -> None:
    m = mats()
    stone = m["stone"]
    turtle = uv_sphere("bixi", 0.7, (0, 0, 0.38), 14, 10)
    turtle.scale = (1.35, 1.05, 0.55)
    _finish(turtle, stone, 0.0)
    slab = cube("slab", (0.22, 1.15, 2.4), (0, 0, 1.7))
    _finish(slab, stone, 0.012)
    cap = cube("cap", (0.32, 1.28, 0.22), (0, 0, 2.95))
    _finish(cap, stone, 0.01)
    # carved bands
    for i in range(6):
        band = cube(f"glyph-{i}", (0.04, 0.72, 0.08), (0.12, 0, 1.05 + i * 0.28))
        _finish(band, stone, 0.0)


def build_bronze_bell() -> None:
    m = mats()
    bronze = m["bronze"]
    body = cylinder("bell", 0.55, 0.95, (0, 0, 0.7), verts=20, radius2=0.38)
    _finish(body, bronze, 0.008)
    lip = torus("lip", 0.56, 0.06, (0, 0, 0.24), rot=(math.pi / 2, 0, 0), major_seg=20, minor_seg=8)
    _finish(lip, bronze, 0.0)
    knob = uv_sphere("knob", 0.1, (0, 0, 1.25), 10, 8)
    _finish(knob, bronze, 0.0)
    ring = torus("ring", 0.12, 0.03, (0, 0, 1.38), rot=(math.pi / 2, 0, 0), major_seg=12, minor_seg=8)
    _finish(ring, bronze, 0.0)


def build_ding() -> None:
    m = mats()
    bronze = m["bronze"]
    bowl = uv_sphere("bowl", 0.55, (0, 0, 0.7), 16, 12)
    bowl.scale = (1.0, 1.0, 0.72)
    _finish(bowl, bronze, 0.0)
    rim = torus("rim", 0.52, 0.05, (0, 0, 0.95), rot=(math.pi / 2, 0, 0), major_seg=18, minor_seg=8)
    _finish(rim, bronze, 0.0)
    for i in range(3):
        ang = i * math.tau / 3
        leg = cylinder(f"leg-{i}", 0.07, 0.55, (math.cos(ang) * 0.32, math.sin(ang) * 0.32, 0.28), verts=8)
        _finish(leg, bronze, 0.0)
    for i, x in enumerate((-0.42, 0.42)):
        handle = torus(f"handle-{i}", 0.16, 0.035, (x, 0, 1.05), rot=(0, math.pi / 2, 0), major_seg=12, minor_seg=8)
        _finish(handle, bronze, 0.0)


def build_lantern() -> None:
    m = mats()
    paper, brass, rope = m["lantern"], m["brass"], m["rope"]
    body = cylinder("paper", 0.22, 0.42, (0, 0, 0.0), verts=12)
    _finish(body, paper, 0.0)
    cap_t = cylinder("cap-t", 0.16, 0.06, (0, 0, 0.24), verts=10)
    cap_b = cylinder("cap-b", 0.16, 0.06, (0, 0, -0.24), verts=10)
    _finish(cap_t, brass, 0.0)
    _finish(cap_b, brass, 0.0)
    cord = cylinder("cord", 0.015, 0.35, (0, 0, 0.44), verts=6)
    _finish(cord, rope, 0.0)
    tassel = cone("tassel", 0.05, 0.16, (0, 0, -0.36), verts=8)
    _finish(tassel, brass, 0.0)


def build_diving_bell() -> None:
    m = mats()
    brass, rope, lacquer, stone = m["brass"], m["rope"], m["lacquer"], m["stone"]
    hull = uv_sphere("hull", 1.35, (0, 0, 1.5), 18, 12)
    hull.scale = (1.0, 1.0, 1.15)
    _finish(hull, brass, 0.0)
    skirt = cylinder("skirt", 1.28, 0.7, (0, 0, 0.45), verts=18)
    _finish(skirt, brass, 0.01)
    for i in range(4):
        ang = i * math.pi / 2
        win = cylinder(
            f"win-{i}",
            0.22,
            0.08,
            (math.cos(ang) * 1.22, math.sin(ang) * 1.22, 1.55),
            rot=(0, math.pi / 2, ang),
            verts=12,
        )
        _finish(win, stone, 0.0)
    ring = torus("ring", 0.22, 0.05, (0, 0, 3.05), rot=(math.pi / 2, 0, 0), major_seg=14, minor_seg=8)
    _finish(ring, brass, 0.0)
    cable = cylinder("cable", 0.05, 2.4, (0, 0, 4.3), verts=8)
    _finish(cable, rope, 0.0)
    lamp = build_lantern_at((0.9, 0.9, 2.2), m)
    _ = lamp
    seat = cube("seat", (0.7, 0.4, 0.12), (0, 0, 0.7))
    _finish(seat, lacquer, 0.01)


def build_lantern_at(loc: Sequence[float], m: dict[str, bpy.types.Material]) -> bpy.types.Object:
    paper, brass = m["lantern"], m["brass"]
    body = cylinder("lantern-body", 0.16, 0.3, loc, verts=10)
    _finish(body, paper, 0.0)
    cap = cylinder("lantern-cap", 0.12, 0.05, (loc[0], loc[1], loc[2] + 0.18), verts=8)
    _finish(cap, brass, 0.0)
    return body


def build_research_junk() -> None:
    m = mats()
    lacquer, stone, rope, brass, tile = m["lacquer"], m["stone"], m["rope"], m["brass"], m["tile"]
    hull = cube("hull", (8.4, 2.8, 1.1), (0, 0, 0.4))
    _finish(hull, lacquer, 0.03)
    bow = cone("bow", 1.3, 2.2, (4.6, 0, 0.45), rot=(0, math.pi / 2, 0), verts=8)
    _finish(bow, lacquer, 0.0)
    deck = cube("deck", (7.6, 2.5, 0.12), (0, 0, 0.98))
    _finish(deck, stone, 0.01)
    cabin = cube("cabin", (3.2, 2.1, 1.6), (-0.6, 0, 1.85))
    _finish(cabin, lacquer, 0.02)
    curved_roof("cabin-roof", 3.8, 2.6, 0.55, 0.28, tile, (-0.6, 0, 2.7), hip=False)
    mast = cylinder("mast", 0.09, 4.6, (1.6, 0, 3.2), verts=8)
    _finish(mast, lacquer, 0.0)
    yard = cylinder("yard", 0.05, 2.8, (1.6, 0, 4.6), rot=(math.pi / 2, 0, 0), verts=8)
    _finish(yard, lacquer, 0.0)
    rail_l = cube("rail-l", (7.4, 0.08, 0.35), (0, 1.2, 1.2))
    rail_r = cube("rail-r", (7.4, 0.08, 0.35), (0, -1.2, 1.2))
    _finish(rail_l, rope, 0.0)
    _finish(rail_r, rope, 0.0)
    for i, x in enumerate((-2.4, 0.2, 2.6)):
        build_lantern_at((x, 1.05, 1.55), m)
        build_lantern_at((x, -1.05, 1.55), m)
    winch = cylinder("winch", 0.28, 0.4, (2.8, 0, 1.25), rot=(math.pi / 2, 0, 0), verts=12)
    _finish(winch, brass, 0.0)
    _ = tile


def build_bagua_ring() -> None:
    m = mats()
    stone, bronze = m["stone"], m["bronze"]
    ring = torus("ring", 1.15, 0.16, (0, 0, 0), rot=(math.pi / 2, 0, 0), major_seg=28, minor_seg=10)
    _finish(ring, stone, 0.0)
    hub = cylinder("hub", 0.22, 0.28, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=12)
    _finish(hub, bronze, 0.0)
    for i in range(8):
        ang = i * math.pi / 4
        mark = cube(
            f"mark-{i}",
            (0.08, 0.22, 0.06),
            (math.cos(ang) * 1.15, math.sin(ang) * 1.15, 0.12),
            (0, 0, ang),
        )
        _finish(mark, bronze, 0.0)


def build_bronze_mirror() -> None:
    m = mats()
    bronze, stone = m["bronze"], m["stone"]
    disc = cylinder("disc", 0.55, 0.06, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=24)
    _finish(disc, bronze, 0.0)
    rim = torus("rim", 0.55, 0.04, (0, 0, 0), major_seg=24, minor_seg=8)
    _finish(rim, bronze, 0.0)
    stand = cylinder("stand", 0.08, 0.7, (0, 0, -0.55), verts=8)
    _finish(stand, stone, 0.0)
    base = cube("base", (0.5, 0.5, 0.1), (0, 0, -0.92))
    _finish(base, stone, 0.01)


def build_celadon_vase() -> None:
    m = mats()
    cel = m["celadon"]
    body = uv_sphere("body", 0.32, (0, 0, 0.42), 16, 12)
    body.scale = (0.85, 0.85, 1.25)
    _finish(body, cel, 0.0)
    neck = cylinder("neck", 0.1, 0.28, (0, 0, 0.88), verts=12, radius2=0.14)
    _finish(neck, cel, 0.0)
    lip = torus("lip", 0.14, 0.025, (0, 0, 1.02), rot=(math.pi / 2, 0, 0), major_seg=14, minor_seg=8)
    _finish(lip, cel, 0.0)
    foot = cylinder("foot", 0.16, 0.08, (0, 0, 0.04), verts=12)
    _finish(foot, cel, 0.0)


def build_jade_bi() -> None:
    m = mats()
    jade = m["jade"]
    disc = cylinder("bi", 0.42, 0.06, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=28)
    _finish(disc, jade, 0.0)
    hole = cylinder("hole", 0.12, 0.08, (0, 0, 0), rot=(math.pi / 2, 0, 0), verts=16)
    _finish(hole, jade, 0.0)


def build_fragment(kind: str) -> None:
    m = mats()
    mat = m["bronze"] if kind == "ding" else m["celadon"] if kind == "vase" else m["jade"]
    shard = cube("shard", (0.28, 0.18, 0.08), (0, 0, 0.04), (0.2, 0.4, 0.1))
    _finish(shard, mat, 0.006)
    chip = cube("chip", (0.12, 0.1, 0.05), (0.16, 0.05, 0.06), (0.4, 0.1, 0.3))
    _finish(chip, mat, 0.004)


def build_restoration_table() -> None:
    m = mats()
    lacquer, stone, brass = m["lacquer"], m["stone"], m["brass"]
    top = cube("top", (2.4, 1.3, 0.1), (0, 0, 0.85))
    _finish(top, lacquer, 0.01)
    for sx in (-1, 1):
        for sy in (-1, 1):
            leg = cube(f"leg-{sx}-{sy}", (0.1, 0.1, 0.8), (sx * 1.05, sy * 0.52, 0.4))
            _finish(leg, lacquer, 0.008)
    tray = cube("tray", (1.6, 0.9, 0.04), (0, 0, 0.92))
    _finish(tray, stone, 0.006)
    lamp = cylinder("lamp", 0.08, 0.3, (0.9, 0.4, 1.1), verts=8)
    _finish(lamp, brass, 0.0)


def build_museum_shelf() -> None:
    m = mats()
    lacquer, stone = m["lacquer"], m["stone"]
    back = cube("back", (3.2, 0.12, 2.2), (0, -0.4, 1.1))
    _finish(back, lacquer, 0.01)
    for i, z in enumerate((0.35, 1.05, 1.75)):
        shelf = cube(f"shelf-{i}", (3.1, 0.7, 0.08), (0, 0, z))
        _finish(shelf, stone, 0.008)
    side_l = cube("side-l", (0.1, 0.72, 2.2), (-1.55, 0, 1.1))
    side_r = cube("side-r", (0.1, 0.72, 2.2), (1.55, 0, 1.1))
    _finish(side_l, lacquer, 0.008)
    _finish(side_r, lacquer, 0.008)


def build_brush() -> None:
    m = mats()
    lacquer, rope = m["lacquer"], m["rope"]
    handle = cylinder("handle", 0.025, 0.42, (0, 0, 0.1), verts=8)
    _finish(handle, lacquer, 0.0)
    ferrule = cylinder("ferrule", 0.03, 0.05, (0, 0, 0.33), verts=8)
    _finish(ferrule, m["brass"], 0.0)
    bristle = cone("bristle", 0.045, 0.16, (0, 0, 0.43), verts=10)
    _finish(bristle, rope, 0.0)


def build_compass() -> None:
    m = mats()
    brass, lacquer, stone = m["brass"], m["lacquer"], m["stone"]
    disc = cylinder("disc", 0.16, 0.03, (0, 0, 0), verts=24)
    _finish(disc, brass, 0.0)
    inner = cylinder("inner", 0.12, 0.02, (0, 0, 0.02), verts=20)
    _finish(inner, stone, 0.0)
    needle = cube("needle", (0.02, 0.18, 0.01), (0, 0, 0.035))
    _finish(needle, lacquer, 0.0)
    ring = torus("ring", 0.16, 0.012, (0, 0, 0.01), rot=(math.pi / 2, 0, 0), major_seg=20, minor_seg=8)
    _finish(ring, brass, 0.0)


def build_rubbing_kit() -> None:
    m = mats()
    paper = m["lantern"]
    lacquer = m["lacquer"]
    sheet = cube("sheet", (0.28, 0.38, 0.008), (0, 0, 0.01))
    _finish(sheet, paper, 0.0)
    pad = cylinder("pad", 0.05, 0.04, (0.16, 0.12, 0.03), verts=10)
    _finish(pad, lacquer, 0.0)


def build_roof_tile() -> None:
    m = mats()
    tile = cube("tile", (0.28, 0.18, 0.04), (0, 0, 0.02), (0.3, 0.1, 0.4))
    _finish(tile, m["tile"], 0.004)


def build_palace_gate() -> None:
    m = mats()
    stone, lacquer, tile = m["stone"], m["lacquer"], m["tile"]
    for sx in (-1, 1):
        pier = cube(f"pier-{sx}", (1.4, 1.6, 4.6), (sx * 2.4, 0, 2.3))
        _finish(pier, stone, 0.02)
    lintel = cube("lintel", (6.4, 1.5, 0.7), (0, 0, 4.7))
    _finish(lintel, stone, 0.02)
    curved_roof("gate-roof", 7.4, 2.4, 0.85, 0.4, tile, (0, 0, 5.15), hip=False)
    door_l = cube("door-l", (1.5, 0.12, 3.2), (-0.8, 0.7, 1.7))
    door_r = cube("door-r", (1.5, 0.12, 3.2), (0.8, 0.7, 1.7))
    _finish(door_l, lacquer, 0.01)
    _finish(door_r, lacquer, 0.01)


JOBS = [
    ("city/hall_xieshan.glb", lambda: build_hall("xieshan")),
    ("city/hall_wudian.glb", lambda: build_hall("wudian")),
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
    ("city/fragment_ding.glb", lambda: build_fragment("ding")),
    ("city/fragment_vase.glb", lambda: build_fragment("vase")),
    ("city/fragment_bi.glb", lambda: build_fragment("bi")),
    ("city/restoration_table.glb", build_restoration_table),
    ("city/museum_shelf.glb", build_museum_shelf),
    ("city/brush_tool.glb", build_brush),
    ("city/compass_tool.glb", build_compass),
    ("city/rubbing_kit.glb", build_rubbing_kit),
    ("city/roof_tile.glb", build_roof_tile),
    ("city/palace_gate.glb", build_palace_gate),
]
