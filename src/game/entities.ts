import * as THREE from 'three'
import { randRange } from './math.ts'
import type { ItemId } from './inventory.ts'
import { terrainHeight } from './worldgen.ts'
import type { World } from './world.ts'
import { createFishGeometry } from './world.ts'

export type InteractKind = 'resource' | 'fish' | 'wreck' | 'scan' | 'pod' | 'fabricator' | 'exit'

export interface Interactable {
  id: string
  kind: InteractKind
  label: string
  position: THREE.Vector3
  radius: number
  item?: ItemId
  scanId?: string
  taken?: boolean
  mesh?: THREE.Object3D
  wreckIndex?: number
}

export interface Predator {
  mesh: THREE.Group
  kind: 'stalker' | 'leviathan'
  home: THREE.Vector3
  angle: number
  speed: number
  radius: number
  biteCd: number
}

export class Entities {
  readonly interactables: Interactable[] = []
  readonly predators: Predator[] = []
  private world: World

  constructor(world: World) {
    this.world = world
    this.spawnResources()
    this.spawnWreckTargets()
    this.spawnScans()
    this.spawnPredators()
    this.interactables.push({
      id: 'pod',
      kind: 'pod',
      label: '进入救生舱',
      position: new THREE.Vector3(0, 0.4, 0),
      radius: 6.5,
    })
    this.interactables.push({
      id: 'fabricator',
      kind: 'fabricator',
      label: '使用制造台',
      position: new THREE.Vector3(0, 399.2, -2.6),
      radius: 2.4,
    })
    this.interactables.push({
      id: 'exit',
      kind: 'exit',
      label: '离开救生舱',
      position: new THREE.Vector3(0, 399.2, 2.8),
      radius: 2.2,
    })
  }

  reset(): void {
    for (const it of this.interactables) {
      if (it.taken && it.mesh) {
        it.taken = false
        it.mesh.visible = true
      }
    }
    for (let i = 0; i < this.world.glowFishState.length; i++) this.world.glowFishState[i].s = randRange(1.5, 2.2)
    for (let i = 0; i < this.world.saltFishState.length; i++) this.world.saltFishState[i].s = randRange(1.4, 2.0)
  }

  update(dt: number, player: THREE.Vector3, inside: boolean): { hit: number; roar: number } {
    let hit = 0
    let roar = 0
    if (inside) return { hit, roar }

    this.syncFishInteractables()

    for (const p of this.predators) {
      p.biteCd = Math.max(0, p.biteCd - dt)
      const toPlayer = player.clone().sub(p.mesh.position)
      const dist = toPlayer.length()
      const aggro = p.kind === 'stalker' ? 22 : 36
      if (dist < aggro && player.y < 0) {
        toPlayer.normalize()
        p.mesh.position.addScaledVector(toPlayer, dt * (p.kind === 'stalker' ? 7.2 : 5.4))
        p.mesh.lookAt(player)
        if (p.kind === 'leviathan') roar = Math.max(roar, 1 - dist / 50)
      } else {
        p.angle += dt * p.speed
        const x = p.home.x + Math.cos(p.angle) * p.radius
        const z = p.home.z + Math.sin(p.angle) * p.radius
        const y = this.world.sampleHeight(x, z) + (p.kind === 'leviathan' ? 10 : 4)
        p.mesh.position.lerp(new THREE.Vector3(x, y, z), 1 - Math.exp(-dt * 1.4))
        p.mesh.rotation.y = -p.angle
      }
      const floor = this.world.sampleHeight(p.mesh.position.x, p.mesh.position.z) + 2
      if (p.mesh.position.y < floor) p.mesh.position.y = floor
      const biteRange = p.kind === 'stalker' ? 2.6 : 7.5
      if (dist < biteRange && p.biteCd <= 0) {
        p.biteCd = p.kind === 'stalker' ? 1.4 : 2.2
        hit += p.kind === 'stalker' ? 12 : 28
      }
      if (p.kind === 'leviathan' && dist < 48) roar = Math.max(roar, 0.7)
    }
    return { hit, roar }
  }

