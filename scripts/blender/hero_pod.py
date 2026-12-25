"""Lifepod hull and interior sci-fi props."""

from __future__ import annotations

import math

from common import (
    add_bevel,
    add_subsurf,
    cone,
    cube,
    curve_tube,
    cylinder,
    empty,
    finish_object,
    make_material,
    parent,
    torus,
    uv_sphere,
)


def build_fabricator() -> None:
    body = make_material("FabBody", (0.22, 0.3, 0.34), metallic=0.62, roughness=0.38)
    dark = make_material("FabDark", (0.08, 0.1, 0.12), metallic=0.5, roughness=0.42)
    steel = make_material("FabSteel", (0.55, 0.6, 0.64), metallic=0.88, roughness=0.26)
    glow = make_material(
        "FabHolo",
        (0.2, 0.9, 0.95),
        metallic=0.05,
        roughness=0.12,
        emission=(0.2, 0.95, 1.0),
        emission_strength=2.1,
        alpha=0.7,
        transmission=0.25,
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
    housing = cube("FabHousing", (1.42, 0.78, 1.05), loc=(0, 0, 0.52))
    add_bevel(housing, 0.06, 4)
    add_subsurf(housing, 1)
    finish_object(housing, body)
    parent(housing, root)

    lip = cube("FabLip", (1.28, 0.62, 0.08), loc=(0, 0.04, 1.06))
    add_bevel(lip, 0.02, 3)
    finish_object(lip, dark)
    parent(lip, root)

    well = cylinder("FabWell", 0.28, 0.08, loc=(0, 0.02, 1.08), verts=24)
    finish_object(well, dark)
    parent(well, root)

    holo = cylinder("holo", 0.26, 0.012, loc=(0, 0.02, 1.16), verts=28)
    finish_object(holo, glow)
    parent(holo, root)

    holo_ring = torus("HoloRing", 0.3, 0.018, loc=(0, 0.02, 1.14), major_seg=28, minor_seg=10)
    finish_object(holo_ring, glow)
    parent(holo_ring, root)

    # Articulated arm rooted on the housing deck
    base = cylinder("ArmBase", 0.09, 0.14, loc=(-0.5, -0.22, 1.14), verts=16)
    finish_object(base, steel)
    parent(base, root)
    joint1 = uv_sphere("ArmJoint1", 0.075, loc=(-0.5, -0.22, 1.24), segments=14, rings=10)
    finish_object(joint1, steel)
    parent(joint1, root)
    upper = cylinder("ArmUpper", 0.042, 0.38, loc=(-0.34, -0.1, 1.4), rot=(math.radians(48), math.radians(18), math.radians(32)), verts=14)
    finish_object(upper, steel)
    parent(upper, root)
    joint2 = uv_sphere("ArmJoint2", 0.058, loc=(-0.16, 0.04, 1.52), segments=12, rings=8)
    finish_object(joint2, steel)
    parent(joint2, root)
    forearm = cylinder("ArmFore", 0.032, 0.32, loc=(-0.02, 0.16, 1.38), rot=(math.radians(72), 0, math.radians(-8)), verts=12)
    finish_object(forearm, steel)
    parent(forearm, root)
    wrist = uv_sphere("ArmWrist", 0.04, loc=(0.08, 0.24, 1.24), segments=10, rings=8)
    finish_object(wrist, steel)
    parent(wrist, root)
    claw_l = cube("ClawL", (0.018, 0.1, 0.014), loc=(0.12, 0.28, 1.2))
    claw_l.rotation_euler[2] = math.radians(18)
    add_bevel(claw_l, 0.003, 2)
    finish_object(claw_l, dark)
    parent(claw_l, root)
    claw_r = cube("ClawR", (0.018, 0.1, 0.014), loc=(0.16, 0.22, 1.2))
    claw_r.rotation_euler[2] = math.radians(-16)
    add_bevel(claw_r, 0.003, 2)
    finish_object(claw_r, dark)
    parent(claw_r, root)

    panel = cube("FabPanel", (0.42, 0.04, 0.22), loc=(0.42, 0.4, 0.62))
    add_bevel(panel, 0.01, 2)
    finish_object(panel, glow)
    parent(panel, root)

    for i, x in enumerate((-0.5, -0.38, -0.26)):
        lamp = uv_sphere(f"FabLamp{i}", 0.025, loc=(x, 0.4, 0.88), segments=10, rings=8)
        finish_object(lamp, amber if i == 1 else glow)
        parent(lamp, root)

    foot_l = cube("FabFootL", (0.18, 0.7, 0.08), loc=(-0.52, 0, 0.04))
    add_bevel(foot_l, 0.015, 2)
    finish_object(foot_l, dark)
    parent(foot_l, root)
    foot_r = cube("FabFootR", (0.18, 0.7, 0.08), loc=(0.52, 0, 0.04))
    add_bevel(foot_r, 0.015, 2)
    finish_object(foot_r, dark)
    parent(foot_r, root)


def build_console() -> None:
    body = make_material("ConsoleBody", (0.16, 0.22, 0.26), metallic=0.58, roughness=0.4)
    dark = make_material("ConsoleDark", (0.07, 0.09, 0.11), metallic=0.45, roughness=0.46)
    screen = make_material(
        "ConsoleScreen",
        (0.04, 0.16, 0.2),
        metallic=0.15,
        roughness=0.16,
        emission=(0.18, 0.82, 0.95),
        emission_strength=4.2,
    )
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
    desk = cube("ConsoleDesk", (1.72, 0.62, 0.18), loc=(0, 0, 0.72))
    desk.rotation_euler[0] = math.radians(-18)
    add_bevel(desk, 0.025, 3)
    finish_object(desk, body)
    parent(desk, root)

    pedestal = cube("ConsolePedestal", (1.5, 0.42, 0.7), loc=(0, -0.04, 0.35))
    add_bevel(pedestal, 0.04, 3)
    add_subsurf(pedestal, 1)
    finish_object(pedestal, dark)
    parent(pedestal, root)

    bezel_l = cube("BezelL", (0.76, 0.035, 0.48), loc=(-0.4, 0.16, 1.08))
    bezel_l.rotation_euler[0] = math.radians(-22)
    add_bevel(bezel_l, 0.01, 2)
    finish_object(bezel_l, body)
    parent(bezel_l, root)
    bezel_r = cube("BezelR", (0.76, 0.035, 0.48), loc=(0.4, 0.16, 1.08))
    bezel_r.rotation_euler[0] = math.radians(-22)
    add_bevel(bezel_r, 0.01, 2)
    finish_object(bezel_r, body)
    parent(bezel_r, root)

    left = cube("ScreenL", (0.66, 0.02, 0.38), loc=(-0.4, 0.185, 1.08))
    left.rotation_euler[0] = math.radians(-22)
    add_bevel(left, 0.008, 2)
    finish_object(left, screen)
    parent(left, root)

    right = cube("ScreenR", (0.66, 0.02, 0.38), loc=(0.4, 0.185, 1.08))
    right.rotation_euler[0] = math.radians(-22)
    add_bevel(right, 0.008, 2)
    finish_object(right, screen)
    parent(right, root)

    for i in range(8):
        x = -0.7 + i * 0.2
        btn = cylinder(f"Key{i}", 0.028, 0.018, loc=(x, 0.18, 0.78), rot=(math.radians(72), 0, 0), verts=12)
        finish_object(btn, key if i % 2 == 0 else warm)
        parent(btn, root)

    chart = cube("ChartStrip", (1.4, 0.02, 0.06), loc=(0, 0.28, 0.86))
    chart.rotation_euler[0] = math.radians(-18)
    finish_object(chart, warm)
    parent(chart, root)


def build_locker() -> None:
    body = make_material("LockerBody", (0.28, 0.36, 0.4), metallic=0.7, roughness=0.36)
    rib = make_material("LockerRib", (0.18, 0.22, 0.25), metallic=0.75, roughness=0.32)
    dark = make_material("LockerDark", (0.08, 0.1, 0.12), metallic=0.4, roughness=0.5)
    handle = make_material("LockerHandle", (0.7, 0.55, 0.25), metallic=0.9, roughness=0.28)
    lamp = make_material(
        "LockerLamp",
        (0.3, 0.9, 1.0),
        metallic=0.1,
        roughness=0.25,
        emission=(0.2, 0.85, 1.0),
        emission_strength=2.6,
    )

    root = empty("storage_locker")
    shell = cube("LockerShell", (0.72, 0.52, 1.62), loc=(0, 0, 0.81))
    add_bevel(shell, 0.03, 3)
    finish_object(shell, body)
    parent(shell, root)

    door = cube("LockerDoor", (0.64, 0.04, 1.48), loc=(0, 0.27, 0.82))
    add_bevel(door, 0.012, 2)
    finish_object(door, body)
    parent(door, root)

    seam = cube("DoorSeam", (0.02, 0.02, 1.42), loc=(0, 0.295, 0.82))
    finish_object(seam, dark)
    parent(seam, root)

    for i in range(6):
        z = 0.22 + i * 0.24
        band = cube(f"Rib{i}", (0.74, 0.54, 0.035), loc=(0, 0, z))
        add_bevel(band, 0.008, 2)
        finish_object(band, rib)
        parent(band, root)

    grip = torus("Handle", 0.07, 0.012, loc=(0.18, 0.32, 0.86), rot=(math.radians(90), 0, 0), major_seg=16, minor_seg=8)
    finish_object(grip, handle)
    parent(grip, root)

    status = uv_sphere("LockerLed", 0.025, loc=(-0.22, 0.3, 1.48), segments=10, rings=8)
    finish_object(status, lamp)
    parent(status, root)

    vent = cube("LockerVent", (0.4, 0.02, 0.12), loc=(0, 0.28, 0.22))
    finish_object(vent, dark)
    parent(vent, root)


def build_interior_props() -> None:
    build_fabricator()
    fab = [o for o in __import__("bpy").data.objects if o.name == "fabricator"][0]
    fab.location = (0.0, -2.45, 0.0)

    build_console()
    console = [o for o in __import__("bpy").data.objects if o.name == "console"][0]
    console.location = (-2.05, 0.35, 0.0)
    console.rotation_euler[2] = math.radians(90)

    build_locker()
    locker = [o for o in __import__("bpy").data.objects if o.name == "storage_locker"][0]
    locker.location = (2.15, -1.55, 0.0)
    locker.rotation_euler[2] = math.radians(-20)


def build_lifepod_hull() -> None:
    hull = make_material("PodHull", (0.86, 0.9, 0.92), metallic=0.48, roughness=0.34, coat=0.22)
    dark = make_material("PodDark", (0.1, 0.13, 0.16), metallic=0.62, roughness=0.38)
    stripe = make_material(
        "PodStripe",
        (1.0, 0.42, 0.16),
        metallic=0.25,
        roughness=0.38,
        emission=(1.0, 0.32, 0.08),
        emission_strength=1.4,
    )
    glass = make_material(
        "PodGlass",
        (0.12, 0.38, 0.44),
        metallic=0.15,
        roughness=0.08,
        emission=(0.1, 0.45, 0.52),
        emission_strength=0.8,
        alpha=0.78,
        transmission=0.4,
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

    root = empty("lifepod_hull")

    mid = cylinder("HullMid", 1.42, 2.4, loc=(0, 0, 0.12), rot=(0, math.radians(90), 0), verts=28)
    add_subsurf(mid, 1)
    finish_object(mid, hull)
    parent(mid, root)

    nose = uv_sphere("HullNose", 1.42, loc=(1.2, 0, 0.12), segments=28, rings=16)
    nose.scale = (1.15, 1.0, 0.92)
    finish_object(nose, hull)
    parent(nose, root)

    tail = uv_sphere("HullTail", 1.38, loc=(-1.2, 0, 0.1), segments=24, rings=14)
    tail.scale = (1.05, 0.98, 0.9)
    finish_object(tail, hull)
    parent(tail, root)

    belly = uv_sphere("HullBelly", 1.15, loc=(0, 0, -0.62), segments=22, rings=12)
    belly.scale = (1.85, 1.05, 0.5)
    finish_object(belly, hull)
    parent(belly, root)

    for i, x in enumerate((-0.85, 0.05, 0.95)):
        rib = torus(f"ArmorRib{i}", 1.48, 0.075, loc=(x, 0, 0.12), rot=(0, math.radians(90), 0), major_seg=32, minor_seg=10)
        finish_object(rib, stripe if i == 1 else dark)
        parent(rib, root)

    port = uv_sphere("Viewport", 0.52, loc=(2.42, 0, 0.28), segments=20, rings=12)
    port.scale = (0.42, 1.0, 1.0)
    finish_object(port, glass)
    parent(port, root)
    bezel = torus("PortBezel", 0.54, 0.055, loc=(2.32, 0, 0.28), rot=(0, math.radians(90), 0), major_seg=24, minor_seg=10)
    finish_object(bezel, dark)
    parent(bezel, root)

    hatch = cylinder("Hatch", 0.46, 0.16, loc=(-2.48, 0, 0.1), rot=(0, math.radians(90), 0), verts=20)
    finish_object(hatch, dark)
    parent(hatch, root)
    hatch_glow = cylinder("HatchGlow", 0.28, 0.02, loc=(-2.58, 0, 0.1), rot=(0, math.radians(90), 0), verts=18)
    finish_object(hatch_glow, glow)
    parent(hatch_glow, root)

    for i, y in enumerate((-1.55, 1.55)):
        pontoon = cylinder(f"Pontoon{i}", 0.26, 1.85, loc=(0.05, y, -1.18), rot=(0, math.radians(90), 0), verts=16)
        add_subsurf(pontoon, 1)
        finish_object(pontoon, hull)
        parent(pontoon, root)
        nose_p = uv_sphere(f"PontoonNose{i}", 0.26, loc=(0.98, y, -1.18), segments=14, rings=10)
        finish_object(nose_p, hull)
        parent(nose_p, root)
        strut = cylinder(f"Strut{i}", 0.06, 0.55, loc=(0.1, y * 0.72, -0.78), rot=(math.radians(18 if y > 0 else -18), 0, 0), verts=10)
        finish_object(strut, dark)
        parent(strut, root)
        thruster = cylinder(f"Thruster{i}", 0.16, 0.36, loc=(-1.45, y, -1.18), rot=(0, math.radians(90), 0), verts=14, radius2=0.22)
        finish_object(thruster, dark)
        parent(thruster, root)
        nozzle = torus(f"Nozzle{i}", 0.18, 0.032, loc=(-1.66, y, -1.18), rot=(0, math.radians(90), 0), major_seg=16, minor_seg=8)
        finish_object(nozzle, stripe)
        parent(nozzle, root)

    mast = cylinder("Mast", 0.055, 1.45, loc=(-0.15, 0, 1.55), verts=12)
    finish_object(mast, dark)
    parent(mast, root)
    antenna = cylinder("Antenna", 0.016, 1.05, loc=(-0.15, 0, 2.7), verts=8)
    finish_object(antenna, hull)
    parent(antenna, root)
    beacon = uv_sphere("beacon", 0.13, loc=(-0.15, 0, 2.15), segments=12, rings=8)
    finish_object(beacon, beacon_mat)
    parent(beacon, root)

    for i in range(4):
        rung = cylinder(f"Rung{i}", 0.025, 0.52, loc=(-2.4, 0, -0.55 + i * 0.26), rot=(math.radians(90), 0, 0), verts=8)
        finish_object(rung, dark)
        parent(rung, root)

    rail = curve_tube(
        "TopRail",
        [(-1.2, 0.55, 1.15), (0.0, 0.62, 1.28), (1.2, 0.5, 1.12)],
        0.025,
        bevel_res=2,
        taper=(1, 1, 1),
    )
    finish_object(rail, dark)
    parent(rail, root)
    _ = cone
