"""Weathered lifepod hull and lived-in interior sci-fi props."""

from __future__ import annotations

import math

import bmesh
import bpy

from common import (
    add_bevel,
    add_subsurf,
    cube,
    curve_tube,
    cylinder,
    empty,
    finish_object,
    make_material,
    make_pbr_material,
    parent,
    recalc_normals,
    torus,
    uv_sphere,
)
from textures_pbr import maps


def _hull_mats():
    m = maps()
    hull = make_pbr_material("PodHull", m["hull"], metallic=0.55, roughness=0.38, emission_strength=0.15)
    dark = make_pbr_material("PodDark", m["gunmetal"], metallic=0.72, roughness=0.4)
    pontoon = make_pbr_material("PodPontoon", m["pontoon"], metallic=0.28, roughness=0.48)
    interior = make_pbr_material("PodInteriorMetal", m["interior"], metallic=0.58, roughness=0.46)
    stripe = make_material(
        "PodStripe",
        (0.96, 0.42, 0.12),
        metallic=0.22,
        roughness=0.4,
        emission=(1.0, 0.34, 0.08),
        emission_strength=0.55,
    )
    glass = make_material(
        "PodGlass",
        (0.04, 0.1, 0.12),
        metallic=0.85,
        roughness=0.06,
        emission=(0.04, 0.18, 0.22),
        emission_strength=0.25,
        alpha=1.0,
        transmission=0.0,
    )
    glow = make_material(
        "PodGlow",
        (0.15, 0.85, 0.9),
        metallic=0.1,
        roughness=0.2,
        emission=(0.12, 0.85, 0.9),
        emission_strength=3.5,
    )
    beacon_mat = make_material(
        "PodBeacon",
        (1.0, 0.28, 0.16),
        metallic=0.1,
        roughness=0.25,
        emission=(1.0, 0.18, 0.08),
        emission_strength=8.0,
    )
    amber = make_material(
        "PodAmber",
        (1.0, 0.62, 0.22),
        metallic=0.15,
        roughness=0.32,
        emission=(1.0, 0.5, 0.12),
        emission_strength=2.4,
    )
    return hull, dark, pontoon, interior, stripe, glass, glow, beacon_mat, amber