  nearest(player: THREE.Vector3, yaw: number, pitch: number, inside: boolean): Interactable | null {
    const forward = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    )
    let best: Interactable | null = null
    let bestScore = 0
    for (const it of this.interactables) {
      if (it.taken) continue
      if (inside && it.kind !== 'fabricator' && it.kind !== 'exit') continue
      if (!inside && (it.kind === 'fabricator' || it.kind === 'exit')) continue
      const to = it.position.clone().sub(player)
      const dist = to.length()
      if (dist > it.radius) continue
      to.normalize()
      const facing = to.dot(forward)
      if (it.kind !== 'pod' && facing < 0.35 && dist > 2.2) continue
      const score = facing * 2 + (1 - dist / it.radius)
      if (score > bestScore) {
        bestScore = score
        best = it
      }
    }
    return best
  }

  take(it: Interactable): void {
    it.taken = true
    if (it.mesh) it.mesh.visible = false
    if (it.kind === 'fish' && it.id.startsWith('glow-')) {
      const idx = Number(it.id.slice(5))
      if (this.world.glowFishState[idx]) this.world.glowFishState[idx].s = 0
    }
    if (it.kind === 'fish' && it.id.startsWith('salt-')) {
      const idx = Number(it.id.slice(5))
      if (this.world.saltFishState[idx]) this.world.saltFishState[idx].s = 0
    }
  }

  private syncFishInteractables(): void {
    for (const it of this.interactables) {
      if (it.kind !== 'fish' || it.taken) continue
      if (it.id.startsWith('glow-')) {
        const f = this.world.glowFishState[Number(it.id.slice(5))]
        if (f) it.position.set(f.x, f.y, f.z)
      } else if (it.id.startsWith('salt-')) {
        const f = this.world.saltFishState[Number(it.id.slice(5))]
        if (f) it.position.set(f.x, f.y, f.z)
      }
    }
  }

  private spawnResources(): void {
    const specs: { item: ItemId; count: number; color: number; r0: number; r1: number; scanId: string }[] = [
      { item: 'titanium', count: 18, color: 0xcfd6de, r0: 14, r1: 70, scanId: 'titanium' },
      { item: 'copper', count: 14, color: 0xc47a3a, r0: 16, r1: 78, scanId: 'copper' },
      { item: 'quartz', count: 14, color: 0xdff6ff, r0: 12, r1: 68, scanId: 'quartz' },
      { item: 'kelpSeed', count: 16, color: 0xd6ff6a, r0: 86, r1: 146, scanId: 'kelp' },
      { item: 'scrapMetal', count: 14, color: 0x8b949c, r0: 84, r1: 150, scanId: 'scrapMetal' },
      { item: 'glowCrystal', count: 10, color: 0xff66cc, r0: 150, r1: 205, scanId: 'glowCrystal' },
    ]
    let n = 0
    for (const spec of specs) {
      let placed = 0
      let guard = 0
      while (placed < spec.count && guard++ < 200) {
        const a = Math.random() * Math.PI * 2
        const r = randRange(spec.r0, spec.r1)
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        const y = terrainHeight(x, z)
        const mesh = new THREE.Mesh(
          spec.item === 'kelpSeed' ? new THREE.SphereGeometry(0.28, 8, 8) : new THREE.DodecahedronGeometry(0.38, 0),
          new THREE.MeshStandardMaterial({
            color: spec.color,
            emissive: spec.color,
            emissiveIntensity: spec.item === 'kelpSeed' || spec.item === 'glowCrystal' ? 0.8 : 0.12,
            roughness: 0.45,
            metalness: spec.item === 'scrapMetal' || spec.item === 'titanium' ? 0.55 : 0.1,
          }),
        )
        mesh.position.set(x, y + 0.4, z)
        this.world.scene.add(mesh)
        this.interactables.push({
          id: `res-${n++}`,
          kind: 'resource',
          label: `采集`,
          position: mesh.position.clone(),
          radius: 3.2,
          item: spec.item,
          scanId: spec.scanId,
          mesh,
        })
        placed++
      }
    }

    for (let i = 0; i < this.world.glowFishState.length; i++) {
      const f = this.world.glowFishState[i]
      this.interactables.push({
        id: `glow-${i}`,
        kind: 'fish',
        label: '捕捉荧光鱼',
        position: new THREE.Vector3(f.x, f.y, f.z),
        radius: 2.8,
        item: 'glowFish',
        scanId: 'glowFish',
      })
    }
    for (let i = 0; i < this.world.saltFishState.length; i++) {
      const f = this.world.saltFishState[i]
      this.interactables.push({
        id: `salt-${i}`,
        kind: 'fish',
        label: '捕捉盐囊鱼',
        position: new THREE.Vector3(f.x, f.y, f.z),
        radius: 2.8,
        item: 'saltFish',
        scanId: 'saltFish',
      })
    }
  }

  private spawnWreckTargets(): void {
    const scans = ['wreckShallows', 'wreckKelp', 'wreckTrench', 'wreckVent']
    this.world.wrecks.forEach((wreck, i) => {
      this.interactables.push({
        id: `wreck-${i}`,
        kind: 'wreck',
        label: '搜索残骸',
        position: wreck.position.clone(),
        radius: 5.5,
        scanId: scans[i],
        wreckIndex: i,
        mesh: wreck,
      })
    })
  }

  private spawnScans(): void {
    const extras: { id: string; x: number; z: number; yOff: number }[] = [
      { id: 'brainCoral', x: 18, z: 12, yOff: 1 },
      { id: 'tableCoral', x: -22, z: 16, yOff: 0.8 },
      { id: 'lifepod', x: 0, z: 0, yOff: 1.2 },
      { id: 'vent', x: 168, z: 22, yOff: 2 },
    ]
    for (const e of extras) {
      this.interactables.push({
        id: `scan-${e.id}`,
        kind: 'scan',
        label: '扫描',
        position: new THREE.Vector3(e.x, terrainHeight(e.x, e.z) + e.yOff, e.z),
        radius: 8,
        scanId: e.id,
      })
    }
  }

  private spawnPredators(): void {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2
      const home = new THREE.Vector3(Math.cos(a) * 112, -28, Math.sin(a) * 112)
      const mesh = makeStalker()
      mesh.position.copy(home)
      this.world.scene.add(mesh)
      this.predators.push({ mesh, kind: 'stalker', home, angle: a, speed: 0.35, radius: 16, biteCd: 0 })
      this.interactables.push({
        id: `scan-stalker-${i}`,
        kind: 'scan',
        label: '扫描裂齿巡游鱼',
        position: mesh.position,
        radius: 12,
        scanId: 'stalker',
      })
    }
    const home = new THREE.Vector3(160, -70, 10)
    const mesh = makeLeviathan()
    mesh.position.copy(home)
    this.world.scene.add(mesh)
    this.predators.push({ mesh, kind: 'leviathan', home, angle: 0, speed: 0.18, radius: 28, biteCd: 0 })
    this.interactables.push({
      id: 'scan-leviathan',
      kind: 'scan',
      label: '扫描裂谷巨影',
      position: mesh.position,
      radius: 22,
      scanId: 'leviathan',
    })
  }
}

