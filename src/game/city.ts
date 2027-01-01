import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export const CITY_CORE_IDS = [
  'research_junk',
  'diving_bell',
  'restoration_table',
  'museum_shelf',
  'lantern',
  'brush_tool',
  'compass_tool',
  'rubbing_kit',
] as const

export const CITY_GATE_IDS = ['paifang', 'city_wall', 'stone_lion', 'stele', 'bagua_ring', 'hall_xieshan'] as const
export const CITY_MARKET_IDS = ['stone_bridge', 'hall_xieshan', 'stele', 'roof_tile', 'celadon_vase', 'fragment_vase', 'fragment_vase_b', 'fragment_vase_c'] as const
export const CITY_PALACE_IDS = ['palace_gate', 'palace_hall', 'bronze_mirror', 'ding', 'fragment_ding', 'fragment_ding_b', 'fragment_ding_c', 'stele'] as const
export const CITY_TOWER_IDS = ['pagoda', 'bell_tower', 'bronze_bell', 'stele'] as const
export const CITY_TOMB_IDS = ['jade_bi', 'fragment_bi', 'fragment_bi_b', 'stele', 'lantern'] as const

export type CityAssetId =
  | (typeof CITY_CORE_IDS)[number]
  | (typeof CITY_GATE_IDS)[number]
  | (typeof CITY_MARKET_IDS)[number]
  | (typeof CITY_PALACE_IDS)[number]
  | (typeof CITY_TOWER_IDS)[number]
  | (typeof CITY_TOMB_IDS)[number]

export interface CityLoadRecord {
  id: string
  url: string
  ok: boolean
  error?: string
}

function assetUrl(rel: string): string {
  const base = import.meta.env.BASE_URL || './'
  const joined = `${base}${rel}`.replace(/\\/g, '/')
  return joined.replace(/([^:]\/)\/+/g, '$1')
}

function mergeByMaterial(root: THREE.Object3D): void {
  root.updateMatrixWorld(true)
  const groups = new Map<string, THREE.Mesh[]>()
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    const mat = mesh.material as THREE.Material
    const key = mat.uuid
    const list = groups.get(key) ?? []
    list.push(mesh)
    groups.set(key, list)
  })
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue
    const positions: number[] = []
    const normals: number[] = []
    const uvs: number[] = []
    for (const mesh of meshes) {
      const geo = mesh.geometry
      const p = geo.getAttribute('position')
      const n = geo.getAttribute('normal')
      const uv = geo.getAttribute('uv')
      const idx = geo.getIndex()
      const push = (vi: number) => {
        const v = new THREE.Vector3(p.getX(vi), p.getY(vi), p.getZ(vi)).applyMatrix4(mesh.matrixWorld)
        positions.push(v.x, v.y, v.z)
        if (n) {
          const nn = new THREE.Vector3(n.getX(vi), n.getY(vi), n.getZ(vi)).transformDirection(mesh.matrixWorld)
          normals.push(nn.x, nn.y, nn.z)
        } else normals.push(0, 1, 0)
        if (uv) uvs.push(uv.getX(vi), uv.getY(vi))
        else uvs.push(0, 0)
      }
      if (idx) for (let i = 0; i < idx.count; i++) push(idx.getX(i))
      else for (let i = 0; i < p.count; i++) push(i)
      mesh.parent?.remove(mesh)
    }
    const merged = new THREE.BufferGeometry()
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    const material = meshes[0].material
    root.add(new THREE.Mesh(merged, material))
  }
}

function enhance(root: THREE.Object3D): void {
  mergeByMaterial(root)
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = false
    mesh.receiveShadow = true
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial
      if (!std?.isMeshStandardMaterial) continue
      std.envMapIntensity = 0.55
      if (/lantern|paper/i.test(`${std.name} ${mesh.name}`)) {
        std.emissive = std.emissive ?? new THREE.Color(0xffb060)
        std.emissiveIntensity = Math.max(std.emissiveIntensity, 0.85)
      }
      std.needsUpdate = true
    }
  })
}

export class CityLibrary {
  readonly records: CityLoadRecord[] = []
  private readonly scenes = new Map<string, THREE.Group>()
  private readonly loader = new GLTFLoader()
  private readonly pending = new Map<string, Promise<void>>()

  has(id: string): boolean {
    return this.scenes.has(id)
  }

  clone(id: string): THREE.Group | null {
    const src = this.scenes.get(id)
    if (!src) return null
    return src.clone(true) as THREE.Group
  }

  async loadIds(ids: readonly string[], onProgress?: (text: string) => void): Promise<void> {
    let done = 0
    await Promise.all(
      ids.map(async (id) => {
        await this.loadOne(id)
        done += 1
        onProgress?.(`正在装载城建 ${done}/${ids.length}…`)
      }),
    )
  }

  loadOne(id: string): Promise<void> {
    if (this.scenes.has(id)) return Promise.resolve()
    const existing = this.pending.get(id)
    if (existing) return existing
    const url = assetUrl(`models/city/${id}.glb`)
    const task = this.loader
      .loadAsync(url)
      .then((gltf) => {
        const scene = gltf.scene
        scene.name = id
        enhance(scene)
        this.scenes.set(id, scene)
        this.records.push({ id, url, ok: true })
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err)
        console.warn(`[city] ${id} failed (${url}): ${message}`)
        this.records.push({ id, url, ok: false, error: message })
      })
      .finally(() => {
        this.pending.delete(id)
      })
    this.pending.set(id, task)
    return task
  }
}

export async function loadCityCore(onProgress?: (text: string) => void): Promise<CityLibrary> {
  const lib = new CityLibrary()
  await lib.loadIds(CITY_CORE_IDS, onProgress)
  return lib
}