def _loft_hull(name: str) -> bpy.types.Object:
    """Watertight capsule-like hull along X with outward normals."""
    bm = bmesh.new()
    rings = 28
    segs = 32
    length = 4.6
    for i in range(rings):
        t = i / (rings - 1)
        x = -length * 0.5 + t * length
        # Nose/tail taper
        nose = 1.0 - max(0.0, (t - 0.72) / 0.28) ** 1.35 * 0.55
        tail = 1.0 - max(0.0, (0.22 - t) / 0.22) ** 1.2 * 0.42
        rx = 1.38 * nose * tail
        rz = 1.22 * nose * tail
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            y = math.cos(a) * rx
            z = math.sin(a) * rz + 0.08
            # Flatten belly slightly
            if z < -0.35:
                z = -0.35 + (z + 0.35) * 0.72
            bm.verts.new((x, y, z))
    # Cap ends
    nose_c = bm.verts.new((length * 0.52, 0.0, 0.08))
    tail_c = bm.verts.new((-length * 0.52, 0.0, 0.06))
    bm.verts.ensure_lookup_table()
    for i in range(rings - 1):
        for s in range(segs):
            v0 = bm.verts[i * segs + s]
            v1 = bm.verts[i * segs + (s + 1) % segs]
            v2 = bm.verts[(i + 1) * segs + (s + 1) % segs]
            v3 = bm.verts[(i + 1) * segs + s]
            bm.faces.new((v0, v1, v2, v3))
    last = (rings - 1) * segs
    for s in range(segs):
        bm.faces.new((bm.verts[last + s], bm.verts[last + (s + 1) % segs], nose_c))
        bm.faces.new((bm.verts[(s + 1) % segs], bm.verts[s], tail_c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_fabricator() -> None:
    m = maps()
    body = make_pbr_material("FabBody", m["interior"], metallic=0.62, roughness=0.4)
    dark = make_pbr_material("FabDark", m["gunmetal"], metallic=0.55, roughness=0.42)
    steel = make_pbr_material("FabSteel", m["gunmetal"], metallic=0.88, roughness=0.28, tint=(1.15, 1.18, 1.2))
    glow = make_material(
        "FabHolo",
        (0.2, 0.9, 0.95),
        metallic=0.05,
        roughness=0.12,
        emission=(0.2, 0.95, 1.0),
        emission_strength=2.4,
        alpha=0.72,
        transmission=0.2,
    )
    amber = make_material(
        "FabAmber",
        (1.0, 0.62, 0.22),
        metallic=0.2,
        roughness=0.3,
        emission=(1.0, 0.5, 0.12),
        emission_strength=3.2,
    )

    root = empty("fabricator")
    housing = cube("FabHousing", (1.48, 0.86, 1.12), loc=(0, 0, 0.56))
    add_bevel(housing, 0.05, 4)
    finish_object(housing, body)
    parent(housing, root)

    bay = cube("PrintBay", (0.72, 0.5, 0.18), loc=(0, 0.06, 1.08))
    add_bevel(bay, 0.02, 3)
    finish_object(bay, dark)
    parent(bay, root)

    holo = cylinder("holo", 0.28, 0.014, loc=(0, 0.04, 1.2), verts=28)
    finish_object(holo, glow)
    parent(holo, root)
    holo_ring = torus("HoloRing", 0.32, 0.02, loc=(0, 0.04, 1.18), major_seg=28, minor_seg=10)
    finish_object(holo_ring, glow)
    parent(holo_ring, root)

    hazard = cube("HazardBar", (1.36, 0.06, 0.08), loc=(0, 0.44, 0.22))
    finish_object(hazard, amber)
    parent(hazard, root)

    for side, sx in (("L", -1), ("R", 1)):
        base = cylinder(f"ArmBase{side}", 0.08, 0.16, loc=(-0.48 * sx, -0.22, 1.18), verts=14)
        finish_object(base, steel)
        parent(base, root)
        joint1 = uv_sphere(f"ArmJoint1{side}", 0.07, loc=(-0.48 * sx, -0.22, 1.3), segments=12, rings=8)
        finish_object(joint1, steel)
        parent(joint1, root)
        upper = cylinder(
            f"ArmUpper{side}",
            0.038,
            0.4,
            loc=(-0.28 * sx, -0.08, 1.46),
            rot=(math.radians(50), math.radians(16 * sx), math.radians(28 * sx)),
            verts=12,
        )
        finish_object(upper, steel)
        parent(upper, root)
        joint2 = uv_sphere(f"ArmJoint2{side}", 0.052, loc=(-0.08 * sx, 0.08, 1.56), segments=10, rings=8)
        finish_object(joint2, steel)
        parent(joint2, root)
        forearm = cylinder(
            f"ArmFore{side}",
            0.03,
            0.3,
            loc=(0.06 * sx, 0.18, 1.4),
            rot=(math.radians(74), 0, math.radians(-10 * sx)),
            verts=12,
        )
        finish_object(forearm, steel)
        parent(forearm, root)
        claw = cube(f"Claw{side}", (0.016, 0.11, 0.014), loc=(0.14 * sx, 0.26, 1.22))
        add_bevel(claw, 0.003, 2)
        finish_object(claw, dark)
        parent(claw, root)

    panel = cube("FabPanel", (0.44, 0.04, 0.24), loc=(0.46, 0.44, 0.66))
    add_bevel(panel, 0.01, 2)
    finish_object(panel, glow)
    parent(panel, root)

    for i, x in enumerate((-0.52, -0.38, -0.24)):
        lamp = uv_sphere(f"FabLamp{i}", 0.026, loc=(x, 0.44, 0.92), segments=10, rings=8)
        finish_object(lamp, amber if i == 1 else glow)
        parent(lamp, root)

    for sx, name in ((-0.54, "FabFootL"), (0.54, "FabFootR")):
        foot = cube(name, (0.2, 0.74, 0.08), loc=(sx, 0, 0.04))
        add_bevel(foot, 0.015, 2)
        finish_object(foot, dark)
        parent(foot, root)


def build_console() -> None:
    m = maps()
    body = make_pbr_material("ConsoleBody", m["interior"], metallic=0.58, roughness=0.42)
    dark = make_pbr_material("ConsoleDark", m["gunmetal"], metallic=0.5, roughness=0.46)
    screen = make_pbr_material("ConsoleScreen", m["lcd"], metallic=0.08, roughness=0.18, emission_strength=3.6)
    warm = make_material(
        "ConsoleWarm",
        (0.95, 0.62, 0.28),
        metallic=0.1,
        roughness=0.28,
        emission=(1.0, 0.55, 0.18),
        emission_strength=2.8,
    )
    key = make_material(
        "ConsoleKey",
        (0.2, 0.7, 0.55),
        metallic=0.2,
        roughness=0.32,
        emission=(0.15, 0.85, 0.55),
        emission_strength=1.8,
    )

    root = empty("console")
    desk = cube("ConsoleDesk", (1.78, 0.68, 0.16), loc=(0, 0, 0.74))
    desk.rotation_euler[0] = math.radians(-18)
    add_bevel(desk, 0.022, 3)
    finish_object(desk, body)
    parent(desk, root)

    pedestal = cube("ConsolePedestal", (1.54, 0.46, 0.72), loc=(0, -0.04, 0.36))
    add_bevel(pedestal, 0.035, 3)
    finish_object(pedestal, dark)
    parent(pedestal, root)

    for name, x in (("BezelL", -0.42), ("BezelR", 0.42)):
        bezel = cube(name, (0.78, 0.04, 0.5), loc=(x, 0.16, 1.1))
        bezel.rotation_euler[0] = math.radians(-22)
        add_bevel(bezel, 0.01, 2)
        finish_object(bezel, body)
        parent(bezel, root)

    left = cube("ScreenL", (0.68, 0.018, 0.4), loc=(-0.42, 0.19, 1.1))
    left.rotation_euler[0] = math.radians(-22)
    finish_object(left, screen)
    parent(left, root)
    right = cube("ScreenR", (0.68, 0.018, 0.4), loc=(0.42, 0.19, 1.1))
    right.rotation_euler[0] = math.radians(-22)
    finish_object(right, screen)
    parent(right, root)

    for i in range(10):
        x = -0.78 + i * 0.17
        btn = cylinder(f"Key{i}", 0.026, 0.02, loc=(x, 0.2, 0.8), rot=(math.radians(72), 0, 0), verts=12)
        finish_object(btn, key if i % 2 == 0 else warm)
        parent(btn, root)

    stick = cylinder("Throttle", 0.028, 0.16, loc=(0.72, 0.08, 0.86), verts=12)
    finish_object(stick, dark)
    parent(stick, root)
    knob = uv_sphere("ThrottleKnob", 0.045, loc=(0.72, 0.08, 0.96), segments=12, rings=8)
    finish_object(knob, warm)
    parent(knob, root)

    cable = curve_tube(
        "ConsoleCable",
        [(-0.7, -0.28, 0.2), (-0.9, -0.42, 0.08), (-1.05, -0.2, 0.04)],
        0.018,
        bevel_res=2,
        taper=(1, 1, 1),
    )
    finish_object(cable, dark)
    parent(cable, root)

    chart = cube("ChartStrip", (1.42, 0.02, 0.05), loc=(0, 0.3, 0.88))
    chart.rotation_euler[0] = math.radians(-18)
    finish_object(chart, warm)
    parent(chart, root)


def build_locker() -> None:
    m = maps()
    body = make_pbr_material("LockerBody", m["interior"], metallic=0.68, roughness=0.38)
    rib = make_pbr_material("LockerRib", m["gunmetal"], metallic=0.75, roughness=0.34)
    dark = make_pbr_material("LockerDark", m["gunmetal"], metallic=0.42, roughness=0.5)
    handle = make_material("LockerHandle", (0.7, 0.55, 0.25), metallic=0.9, roughness=0.28)
    lamp = make_material(
        "LockerLamp",
        (0.3, 0.9, 1.0),
        metallic=0.1,
        roughness=0.25,
        emission=(0.2, 0.85, 1.0),
        emission_strength=2.6,
    )
    amber = make_material(
        "LockerStencil",
        (0.95, 0.7, 0.18),
        metallic=0.1,
        roughness=0.4,
        emission=(0.8, 0.5, 0.1),
        emission_strength=0.4,
    )

    root = empty("storage_locker")
    shell = cube("LockerShell", (0.76, 0.56, 1.68), loc=(0, 0, 0.84))
    add_bevel(shell, 0.028, 3)
    finish_object(shell, body)
    parent(shell, root)

    door = cube("LockerDoor", (0.66, 0.04, 1.52), loc=(0, 0.29, 0.84))
    add_bevel(door, 0.012, 2)
    finish_object(door, body)
    parent(door, root)

    latch = cube("LatchBar", (0.5, 0.03, 0.05), loc=(0, 0.33, 0.86))
    finish_object(latch, handle)
    parent(latch, root)

    for i in range(7):
        z = 0.2 + i * 0.22
        band = cube(f"Rib{i}", (0.78, 0.58, 0.032), loc=(0, 0, z))
        add_bevel(band, 0.007, 2)
        finish_object(band, rib)
        parent(band, root)

    stencil = cube("Stencil", (0.28, 0.01, 0.08), loc=(0, 0.32, 1.42))
    finish_object(stencil, amber)
    parent(stencil, root)

    status = uv_sphere("LockerLed", 0.026, loc=(-0.24, 0.32, 1.52), segments=10, rings=8)
    finish_object(status, lamp)
    parent(status, root)

    vent = cube("LockerVent", (0.42, 0.02, 0.14), loc=(0, 0.3, 0.22))
    finish_object(vent, dark)
    parent(vent, root)


def build_interior_props() -> None:
    build_fabricator()
    fab = [o for o in bpy.data.objects if o.name == "fabricator"][0]
    fab.location = (0.0, -2.45, 0.0)

    build_console()
    console = [o for o in bpy.data.objects if o.name == "console"][0]
    console.location = (-2.05, 0.35, 0.0)
    console.rotation_euler[2] = math.radians(90)

    build_locker()
    locker = [o for o in bpy.data.objects if o.name == "storage_locker"][0]
    locker.location = (2.15, -1.55, 0.0)
    locker.rotation_euler[2] = math.radians(-20)


def build_lifepod_hull() -> None:
    hull, dark, pontoon, _interior, stripe, glass, glow, beacon_mat, amber = _hull_mats()
    root = empty("lifepod_hull")

    shell = _loft_hull("HullShell")
    add_subsurf(shell, 1)
    finish_object(shell, hull)
    parent(shell, root)

    for i, x in enumerate((-1.15, -0.15, 0.85)):
        rib = torus(f"ArmorRib{i}", 1.42, 0.055, loc=(x, 0, 0.08), rot=(0, math.radians(90), 0), major_seg=36, minor_seg=10)
        finish_object(rib, stripe if i == 1 else dark)
        parent(rib, root)

    # Observation dome: opaque metal collar + recessed dark glass
    collar = cylinder("DomeCollar", 0.62, 0.16, loc=(1.55, 0, 0.92), verts=28)
    finish_object(collar, dark)
    parent(collar, root)
    dome_frame = torus("DomeFrame", 0.58, 0.055, loc=(1.55, 0, 1.02), major_seg=28, minor_seg=10)
    finish_object(dome_frame, hull)
    parent(dome_frame, root)
    glass_dome = uv_sphere("Viewport", 0.5, loc=(1.55, 0, 0.98), segments=24, rings=14)
    glass_dome.scale = (1.0, 1.0, 0.42)
    finish_object(glass_dome, glass)
    parent(glass_dome, root)

    hatch = cylinder("Hatch", 0.48, 0.14, loc=(-2.28, 0, 0.08), rot=(0, math.radians(90), 0), verts=24)
    finish_object(hatch, dark)
    parent(hatch, root)
    wheel = torus("HatchWheel", 0.22, 0.028, loc=(-2.38, 0, 0.08), rot=(0, math.radians(90), 0), major_seg=20, minor_seg=8)
    finish_object(wheel, amber)
    parent(wheel, root)
    spoke_a = cube("HatchSpokeA", (0.03, 0.4, 0.03), loc=(-2.38, 0, 0.08))
    finish_object(spoke_a, amber)
    parent(spoke_a, root)
    spoke_b = cube("HatchSpokeB", (0.03, 0.03, 0.4), loc=(-2.38, 0, 0.08))
    finish_object(spoke_b, amber)
    parent(spoke_b, root)
    hatch_glow = cylinder("HatchGlow", 0.18, 0.02, loc=(-2.4, 0, 0.08), rot=(0, math.radians(90), 0), verts=16)
    finish_object(hatch_glow, glow)
    parent(hatch_glow, root)

    for i, y in enumerate((-1.62, 1.62)):
        pontoon_body = cylinder(f"Pontoon{i}", 0.28, 2.05, loc=(0.05, y, -1.22), rot=(0, math.radians(90), 0), verts=18)
        add_subsurf(pontoon_body, 1)
        finish_object(pontoon_body, pontoon)
        parent(pontoon_body, root)
        nose_p = uv_sphere(f"PontoonNose{i}", 0.28, loc=(1.08, y, -1.22), segments=14, rings=10)
        finish_object(nose_p, pontoon)
        parent(nose_p, root)
        clamp = torus(f"Clamp{i}", 0.3, 0.035, loc=(0.15, y, -1.22), rot=(0, math.radians(90), 0), major_seg=16, minor_seg=8)
        finish_object(clamp, dark)
        parent(clamp, root)
        strut = cylinder(
            f"Strut{i}",
            0.055,
            0.62,
            loc=(0.1, y * 0.7, -0.78),
            rot=(math.radians(20 if y > 0 else -20), 0, 0),
            verts=10,
        )
        finish_object(strut, dark)
        parent(strut, root)
        thruster = cylinder(f"Thruster{i}", 0.16, 0.38, loc=(-1.5, y, -1.22), rot=(0, math.radians(90), 0), verts=14, radius2=0.22)
        finish_object(thruster, dark)
        parent(thruster, root)

    mast = cylinder("Mast", 0.05, 1.5, loc=(-0.2, 0, 1.58), verts=12)
    finish_object(mast, dark)
    parent(mast, root)
    antenna = cylinder("Antenna", 0.014, 1.1, loc=(-0.2, 0, 2.78), verts=8)
    finish_object(antenna, hull)
    parent(antenna, root)
    beacon = uv_sphere("beacon", 0.13, loc=(-0.2, 0, 2.2), segments=12, rings=8)
    finish_object(beacon, beacon_mat)
    parent(beacon, root)

    for i in range(5):
        rung = cylinder(f"Rung{i}", 0.024, 0.54, loc=(-2.32, 0, -0.62 + i * 0.26), rot=(math.radians(90), 0, 0), verts=8)
        finish_object(rung, dark)
        parent(rung, root)
    rail_l = cylinder("LadderRailL", 0.02, 1.35, loc=(-2.32, 0.26, 0.0), verts=8)
    finish_object(rail_l, dark)
    parent(rail_l, root)
    rail_r = cylinder("LadderRailR", 0.02, 1.35, loc=(-2.32, -0.26, 0.0), verts=8)
    finish_object(rail_r, dark)
    parent(rail_r, root)

    rail = curve_tube(
        "TopRail",
        [(-1.3, 0.58, 1.12), (0.0, 0.66, 1.26), (1.15, 0.52, 1.08)],
        0.024,
        bevel_res=2,
        taper=(1, 1, 1),
    )
    finish_object(rail, dark)
    parent(rail, root)

    # Scorch plate near the tail
    scorch = cube("ScorchPlate", (0.9, 1.1, 0.04), loc=(-1.55, 0, 0.95))
    finish_object(scorch, dark)
    parent(scorch, root)

    recalc_normals(shell)