function makeStalker(): THREE.Group {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    createFishGeometry(),
    new THREE.MeshStandardMaterial({ color: 0x4d6a52, roughness: 0.5, emissive: 0x102018, emissiveIntensity: 0.25 }),
  )
  body.scale.set(4.2, 3.2, 3.2)
  const jaw = new THREE.Mesh(
    new THREE.ConeGeometry(0.35, 0.8, 6),
    new THREE.MeshStandardMaterial({ color: 0x2a3330 }),
  )
  jaw.rotation.z = -Math.PI / 2
  jaw.position.set(1.3, -0.1, 0)
  g.add(body, jaw)
  return g
}

function makeLeviathan(): THREE.Group {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.55, metalness: 0.15, emissive: 0x0a1824, emissiveIntensity: 0.35 })
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(2.4, 12, 6, 10), mat)
  body.rotation.z = Math.PI / 2
  const head = new THREE.Mesh(new THREE.SphereGeometry(2.8, 10, 8), mat)
  head.position.set(8.2, 0.2, 0)
  head.scale.set(1.3, 0.8, 1)
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.2, 7), mat)
  jaw.rotation.z = -Math.PI / 2
  jaw.position.set(11.2, -0.4, 0)
  const fin = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.5, 5), mat)
  fin.position.set(-1, 2.4, 0)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0xff3311, emissiveIntensity: 1.8 })
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), eyeMat)
  const eyeR = eyeL.clone()
  eyeL.position.set(9.2, 0.7, 1.3)
  eyeR.position.set(9.2, 0.7, -1.3)
  g.add(body, head, jaw, fin, eyeL, eyeR)
  return g
}
