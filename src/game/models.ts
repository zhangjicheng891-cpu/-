import * as THREE from 'three'
import { fbm } from './math.ts'
import type { TextureLibrary } from './textures.ts'
import { applyPbr } from './textures.ts'

const scratch = new THREE.Object3D()

export function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

function displaceSphere(radius: number, width: number, height: number, amp: number, freq: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, width, height)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = fbm(x * freq + 2.2, z * freq - 1.4, 4)
    const ridge = Math.sin(x * freq * 3.2 + n * 4) * Math.sin(z * freq * 2.8)
    const s = 1 + n * amp + ridge * amp * 0.45
    let yy = y * s
    if (yy < -radius * 0.22) yy = -radius * 0.22 + (yy + radius * 0.22) * 0.18
    pos.setXYZ(i, x * s, yy, z * s)
  }
  geo.computeVertexNormals()
  return geo
}

export function createBrainCoralGeometry(): THREE.BufferGeometry {
  const geo = displaceSphere(1, 32, 22, 0.22, 3.1)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const groove = Math.sin(x * 9.0 + z * 7.0) * Math.cos(z * 8.0 - x * 5.0)
    pos.setXYZ(i, x * (1 + groove * 0.04), y * 0.78 + groove * 0.06, z * (1 + groove * 0.04))
  }
  geo.computeVertexNormals()
  return geo
}

export function createRockGeometry(seed = 1): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = fbm(x * 1.8 + seed, z * 1.8 - seed * 0.7, 4)
    const s = 0.78 + n * 0.42
    pos.setXYZ(i, x * s, y * (0.62 + n * 0.28), z * s)
  }
  geo.computeVertexNormals()
  return geo
}

export function createStaghornGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const addBranch = (curve: THREE.CatmullRomCurve3, r0: number, r1: number): void => {
    const tube = new THREE.TubeGeometry(curve, 10, r0, 6, false)
    const pos = tube.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      const t = THREE.MathUtils.clamp(y / 1.6, 0, 1)
      const r = THREE.MathUtils.lerp(1, r1 / r0, t)
      pos.setX(i, pos.getX(i) * r)
      pos.setZ(i, pos.getZ(i) * r)
    }
    tube.computeVertexNormals()
    parts.push(tube)
  }
  addBranch(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.04, 0.55, 0.02),
      new THREE.Vector3(-0.02, 1.15, -0.04),
      new THREE.Vector3(0.06, 1.7, 0.03),
    ]),
    0.09,
    0.035,
  )
  addBranch(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.55, 0),
      new THREE.Vector3(0.28, 0.95, 0.12),
      new THREE.Vector3(0.46, 1.28, 0.08),
    ]),
    0.055,
    0.022,
  )
  addBranch(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02, 0.72, 0.02),
      new THREE.Vector3(-0.26, 1.08, -0.1),
      new THREE.Vector3(-0.4, 1.42, -0.04),
    ]),
    0.05,
    0.02,
  )
  addBranch(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.95, -0.02),
      new THREE.Vector3(0.08, 1.28, -0.28),
      new THREE.Vector3(0.04, 1.55, -0.42),
    ]),
    0.042,
    0.018,
  )
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

export function createPlateCoralGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1.15, 0.95, 0.16, 28, 4)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    const wave = Math.sin(r * 9.5) * 0.1 + fbm(x * 2.6, z * 2.6, 3) * 0.12
    const rim = r > 0.9 ? (r - 0.9) * 0.55 : 0
    const lobe = Math.sin(Math.atan2(z, x) * 7.0) * 0.08
    pos.setXYZ(i, x * (1 + lobe), y + wave + rim, z * (1 + lobe))
  }
  geo.computeVertexNormals()
  const stem = new THREE.CylinderGeometry(0.14, 0.26, 0.7, 8)
  stem.translate(0, -0.4, 0)
  const merged = mergeGeometries([geo, stem])
  geo.dispose()
  stem.dispose()
  return merged
}

export function createSeaFanGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(1.15, 14, 0.15, Math.PI * 0.95)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    pos.setZ(i, Math.sin(x * 3.4) * 0.08 + Math.sin(y * 2.2) * 0.06)
  }
  geo.computeVertexNormals()
  geo.rotateX(-0.15)
  geo.translate(0, 0.15, 0)
  return geo
}

