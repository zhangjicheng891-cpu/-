"""Organic jellyfish plus armored stalker / leviathan predators."""

from __future__ import annotations

import math

from common import (
    add_subsurf,
    cone,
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


def _bell_sculpt(v) -> None:
    x, y, z = v.co
    r = math.hypot(x, y)
    if z < 0.02:
        v.co.z = z * 0.35 - 0.02
    rim = max(0.0, r - 0.28)
    ang = math.atan2(y, x)
    scallop = math.sin(ang * 10.0) * 0.045 * min(1.0, rim * 4.0)
    v.co.x += math.cos(ang) * scallop
    v.co.y += math.sin(ang) * scallop
    v.co.z += math.sin(ang * 10.0) * 0.03 * min(1.0, rim * 3.5)
    if z > 0.15:
        v.co.z += 0.04 * (1.0 - min(1.0, r / 0.5))


def build_jellyfish() -> None:
    bell_mat = make_material(
        "JellyBell",
        (0.45, 0.92, 1.0),
        metallic=0.02,
        roughness=0.18,
        emission=(0.2, 0.75, 0.95),
        emission_strength=1.8,
        alpha=0.48,
        transmission=0.45,
        ior=1.33,
    )
    organ = make_material(
        "JellyOrgan",
        (0.55, 0.35, 1.0),
        metallic=0.0,
        roughness=0.22,
        emission=(0.55, 0.3, 1.0),
        emission_strength=4.5,
        alpha=0.8,
    )
    tent_mat = make_material(
        "JellyTentacle",
        (0.55, 0.9, 1.0),
        metallic=0.0,
        roughness=0.28,
        emission=(0.25, 0.7, 0.9),
        emission_strength=1.4,
        alpha=0.62,
        transmission=0.2,
    )
    root = empty("jellyfish")

    bell = uv_sphere("Bell", 0.52, loc=(0, 0, 0.18), segments=32, rings=20)
    add_subsurf(bell, 1)
    finish_object(bell, bell_mat)
    deform_mesh(bell, _bell_sculpt)
    paint_vertex_colors(bell, lambda co, n: (0.45 + 0.2 * max(0.0, co.z), 0.85, 1.0))
    parent(bell, root)

    rim = torus("BellRim", 0.5, 0.035, loc=(0, 0, 0.02), major_seg=36, minor_seg=10)
    finish_object(rim, bell_mat)
    parent(rim, root)

    core = uv_sphere("OrganCore", 0.16, loc=(0, 0, 0.12), segments=16, rings=12)
    finish_object(core, organ)
    parent(core, root)
    for i in range(4):
        a = i * math.pi * 0.5 + 0.3
        gland = uv_sphere(f"Gland{i}", 0.07, loc=(math.cos(a) * 0.16, math.sin(a) * 0.16, 0.08), segments=12, rings=8)
        finish_object(gland, organ)
        parent(gland, root)

    for i in range(10):
        a = (i / 10.0) * math.pi * 2.0
        reach = 0.18 + (i % 3) * 0.04
        sway = 0.12 + (i % 4) * 0.03
        pts = [
            (math.cos(a) * reach, math.sin(a) * reach, 0.0),
            (math.cos(a) * (reach + 0.04), math.sin(a) * (reach + 0.04), -0.28),
            (math.cos(a + 0.25) * (reach + sway), math.sin(a + 0.25) * (reach + sway), -0.62),
            (math.cos(a - 0.15) * (reach + sway * 1.3), math.sin(a - 0.15) * (reach + sway * 1.3), -0.98),
            (math.cos(a + 0.1) * (reach + 0.08), math.sin(a + 0.1) * (reach + 0.08), -1.28 - (i % 3) * 0.08),
        ]
        tent = curve_tube(f"Tentacle{i}", pts, 0.018 if i % 2 == 0 else 0.012, bevel_res=2)
        finish_object(tent, tent_mat)
        parent(tent, root)

    for i in range(4):
        a = i * math.pi * 0.5
        pts = [
            (math.cos(a) * 0.06, math.sin(a) * 0.06, 0.02),
            (math.cos(a) * 0.1, math.sin(a) * 0.1, -0.22),
            (math.cos(a + 0.4) * 0.14, math.sin(a + 0.4) * 0.14, -0.5),
        ]
        arm = curve_tube(f"OralArm{i}", pts, 0.028, bevel_res=2, taper=(1.0, 0.7, 0.35))
        finish_object(arm, organ)
        parent(arm, root)


def build_stalker() -> None:
    m = maps()
    hide = make_pbr_material("StalkerHide", m["chitin"], metallic=0.16, roughness=0.46, emission_strength=0.35, tint=(0.7, 1.05, 0.85))
    belly = make_pbr_material("StalkerBelly", m["chitin"], metallic=0.08, roughness=0.55, tint=(1.35, 1.4, 1.25))
    plate = make_pbr_material("StalkerPlate", m["chitin"], metallic=0.28, roughness=0.4, tint=(0.55, 0.7, 0.62))
    eye = make_material(
        "StalkerEye",
        (1.0, 0.62, 0.22),
        metallic=0.05,
        roughness=0.2,
        emission=(1.0, 0.45, 0.1),
        emission_strength=6.0,
    )
    tooth = make_material("StalkerTooth", (0.85, 0.86, 0.8), metallic=0.05, roughness=0.35)

    root = empty("stalker")
    body = uv_sphere("Body", 0.58, loc=(0.05, 0, 0), segments=28, rings=18)
    body.scale = (2.55, 0.72, 0.62)
    add_subsurf(body, 1)
    finish_object(body, hide)
    parent(body, root)

    head = uv_sphere("Head", 0.38, loc=(1.55, 0, 0.05), segments=22, rings=14)
    head.scale = (1.35, 0.78, 0.7)
    finish_object(head, hide)
    parent(head, root)

    crest = cone("Crest", 0.1, 0.62, loc=(1.42, 0, 0.46), rot=(0, math.radians(-35), 0), verts=10)
    finish_object(crest, plate)
    parent(crest, root)
    horn_l = cone("HornL", 0.045, 0.38, loc=(1.5, 0.16, 0.38), rot=(math.radians(-20), math.radians(-30), 0), verts=8)
    finish_object(horn_l, plate)
    parent(horn_l, root)
    horn_r = cone("HornR", 0.045, 0.38, loc=(1.5, -0.16, 0.38), rot=(math.radians(20), math.radians(-30), 0), verts=8)
    finish_object(horn_r, plate)
    parent(horn_r, root)

    jaw = cone("Jaw", 0.2, 0.85, loc=(2.12, 0, -0.12), rot=(0, math.radians(90), 0), verts=12)
    finish_object(jaw, belly)
    parent(jaw, root)

    for side, name in ((1, "MandibleL"), (-1, "MandibleR")):
        mand = curve_tube(
            name,
            [(1.7, 0.12 * side, -0.08), (2.05, 0.22 * side, -0.16), (2.28, 0.1 * side, -0.06)],
            0.035,
            bevel_res=2,
            taper=(1.0, 0.7, 0.3),
        )
        finish_object(mand, plate)
        parent(mand, root)

    for i in range(8):
        t = cone(
            f"Tooth{i}",
            0.022,
            0.11,
            loc=(2.05 + (i % 4) * 0.05, -0.1 + (i // 4) * 0.2, -0.16),
            rot=(math.radians(180), 0, 0),
            verts=6,
        )
        finish_object(t, tooth)
        parent(t, root)

    tail = empty("tail", loc=(-1.35, 0, 0))
    parent(tail, root)
    tail_mesh = cone("TailFin", 0.38, 1.15, loc=(-0.55, 0, 0), rot=(0, math.radians(-90), 0), verts=12)
    tail_mesh.scale = (1.0, 1.35, 0.22)
    finish_object(tail_mesh, hide)
    parent(tail_mesh, tail)

    pec_l = cube("wingL", (0.95, 0.05, 0.48), loc=(0.4, 0.66, -0.04))
    pec_l.rotation_euler = (math.radians(22), math.radians(-18), math.radians(32))
    add_subsurf(pec_l, 2)
    finish_object(pec_l, hide)
    parent(pec_l, root)
    pec_r = cube("wingR", (0.95, 0.05, 0.48), loc=(0.4, -0.66, -0.04))
    pec_r.rotation_euler = (math.radians(-22), math.radians(18), math.radians(-32))
    add_subsurf(pec_r, 2)
    finish_object(pec_r, hide)
    parent(pec_r, root)

    dorsal = cube("Dorsal", (0.9, 0.04, 0.46), loc=(0.0, 0, 0.54))
    add_subsurf(dorsal, 1)
    finish_object(dorsal, plate)
    parent(dorsal, root)

    for i in range(6):
        plate_m = cube(f"DorsalPlate{i}", (0.22, 0.18, 0.06), loc=(0.75 - i * 0.3, 0, 0.4))
        finish_object(plate_m, plate)
        parent(plate_m, root)

    eye_l = uv_sphere("EyeL", 0.07, loc=(1.68, 0.26, 0.14), segments=12, rings=8)
    finish_object(eye_l, eye)
    parent(eye_l, root)
    eye_r = uv_sphere("EyeR", 0.07, loc=(1.68, -0.26, 0.14), segments=12, rings=8)
    finish_object(eye_r, eye)
    parent(eye_r, root)

    paint_vertex_colors(body, lambda co, n: (0.22 + 0.08 * max(0.0, -co.z), 0.34, 0.28))
    _ = cylinder


def _sculpt_head(v) -> None:
    x, y, z = v.co
    # Armored brow ridge
    if z > 0.4 and x > 0.2:
        v.co.z += 0.18
        v.co.x += 0.08
    if z < -0.35:
        v.co.z *= 0.82
    v.co.y *= 1.0 + 0.08 * math.sin(x * 1.4)


def build_leviathan() -> None:
    m = maps()
    hide = make_pbr_material("LeviHide", m["chitin"], metallic=0.22, roughness=0.42, emission_strength=1.15)
    plate = make_pbr_material("LeviPlate", m["chitin"], metallic=0.34, roughness=0.36, emission_strength=0.55, tint=(0.7, 0.78, 0.85))
    glow = make_material(
        "LeviGlow",
        (0.2, 0.9, 1.0),
        metallic=0.05,
        roughness=0.22,
        emission=(0.15, 0.85, 1.0),
        emission_strength=5.5,
    )
    eye = make_material(
        "LeviEye",
        (1.0, 0.72, 0.22),
        metallic=0.05,
        roughness=0.16,
        emission=(1.0, 0.55, 0.12),
        emission_strength=7.5,
    )
    eye_cyan = make_material(
        "LeviEyeCyan",
        (0.35, 0.95, 1.0),
        metallic=0.05,
        roughness=0.16,
        emission=(0.2, 0.9, 1.0),
        emission_strength=7.0,
    )
    tooth = make_material("LeviTooth", (0.82, 0.84, 0.78), metallic=0.04, roughness=0.3)

    root = empty("leviathan")
    segs = []
    for i in range(8):
        r = 2.35 - i * 0.16
        seg = uv_sphere(f"seg-{i}", r, loc=(6.2 - i * 2.05, 0, 0), segments=22, rings=14)
        seg.scale = (1.22, 0.92, 0.8)
        add_subsurf(seg, 1)
        finish_object(seg, hide)
        parent(seg, root)
        segs.append(seg)
        if 0 < i < 7:
            strip_l = curve_tube(
                f"GlowL{i}",
                [(5.4 - i * 2.05, r * 0.78, 0.18), (6.2 - i * 2.05, r * 0.86, 0.08), (7.0 - i * 2.05, r * 0.74, 0.16)],
                0.055,
                bevel_res=2,
                taper=(1, 1, 1),
            )
            finish_object(strip_l, glow)
            parent(strip_l, root)
            strip_r = curve_tube(
                f"GlowR{i}",
                [(5.4 - i * 2.05, -r * 0.78, 0.18), (6.2 - i * 2.05, -r * 0.86, 0.08), (7.0 - i * 2.05, -r * 0.74, 0.16)],
                0.055,
                bevel_res=2,
                taper=(1, 1, 1),
            )
            finish_object(strip_r, glow)
            parent(strip_r, root)
        plate_m = cube(f"Armor{i}", (1.15, 0.78, 0.14), loc=(6.2 - i * 2.05, 0, r * 0.64))
        add_subsurf(plate_m, 1)
        finish_object(plate_m, plate)
        parent(plate_m, root)
        spine = cone(f"Spine{i}", 0.16, 0.85 + (i % 3) * 0.12, loc=(6.2 - i * 2.05, 0, r * 0.78), verts=8)
        finish_object(spine, plate)
        parent(spine, root)

    head = uv_sphere("Head", 2.5, loc=(9.35, 0, 0.12), segments=28, rings=18)
    head.scale = (1.38, 1.05, 0.82)
    add_subsurf(head, 1)
    finish_object(head, hide)
    deform_mesh(head, _sculpt_head)
    parent(head, root)

    crest = cube("SkullPlate", (2.4, 1.6, 0.28), loc=(9.5, 0, 1.35))
    add_subsurf(crest, 1)
    finish_object(crest, plate)
    parent(crest, root)

    jaw = cone("Jaw", 1.05, 3.2, loc=(12.15, 0, -0.32), rot=(0, math.radians(90), 0), verts=16)
    finish_object(jaw, hide)
    parent(jaw, root)
    jaw_low = cube("LowerJaw", (2.4, 1.15, 0.28), loc=(11.6, 0, -0.85))
    add_subsurf(jaw_low, 1)
    finish_object(jaw_low, plate)
    parent(jaw_low, root)

    for side, nm in ((1, "HornL"), (-1, "HornR")):
        horn = curve_tube(
            nm,
            [(9.6, 0.7 * side, 1.15), (10.35, 1.1 * side, 1.85), (10.95, 0.82 * side, 2.35)],
            0.18,
            bevel_res=3,
            taper=(1.0, 0.7, 0.22),
        )
        finish_object(horn, plate)
        parent(horn, root)

    for side, nm in ((1, "MandibleL"), (-1, "MandibleR")):
        mand = curve_tube(
            nm,
            [(11.15, 0.58 * side, -0.38), (12.45, 1.05 * side, -0.62), (13.35, 0.38 * side, -0.18)],
            0.16,
            bevel_res=3,
            taper=(1.0, 0.62, 0.22),
        )
        finish_object(mand, plate)
        parent(mand, root)

    for i in range(12):
        t = cone(
            f"Tooth{i}",
            0.075,
            0.42,
            loc=(12.15 + (i % 6) * 0.16, -0.42 + (i // 6) * 0.84, -0.58),
            rot=(math.radians(180), 0, 0),
            verts=7,
        )
        finish_object(t, tooth)
        parent(t, root)

    wing_l = cube("wingL", (4.8, 0.14, 2.5), loc=(2.6, 4.2, 0.05))
    wing_l.rotation_euler = (math.radians(16), math.radians(-12), math.radians(34))
    add_subsurf(wing_l, 2)
    finish_object(wing_l, hide)
    parent(wing_l, root)
    wing_r = cube("wingR", (4.8, 0.14, 2.5), loc=(2.6, -4.2, 0.05))
    wing_r.rotation_euler = (math.radians(-16), math.radians(12), math.radians(-34))
    add_subsurf(wing_r, 2)
    finish_object(wing_r, hide)
    parent(wing_r, root)
    for side, nm in ((1, "WingPlateL"), (-1, "WingPlateR")):
        plate_w = cube(nm, (3.2, 0.08, 0.55), loc=(2.4, 3.6 * side, 0.22))
        plate_w.rotation_euler = (math.radians(10 * side), 0, math.radians(28 * side))
        finish_object(plate_w, plate)
        parent(plate_w, root)

    tail = empty("tail", loc=(-10.2, 0, 0))
    parent(tail, root)
    fluke = cube("TailFluke", (1.9, 0.12, 2.6), loc=(-0.85, 0, 0))
    add_subsurf(fluke, 2)
    finish_object(fluke, hide)
    parent(fluke, tail)
    fluke_l = cube("TailForkL", (1.1, 0.08, 1.1), loc=(-1.5, 0.7, 0.15))
    fluke_l.rotation_euler[2] = math.radians(28)
    add_subsurf(fluke_l, 1)
    finish_object(fluke_l, hide)
    parent(fluke_l, tail)
    fluke_r = cube("TailForkR", (1.1, 0.08, 1.1), loc=(-1.5, -0.7, 0.15))
    fluke_r.rotation_euler[2] = math.radians(-28)
    add_subsurf(fluke_r, 1)
    finish_object(fluke_r, hide)
    parent(fluke_r, tail)

    eyes = [
        ("EyeL", 10.55, 1.38, 0.68, eye),
        ("EyeR", 10.55, -1.38, 0.68, eye),
        ("EyeL2", 10.15, 1.55, 0.28, eye_cyan),
        ("EyeR2", 10.15, -1.55, 0.28, eye_cyan),
        ("EyeL3", 9.85, 1.22, 0.95, eye),
        ("EyeR3", 9.85, -1.22, 0.95, eye),
    ]
    for name, x, y, z, mat in eyes:
        e = uv_sphere(name, 0.26 if "3" not in name and "2" not in name else 0.18, loc=(x, y, z), segments=14, rings=10)
        finish_object(e, mat)
        parent(e, root)
    _ = segs
