import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { extractPrimitives, simplifyGeometry, type ExtractedPrim } from './instancing.ts'

export const CC0_MODEL_IDS = [
  'plesiosaur-light',
  'great-white-shark',
  'giant-manta-ray',
  'humpback-whale',
  'orca-light',
  'common-octopus',
  'barramundi-fish',
  'goldfish-set-three-fish',
  'koi-set-three-fish',
  'coral-brain-round',
  'coral-branch',
  'coral-fan-purple',
  'coral-reef-cluster-light',
  'kelp-forest-cluster-light',
  'kelp-strand-tall',
  'seaweed',
  'sea-rock-arch-light',
  'underwater-rock-pillar-light',
  'shipwreck-light',
  'sunken-ship-bow-light',
] as const

export type Cc0ModelId = (typeof CC0_MODEL_IDS)[number]

/** Yaw that rotates each native head axis onto Three.js lookAt forward (−Z). Verified from axis previews. */
export const CC0_FORWARD_YAW: Partial<Record<Cc0ModelId, number>> = {
  'plesiosaur-light': Math.PI,
  'great-white-shark': Math.PI / 2,
  'giant-manta-ray': Math.PI / 2,
  'humpback-whale': Math.PI / 2,
  'orca-light': Math.PI,
  'common-octopus': Math.PI,
  'barramundi-fish': Math.PI,
  'goldfish-set-three-fish': -Math.PI / 2,
  'koi-set-three-fish': -Math.PI / 2,
}

export const CC0_NATIVE_FORWARD: Partial<Record<Cc0ModelId, string>> = {
  'plesiosaur-light': '+Z',
  'great-white-shark': '+X',
  'giant-manta-ray': '+X',
  'humpback-whale': '+X',
  'orca-light': '+Z',
  'common-octopus': '+Z',
  'barramundi-fish': '+Z',
  'goldfish-set-three-fish': '-X',
  'koi-set-three-fish': '-X',
}

export interface Cc0LoadRecord {
  id: string
  url: string
  ok: boolean
  fallback: boolean
  error?: string
}

export interface PbrMaps {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  aoMap: THREE.Texture
}

export interface Cc0TextureLibrary {
  sand: PbrMaps
  rock: PbrMaps
  deck: PbrMaps
}

export const CC0_INSTANCE_IDS: Cc0ModelId[] = [
  'coral-brain-round',
  'coral-branch',
  'coral-fan-purple',
  'coral-reef-cluster-light',
  'kelp-forest-cluster-light',
  'kelp-strand-tall',
  'seaweed',
  'underwater-rock-pillar-light',
  'sea-rock-arch-light',
  'barramundi-fish',
  'koi-set-three-fish',
  'goldfish-set-three-fish',
]

export interface Cc0Library {
  readonly records: Cc0LoadRecord[]
  has(id: Cc0ModelId): boolean
  clone(id: Cc0ModelId): THREE.Group | null
  primitives(id: Cc0ModelId): ExtractedPrim[] | null
  textures: Cc0TextureLibrary | null
  dispose(): void
}

function assetUrl(rel: string): string {
  const base = import.meta.env.BASE_URL || './'
  const joined = `${base}${rel}`.replace(/\\/g, '/')
  return joined.replace(/([^:]\/)\/+/g, '$1')
}

function wrapRepeat(tex: THREE.Texture, srgb: boolean): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

async function loadTexture(loader: THREE.TextureLoader, rel: string, srgb: boolean): Promise<THREE.Texture> {
  const tex = await loader.loadAsync(assetUrl(rel))
  return wrapRepeat(tex, srgb)
}

async function loadPbrSet(loader: THREE.TextureLoader, folder: string): Promise<PbrMaps> {
  const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
    loadTexture(loader, `textures/cc0/${folder}/albedo.jpg`, true),
    loadTexture(loader, `textures/cc0/${folder}/normal.jpg`, false),
    loadTexture(loader, `textures/cc0/${folder}/roughness.jpg`, false),
    loadTexture(loader, `textures/cc0/${folder}/arm.jpg`, false),
  ])
  return { map, normalMap, roughnessMap, aoMap }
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
      if (!std?.isMeshStandardMaterial) continue
      std.envMapIntensity = 0.38
      std.transparent = false
      std.opacity = 1
      std.depthWrite = true
      const thin = /kelp|seaweed|fan|leaf/i.test(`${std.name} ${mesh.name} ${root.name}`)
      std.side = thin ? THREE.DoubleSide : THREE.FrontSide
      std.needsUpdate = true
    }
  })
}

