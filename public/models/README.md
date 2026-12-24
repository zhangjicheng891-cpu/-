# Hero `.glb` drop-in folder

The game loads these files through `src/game/assets.ts` with Three.js `GLTFLoader`. Bundled hero files embed PBR maps (`baseColor`, `normal`, metallic-roughness, optional emissive).

Vite `base` is `./`, so URLs resolve from `import.meta.env.BASE_URL`. That keeps subpath hosts, Capacitor, and Electron `file://` builds working.

## Override a hero asset

1. Export a glTF 2.0 `.glb` from Blender, Sketchfab, Fab, or Unreal Engine 5.
2. Name it exactly like the file you want to replace, for example `scanner_tool.glb`.
3. Drop it in this folder and reload.

If a file is missing or fails to parse, the runtime keeps the procedural fallback and the game continues.

## Filenames

- `scanner_tool.glb`
- `fabricator.glb`
- `console.glb`
- `storage_locker.glb`
- `lifepod_interior_props.glb`
- `lifepod_hull.glb`
- `jellyfish.glb`
- `thermal_vent.glb`
- `stalker.glb`
- `leviathan.glb`
- `wreckage_pod.glb`

Keep named nodes when you need animation hooks:

- Lifepod / wreck: `beacon`
- Fabricator: `holo`
- Stalker: `tail`, `wingL`, `wingR`
- Leviathan: `seg-0` … `seg-7`, `wingL`, `wingR`, `tail`

## Draco

Uncompressed GLB is the default. If you drop a Draco-compressed `.glb`, also copy the Three.js Draco decoder files into `public/draco/` (`draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js`).

## Rebuild the bundled sculpts

```bash
blender --background --python scripts/blender/build_assets.py
```
