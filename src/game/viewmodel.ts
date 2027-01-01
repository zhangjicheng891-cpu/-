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

    this.mount('compass', compass, 0.72, 0.15, 0.35, 0.05)
    this.mount('brush', brush, 1.25, 1.05, -0.4, 0.25)
    this.mount('rubbing', rubbing, 1.15, 0.2, 0.5, 0.1)
    this.mount('lantern', lantern, 0.55, 0.1, 0.2, 0.0)
    const hand = this.makeHand()
    brush.add(hand)

    this.group.position.set(0.32, -0.28, -0.46)
    this.group.rotation.set(0.04, 0.1, 0.02)
    camera.add(this.group)
    this.show('compass')
  }

  show(tool: ToolId): void {
    for (const [id, node] of this.tools) node.visible = id === tool
  }

  update(dt: number, opts: { moving: boolean; tool: ToolId; lampOn: boolean; visible: boolean; time: number; brushing?: boolean }): void {
    this.group.visible = opts.visible
    this.show(opts.tool)
    const targetBob = opts.moving ? 1 : 0.25
    this.bob = THREE.MathUtils.lerp(this.bob, targetBob, 1 - Math.exp(-dt * 4))
    this.swayX = THREE.MathUtils.lerp(this.swayX, Math.sin(opts.time * 1.6) * 0.012 * this.bob, 0.12)
    this.swayY = THREE.MathUtils.lerp(this.swayY, Math.cos(opts.time * 1.9) * 0.01 * this.bob, 0.12)
    const brushSwing = opts.brushing ? Math.sin(opts.time * 14) * 0.08 : 0
    this.group.position.set(0.26 + this.swayX, -0.16 + this.swayY + Math.sin(opts.time * 2.2) * 0.006 * this.bob, -0.42)
    this.group.rotation.z = 0.04 + brushSwing
    this.group.rotation.x = 0.08 + (opts.brushing ? Math.sin(opts.time * 14) * 0.12 : 0)
    this.lamp.intensity = opts.lampOn || opts.tool === 'lantern' ? 3.6 : 0
  }

  private mount(id: ToolId, node: THREE.Object3D, scale: number, rx: number, ry: number, rz: number): void {
    node.scale.setScalar(scale)
    node.rotation.set(rx, ry, rz)
    this.tools.set(id, node)
    this.group.add(node)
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

  private makeHand(): THREE.Group {
    const g = new THREE.Group()
    const skin = new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.7 })
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.07, 0.03), skin)
    palm.position.set(0.02, -0.02, 0.01)
    g.add(palm)
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.038, 0.012), skin)
      finger.position.set(-0.012 + i * 0.014, 0.03, 0.012)
      g.add(finger)
    }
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
        new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff9040, emissiveIntensity: 1.2 }),
      ),
    )
    return g
  }
}