class LoadedCc0Library implements Cc0Library {
  readonly records: Cc0LoadRecord[]
  textures: Cc0TextureLibrary | null
  private readonly scenes = new Map<Cc0ModelId, THREE.Group>()
  private readonly prims = new Map<Cc0ModelId, ExtractedPrim[]>()
  private readonly owned: THREE.Object3D[] = []

  constructor(
    records: Cc0LoadRecord[],
    scenes: Map<Cc0ModelId, THREE.Group>,
    prims: Map<Cc0ModelId, ExtractedPrim[]>,
    textures: Cc0TextureLibrary | null,
  ) {
    this.records = records
    this.scenes = scenes
    this.prims = prims
    this.textures = textures
    for (const scene of scenes.values()) this.owned.push(scene)
  }

  primitives(id: Cc0ModelId): ExtractedPrim[] | null {
    return this.prims.get(id) ?? null
  }

  has(id: Cc0ModelId): boolean {
    return this.scenes.has(id)
  }

  clone(id: Cc0ModelId): THREE.Group | null {
    const src = this.scenes.get(id)
    if (!src) return null
    const cloned = src.clone(true) as THREE.Group
    const yaw = CC0_FORWARD_YAW[id] ?? 0
    cloned.rotation.order = 'YXZ'
    if (yaw) cloned.rotation.y += yaw
    if (id === 'plesiosaur-light') {
      // Native pose holds the neck upright along +Y; pitch it into a level head-first swim.
      cloned.rotation.x = 0.14
      cloned.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(cloned)
      const center = box.getCenter(new THREE.Vector3())
      cloned.position.sub(center)
    }
    const wrap = new THREE.Group()
    wrap.name = id
    wrap.add(cloned)
    wrap.userData.cc0 = id
    wrap.userData.nativeForward = CC0_NATIVE_FORWARD[id] ?? '+Y-up'
    return wrap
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
    for (const list of this.prims.values()) {
      for (const prim of list) {
        prim.geometry.dispose()
        prim.lodGeometry.dispose()
        prim.material.dispose()
      }
    }
    this.scenes.clear()
    this.prims.clear()
    this.owned.length = 0
  }
}

const FLORA_IDS = new Set<Cc0ModelId>([
  'coral-brain-round',
  'coral-branch',
  'coral-fan-purple',
  'coral-reef-cluster-light',
  'kelp-forest-cluster-light',
  'kelp-strand-tall',
  'seaweed',
])

const ROCK_IDS = new Set<Cc0ModelId>(['underwater-rock-pillar-light', 'sea-rock-arch-light'])

async function buildInstancePrims(id: Cc0ModelId, scene: THREE.Group): Promise<ExtractedPrim[]> {
  const yaw = CC0_FORWARD_YAW[id] ?? 0
  const extracted = extractPrimitives(scene)
  if (yaw) {
    const rot = new THREE.Matrix4().makeRotationY(yaw)
    for (const prim of extracted) prim.geometry.applyMatrix4(rot)
  }
  const fishIds = id.includes('fish')
  const nearRatio = FLORA_IDS.has(id) ? 0.24 : ROCK_IDS.has(id) ? 0.46 : fishIds ? 0.22 : 1
  const farRatio = FLORA_IDS.has(id) ? 0.14 : ROCK_IDS.has(id) ? 0.24 : fishIds ? 0.18 : 1
  const out: ExtractedPrim[] = []
  for (const prim of extracted) {
    let geometry = prim.geometry
    let lodGeometry = prim.geometry.clone()
    try {
      if (nearRatio < 1) geometry = await simplifyGeometry(prim.geometry, nearRatio)
      if (farRatio < 1) lodGeometry = await simplifyGeometry(prim.geometry, farRatio)
    } catch (err) {
      console.warn(`[cc0] simplify ${id} failed, using source mesh`, err)
      geometry = prim.geometry
      lodGeometry = prim.geometry.clone()
    }
    if (geometry !== prim.geometry) prim.geometry.dispose()
    out.push({ geometry, lodGeometry, material: prim.material })
  }
  return out
}

