"""Sculpted handheld underwater scanner / multitool."""

from __future__ import annotations

import math

from mathutils import Vector

from common import (
    add_bevel,
    add_subsurf,
    assign_material,
    cube,
    curve_tube,
    cylinder,
    deform_mesh,
    empty,
    finish_object,
    make_material,
    parent,
    torus,
    uv_sphere,
)


def _grip_sculpt(v) -> None:
    y = v.co.y
    z = v.co.z
    # Palm swell and finger scallops along the grip.
    swell = 1.0 + 0.12 * math.sin((y + 0.04) * 18.0)
    v.co.x *= swell
    if z < 0.0:
        v.co.z -= 0.006 * math.sin(y * 28.0) ** 2
    if abs(v.co.x) > 0.012:
        v.co.x += math.copysign(0.0025 * math.sin(y * 36.0), v.co.x)


def build_scanner() -> None:
    titanium = make_material("ScannerTitanium", (0.62, 0.68, 0.72), metallic=0.92, roughness=0.28, coat=0.18)
    dark = make_material("ScannerDark", (0.08, 0.1, 0.12), metallic=0.55, roughness=0.42)
    rubber = make_material("ScannerGrip", (0.07, 0.09, 0.1), metallic=0.05, roughness=0.78)
    brass = make_material("ScannerBrass", (0.72, 0.52, 0.22), metallic=0.88, roughness=0.32)
    glass = make_material(
        "ScannerGlass",
        (0.35, 0.85, 0.95),
        metallic=0.05,
        roughness=0.06,
        emission=(0.25, 0.9, 1.0),
        emission_strength=6.5,
        alpha=0.72,
        transmission=0.55,
        ior=1.45,
    )
    led = make_material(
        "ScannerLed",
        (0.35, 1.0, 0.62),
        metallic=0.1,
        roughness=0.25,
        emission=(0.3, 1.0, 0.55),
        emission_strength=8.0,
    )
    screen = make_material(
        "ScannerScreen",
        (0.05, 0.18, 0.22),
        metallic=0.2,
        roughness=0.18,
        emission=(0.15, 0.85, 0.95),
        emission_strength=3.4,
    )
    accent = make_material(
        "ScannerAccent",
        (0.12, 0.55, 0.62),
        metallic=0.4,
        roughness=0.3,
        emission=(0.1, 0.7, 0.8),
        emission_strength=1.6,
    )

    root = empty("scanner_tool")

    housing = cube("Housing", (0.078, 0.22, 0.058), loc=(0.0, 0.02, 0.012))
    add_bevel(housing, 0.01, 4)
    add_subsurf(housing, 2)
    finish_object(housing, titanium)
    parent(housing, root)

    spine = cube("Spine", (0.05, 0.16, 0.018), loc=(0.0, 0.01, 0.042))
    add_bevel(spine, 0.004, 3)
    finish_object(spine, dark)
    parent(spine, root)

    grip = cube("Grip", (0.046, 0.07, 0.118), loc=(0.0, -0.055, -0.062))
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

    shroud = cylinder("LensShroud", 0.038, 0.034, loc=(0.0, 0.142, 0.014), rot=(math.radians(90), 0, 0), verts=28)
    add_bevel(shroud, 0.004, 3)
    finish_object(shroud, titanium)
    parent(shroud, root)

    ring = torus("LensRing", 0.034, 0.005, loc=(0.0, 0.158, 0.014), rot=(math.radians(90), 0, 0), major_seg=28, minor_seg=10)
    finish_object(ring, brass)
    parent(ring, root)

    lens = uv_sphere("LensGlass", 0.028, loc=(0.0, 0.162, 0.014), segments=24, rings=16)
    lens.scale = (1.0, 0.42, 1.0)
    finish_object(lens, glass)
    parent(lens, root)

    emitter = uv_sphere("EmitterCore", 0.012, loc=(0.0, 0.168, 0.014), segments=16, rings=10)
    finish_object(emitter, glass)
    parent(emitter, root)

    display = cube("StatusPlate", (0.004, 0.07, 0.032), loc=(0.042, 0.02, 0.016))
    add_bevel(display, 0.0015, 2)
    finish_object(display, screen)
    parent(display, root)

    for i, yy in enumerate((-0.012, 0.012, 0.036)):
        btn = cylinder(f"SideBtn{i}", 0.005, 0.006, loc=(0.044, yy, -0.004), rot=(0, math.radians(90), 0), verts=12)
        finish_object(btn, accent if i == 1 else dark)
        parent(btn, root)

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

    # Recenter so the grip sits naturally in a first-person viewmodel.
    root.location = (0.0, 0.0, 0.0)
    _ = Vector
    _ = assign_material
