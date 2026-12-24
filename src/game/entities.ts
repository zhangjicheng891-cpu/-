import * as THREE from 'three'
import { randRange } from './math.ts'
import type { ItemId } from './inventory.ts'
import { terrainHeight } from './worldgen.ts'
import type { World } from './world.ts'
import { createLeviathan, createResourceMesh, createStalker } from './models.ts'
import { prepareCreatureClone } from './assets.ts'
import { applySwimShader, faceMinusZ } from './cc0.ts'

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
  instance?: { mesh: THREE.InstancedMesh; index: number; matrix: THREE.Matrix4 }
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
      if (it.taken && it.instance) {
        it.taken = false
        it.instance.mesh.setMatrixAt(it.instance.index, it.instance.matrix)
        it.instance.mesh.instanceMatrix.needsUpdate = true
      }
    }
    for (let i = 0; i < this.world.glowFishState.length; i++) this.world.glowFishState[i].s = randRange(0.85, 1.2)
    for (let i = 0; i < this.world.saltFishState.length; i++) this.world.saltFishState[i].s = randRange(0.8, 1.15)
  }

  update(dt: number, player: THREE.Vector3, inside: boolean, frozen = false): { hit: number; roar: number } {
    let hit = 0
    let roar = 0
    if (inside) {
      for (const p of this.predators) p.mesh.visible = false
      return { hit, roar }
    }
    if (frozen) {
      for (const p of this.predators) p.mesh.visible = true
      return { hit, roar }
    }

    this.syncFishInteractables()

    for (const p of this.predators) {
      p.mesh.visible = player.distanceTo(p.mesh.position) < 72
      p.biteCd = Math.max(0, p.biteCd - dt)
      const toPlayer = player.clone().sub(p.mesh.position)
      const dist = toPlayer.length()
      const aggro = p.kind === 'stalker' ? 22 : 36
      if (dist < aggro && player.y < 0) {
        toPlayer.normalize()
        p.mesh.position.addScaledVector(toPlayer, dt * (p.kind === 'stalker' ? 7.2 : 5.4))
        if (p.kind === 'leviathan') {
          faceMinusZ(p.mesh, player, true)
          roar = Math.max(roar, 1 - dist / 50)
        } else {
          p.mesh.lookAt(player)
        }
      } else {
        p.angle += dt * p.speed
        const x = p.home.x + Math.cos(p.angle) * p.radius
        const z = p.home.z + Math.sin(p.angle) * p.radius
        const y = this.world.sampleHeight(x, z) + (p.kind === 'leviathan' ? 10 : 4)
        p.mesh.position.lerp(new THREE.Vector3(x, y, z), 1 - Math.exp(-dt * 1.4))
        if (p.kind === 'stalker') {
          p.mesh.rotation.y = -p.angle
        } else {
          const next = new THREE.Vector3(
            p.home.x + Math.cos(p.angle + 0.08) * p.radius,
            y,
            p.home.z + Math.sin(p.angle + 0.08) * p.radius,
          )
          faceMinusZ(p.mesh, next)
        }
      }
      const floor = this.world.sampleHeight(p.mesh.position.x, p.mesh.position.z) + 2
      if (p.mesh.position.y < floor) p.mesh.position.y = floor
      this.animatePredator(p, performance.now() * 0.001)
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
    if (it.instance) {
      const hide = new THREE.Matrix4().makeScale(0, 0, 0)
      it.instance.mesh.setMatrixAt(it.instance.index, hide)
      it.instance.mesh.instanceMatrix.needsUpdate = true
    }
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
    const dummy = new THREE.Object3D()
    for (const spec of specs) {
      const proto = createResourceMesh(spec.item, spec.color)
      const batch = new THREE.InstancedMesh(proto.geometry, proto.material, spec.count)
      batch.castShadow = false
      batch.receiveShadow = true
      let placed = 0
      let guard = 0
      while (placed < spec.count && guard++ < 200) {
        const a = Math.random() * Math.PI * 2
        const r = randRange(spec.r0, spec.r1)
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        const y = terrainHeight(x, z)
        dummy.position.set(x, y + 0.4, z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        batch.setMatrixAt(placed, dummy.matrix)
        this.interactables.push({
          id: `res-${n++}`,
          kind: 'resource',
          label: `采集`,
          position: new THREE.Vector3(x, y + 0.4, z),
          radius: 3.2,
          item: spec.item,
          scanId: spec.scanId,
          instance: { mesh: batch, index: placed, matrix: dummy.matrix.clone() },
        })
        placed++
      }
      batch.count = placed
      batch.instanceMatrix.needsUpdate = true
      this.world.scene.add(batch)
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
    const extras: { id: string; x: number; z: number; yOff: number; label: string }[] = [
      { id: 'brainCoral', x: 18, z: 12, yOff: 1, label: '脑珊瑚' },
      { id: 'tableCoral', x: -22, z: 16, yOff: 0.8, label: '桌面珊瑚' },
      { id: 'lifepod', x: 0, z: 0, yOff: 1.2, label: '救生舱' },
      { id: 'vent', x: 168, z: 22, yOff: 2, label: '热泉喷口' },
    ]
    for (const e of extras) {
      this.interactables.push({
        id: `scan-${e.id}`,
        kind: 'scan',
        label: e.label,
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
      const cloned = this.world.assets?.clone('stalker')
      const mesh = cloned ? prepareCreatureClone(cloned, 'stalker') : createStalker()
      if (cloned) this.world.mergeCreature(mesh)
      mesh.traverse((node) => {
        const part = node as THREE.Mesh
        if (part.isMesh) part.castShadow = false
      })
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
    const plesio = this.world.cc0?.clone('plesiosaur-light') ?? null
    const mesh = plesio ?? createLeviathan()
    if (plesio) {
      mesh.scale.setScalar(5.15)
      applySwimShader(mesh, this.world.uniforms.time, 'leviathan')
    }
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

  private animatePredator(p: Predator, time: number): void {
    if (p.kind === 'stalker') {
      const tail = p.mesh.getObjectByName('tail')
      if (tail) tail.rotation.y = Math.sin(time * 7.5 + p.angle) * 0.45
      return
    }
    if (p.mesh.userData.cc0 === 'plesiosaur-light') return
    const segs = p.mesh.userData.segs as THREE.Object3D[] | undefined
    if (segs) {
      for (let i = 0; i < segs.length; i++) {
        segs[i].position.y = Math.sin(time * 2.2 + i * 0.55) * 0.35
        segs[i].rotation.z = Math.sin(time * 2.2 + i * 0.55) * 0.12
      }
    }
    const wingL = p.mesh.getObjectByName('wingL')
    const wingR = p.mesh.getObjectByName('wingR')
    if (wingL) wingL.rotation.x = Math.sin(time * 1.8) * 0.25
    if (wingR) wingR.rotation.x = -Math.sin(time * 1.8) * 0.25
  }
}
