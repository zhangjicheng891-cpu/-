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

    this.mount('compass', compass, 0.55)
    this.mount('brush', brush, 1.15)
    this.mount('rubbing', rubbing, 0.9)
    this.mount('lantern', lantern, 0.85)

    this.group.position.set(0.26, -0.22, -0.5)
    this.group.rotation.set(0.04, 0.1, 0.02)
    camera.add(this.group)
    this.show('compass')
  }

  show(tool: ToolId): void {
    for (const [id, node] of this.tools) node.visible = id === tool
  }

  update(dt: number, opts: { moving: boolean; tool: ToolId; lampOn: boolean; visible: boolean; time: number }): void {
    this.group.visible = opts.visible
    this.show(opts.tool)
    const targetBob = opts.moving ? 1 : 0.25
    this.bob = THREE.MathUtils.lerp(this.bob, targetBob, 1 - Math.exp(-dt * 4))
    this.swayX = THREE.MathUtils.lerp(this.swayX, Math.sin(opts.time * 1.6) * 0.012 * this.bob, 0.12)
    this.swayY = THREE.MathUtils.lerp(this.swayY, Math.cos(opts.time * 1.9) * 0.01 * this.bob, 0.12)
    this.group.position.set(0.26 + this.swayX, -0.22 + this.swayY + Math.sin(opts.time * 2.2) * 0.006 * this.bob, -0.5)
    this.lamp.intensity = opts.lampOn || opts.tool === 'lantern' ? 3.6 : 0
  }

  private mount(id: ToolId, node: THREE.Object3D, scale: number): void {
    node.scale.setScalar(scale)
    node.rotation.set(0.2, 0.4, 0.1)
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
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0x4a2818 }))
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 8), new THREE.MeshStandardMaterial({ color: 0xd8c8a0 }))
    tip.position.y = 0.14
    g.add(handle, tip)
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