export async function loadCc0Assets(onProgress?: (text: string) => void): Promise<Cc0Library> {
  const loader = new GLTFLoader()
  const texLoader = new THREE.TextureLoader()

  const records: Cc0LoadRecord[] = []
  const scenes = new Map<Cc0ModelId, THREE.Group>()
  const prims = new Map<Cc0ModelId, ExtractedPrim[]>()
  let done = 0
  await Promise.all(
    CC0_MODEL_IDS.map(async (id) => {
      const rel = `models/cc0/${id}.glb`
      const url = assetUrl(rel)
      try {
        const gltf = await loader.loadAsync(url)
        const scene = gltf.scene
        scene.name = id
        enhanceMaterials(scene)
        scenes.set(id, scene)
        if (CC0_INSTANCE_IDS.includes(id)) prims.set(id, await buildInstancePrims(id, scene))
        records.push({ id, url, ok: true, fallback: false })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.warn(`[cc0] ${id} failed (${url}): ${message}. Using fallback.`)
        records.push({ id, url, ok: false, fallback: true, error: message })
      }
      done += 1
      onProgress?.(`正在装载 CC0 模型 ${done}/${CC0_MODEL_IDS.length}…`)
    }),
  )

  let textures: Cc0TextureLibrary | null = null
  try {
    const [sand, rock, deck] = await Promise.all([
      loadPbrSet(texLoader, 'seabed_sand'),
      loadPbrSet(texLoader, 'basalt_rock'),
      loadPbrSet(texLoader, 'lifepod_deck_plate'),
    ])
    textures = { sand, rock, deck }
    records.push({ id: 'textures-cc0', url: assetUrl('textures/cc0/'), ok: true, fallback: false })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn(`[cc0] PBR textures failed: ${message}. Using procedural fallback.`)
    records.push({ id: 'textures-cc0', url: assetUrl('textures/cc0/'), ok: false, fallback: true, error: message })
  }

  records.sort((a, b) => a.id.localeCompare(b.id))
  return new LoadedCc0Library(records, scenes, prims, textures)
}

const faceScratch = new THREE.Vector3()

/** Point the CC0 head axis (−Z after yaw correction) at a world target, keeping +Y up. */
export function faceMinusZ(obj: THREE.Object3D, target: THREE.Vector3, level = true): void {
  faceScratch.set(target.x, level ? obj.position.y : target.y, target.z)
  if (faceScratch.distanceToSquared(obj.position) < 1e-6) return
  faceScratch.sub(obj.position).multiplyScalar(-1).add(obj.position)
  obj.up.set(0, 1, 0)
  obj.lookAt(faceScratch)
}

export function groundToTerrain(
  obj: THREE.Object3D,
  x: number,
  z: number,
  terrainY: number,
  sinkRatio: number,
): number {
  obj.position.set(x, terrainY, z)
  obj.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(obj)
  const height = Math.max(0.2, box.max.y - box.min.y)
  const sink = height * sinkRatio
  obj.position.y += terrainY - sink - box.min.y
  obj.updateMatrixWorld(true)
  return height
}

const tintCache = new Map<string, THREE.Material>()

export function tintMaterials(root: THREE.Object3D, color: THREE.ColorRepresentation, amount = 0.35): void {
  const tint = new THREE.Color(color)
  const tintKey = `${tint.getHexString()}:${amount.toFixed(2)}`
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const next = mats.map((mat) => {
      const std = mat as THREE.MeshStandardMaterial
      if (!std?.isMeshStandardMaterial) return mat
      const key = `${std.uuid}:${tintKey}`
      const cached = tintCache.get(key)
      if (cached) return cached
      const cloned = std.clone()
      cloned.color = cloned.color.clone().lerp(tint, amount)
      tintCache.set(key, cloned)
      return cloned
    })
    mesh.material = Array.isArray(mesh.material) ? next : next[0]
  })
}