export function createAnemoneGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const base = new THREE.SphereGeometry(0.28, 10, 8)
  base.scale(1, 0.45, 1)
  parts.push(base)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const tent = new THREE.CylinderGeometry(0.018, 0.03, 0.55, 5)
    tent.translate(0, 0.28, 0)
    tent.rotateZ(0.35)
    tent.rotateY(a)
    parts.push(tent)
  }
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

export function createArchGeometry(): THREE.BufferGeometry {
  const geo = new THREE.TorusGeometry(3.4, 0.72, 10, 22, Math.PI)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = fbm(x * 0.7, y * 0.7 + z, 4)
    pos.setXYZ(i, x * (1 + n * 0.08), y + n * 0.18, z * (1.1 + n * 0.12))
  }
  geo.computeVertexNormals()
  return geo
}

export function createKelpStalkGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.07, 0.16, 1, 7, 10, true)
  geo.translate(0, 0.5, 0)
  return geo
}

export function createKelpLeafGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.55, 2.4, 4, 12)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const t = (y + 1.2) / 2.4
    const width = 0.22 + Math.sin(t * Math.PI) * 0.95
    pos.setX(i, x * width)
    pos.setZ(i, Math.sin(t * Math.PI) * 0.38 + Math.sin(x * 6.0) * 0.04)
    pos.setY(i, y - t * 0.22)
  }
  geo.computeVertexNormals()
  geo.translate(0.18, 0.85, 0)
  return geo
}

export function createSeedClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const s = new THREE.SphereGeometry(0.16 + (i % 3) * 0.03, 8, 8)
    s.translate(Math.sin(i * 1.7) * 0.16, (i % 2) * 0.12, Math.cos(i * 1.3) * 0.16)
    parts.push(s)
  }
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

export function createVentGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const stack = [
    [1.7, 2.1, 1.4],
    [1.25, 1.55, 1.5],
    [0.9, 1.15, 1.3],
    [0.62, 0.82, 1.1],
  ] as const
  let y = 0
  for (const [rb, rt, h] of stack) {
    const c = new THREE.CylinderGeometry(rt, rb, h, 10, 3)
    const pos = c.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const yy = pos.getY(i)
      const z = pos.getZ(i)
      const n = fbm(x * 1.6 + y, z * 1.6, 3)
      pos.setXYZ(i, x * (1 + n * 0.12), yy, z * (1 + n * 0.12))
    }
    c.computeVertexNormals()
    c.translate(0, y + h * 0.5, 0)
    parts.push(c)
    y += h * 0.82
  }
  const crater = new THREE.TorusGeometry(0.48, 0.16, 8, 14)
  crater.rotateX(Math.PI / 2)
  crater.translate(0, y + 0.1, 0)
  parts.push(crater)
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

export function createPillarGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1.1, 1.8, 16, 9, 8)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = fbm(x * 0.5, y * 0.18 + z * 0.5, 4)
    pos.setXYZ(i, x * (0.85 + n * 0.35), y, z * (0.85 + n * 0.35))
  }
  geo.computeVertexNormals()
  return geo
}

export function createTubeWormGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) {
    const h = 0.7 + (i % 3) * 0.25
    const tube = new THREE.CylinderGeometry(0.035, 0.05, h, 6)
    tube.translate(Math.sin(i * 1.4) * 0.18, h * 0.5, Math.cos(i * 1.1) * 0.18)
    parts.push(tube)
    const tip = new THREE.SphereGeometry(0.06, 6, 6)
    tip.translate(Math.sin(i * 1.4) * 0.18, h, Math.cos(i * 1.1) * 0.18)
    parts.push(tip)
  }
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

export function createJellyGeometry(): THREE.Group {
  const g = new THREE.Group()
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x66f0ff,
      emissive: 0x22ccee,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.55,
      roughness: 0.2,
      side: THREE.DoubleSide,
    }),
  )
  g.add(bell)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const tent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.03, 1.1, 5),
      new THREE.MeshStandardMaterial({ color: 0x88e8ff, emissive: 0x33aacc, emissiveIntensity: 0.7, transparent: true, opacity: 0.6 }),
    )
    tent.position.set(Math.cos(a) * 0.22, -0.55, Math.sin(a) * 0.22)
    g.add(tent)
  }
  return g
}

