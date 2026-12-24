"""Thermal vent chimneys and twisted wreckage hero props."""

from __future__ import annotations

import math
import random

from common import (
    add_displace,
    add_subsurf,
    cube,
    curve_tube,
    cylinder,
    deform_mesh,
    empty,
    finish_object,
    make_material,
    make_pbr_material,
    paint_vertex_colors,
    parent,
    torus,
    uv_sphere,
)
from textures_pbr import maps


def _craggy(seed: float):
    rng = random.Random(int(seed * 1000) + 7)

    def fn(v):
        n = math.sin(v.co.x * 7.1 + seed) * math.cos(v.co.y * 6.4 - seed) + math.sin(v.co.z * 5.2 + seed * 2)
        n += rng.random() * 0.15
        v.co.x += v.normal.x * n * 0.1
        v.co.y += v.normal.y * n * 0.1
        v.co.z += v.normal.z * n * 0.05

    return fn


def _chimney(name: str, loc, height: float, r_base: float, r_top: float, seed: float, rock, magma):
    shaft = cylinder(name, r_base, height, loc=(loc[0], loc[1], loc[2] + height * 0.5), verts=18, radius2=r_top)
    add_subsurf(shaft, 1)
    add_displace(shaft, 0.34, 0.42, name + "Disp")
    finish_object(shaft, rock)
    deform_mesh(shaft, _craggy(seed))
    paint_vertex_colors(shaft, lambda co, n: (0.22 + 0.08 * co.z / max(height, 0.1), 0.14, 0.1))

    rim = torus(name + "Rim", r_top * 1.08, r_top * 0.3, loc=(loc[0], loc[1], loc[2] + height + 0.04), major_seg=20, minor_seg=8)
    add_displace(rim, 0.06, 0.3, name + "RimD")
    finish_object(rim, rock)

    crater = cylinder(name + "Crater", r_top * 0.72, 0.14, loc=(loc[0], loc[1], loc[2] + height - 0.02), verts=16)
    finish_object(crater, magma)
    return shaft, rim, crater


def build_thermal_vent() -> None:
    m = maps()
    rock = make_pbr_material("VentRock", m["basalt"], metallic=0.08, roughness=0.86, emission_strength=1.4)
    crust = make_pbr_material("VentCrust", m["basalt"], metallic=0.06, roughness=0.8, emission_strength=0.6, tint=(1.15, 0.95, 0.7))
    magma = make_material(
        "VentMagma",
        (1.0, 0.38, 0.08),
        metallic=0.05,
        roughness=0.32,
        emission=(1.0, 0.32, 0.05),
        emission_strength=8.0,
    )
    fissure = make_material(
        "VentFissure",
        (1.0, 0.45, 0.12),
        metallic=0.04,
        roughness=0.4,
        emission=(1.0, 0.28, 0.04),
        emission_strength=4.6,
    )

    root = empty("thermal_vent")
    mound = uv_sphere("VentMound", 2.2, loc=(0, 0, 0.35), segments=22, rings=14)
    mound.scale = (1.18, 1.08, 0.4)
    add_displace(mound, 0.4, 0.55, "MoundDisp")
    finish_object(mound, crust)
    parent(mound, root)

    specs = [
        ("ChimneyA", (0.0, 0.0), 5.6, 1.6, 0.52, 1.1),
        ("ChimneyB", (1.2, 0.58), 3.8, 1.08, 0.4, 2.4),
        ("ChimneyC", (-1.0, 0.72), 3.0, 0.88, 0.32, 3.7),
        ("ChimneyD", (0.38, -1.1), 2.4, 0.72, 0.26, 4.9),
        ("ChimneyE", (-0.45, -0.85), 1.8, 0.55, 0.22, 5.6),
    ]
    for name, xy, h, rb, rt, seed in specs:
        shaft, rim, crater = _chimney(name, (xy[0], xy[1], 0.2), h, rb, rt, seed, rock, magma)
        parent(shaft, root)
        parent(rim, root)
        parent(crater, root)

    for i in range(9):
        a = i * 0.7
        crack = cube(
            f"Fissure{i}",
            (0.08, 0.95 + (i % 3) * 0.22, 0.045),
            loc=(math.cos(a) * 0.75, math.sin(a) * 0.75, 0.55 + (i % 3) * 0.38),
        )
        crack.rotation_euler[2] = a
        finish_object(crack, fissure)
        parent(crack, root)

    sulfur = uv_sphere("SulfurCrust", 0.55, loc=(0.9, -0.4, 0.55), segments=12, rings=8)
    sulfur.scale = (1.4, 1.1, 0.35)
    finish_object(sulfur, crust)
    parent(sulfur, root)