export function applySwimShader(
  root: THREE.Object3D,
  time: { value: number },
  kind: 'leviathan' | 'fish' | 'fishX' | 'manta' | 'whale' | 'shark' | 'orca' | 'octopus' | 'kelp',
): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial
      if (!std?.isMeshStandardMaterial) continue
      std.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time
        shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`
        let body = ''
        if (kind === 'leviathan') {
          body = `
            float span = 4.6;
            float along = clamp((2.25 - position.z) / span, 0.0, 1.0);
            float wave = sin(uTime * 2.15 + position.z * 1.55);
            transformed.x += wave * 0.16 * along;
            transformed.y += sin(uTime * 2.15 + position.z * 1.15) * 0.05 * along;
            float flap = sin(uTime * 2.6 + position.z * 0.8);
            transformed.y += flap * 0.10 * smoothstep(0.55, 1.35, abs(position.x));
          `
        } else if (kind === 'manta') {
          body = `
            float wing = smoothstep(0.35, 1.8, abs(position.z));
            transformed.y += sin(uTime * 2.4 + abs(position.z) * 0.55) * 0.22 * wing;
            transformed.x += sin(uTime * 1.6) * 0.03;
          `
        } else if (kind === 'whale') {
          body = `
            float tail = smoothstep(-1.2, -6.4, position.x);
            transformed.y += sin(uTime * 1.35 + position.x * 0.22) * 0.28 * tail;
            transformed.x += sin(uTime * 1.35) * 0.04 * tail;
          `
        } else if (kind === 'shark') {
          body = `
            float tail = smoothstep(0.4, -2.2, position.x);
            transformed.z += sin(uTime * 6.4 + position.x * 1.4) * 0.10 * tail;
            transformed.y += sin(uTime * 6.4 + position.x * 1.1) * 0.02 * tail;
          `
        } else if (kind === 'orca') {
          body = `
            float tail = smoothstep(-1.2, -3.3, position.z);
            transformed.x += sin(uTime * 5.2 + position.z * 1.1) * 0.12 * tail;
            transformed.y += sin(uTime * 5.2 + position.z * 0.9) * 0.03 * tail;
          `
        } else if (kind === 'fish') {
          body = `
            float tail = smoothstep(0.05, -0.28, position.z);
            transformed.x += sin(uTime * 8.0 + position.z * 9.0) * 0.045 * tail;
          `
        } else if (kind === 'fishX') {
          body = `
            float tail = smoothstep(-0.01, 0.06, position.x);
            transformed.z += sin(uTime * 8.0 + position.x * 18.0) * 0.012 * tail;
          `
        } else if (kind === 'octopus') {
          body = `
            float pulse = 0.5 + 0.5 * sin(uTime * 1.7);
            transformed *= 1.0 + pulse * 0.035;
            transformed.y += sin(uTime * 1.7) * 0.012;
          `
        } else if (kind === 'kelp') {
          body = `
            float h = max(position.y, 0.0);
            float sway = sin(uTime * 1.05 + h * 0.42 + position.x * 0.8);
            float sway2 = cos(uTime * 0.82 + h * 0.33 + position.z * 0.7);
            transformed.x += sway * 0.045 * h;
            transformed.z += sway2 * 0.032 * h;
          `
        }
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`)
        if (kind === 'leviathan') {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
             float vein = abs(sin(vNormal.x * 7.0 + vNormal.y * 4.5 + vNormal.z * 5.5));
             float eye = smoothstep(0.62, 0.94, vNormal.y) * smoothstep(0.22, 0.62, vNormal.z);
             totalEmissiveRadiance += vec3(0.08, 0.55, 0.68) * pow(1.0 - vein, 14.0) * 0.28;
             totalEmissiveRadiance += vec3(0.95, 0.62, 0.22) * eye * 0.42;`,
          )
        }
      }
      std.customProgramCacheKey = () => `cc0-${kind}`
      if (kind === 'leviathan') {
        std.color = std.color.clone().lerp(new THREE.Color(0x0a2830), 0.28)
        std.roughness = Math.min(0.82, (std.roughness ?? 0.6) + 0.1)
        std.emissive = new THREE.Color(0x062028)
        std.emissiveIntensity = 0.42
      }
      std.needsUpdate = true
    }
  })
}

export function extractSchoolGeometry(root: THREE.Object3D): THREE.BufferGeometry | null {
  root.updateMatrixWorld(true)
  const geos: THREE.BufferGeometry[] = []
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const geo = mesh.geometry.clone()
    geo.applyMatrix4(mesh.matrixWorld)
    geos.push(geo)
  })
  if (!geos.length) return null
  const merged = mergeBufferGeometries(geos)
  for (const g of geos) g.dispose()
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  return merged
}

function mergeBufferGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  for (const g of geos) {
    const p = g.getAttribute('position')
    const n = g.getAttribute('normal')
    const uv = g.getAttribute('uv')
    const idx = g.getIndex()
    const push = (vi: number): void => {
      positions.push(p.getX(vi), p.getY(vi), p.getZ(vi))
      if (n) normals.push(n.getX(vi), n.getY(vi), n.getZ(vi))
      else normals.push(0, 1, 0)
      if (uv) uvs.push(uv.getX(vi), uv.getY(vi))
      else uvs.push(0, 0)
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) push(idx.getX(i))
    } else {
      for (let i = 0; i < p.count; i++) push(i)
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  return out
}