export function createFishGeometry(kind: 'glow' | 'salt' = 'glow'): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.28, 16, 12)
  body.scale(kind === 'glow' ? 1.95 : 1.62, 0.58, 0.42)
  const pos = body.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const t = THREE.MathUtils.clamp((x + 0.5) / 1.1, 0, 1)
    pos.setY(i, pos.getY(i) * (0.72 + 0.28 * t))
    pos.setZ(i, pos.getZ(i) * (0.7 + 0.3 * t))
  }
  body.computeVertexNormals()
  const tail = new THREE.ConeGeometry(0.22, 0.46, 8)
  tail.rotateZ(Math.PI / 2)
  tail.scale(1, 1.55, 0.12)
  tail.translate(-0.58, 0, 0)
  const dorsal = new THREE.ConeGeometry(0.07, 0.32, 6)
  dorsal.scale(1.6, 1, 0.12)
  dorsal.translate(0.02, 0.24, 0)
  const pecL = new THREE.ConeGeometry(0.055, 0.26, 6)
  pecL.rotateX(Math.PI / 2)
  pecL.rotateZ(0.55)
  pecL.translate(0.1, -0.02, 0.15)
  const pecR = pecL.clone()
  pecR.scale(1, 1, -1)
  pecR.translate(0, 0, -0.3)
  const eyeL = new THREE.SphereGeometry(0.042, 8, 8)
  eyeL.translate(0.3, 0.06, 0.09)
  const eyeR = eyeL.clone()
  eyeR.translate(0, 0, -0.18)
  const merged = mergeGeometries([body, tail, dorsal, pecL, pecR, eyeL, eyeR])
  body.dispose()
  tail.dispose()
  dorsal.dispose()
  pecL.dispose()
  pecR.dispose()
  eyeL.dispose()
  eyeR.dispose()
  return merged
}

export function createSeagrassGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.14, 1.35, 1, 5)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const t = (y + 0.425) / 0.85
    pos.setX(i, pos.getX(i) * (1.0 - t * 0.45))
    pos.setZ(i, Math.sin(t * Math.PI) * 0.08)
  }
  geo.computeVertexNormals()
  geo.translate(0, 0.68, 0)
  return geo
}

export function createTubeSpongeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const h = 0.7 + (i % 3) * 0.28
    const tube = new THREE.CylinderGeometry(0.07, 0.11, h, 8, 1, true)
    tube.translate(Math.sin(i * 1.5) * 0.16, h * 0.5, Math.cos(i * 1.2) * 0.16)
    parts.push(tube)
    const rim = new THREE.TorusGeometry(0.075, 0.018, 6, 10)
    rim.rotateX(Math.PI / 2)
    rim.translate(Math.sin(i * 1.5) * 0.16, h, Math.cos(i * 1.2) * 0.16)
    parts.push(rim)
  }
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

export function createTableCoralGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 3; i++) {
    const plate = new THREE.CylinderGeometry(0.85 - i * 0.12, 0.7 - i * 0.1, 0.07, 18, 2)
    const pos = plate.getAttribute('position') as THREE.BufferAttribute
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k)
      const z = pos.getZ(k)
      pos.setY(k, pos.getY(k) + Math.sin(Math.hypot(x, z) * 8.0) * 0.04)
    }
    plate.computeVertexNormals()
    plate.rotateZ(0.12 * (i - 1))
    plate.rotateX(-0.08 * i)
    plate.translate((i - 1) * 0.12, 0.28 + i * 0.22, (i % 2) * 0.08)
    parts.push(plate)
  }
  const stem = new THREE.CylinderGeometry(0.08, 0.14, 0.4, 8)
  stem.translate(0, 0.1, 0)
  parts.push(stem)
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

