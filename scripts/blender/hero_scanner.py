"""High-detail industrial handheld scanner / multitool."""

from __future__ import annotations

import math

from common import (
    add_bevel,
    add_subsurf,
    cube,
    curve_tube,
    cylinder,
    deform_mesh,
    empty,
    finish_object,
    make_material,
    make_pbr_material,
    parent,
    torus,
    uv_sphere,
)
from textures_pbr import maps


def _grip_sculpt(v) -> None:
    y = v.co.y
    z = v.co.z
    swell = 1.0 + 0.14 * math.sin((y + 0.04) * 18.0)
    v.co.x *= swell
    if z < 0.0:
        v.co.z -= 0.007 * math.sin(y * 28.0) ** 2
    if abs(v.co.x) > 0.012:
        v.co.x += math.copysign(0.0028 * math.sin(y * 36.0), v.co.x)


def build_scanner() -> None:
    m = maps()
    titanium = make_pbr_material("ScannerTitanium", m["gunmetal"], metallic=0.9, roughness=0.3, tint=(1.2, 1.22, 1.25))
    dark = make_pbr_material("ScannerDark", m["gunmetal"], metallic=0.62, roughness=0.42, tint=(0.55, 0.58, 0.62))
    rubber = make_pbr_material("ScannerGrip", m["rubber"], metallic=0.04, roughness=0.82)
    brass = make_material("ScannerBrass", (0.72, 0.5, 0.2), metallic=0.88, roughness=0.3)
    glass = make_material(
        "ScannerGlass",
        (0.12, 0.55, 0.62),
        metallic=0.08,
        roughness=0.05,
        emission=(0.18, 0.85, 0.95),
        emission_strength=5.4,
        alpha=1.0,
        transmission=0.0,
    )
    led = make_material(
        "ScannerLed",
        (0.35, 1.0, 0.62),
        metallic=0.1,
        roughness=0.25,
        emission=(0.3, 1.0, 0.55),
        emission_strength=8.0,
    )
    screen = make_pbr_material("ScannerScreen", m["lcd"], metallic=0.1, roughness=0.16, emission_strength=3.8)
    accent = make_material(
        "ScannerAccent",
        (0.95, 0.55, 0.12),
        metallic=0.35,
        roughness=0.32,
        emission=(0.9, 0.4, 0.08),
        emission_strength=0.7,
    )
    copper = make_material("ScannerCopper", (0.72, 0.38, 0.18), metallic=0.86, roughness=0.34)

    root = empty("scanner_tool")

    housing = cube("Housing", (0.082, 0.24, 0.062), loc=(0.0, 0.02, 0.012))
    add_bevel(housing, 0.01, 4)
    add_subsurf(housing, 1)
    finish_object(housing, titanium)
    parent(housing, root)

    band = cube("AccentBand", (0.086, 0.028, 0.066), loc=(0.0, 0.04, 0.012))
    add_bevel(band, 0.003, 2)
    finish_object(band, accent)
    parent(band, root)

    spine = cube("Spine", (0.052, 0.17, 0.016), loc=(0.0, 0.01, 0.044))
    add_bevel(spine, 0.003, 3)
    finish_object(spine, dark)
    parent(spine, root)

    grip = cube("Grip", (0.048, 0.074, 0.124), loc=(0.0, -0.055, -0.064))
    add_bevel(grip, 0.01, 4)
    add_subsurf(grip, 2)
    finish_object(grip, rubber)
    deform_mesh(grip, _grip_sculpt)
    parent(grip, root)

    guard = torus("TriggerGuard", 0.028, 0.0055, loc=(0.0, -0.018, -0.028), rot=(math.radians(90), 0, 0), major_seg=20, minor_seg=8)
    finish_object(guard, dark)
    parent(guard, root)

    trigger = cube("Trigger", (0.012, 0.018, 0.028), loc=(0.0, -0.012, -0.03))
    add_bevel(trigger, 0.003, 2)
    finish_object(trigger, brass)
    parent(trigger, root)

    shroud = cylinder("LensShroud", 0.04, 0.038, loc=(0.0, 0.148, 0.014), rot=(math.radians(90), 0, 0), verts=32)
    add_bevel(shroud, 0.003, 3)
    finish_object(shroud, titanium)
    parent(shroud, root)

    ring = torus("LensRing", 0.036, 0.005, loc=(0.0, 0.166, 0.014), rot=(math.radians(90), 0, 0), major_seg=32, minor_seg=10)
    finish_object(ring, brass)
    parent(ring, root)
    ring2 = torus("LensRingInner", 0.028, 0.0035, loc=(0.0, 0.17, 0.014), rot=(math.radians(90), 0, 0), major_seg=28, minor_seg=8)
    finish_object(ring2, copper)
    parent(ring2, root)

    lens = uv_sphere("LensGlass", 0.026, loc=(0.0, 0.172, 0.014), segments=24, rings=16)
    lens.scale = (1.0, 0.38, 1.0)
    finish_object(lens, glass)
    parent(lens, root)

    emitter = uv_sphere("EmitterCore", 0.011, loc=(0.0, 0.176, 0.014), segments=16, rings=10)
    finish_object(emitter, glass)
    parent(emitter, root)

    display = cube("StatusPlate", (0.0045, 0.078, 0.036), loc=(0.044, 0.02, 0.016))
    add_bevel(display, 0.0012, 2)
    finish_object(display, screen)
    parent(display, root)

    for i, yy in enumerate((-0.05, -0.028, -0.006, 0.016)):
        vent = cube(f"CoolVent{i}", (0.003, 0.05, 0.006), loc=(-0.042, yy, 0.02))
        finish_object(vent, copper)
        parent(vent, root)

    for i, yy in enumerate((-0.012, 0.012, 0.036)):
        btn = cylinder(f"SideBtn{i}", 0.005, 0.006, loc=(0.044, yy, -0.006), rot=(0, math.radians(90), 0), verts=12)
        finish_object(btn, accent if i == 1 else dark)
        parent(btn, root)

    for i, yy in enumerate((0.06, 0.09, 0.12)):
        screw = cylinder(f"Screw{i}", 0.0035, 0.004, loc=(0.0, yy, 0.044), verts=8)
        finish_object(screw, brass)
        parent(screw, root)

    battery = cylinder("Battery", 0.022, 0.09, loc=(0.0, -0.12, 0.01), rot=(math.radians(90), 0, 0), verts=20)
    add_bevel(battery, 0.004, 3)
    finish_object(battery, dark)
    parent(battery, root)

    cap = cylinder("BatteryCap", 0.024, 0.012, loc=(0.0, -0.168, 0.01), rot=(math.radians(90), 0, 0), verts=20)
    finish_object(cap, brass)
    parent(cap, root)

    led_mesh = uv_sphere("StatusLed", 0.007, loc=(0.028, 0.07, 0.04), segments=12, rings=8)
    finish_object(led_mesh, led)
    parent(led_mesh, root)

    cable = curve_tube(
        "PowerCable",
        [(0.0, -0.16, -0.01), (0.01, -0.19, -0.03), (0.0, -0.21, -0.05)],
        0.004,
        bevel_res=2,
        taper=(1.0, 0.9, 0.8),
    )
    finish_object(cable, rubber)
    parent(cable, root)

    root.location = (0.0, 0.0, 0.0)
