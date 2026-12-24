# Blender hero asset pipeline

These scripts rebuild the sculpted `.glb` models used by 《深蓝漂流》.

## Requirements

- Blender 4.0+ with the built-in glTF 2.0 exporter (`io_scene_gltf2`)
- Headless is fine: no GPU or display is required

Ubuntu example:

```bash
sudo apt-get install -y blender
blender --version
```

## Rebuild every asset

From the repository root:

```bash
python3 scripts/blender/textures_pbr.py
blender --background --python scripts/blender/build_assets.py
```

`textures_pbr.py` bakes embedded PBR maps (albedo / normal / roughness / metallic / emissive) with NumPy + Pillow. Blender then packs those images into each `.glb`.

The entrypoint writes files into `public/models/`:

| File | Role |
| --- | --- |
| `scanner_tool.glb` | First-person handheld scanner |
| `fabricator.glb` | Lifepod fabricator with robotic arm |
| `console.glb` | Dual-screen instrument console |
| `storage_locker.glb` | Ribbed storage locker |
| `lifepod_interior_props.glb` | Combined interior set |
| `lifepod_hull.glb` | Survival pod shell |
| `jellyfish.glb` | Translucent bell + tentacles |
| `thermal_vent.glb` | Craggy chimney cluster |
| `stalker.glb` | Mid-size predator |
| `leviathan.glb` | Trench apex predator |
| `wreckage_pod.glb` | Twisted hull wreckage |

Each mesh is bevelled or subdivided, shade-smoothed, UV-unwrapped, and exported as uncompressed GLB with PBR metallic/roughness plus emissive materials. Organic pieces also carry vertex colors.

## Swap in your own models

Drop a replacement `.glb` with the **same filename** into `public/models/`. The runtime manifest in `src/game/assets.ts` loads those files first and only falls back to procedural geometry if a file is missing or fails to parse.

Exports from Blender, Sketchfab, Fab, or Unreal Engine 5 work as long as they are glTF 2.0 `.glb` (Y-up after export). Keep hero files web-sized: a few hundred KB to a couple of MB each.

Optional Draco-compressed files are supported when `public/draco/` contains the decoder wasm/js. Uncompressed GLB is the default and needs no extra decoder.

See `public/models/README.md` for the runtime drop-in contract.