export function createStalker(): THREE.Group {
  const g = new THREE.Group()
  const hide = new THREE.MeshStandardMaterial({
    color: 0x3d5a48,
    roughness: 0.48,
    metalness: 0.12,
    emissive: 0x102018,
    emissiveIntensity: 0.2,
  })
  const belly = new THREE.MeshStandardMaterial({ color: 0x8aa090, roughness: 0.55 })
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), hide)
  body.scale.set(2.6, 0.85, 0.95)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), hide)
  head.position.set(1.55, 0.05, 0)
  head.scale.set(1.25, 0.8, 0.9)
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 8), belly)
  jaw.rotation.z = -Math.PI / 2
  jaw.position.set(2.05, -0.12, 0)
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.3, 7), hide)
  tail.rotation.z = Math.PI / 2
  tail.scale.set(1, 1.5, 0.22)
  tail.position.set(-1.85, 0, 0)
  tail.name = 'tail'
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 5), hide)
  dorsal.position.set(-0.1, 0.62, 0)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a22, emissiveIntensity: 2.2 })
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat)
  const eyeR = eyeL.clone()
  eyeL.position.set(1.72, 0.16, 0.28)
  eyeR.position.set(1.72, 0.16, -0.28)
  for (let i = 0; i < 5; i++) {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 5), hide)
    spine.position.set(0.6 - i * 0.28, 0.52, 0)
    g.add(spine)
  }
  g.add(body, head, jaw, tail, dorsal, eyeL, eyeR)
  return g
}

export function createLeviathan(): THREE.Group {
  const g = new THREE.Group()
  const hide = new THREE.MeshStandardMaterial({
    color: 0x15202c,
    roughness: 0.42,
    metalness: 0.22,
    emissive: 0x061018,
    emissiveIntensity: 0.28,
  })
  const glow = new THREE.MeshStandardMaterial({ color: 0x33f0ff, emissive: 0x22d4ee, emissiveIntensity: 2.4 })
  const segs: THREE.Object3D[] = []
  for (let i = 0; i < 8; i++) {
    const r = 2.5 - i * 0.18
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), hide)
    seg.scale.set(1.35, 0.78, 0.92)
    seg.position.set(6.4 - i * 2.15, 0, 0)
    seg.name = `seg-${i}`
    g.add(seg)
    segs.push(seg)
    if (i > 0 && i < 7) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.08), glow)
      strip.position.set(6.4 - i * 2.15, 0.15, r * 0.85)
      g.add(strip)
      const stripR = strip.clone()
      stripR.position.z *= -1
      g.add(stripR)
    }
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(2.7, 14, 12), hide)
  head.position.set(9.4, 0.15, 0)
  head.scale.set(1.35, 0.78, 1.05)
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.4, 8), hide)
  jaw.rotation.z = -Math.PI / 2
  jaw.position.set(12.4, -0.35, 0)
  const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.8, 6), hide)
  hornL.position.set(10.2, 1.5, 0.9)
  hornL.rotation.z = -0.5
  const hornR = hornL.clone()
  hornR.position.z = -0.9
  const wingL = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5.2, 6), hide)
  wingL.rotation.z = Math.PI / 2
  wingL.rotation.y = 0.4
  wingL.scale.set(1, 1, 0.18)
  wingL.position.set(2.2, 0.1, 3.4)
  wingL.name = 'wingL'
  const wingR = wingL.clone()
  wingR.position.z = -3.4
  wingR.rotation.y = -0.4
  wingR.name = 'wingR'
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0xff3311, emissiveIntensity: 2.6 })
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), eyeMat)
  const eyeR = eyeL.clone()
  eyeL.position.set(10.6, 0.7, 1.45)
  eyeR.position.set(10.6, 0.7, -1.45)
  g.add(head, jaw, hornL, hornR, wingL, wingR, eyeL, eyeR)
  g.userData.segs = segs
  return g
}

