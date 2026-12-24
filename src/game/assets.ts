import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export const HERO_ASSET_IDS = [
  'scanner_tool',
  'fabricator',
  'console',
  'storage_locker',
  'lifepod_interior_props',
  'lifepod_hull',
  'jellyfish',
  'thermal_vent',
  'stalker',
  'leviathan',
  'wreckage_pod',
] as const

export type HeroAssetId = (typeof HERO_ASSET_IDS)[number]

/** Drop a same-named `.glb` into `public/models/` to override any hero asset. */
export const HERO_MANIFEST: Record<HeroAssetId, string> = {
  scanner_tool: 'models/scanner_tool.glb',
  fabricator: 'models/fabricator.glb',
  console: 'models/console.glb',
  storage_locker: 'models/storage_locker.glb',
  lifepod_interior_props: 'models/lifepod_interior_props.glb',
  lifepod_hull: 'models/lifepod_hull.glb',
  jellyfish: 'models/jellyfish.glb',
  thermal_vent: 'models/thermal_vent.glb',
  stalker: 'models/stalker.glb',
  leviathan: 'models/leviathan.glb',
  wreckage_pod: 'models/wreckage_pod.glb',
}

export interface AssetLoadRecord {
  id: HeroAssetId
  url: string
  ok: boolean
  fallback: boolean
  error?: string
}

export interface HeroLibrary {
  readonly records: AssetLoadRecord[]
  has(id: HeroAssetId): boolean
  clone(id: HeroAssetId): THREE.Group | null
  dispose(): void
}

function assetUrl(rel: string): string {
  const base = import.meta.env.BASE_URL || './'
  const joined = `${base}${rel}`.replace(/\\/g, '/')
  return joined.replace(/([^:]\/)\/+/g, '$1')
}

function enhanceMaterials(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial
      if (!std || !('isMeshStandardMaterial' in std) || !std.isMeshStandardMaterial) continue
      std.envMapIntensity = Math.max(std.envMapIntensity ?? 1, 1.05)
      if (std.normalMap) {
        std.normalScale = std.normalScale ?? new THREE.Vector2(1, 1)
        std.normalScale.set(1.05, 1.05)
      }
      if (std.emissive && std.emissiveIntensity > 0) {
        std.toneMapped = true
      }
      const glassLike = /glass|jelly|holo|tentacle|bell/i.test(std.name) || /glass|jelly|holo|tentacle|bell/i.test(mesh.name)
      if ((std.transparent || std.opacity < 0.99) && glassLike) {
        std.depthWrite = std.opacity > 0.85
        std.side = THREE.DoubleSide
      } else {
        std.transparent = false
        std.opacity = 1
        std.depthWrite = true
        std.side = THREE.FrontSide
      }
      std.needsUpdate = true
    }
  })
}

function cloneScene(src: THREE.Object3D): THREE.Group {
  return src.clone(true) as THREE.Group
}

class LoadedHeroLibrary implements HeroLibrary {
  readonly records: AssetLoadRecord[]
  private readonly scenes = new Map<HeroAssetId, THREE.Group>()
  private readonly owned: THREE.Object3D[] = []

  constructor(records: AssetLoadRecord[], scenes: Map<HeroAssetId, THREE.Group>) {
    this.records = records
    this.scenes = scenes
    for (const scene of scenes.values()) this.owned.push(scene)
  }

  has(id: HeroAssetId): boolean {
    return this.scenes.has(id)
  }

  clone(id: HeroAssetId): THREE.Group | null {
    const src = this.scenes.get(id)
    if (!src) return null
    return cloneScene(src)
  }

  dispose(): void {
    for (const root of this.owned) {
      root.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.geometry?.dispose()
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const mat of mats) mat?.dispose()
      })
    }
    this.scenes.clear()
    this.owned.length = 0
  }
}

async function loadOne(
  loader: GLTFLoader,
  id: HeroAssetId,
  rel: string,
): Promise<{ record: AssetLoadRecord; scene: THREE.Group | null }> {
  const url = assetUrl(rel)
  try {
    const gltf = await loader.loadAsync(url)
    const scene = gltf.scene
    scene.name = id
    enhanceMaterials(scene)
    return { record: { id, url, ok: true, fallback: false }, scene }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn(`[assets] ${id} failed (${url}): ${message}. Using procedural fallback.`)
    return { record: { id, url, ok: false, fallback: true, error: message }, scene: null }
  }
}

export async function loadHeroAssets(onProgress?: (text: string) => void): Promise<HeroLibrary> {
  const loader = new GLTFLoader()
  const draco = new DRACOLoader()
  draco.setDecoderPath(assetUrl('draco/'))
  loader.setDRACOLoader(draco)

  const records: AssetLoadRecord[] = []
  const scenes = new Map<HeroAssetId, THREE.Group>()
  let done = 0
  await Promise.all(
    HERO_ASSET_IDS.map(async (id) => {
      const result = await loadOne(loader, id, HERO_MANIFEST[id])
      records.push(result.record)
      if (result.scene) scenes.set(id, result.scene)
      done += 1
      onProgress?.(`正在装载英雄模型 ${done}/${HERO_ASSET_IDS.length}…`)
    }),
  )
  draco.dispose()
  records.sort((a, b) => a.id.localeCompare(b.id))
  return new LoadedHeroLibrary(records, scenes)
}

export function prepareCreatureClone(root: THREE.Group, kind: 'stalker' | 'leviathan'): THREE.Group {
  if (kind === 'leviathan') {
    const segs: THREE.Object3D[] = []
    for (let i = 0; i < 8; i++) {
      const seg = root.getObjectByName(`seg-${i}`)
      if (seg) segs.push(seg)
    }
    root.userData.segs = segs
  }
  return root
}
