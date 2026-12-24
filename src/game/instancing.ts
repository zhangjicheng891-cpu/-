import * as THREE from 'three'
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js'

export type AnimKind = 'kelp' | 'fish' | 'fishX' | 'none'

export interface ExtractedPrim {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  lodGeometry: THREE.BufferGeometry
}

export interface Placement {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  phase: number
  tint?: THREE.ColorRepresentation
}

interface ChunkBucket {
  cx: number
  cz: number
  items: Placement[]
}

interface LiveChunk {
  meshes: THREE.InstancedMesh[]
  nearGeos: THREE.BufferGeometry[]
  farGeos: THREE.BufferGeometry[]
  center: THREE.Vector3
  radius: number
  lod: boolean
}

const dummy = new THREE.Object3D()
const tintColor = new THREE.Color()

export function chunkKey(x: number, z: number, size: number): { cx: number; cz: number } {
  return { cx: Math.floor(x / size), cz: Math.floor(z / size) }
}

export function extractPrimitives(root: THREE.Object3D): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  root.updateMatrixWorld(true)
  const prims: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = []
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const geometry = mesh.geometry.clone()
    geometry.applyMatrix4(mesh.matrixWorld)
    const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    prims.push({ geometry, material: src.clone() })
  })
  return prims
}

export function geometryBounds(prims: { geometry: THREE.BufferGeometry }[]): THREE.Box3 {
  const box = new THREE.Box3()
  for (const prim of prims) {
    prim.geometry.computeBoundingBox()
    if (prim.geometry.boundingBox) box.union(prim.geometry.boundingBox)
  }
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5))
  return box
}

export function groundedY(terrainY: number, scale: number, box: THREE.Box3, sinkRatio: number): number {
  const minY = box.min.y * scale
  const maxY = box.max.y * scale
  const height = Math.max(0.2, maxY - minY)
  const sink = height * sinkRatio
  const initialMin = terrainY + minY
  return terrainY + (terrainY - sink - initialMin)
}

const simplifier = new SimplifyModifier()

export async function simplifyGeometry(source: THREE.BufferGeometry, ratio: number): Promise<THREE.BufferGeometry> {
  const clamped = THREE.MathUtils.clamp(ratio, 0.18, 1)
  if (clamped >= 0.98) return source.clone()
  const geo = source.clone()
  const remove = Math.max(0, Math.floor(geo.getAttribute('position').count * (1 - clamped)))
  if (remove < 8) return geo
  const simplified = await simplifier.modify(geo, remove)
  simplified.computeVertexNormals()
  simplified.computeBoundingBox()
  simplified.computeBoundingSphere()
  return simplified
}

