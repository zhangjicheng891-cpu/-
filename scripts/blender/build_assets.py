"""Headless entrypoint: regenerate every hero .glb under public/models/.

Usage (from the repo root):

    blender --background --python scripts/blender/build_assets.py
"""

from __future__ import annotations

import os
import sys
import traceback

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from common import export_glb, reset_scene, triangle_count  # noqa: E402
from textures_pbr import bake_all  # noqa: E402
from hero_creatures import build_jellyfish, build_leviathan, build_stalker  # noqa: E402
from hero_pod import (  # noqa: E402
    build_console,
    build_fabricator,
    build_interior_props,
    build_lifepod_hull,
    build_locker,
)
from hero_scanner import build_scanner  # noqa: E402
from hero_world import build_thermal_vent, build_wreckage  # noqa: E402


JOBS = [
    ("scanner_tool.glb", build_scanner),
    ("fabricator.glb", build_fabricator),
    ("console.glb", build_console),
    ("storage_locker.glb", build_locker),
    ("lifepod_interior_props.glb", build_interior_props),
    ("lifepod_hull.glb", build_lifepod_hull),
    ("jellyfish.glb", build_jellyfish),
    ("thermal_vent.glb", build_thermal_vent),
    ("stalker.glb", build_stalker),
    ("leviathan.glb", build_leviathan),
    ("wreckage_pod.glb", build_wreckage),
]


def main() -> int:
    print("[bake] synthesizing PBR texture sets…")
    try:
        baked = bake_all()
    except ImportError:
        from textures_pbr import maps as load_maps

        baked = load_maps()
        print("  (using pre-baked tex_cache; Blender Python has no Pillow)")
    for key, maps in baked.items():
        sizes = ", ".join(f"{k}={os.path.getsize(v) // 1024}KiB" for k, v in maps.items())
        print(f"  {key}: {sizes}")
    reports = []
    failed = 0
    for filename, builder in JOBS:
        try:
            reset_scene()
            builder()
            tris = triangle_count()
            path = export_glb(filename)
            size = os.path.getsize(path)
            reports.append((filename, tris, size, "ok"))
            print(f"[ok] {filename:28s}  tris={tris:6d}  bytes={size:8d}")
        except Exception as exc:  # noqa: BLE001
            failed += 1
            reports.append((filename, 0, 0, f"FAIL {exc}"))
            print(f"[FAIL] {filename}: {exc}")
            traceback.print_exc()
    print("\n=== asset report ===")
    total = 0
    for filename, tris, size, status in reports:
        total += size
        print(f"{status:4s}  {filename:28s}  {tris:6d} tris  {size / 1024:7.1f} KiB")
    print(f"total bytes: {total} ({total / (1024 * 1024):.2f} MiB)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
