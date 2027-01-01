"""Headless entrypoint: regenerate sunken-city GLBs under public/models/city/.

Usage (from the repo root):

    blender --background --python scripts/blender/build_city.py
"""

from __future__ import annotations

import os
import sys
import traceback

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from city_arch import JOBS  # noqa: E402
from city_pbr import bake_city  # noqa: E402
from common import OUT_DIR, export_glb, reset_scene, triangle_count  # noqa: E402


def main() -> int:
    os.makedirs(os.path.join(OUT_DIR, "city"), exist_ok=True)
    print("[bake] synthesizing city PBR maps…")
    baked = bake_city()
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
            print(f"[ok] {filename:32s}  tris={tris:6d}  bytes={size:8d}")
        except Exception as exc:  # noqa: BLE001
            failed += 1
            reports.append((filename, 0, 0, f"FAIL {exc}"))
            print(f"[FAIL] {filename}: {exc}")
            traceback.print_exc()
    print("\n=== city asset report ===")
    total = 0
    for filename, tris, size, status in reports:
        total += size
        print(f"{status:4s}  {filename:32s}  {tris:6d} tris  {size / 1024:7.1f} KiB")
    print(f"total bytes: {total} ({total / (1024 * 1024):.2f} MiB)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