export function createLifepod(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group()
  const hullMat = applyPbr(
    new THREE.MeshStandardMaterial({ color: 0xe8eef2, metalness: 0.42, roughness: 0.36, envMapIntensity: 1.05, emissive: 0x3a4a52, emissiveIntensity: 0.12 }),
    tex.hull,
    { metalness: 0.48, roughness: 0.38 },
  )
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a242c, metalness: 0.55, roughness: 0.4 })
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x12343c,
    metalness: 0.9,
    roughness: 0.08,
    emissive: 0x1a6a78,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.82,
  })
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xff7a32, emissive: 0xff5a18, emissiveIntensity: 0.55, roughness: 0.4 })

  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.55, 2.6, 8, 18), hullMat)
  hull.rotation.z = Math.PI / 2
  hull.castShadow = true
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 12), hullMat)
  belly.scale.set(1.7, 0.55, 1.05)
  belly.position.y = -0.85

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.08, 8, 28), stripeMat)
  ring.rotation.y = Math.PI / 2
  const ring2 = ring.clone()
  ring2.position.x = 0.85
  const ring3 = ring.clone()
  ring3.position.x = -0.85

  const viewport = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), glassMat)
  viewport.rotation.z = -Math.PI / 2
  viewport.position.set(1.85, 0.18, 0)
  const viewRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 20), darkMat)
  viewRing.rotation.y = Math.PI / 2
  viewRing.position.set(1.82, 0.18, 0)

  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.18, 16), darkMat)
  hatch.rotation.z = Math.PI / 2
  hatch.position.set(-2.15, 0.05, 0)
  const hatchGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 16),
    new THREE.MeshStandardMaterial({ color: 0x1ec8d4, emissive: 0x1ec8d4, emissiveIntensity: 1.1 }),
  )
  hatchGlow.rotation.y = -Math.PI / 2
  hatchGlow.position.set(-2.26, 0.05, 0)

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const pontoon = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.1, 4, 8), hullMat)
    pontoon.rotation.z = Math.PI / 2
    pontoon.position.set(Math.cos(a) * 0.2, -1.15, Math.sin(a) * 1.55)
    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.35, 10), darkMat)
    thruster.rotation.z = Math.PI / 2
    thruster.position.set(-1.35, -1.15, Math.sin(a) * 1.55)
    g.add(pontoon, thruster)
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.6, 8), darkMat)
  mast.position.set(-0.2, 1.85, 0)
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 6), hullMat)
  antenna.position.set(-0.2, 3.05, 0)
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0xff3311, emissiveIntensity: 2.8 }),
  )
  beacon.position.set(-0.2, 2.7, 0)
  beacon.name = 'beacon'
  const beaconLight = new THREE.PointLight(0xff5533, 2.4, 18)
  beaconLight.position.copy(beacon.position)
  beaconLight.name = 'beaconLight'

  const ladder = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), darkMat)
    rung.rotation.x = Math.PI / 2
    rung.position.set(-2.35, -0.7 + i * 0.28, 0)
    ladder.add(rung)
  }

  const interiorGlow = new THREE.PointLight(0xffd8a0, 2.8, 10)
  interiorGlow.position.set(0.4, 0.2, 0)
  const fill = new THREE.PointLight(0x7fe7ff, 2.2, 22)
  fill.position.set(0, 1.4, 0)

  g.add(hull, belly, ring, ring2, ring3, viewport, viewRing, hatch, hatchGlow, mast, antenna, beacon, beaconLight, ladder, interiorGlow, fill)
  return g
}