def build_wreckage() -> None:
    m = maps()
    hull = make_pbr_material("WreckHull", m["hull"], metallic=0.7, roughness=0.48, tint=(0.55, 0.58, 0.62))
    rust = make_pbr_material("WreckRust", m["basalt"], metallic=0.42, roughness=0.64, tint=(1.4, 0.85, 0.55))
    dark = make_pbr_material("WreckDark", m["gunmetal"], metallic=0.55, roughness=0.5)
    glow = make_material(
        "WreckGlow",
        (0.3, 0.85, 1.0),
        metallic=0.1,
        roughness=0.25,
        emission=(0.25, 0.8, 1.0),
        emission_strength=3.8,
    )
    spark = make_material(
        "WreckSpark",
        (1.0, 0.7, 0.25),
        metallic=0.1,
        roughness=0.3,
        emission=(1.0, 0.55, 0.12),
        emission_strength=5.0,
    )

    root = empty("wreckage_pod")
    plate = cube("HullPlate", (3.7, 1.9, 0.12), loc=(0, 0, 0.4))
    plate.rotation_euler = (math.radians(18), math.radians(-12), math.radians(22))
    add_displace(plate, 0.08, 0.4, "PlateDisp")
    finish_object(plate, hull)
    parent(plate, root)

    plate2 = cube("HullPlateB", (2.3, 1.35, 0.1), loc=(1.15, -0.72, 0.15))
    plate2.rotation_euler = (math.radians(-28), math.radians(16), math.radians(-30))
    finish_object(plate2, rust)
    parent(plate2, root)

    shell = cylinder("TornShell", 1.08, 3.5, loc=(-0.4, 0.2, 0.9), rot=(0, math.radians(78), math.radians(18)), verts=18)
    shell.scale = (1.0, 0.72, 1.0)
    add_displace(shell, 0.1, 0.5, "ShellDisp")
    finish_object(shell, hull)
    parent(shell, root)

    for i in range(6):
        rib = torus(
            f"FrameRib{i}",
            1.1,
            0.055,
            loc=(-1.45 + i * 0.52, 0.15, 0.85),
            rot=(0, math.radians(78), math.radians(18)),
            major_seg=16,
            minor_seg=8,
        )
        finish_object(rib, dark)
        parent(rib, root)

    girder = cube("Girder", (0.12, 0.12, 2.6), loc=(-0.2, 0.9, 1.3))
    girder.rotation_euler = (math.radians(18), math.radians(40), 0)
    finish_object(girder, dark)
    parent(girder, root)

    pipes = [
        [(-1.6, 0.8, 0.3), (-0.6, 1.1, 0.7), (0.5, 0.9, 0.45), (1.4, 0.4, 0.2)],
        [(0.2, -1.1, 0.2), (0.8, -0.6, 0.55), (1.5, -0.2, 0.35)],
        [(-0.8, -0.4, 1.2), (-0.2, 0.1, 1.45), (0.6, 0.3, 1.1)],
    ]
    for i, pts in enumerate(pipes):
        pipe = curve_tube(f"Conduit{i}", pts, 0.055 if i == 0 else 0.04, bevel_res=2, taper=(1, 1, 0.9, 0.7)[: len(pts)])
        finish_object(pipe, glow if i == 0 else dark)
        parent(pipe, root)

    spark_bit = uv_sphere("Spark", 0.06, loc=(0.55, 0.85, 0.5), segments=8, rings=6)
    finish_object(spark_bit, spark)
    parent(spark_bit, root)

    shard = cube("BrokenPanel", (1.15, 0.72, 0.06), loc=(-1.55, -0.92, 0.25))
    shard.rotation_euler = (math.radians(40), math.radians(8), math.radians(50))
    finish_object(shard, rust)
    parent(shard, root)

    beacon = uv_sphere("beacon", 0.18, loc=(0.15, 0.1, 1.55), segments=12, rings=8)
    finish_object(beacon, glow)
    parent(beacon, root)
