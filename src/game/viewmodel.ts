import * as THREE from 'three'
import type { CityLibrary } from './city.ts'

export type ToolId = 'compass' | 'brush' | 'rubbing' | 'lantern'

export class Viewmodel {
  readonly group = new THREE.Group()
  readonly lamp: THREE.SpotLight
  private tools = new Map<ToolId, THREE.Object3D>()
  private bob = 0
  private swayX = 0
  private swayY = 0
  readonly usedGlb: boolean

  constructor(camera: THREE.Camera, city?: CityLibrary | null) {
    this.lamp = new THREE.SpotLight(0xffe6c0, 0, 28, 0.5, 0.38, 1.05)
    this.lamp.position.set(0.02, 0.02, -0.1)
    const target = new THREE.Object3D()
    target.position.set(0, 0, -1)
    this.group.add(this.lamp, target)
    this.lamp.target = target

    const compass = city?.clone('compass_tool') ?? this.fallbackCompass()
    const brush = city?.clone('brush_tool') ?? this.fallbackBrush()
    const rubbing = city?.clone('rubbing_kit') ?? this.fallbackRubbing()
    const lantern = city?.clone('lantern') ?? this.fallbackLantern()
    this.usedGlb = Boolean(city?.has('compass_tool'))

    this.mount('compass', compass, 0.52, 0.18, 0.42, 0.04)
    this.mount('brush', brush, 1.0, 1.05, -0.32, 0.2)
    this.mount('rubbing', rubbing, 0.62, 0.18, 0.35, 0.06)
    this.mount('lantern', lantern, 0.4, 0.08, 0.12, 0.0)

    const handLight = new THREE.PointLight(0xffe2c0, 0.55, 1.4, 1.6)
    handLight.position.set(0.08, 0.12, 0.18)
    this.group.add(handLight)

    for (const id of ['compass', 'brush', 'rubbing', 'lantern'] as ToolId[]) {
      const glove = city?.clone('diver_glove') ?? this.makeGlove()
      this.lightGlove(glove)
      glove.scale.setScalar(id === 'compass' ? 0.78 : 0.9)
      glove.position.set(id === 'brush' ? 0.01 : 0.0, id === 'compass' ? -0.05 : -0.07, id === 'brush' ? 0.0 : 0.02)
      glove.rotation.set(id === 'brush' ? 0.15 : 0.42, id === 'brush' ? 0.05 : 0.16, id === 'brush' ? -0.15 : -0.32)
      this.tools.get(id)?.add(glove)
    }

    this.group.position.set(0.38, -0.3, -0.56)
    this.group.rotation.set(0.04, 0.1, 0.02)
    camera.add(this.group)
    this.show('compass')
  }

  countHands(): number {
    if (!this.group.visible) return 0
    let n = 0
    const walk = (node: THREE.Object3D, parentVisible: boolean) => {
      const visible = parentVisible && node.visible
      if (visible && (node.name === 'diver_glove' || node.name === 'legacy_hand' || node.name === 'cartoon_glove')) n += 1
      for (const child of node.children) walk(child, visible)
    }
    walk(this.group, this.group.visible)
    return n
  }

  show(tool: ToolId): void {
    for (const [id, node] of this.tools) node.visible = id === tool
  }

  update(dt: number, opts: { moving: boolean; tool: ToolId; lampOn: boolean; visible: boolean; time: number; brushing?: boolean }): void {
    this.group.visible = opts.visible
    this.show(opts.tool)
    const targetBob = opts.moving ? 1 : 0.22
    this.bob = THREE.MathUtils.lerp(this.bob, targetBob, 1 - Math.exp(-dt * 4))
    this.swayX = THREE.MathUtils.lerp(this.swayX, Math.sin(opts.time * 1.35) * 0.006 * this.bob, 0.1)
    this.swayY = THREE.MathUtils.lerp(this.swayY, Math.cos(opts.time * 1.55) * 0.005 * this.bob, 0.1)
    const brushSwing = opts.brushing ? Math.sin(opts.time * 14) * 0.08 : 0
    const compass = opts.tool === 'compass'
    this.group.position.set(
      (compass ? 0.4 : 0.36) + this.swayX,
      (compass ? -0.32 : -0.26) + this.swayY + Math.sin(opts.time * 1.8) * 0.004 * this.bob,
      compass ? -0.62 : -0.5,
    )
    this.group.rotation.z = 0.03 + brushSwing
    this.group.rotation.x = 0.05 + (opts.brushing ? Math.sin(opts.time * 14) * 0.12 : 0)
    this.lamp.intensity = opts.lampOn || opts.tool === 'lantern' ? 2.4 : 0
  }

  private mount(id: ToolId, node: THREE.Object3D, scale: number, rx: number, ry: number, rz: number): void {
    node.scale.setScalar(scale)
    node.rotation.set(rx, ry, rz)
    node.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.frustumCulled = false
      mesh.renderOrder = 20
    })
    this.tools.set(id, node)
    this.group.add(node)
  }

  private lightGlove(glove: THREE.Object3D): void {
    glove.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((mat) => {
        const brass = /brass|cuff/i.test(`${mesh.name} ${(mat as THREE.MeshStandardMaterial).name ?? ''}`)
        const leather = /leather|back|tip/i.test(`${mesh.name} ${(mat as THREE.MeshStandardMaterial).name ?? ''}`)
        const std = new THREE.MeshStandardMaterial({
          color: brass ? 0x8a6a2e : leather ? 0x2a221c : 0x1c2226,
          metalness: brass ? 0.78 : 0.04,
          roughness: brass ? 0.38 : 0.82,
          fog: false,
          side: THREE.FrontSide,
          envMapIntensity: 0.28,
        })
        return std
      })
      mesh.material = Array.isArray(mesh.material) ? next : next[0]
      mesh.frustumCulled = false
      mesh.renderOrder = 21
    })
  }

  private fallbackCompass(): THREE.Group {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), new THREE.MeshStandardMaterial({ color: 0xc4a060, metalness: 0.8, roughness: 0.3 })))
    return g
  }

  private fallbackBrush(): THREE.Group {
    const g = new THREE.Group()
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x6a4328, roughness: 0.62 }))
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0xc4a060, metalness: 0.8, roughness: 0.3 }))
    ferrule.position.y = 0.11
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe6d7b0, roughness: 0.9 }))
    tip.scale.set(0.7, 1.7, 0.7)
    tip.position.y = 0.16
    g.add(handle, ferrule, tip)
    return g
  }

  private makeGlove(): THREE.Group {
    const g = new THREE.Group()
    const neo = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.78, metalness: 0.04 })
    const leather = new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 0.62 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: 0.85, roughness: 0.32 })
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.10, 0.032), neo)
    g.add(palm)
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.09, 0.012), leather)
    back.position.z = 0.02
    g.add(back)
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.055, 0.016), neo)
      finger.position.set(-0.028 + i * 0.018, 0.07, 0)
      g.add(finger)
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.042, 0.018), neo)
    thumb.position.set(-0.048, 0.02, -0.004)
    thumb.rotation.z = 0.7
    g.add(thumb)
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 12), brass)
    cuff.rotation.x = Math.PI / 2
    cuff.position.y = -0.07
    g.add(cuff)
    return g
  }

  private fallbackRubbing(): THREE.Group {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.01), new THREE.MeshStandardMaterial({ color: 0xf0e0b8 })))
    return g
  }

  private fallbackLantern(): THREE.Group {
    const g = new THREE.Group()
    g.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10),
        new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff9040, emissiveIntensity: 0.55 }),
      ),
    )
    return g
  }
}