export function createInterior(
  tex: TextureLibrary,
  props?: THREE.Object3D | null,
  deck?: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; aoMap?: THREE.Texture } | null,
  portalMap?: THREE.Texture | null,
): THREE.Group {
  const g = new THREE.Group()
  const panel = new THREE.MeshStandardMaterial({
    color: 0x2a343c,
    metalness: 0.7,
    roughness: 0.42,
    side: THREE.BackSide,
    normalMap: tex.hull.normalMap,
    envMapIntensity: 0.46,
  })
  const room = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.7, 3.5, 24, 1, true), panel)
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(3.7, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      color: 0x171e24,
      side: THREE.BackSide,
      roughness: 0.55,
      metalness: 0.46,
      normalMap: tex.hull.normalMap,
      envMapIntensity: 0.22,
    }),
  )
  cap.position.y = 1.55
  const floorMat = deck
    ? new THREE.MeshStandardMaterial({
        color: 0x6d767c,
        map: deck.map,
        normalMap: deck.normalMap,
        roughnessMap: deck.roughnessMap,
        aoMap: deck.aoMap ?? null,
        metalness: 0.58,
        roughness: 0.46,
        envMapIntensity: 0.85,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x141a1e,
        roughness: 0.78,
        metalness: 0.32,
        normalMap: tex.rock.normalMap,
        envMapIntensity: 0.2,
      })
  if (deck) {
    deck.map.repeat.set(6, 6)
    deck.normalMap.repeat.set(6, 6)
    deck.roughnessMap.repeat.set(6, 6)
    deck.aoMap?.repeat.set(6, 6)
    floorMat.normalScale = new THREE.Vector2(0.85, 0.85)
  }
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.65, 48), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.55
  floor.receiveShadow = true
  if (deck?.aoMap) {
    floor.geometry.setAttribute('uv2', floor.geometry.getAttribute('uv'))
  }

  const ribMat = new THREE.MeshStandardMaterial({ color: 0x6a7884, metalness: 0.74, roughness: 0.32 })
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x4a5864, metalness: 0.68, roughness: 0.36 })
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    if (Math.abs(Math.sin(a) - 1) < 0.16) continue
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.28, 0.22), ribMat)
    rib.position.set(Math.cos(a) * 3.4, 0.05, Math.sin(a) * 3.4)
    rib.lookAt(0, 0.05, 0)
    g.add(rib)
  }
  for (const y of [-1.05, -0.18, 0.72, 1.28]) {
    const seam = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.028, 6, 48), seamMat)
    seam.rotation.x = Math.PI / 2
    seam.position.y = y
    g.add(seam)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2
    if (Math.abs(Math.sin(a) - 1) < 0.28) continue
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.04), seamMat)
    plate.position.set(Math.cos(a) * 3.36, 0.22, Math.sin(a) * 3.36)
    plate.lookAt(0, 0.22, 0)
    g.add(plate)
  }

  const cableMat = new THREE.MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.7, metalness: 0.15 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.1, 6), cableMat)
    cable.position.set(Math.cos(a) * 3.28, 0.1, Math.sin(a) * 3.28)
    cable.rotation.z = Math.cos(a) * 0.15
    g.add(cable)
  }

  const led = new THREE.Mesh(
    new THREE.TorusGeometry(3.35, 0.035, 6, 40),
    new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff8a30, emissiveIntensity: 2.2, roughness: 0.35 }),
  )
  led.rotation.x = Math.PI / 2
  led.position.y = -1.42
  g.add(led)

  const portFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.08, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0x3a4650, metalness: 0.78, roughness: 0.28 }),
  )
  portFrame.position.set(0, 0.18, 3.48)
  const portal = new THREE.Mesh(
    new THREE.CircleGeometry(0.86, 32),
    portalMap
      ? new THREE.MeshBasicMaterial({ map: portalMap, toneMapped: true })
      : new THREE.MeshBasicMaterial({ color: 0x1a6a88 }),
  )
  portal.position.set(0, 0.18, 3.46)
  portal.rotation.y = Math.PI
  portal.name = 'viewportPortal'
  const viewport = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({
      color: 0x9fd4e8,
      metalness: 0.12,
      roughness: 0.04,
      transparent: true,
      opacity: 0.22,
      emissive: 0x123848,
      emissiveIntensity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  viewport.rotation.x = Math.PI / 2
  viewport.position.set(0, 0.18, 3.42)
  viewport.name = 'viewportGlass'
  const gasket = new THREE.Mesh(
    new THREE.TorusGeometry(0.98, 0.045, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0x1a242c, metalness: 0.55, roughness: 0.4 }),
  )
  gasket.position.set(0, 0.18, 3.5)
  g.add(gasket)

  const hatchRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.05, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff9030, emissiveIntensity: 1.4 }),
  )
  hatchRing.rotation.x = Math.PI / 2
  hatchRing.position.y = 1.72
  g.add(hatchRing)

  const warm = new THREE.PointLight(0xffc48a, 1.85, 13)
  warm.position.set(0.6, 0.85, 0.4)
  const cool = new THREE.PointLight(0x6fd4ea, 1.55, 12)
  cool.position.set(-1.5, 0.45, -1.1)
  const lamp = new THREE.PointLight(0xd7f6ff, 0.72, 12)
  lamp.position.set(0, 1.05, 0)
  const panelWarm = new THREE.PointLight(0xffb060, 1.55, 8)
  panelWarm.position.set(1.6, -0.2, -1.2)
  const panelCool = new THREE.PointLight(0x4ec8e0, 1.45, 8)
  panelCool.position.set(-1.8, -0.1, 0.2)
  const wallFill = new THREE.PointLight(0x8ad8ea, 1.15, 9)
  wallFill.position.set(0.2, 0.55, 2.2)
  const bounce = new THREE.PointLight(0xffc090, 0.95, 8)
  bounce.position.set(-0.4, -0.85, 0.6)
  g.add(wallFill, bounce)

  g.add(room, cap, floor, portFrame, portal, viewport, warm, cool, lamp, panelWarm, panelCool)

  if (props) {
    props.position.set(0, -1.55, 0)
    g.add(props)
    return g
  }

  const fab = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.15, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x314854, metalness: 0.4, roughness: 0.4, emissive: 0x145566, emissiveIntensity: 0.35 }),
  )
  fab.position.set(0, -0.85, -2.55)
  const holo = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 16),
    new THREE.MeshStandardMaterial({ color: 0x3ee0ea, emissive: 0x3ee0ea, emissiveIntensity: 0.7, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
  )
  holo.position.set(0, -0.05, -2.5)
  holo.name = 'holo'

  const console = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.7, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x243640, emissive: 0x1a88aa, emissiveIntensity: 0.4 }),
  )
  console.position.set(-2.1, -1.05, 0.4)
  const locker = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.6, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x3a4e58, metalness: 0.4, roughness: 0.45 }),
  )
  locker.position.set(2.2, -0.7, -1.6)
  g.add(fab, holo, console, locker)
  return g
}

