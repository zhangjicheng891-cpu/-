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
  'diver_glove',
  'fragment_ding',
  'fragment_ding_b',
  'fragment_ding_c',
  'fragment_vase',
  'fragment_vase_b',
  'fragment_vase_c',
  'fragment_bi',
  'fragment_bi_b',
  'ding',
  'celadon_vase',
  'jade_bi',
  'stele',
  'silver_fish',
  'jellyfish',
  'crab',
  'sea_star',
  'barnacle',
  'reef_shark',
] as const

export const CITY_GATE_IDS = ['paifang', 'city_wall', 'stone_lion', 'stele', 'bagua_ring', 'hall_xieshan'] as const
export const CITY_MARKET_IDS = ['stone_bridge', 'hall_xieshan', 'stele', 'roof_tile', 'celadon_vase', 'fragment_vase', 'fragment_vase_b', 'fragment_vase_c'] as const
export const CITY_PALACE_IDS = ['palace_gate', 'palace_hall', 'bronze_mirror', 'ding', 'fragment_ding', 'fragment_ding_b', 'fragment_ding_c', 'stele'] as const
export const CITY_TOWER_IDS = ['pagoda', 'bell_tower', 'bronze_bell', 'bell_rack', 'mallet', 'stele'] as const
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
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()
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
    const tangents: number[] = []
    let hasTangent = true
    for (const mesh of meshes) {
      const geo = mesh.geometry
      if (!geo.getAttribute('tangent')) hasTangent = false
      const p = geo.getAttribute('position')
      const n = geo.getAttribute('normal')
      const uv = geo.getAttribute('uv')
      const tan = geo.getAttribute('tangent')
      const idx = geo.getIndex()
      const toRoot = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld)
      const push = (vi: number) => {
        const v = new THREE.Vector3(p.getX(vi), p.getY(vi), p.getZ(vi)).applyMatrix4(toRoot)
        positions.push(v.x, v.y, v.z)
        if (n) {
          const nn = new THREE.Vector3(n.getX(vi), n.getY(vi), n.getZ(vi)).transformDirection(toRoot)
          normals.push(nn.x, nn.y, nn.z)
        } else normals.push(0, 1, 0)
        if (uv) uvs.push(uv.getX(vi), uv.getY(vi))
        else uvs.push(0, 0)
        if (tan) {
          const tt = new THREE.Vector3(tan.getX(vi), tan.getY(vi), tan.getZ(vi)).transformDirection(toRoot)
          const handed = tan.getW(vi) * (toRoot.determinant() < 0 ? -1 : 1)
          tangents.push(tt.x, tt.y, tt.z, handed)
        }
      }
      if (idx) for (let i = 0; i < idx.count; i++) push(idx.getX(i))
      else for (let i = 0; i < p.count; i++) push(i)
      mesh.parent?.remove(mesh)
    }
    const merged = new THREE.BufferGeometry()
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    if (hasTangent && tangents.length === (positions.length / 3) * 4) {
      merged.setAttribute('tangent', new THREE.Float32BufferAttribute(tangents, 4))
    }
    merged.computeBoundingSphere()
    merged.computeBoundingBox()
    const material = meshes[0].material
    root.add(new THREE.Mesh(merged, material))
  }
}

function fixTextureColorSpace(mat: THREE.MeshStandardMaterial): void {
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace
    mat.map.needsUpdate = true
  }
  if (mat.emissiveMap) {
    mat.emissiveMap.colorSpace = THREE.SRGBColorSpace
    mat.emissiveMap.needsUpdate = true
  }
  for (const tex of [mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) {
    if (!tex) continue
    tex.colorSpace = THREE.NoColorSpace
    tex.needsUpdate = true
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
      fixTextureColorSpace(std)
      std.envMapIntensity = 0.42
      const thin = /lattice|paper|lantern|banner|cloth/i.test(`${std.name} ${mesh.name}`)
      std.side = thin ? THREE.DoubleSide : THREE.FrontSide
      if (/lantern|paper/i.test(`${std.name} ${mesh.name}`)) {
        std.emissive = std.emissive ?? new THREE.Color(0xffb060)
        std.emissiveIntensity = Math.min(Math.max(std.emissiveIntensity, 0.45), 0.7)
      }
      if (/mirrorface|citymirror/i.test(`${std.name} ${mesh.name}`)) {
        std.metalness = 1
        std.roughness = 0.08
        std.envMapIntensity = 1.15
        std.color = new THREE.Color(0xc4a46a)
      }
      if (/citytile/i.test(`${std.name}`)) {
        std.normalScale = new THREE.Vector2(0.72, 0.72)
        std.color = new THREE.Color(0x8a9a86)
      }
      if (/citylacquer/i.test(`${std.name}`)) {
        std.color = new THREE.Color(0xa56a52)
        std.roughness = Math.max(std.roughness ?? 0.7, 0.74)
        std.metalness = 0.02
      }
      if (/citywood/i.test(`${std.name}`)) {
        std.color = new THREE.Color(0x8a5a38)
        std.roughness = 0.68
      }
      if (/citystone/i.test(`${std.name}`)) {
        std.color = new THREE.Color(0xb7b8a8)
      }
      if (/citybronze/i.test(`${std.name}`)) {
        std.color = new THREE.Color(0x8aa888)
      }
      if (/cityceladon/i.test(`${std.name}`)) {
        std.color = new THREE.Color(0x8fbfa8)
        std.roughness = 0.16
        std.metalness = 0.04
      }
      if (/citysoffit/i.test(`${std.name}`)) {
        std.color = new THREE.Color(0xc4a882)
        std.roughness = 0.62
      }
      if (/cityjade/i.test(`${std.name}`)) {
        std.color = new THREE.Color(0x7dbe96)
        std.roughness = 0.22
        std.metalness = 0.02
        std.transparent = true
        std.opacity = 0.92
      }
      if (root.name === 'research_junk') {
        if (/lacquer/i.test(std.name)) std.color = new THREE.Color(0x5a241c)
        if (/wood/i.test(std.name)) std.color = new THREE.Color(0x6a4528)
        if (/tile/i.test(std.name)) std.color = new THREE.Color(0x2f5548)
        if (/rope/i.test(std.name)) std.color = new THREE.Color(0xb08958)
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

  async loadIds(ids: readonly string[], onProgress?: (text: string, progress: number) => void): Promise<void> {
    let done = 0
    await Promise.all(
      ids.map(async (id) => {
        await this.loadOne(id)
        done += 1
        onProgress?.(`正在装载城建 ${done}/${ids.length}…`, done / Math.max(1, ids.length))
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

export async function loadCityCore(onProgress?: (text: string, progress: number) => void): Promise<CityLibrary> {
  const lib = new CityLibrary()
  await lib.loadIds(CITY_CORE_IDS, onProgress)
  return lib
}