export function applyInstancedAnim(material: THREE.Material, time: { value: number }, kind: AnimKind): void {
  const std = material as THREE.MeshStandardMaterial
  if (!std?.isMeshStandardMaterial || kind === 'none') return
  std.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.vertexShader = `uniform float uTime;\nattribute float aPhase;\n${shader.vertexShader}`
    let body = ''
    if (kind === 'kelp') {
      body = `
        float h = max(position.y, 0.0);
        float sway = sin(uTime * 1.05 + aPhase + h * 0.42 + position.x * 0.8);
        float sway2 = cos(uTime * 0.82 + aPhase * 1.37 + h * 0.33 + position.z * 0.7);
        transformed.x += sway * 0.045 * h;
        transformed.z += sway2 * 0.032 * h;
      `
    } else if (kind === 'fish') {
      body = `
        float tail = smoothstep(0.05, -0.28, position.z);
        transformed.x += sin(uTime * 8.0 + aPhase + position.z * 9.0) * 0.045 * tail;
      `
    } else if (kind === 'fishX') {
      body = `
        float tail = smoothstep(-0.01, 0.06, position.x);
        transformed.z += sin(uTime * 8.0 + aPhase + position.x * 18.0) * 0.012 * tail;
      `
    }
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`)
  }
  std.customProgramCacheKey = () => `cc0-inst-${kind}`
  std.needsUpdate = true
}

function writeInstance(mesh: THREE.InstancedMesh, index: number, item: Placement): void {
  dummy.position.set(item.x, item.y, item.z)
  dummy.rotation.set(0, item.yaw, 0)
  dummy.scale.setScalar(item.scale)
  dummy.updateMatrix()
  mesh.setMatrixAt(index, dummy.matrix)
  if (item.tint !== undefined) {
    tintColor.set(item.tint)
    mesh.setColorAt(index, tintColor)
  }
}

export class ChunkedInstances {
  readonly group = new THREE.Group()
  private readonly chunks: LiveChunk[] = []
  private readonly ownedGeo: THREE.BufferGeometry[] = []
  private readonly ownedMat: THREE.Material[] = []

  constructor(
    prims: ExtractedPrim[],
    placements: Placement[],
    opts: {
      chunkSize: number
      anim: AnimKind
      time: { value: number }
      castShadow?: boolean
      receiveShadow?: boolean
      useTint?: boolean
    },
  ) {
    const buckets = new Map<string, ChunkBucket>()
    for (const item of placements) {
      const { cx, cz } = chunkKey(item.x, item.z, opts.chunkSize)
      const key = `${cx}:${cz}`
      let bucket = buckets.get(key)
      if (!bucket) {
        bucket = { cx, cz, items: [] }
        buckets.set(key, bucket)
      }
      bucket.items.push(item)
    }

    for (const prim of prims) {
      this.ownedGeo.push(prim.geometry, prim.lodGeometry)
      this.ownedMat.push(prim.material)
      applyInstancedAnim(prim.material, opts.time, opts.anim)
    }

    for (const bucket of buckets.values()) {
      const count = bucket.items.length
      const phases = new Float32Array(count)
      const meshes: THREE.InstancedMesh[] = []
      const nearGeos: THREE.BufferGeometry[] = []
      const farGeos: THREE.BufferGeometry[] = []
      const center = new THREE.Vector3()
      for (let i = 0; i < count; i++) {
        const item = bucket.items[i]
        phases[i] = item.phase
        center.x += item.x
        center.y += item.y
        center.z += item.z
      }
      center.multiplyScalar(1 / count)
      let radius = 6
      for (const item of bucket.items) {
        radius = Math.max(radius, center.distanceTo(new THREE.Vector3(item.x, item.y, item.z)) + 2.4 * item.scale)
      }

      for (const prim of prims) {
        const nearGeo = prim.geometry.clone()
        const farGeo = prim.lodGeometry.clone()
        nearGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1))
        farGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases.slice(), 1))
        this.ownedGeo.push(nearGeo, farGeo)
        const near = new THREE.InstancedMesh(nearGeo, prim.material, count)
        near.castShadow = opts.castShadow ?? false
        near.receiveShadow = opts.receiveShadow ?? true
        near.frustumCulled = true
        if (opts.useTint) {
          for (let i = 0; i < count; i++) near.setColorAt(i, tintColor.set(0xffffff))
        }
        for (let i = 0; i < count; i++) writeInstance(near, i, bucket.items[i])
        near.instanceMatrix.needsUpdate = true
        if (near.instanceColor) near.instanceColor.needsUpdate = true
        near.computeBoundingSphere()
        meshes.push(near)
        nearGeos.push(nearGeo)
        farGeos.push(farGeo)
        this.group.add(near)
      }
      this.chunks.push({ meshes, nearGeos, farGeos, center, radius, lod: false })
    }
  }

  update(camera: THREE.Camera, cullDistance: number, lodDistance: number): void {
    const cam = camera.position
    for (const chunk of this.chunks) {
      const dist = cam.distanceTo(chunk.center)
      const visible = dist < cullDistance + chunk.radius
      const useLod = dist > lodDistance
      if (chunk.lod !== useLod) {
        chunk.lod = useLod
        for (let i = 0; i < chunk.meshes.length; i++) {
          chunk.meshes[i].geometry = useLod ? chunk.farGeos[i] : chunk.nearGeos[i]
          chunk.meshes[i].computeBoundingSphere()
        }
      }
      for (const mesh of chunk.meshes) mesh.visible = visible
    }
  }

  dispose(): void {
    for (const geo of this.ownedGeo) geo.dispose()
    this.ownedGeo.length = 0
  }
}

export class DynamicInstances {
  readonly meshes: THREE.InstancedMesh[] = []
  private readonly dummy = new THREE.Object3D()

  constructor(
    prims: { geometry: THREE.BufferGeometry; material: THREE.Material }[],
    count: number,
    time: { value: number },
    anim: AnimKind,
  ) {
    const phases = new Float32Array(count)
    for (let i = 0; i < count; i++) phases[i] = Math.random() * Math.PI * 2
    for (const prim of prims) {
      const geo = prim.geometry.clone()
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1))
      applyInstancedAnim(prim.material, time, anim)
      const mesh = new THREE.InstancedMesh(geo, prim.material, count)
      mesh.castShadow = false
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.meshes.push(mesh)
    }
  }

  setAt(index: number, x: number, y: number, z: number, yaw: number, scale: number, roll = 0): void {
    this.dummy.position.set(x, y, z)
    this.dummy.rotation.set(0, yaw, roll)
    this.dummy.scale.setScalar(scale)
    this.dummy.updateMatrix()
    for (const mesh of this.meshes) mesh.setMatrixAt(index, this.dummy.matrix)
  }

  hide(index: number): void {
    this.dummy.scale.setScalar(0)
    this.dummy.updateMatrix()
    for (const mesh of this.meshes) mesh.setMatrixAt(index, this.dummy.matrix)
  }

  commit(): void {
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }
}