export function createWreck(tex: TextureLibrary, color: number): THREE.Group {
  const g = new THREE.Group()
  const hullMat = applyPbr(
    new THREE.MeshStandardMaterial({ color: 0x6a7680, metalness: 0.62, roughness: 0.48 }),
    tex.hull,
    { metalness: 0.65, roughness: 0.5 },
  )
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 4.4, 12, 1, false, 0, Math.PI * 1.35), hullMat)
  body.rotation.z = Math.PI / 2
  body.rotation.y = 0.3
  const rib = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 6, 14, Math.PI * 1.2), hullMat)
  rib.rotation.y = Math.PI / 2
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.1), hullMat)
  panel.position.set(1.4, -0.7, 0.8)
  panel.rotation.z = 0.4
  const solar = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.05, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x1a3048, metalness: 0.7, roughness: 0.25, emissive: 0x123044, emissiveIntensity: 0.3 }),
  )
  solar.position.set(-1.2, 0.4, 1.1)
  solar.rotation.z = -0.5
  const conduit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5 }),
  )
  conduit.rotation.z = Math.PI / 2
  conduit.position.y = 0.2
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 }),
  )
  glow.position.set(0.2, 1.15, 0)
  glow.name = 'beacon'
  const light = new THREE.PointLight(color, 2.6, 16)
  light.position.y = 1.4
  g.add(body, rib, panel, solar, conduit, glow, light)
  return g
}

export function createResourceMesh(item: string, color: number): THREE.Mesh {
  if (item === 'kelpSeed') {
    return new THREE.Mesh(
      createSeedClusterGeometry(),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.4 }),
    )
  }
  if (item === 'glowCrystal' || item === 'quartz') {
    const geo = new THREE.OctahedronGeometry(0.38, 0)
    geo.scale(0.7, 1.4, 0.7)
    return new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: item === 'glowCrystal' ? 1.2 : 0.25,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.9,
      }),
    )
  }
  const geo = createRockGeometry(color % 7)
  geo.scale(0.42, 0.32, 0.42)
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.1,
      roughness: 0.45,
      metalness: item === 'scrapMetal' || item === 'titanium' ? 0.7 : 0.15,
    }),
  )
}

export function placeInstances(
  mesh: THREE.InstancedMesh,
  count: number,
  writer: (dummy: THREE.Object3D, i: number) => boolean,
): number {
  let n = 0
  for (let i = 0; i < count && n < mesh.instanceMatrix.count; i++) {
    scratch.position.set(0, 0, 0)
    scratch.rotation.set(0, 0, 0)
    scratch.scale.set(1, 1, 1)
    if (!writer(scratch, i)) continue
    scratch.updateMatrix()
    mesh.setMatrixAt(n++, scratch.matrix)
  }
  mesh.count = n
  mesh.instanceMatrix.needsUpdate = true
  return n
}

