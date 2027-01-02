import * as THREE from 'three'
import type { CityLibrary } from './city.ts'

export type ToolId = 'compass' | 'brush' | 'rubbing' | 'lantern'

const GRIP: Record<ToolId, { scale: number; pos: [number, number, number]; rot: [number, number, number] }> = {
  // Poses are authored in the same units as each tool mesh, so the glove stays on the handle.
  compass: { scale: 1.0, pos: [0.0, -0.004, 0.004], rot: [0.08, -0.06, 0.04] },
  brush: { scale: 1.0, pos: [0.0, -0.006, 0.004], rot: [0.02, 0.18, -0.06] },
  rubbing: { scale: 1.0, pos: [0.0, -0.004, 0.004], rot: [0.02, 0.12, -0.04] },
  lantern: { scale: 1.0, pos: [0.0, -0.004, 0.0], rot: [0.02, 0.08, -0.02] },
}

export class Viewmodel {
  readonly group = new THREE.Group()
  readonly lamp: THREE.SpotLight
  private tools = new Map<ToolId, THREE.Object3D>()
  private bob = 0
  private swayX = 0
  private swayY = 0
  private closeup = false
  get closeupActive(): boolean {
    return this.closeup
  }
  private tool: ToolId = 'compass'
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

    this.mount('compass', compass, 0.34, 0.48, 0.28, -0.12)
    this.mount('brush', brush, 1.22, 0.12, 0.28, -0.42)
    this.mount('rubbing', rubbing, 0.86, 0.18, 0.36, -0.16)
    this.mount('lantern', lantern, 0.36, 0.04, 0.42, -0.08)

    const handLight = new THREE.PointLight(0xffe6cc, 0.22, 1.8, 1.6)
    handLight.position.set(0.12, 0.16, 0.22)
    const handFill = new THREE.PointLight(0xc8d4dc, 0.10, 1.6, 1.7)
    handFill.position.set(-0.16, -0.02, 0.18)
    const handRim = new THREE.PointLight(0xd8c4a0, 0.10, 1.5, 1.8)
    handRim.position.set(0.02, -0.08, 0.14)
    this.group.add(handLight, handFill, handRim)

    for (const id of ['compass', 'brush', 'rubbing', 'lantern'] as ToolId[]) {
      const glove = this.poseGlove(city, id) ?? this.makeGlove()
      this.lightGlove(glove)
      const grip = GRIP[id]
      glove.scale.setScalar(grip.scale)
      glove.position.set(...grip.pos)
      glove.rotation.set(...grip.rot)
      this.tools.get(id)?.add(glove)
    }

    this.group.position.set(0.38, -0.3, -0.56)
    this.group.rotation.set(0.04, 0.1, 0.02)
    camera.add(this.group)
    this.show('compass')
  }

  setCloseup(on: boolean): void {
    this.closeup = on
    this.group.scale.setScalar(on ? 1.12 : 1)
    const scales: Record<ToolId, number> = on
      ? { compass: 0.42, brush: 1.42, rubbing: 1.12, lantern: 0.37 }
      : { compass: 0.34, brush: 1.22, rubbing: 0.86, lantern: 0.36 }
    for (const [id, node] of this.tools) node.scale.setScalar(scales[id])
    const compass = this.tools.get('compass')
    const lantern = this.tools.get('lantern')
    // Keep the near rim and glove in frame: a steep face-on tilt hides the grip behind the disc.
    if (compass) {
      compass.rotation.set(on ? 0.40 : 0.48, on ? 0.16 : 0.28, on ? -0.12 : -0.12)
      compass.position.set(0, 0, 0)
    }
    // Fit the paper body and the gripped stem together: a larger scale crops the glove at the bottom.
    if (lantern) {
      lantern.rotation.set(on ? 0.16 : 0.04, on ? 0.55 : 0.42, on ? -0.10 : -0.08)
      lantern.position.set(0, on ? 0.05 : 0, 0)
    }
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
    this.tool = tool
    for (const [id, node] of this.tools) node.visible = id === tool
  }

  update(dt: number, opts: { moving: boolean; tool: ToolId; lampOn: boolean; visible: boolean; time: number; brushing?: boolean }): void {
    this.group.visible = opts.visible
    this.show(opts.tool)
    const targetBob = opts.moving ? 1 : 0.28
    this.bob = THREE.MathUtils.lerp(this.bob, targetBob, 1 - Math.exp(-dt * 4))
    const idle = 0.55 + this.bob * 0.45
    this.swayX = THREE.MathUtils.lerp(this.swayX, Math.sin(opts.time * 1.15) * 0.014 * idle, 0.1)
    this.swayY = THREE.MathUtils.lerp(this.swayY, Math.cos(opts.time * 1.35) * 0.011 * idle, 0.1)
    const brushSwing = opts.brushing ? Math.sin(opts.time * 14) * 0.08 : 0
    const compass = opts.tool === 'compass'
    if (this.closeup) {
      const frame = {
        compass: { pos: [0.04, 0.08, -0.36] as const, rot: [0.02, 0.08, -0.04] as const },
        brush: { pos: [0.04, -0.04, -0.34] as const, rot: [0.06, 0.12, -0.22] as const },
        rubbing: { pos: [0.02, -0.04, -0.32] as const, rot: [0.10, 0.28, -0.18] as const },
        lantern: { pos: [0.05, -0.07, -0.40] as const, rot: [0.03, 0.03, 0.0] as const },
      }[this.tool]
      this.group.position.set(frame.pos[0] + this.swayX, frame.pos[1] + this.swayY, frame.pos[2])
      this.group.rotation.set(frame.rot[0], frame.rot[1], frame.rot[2] + brushSwing)
    } else {
      this.group.position.set(
        (compass ? 0.38 : 0.34) + this.swayX,
        (compass ? -0.26 : -0.08) + this.swayY + Math.sin(opts.time * 1.8) * 0.008 * idle,
        compass ? -0.58 : -0.48,
      )
      this.group.rotation.z = 0.03 + brushSwing
      this.group.rotation.x = 0.05 + (opts.brushing ? Math.sin(opts.time * 14) * 0.12 : 0)
      this.group.rotation.y = 0.1
    }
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

  private roughnessMap(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const img = ctx.createImageData(64, 64)
      for (let i = 0; i < img.data.length; i += 4) {
        const n = 150 + Math.floor(Math.random() * 70)
        img.data[i] = n
        img.data[i + 1] = n
        img.data[i + 2] = n
        img.data[i + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
    }
    const tex = new THREE.CanvasTexture(canvas)
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(3, 3)
    return tex
  }

  private poseGlove(city: CityLibrary | null | undefined, id: ToolId): THREE.Group | null {
    const root = city?.clone('diver_glove')
    if (!root) return null
    const keep = `glove_${id}`
    const drop: THREE.Object3D[] = []
    root.traverse((node) => {
      if (node === root) return
      const named = node.name.startsWith('glove_') || node.name.startsWith('cuff_') || node.name.startsWith('cufflip_')
      if (named && !node.name.endsWith(id) && !node.name.includes(`_${id}`)) drop.push(node)
    })
    for (const node of drop) node.parent?.remove(node)
    const hasPose = root.getObjectByName(keep) != null || root.children.some((child) => child.name.includes(id))
    if (!hasPose && root.children.length === 0) return null
    root.name = 'diver_glove'
    return root
  }

  private lightGlove(glove: THREE.Object3D): void {
    const rough = this.roughnessMap()
    glove.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((mat) => {
        const brass = /brass|cuff/i.test(`${mesh.name} ${(mat as THREE.MeshStandardMaterial).name ?? ''}`)
        const std = new THREE.MeshStandardMaterial({
          color: brass ? 0x8a6a2e : 0x243038,
          metalness: brass ? 0.72 : 0.08,
          roughness: brass ? 0.42 : 0.7,
          roughnessMap: brass ? null : rough,
          fog: false,
          side: THREE.FrontSide,
          envMapIntensity: 0.16,
        })
        return std
      })
      mesh.material = Array.isArray(mesh.material) ? next : next[0]
      mesh.frustumCulled = false
      mesh.renderOrder = 21
    })
    const tool = glove.parent
    tool?.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial
        if (!std?.isMeshStandardMaterial) continue
        if (/bristle|hair|tuft/i.test(`${std.name} ${mesh.name}`)) {
          std.color = new THREE.Color(0xb7ae96)
          std.roughness = 1
          std.metalness = 0
          std.emissive = new THREE.Color(0x000000)
          std.emissiveIntensity = 0
          std.fog = false
        }
      }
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
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.09, 12), new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.92 }))
    tip.position.y = 0.17
    g.add(handle, ferrule, tip)
    return g
  }

  private makeGlove(): THREE.Group {
    const g = new THREE.Group()
    g.name = 'diver_glove'
    const neo = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.78, metalness: 0.04 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: 0.85, roughness: 0.32 })
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), neo)
    palm.scale.set(1.05, 0.7, 1.15)
    g.add(palm)
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.042, 4, 8), neo)
      finger.position.set(-0.027 + i * 0.018, 0.04, 0.01)
      finger.rotation.x = 0.9
      g.add(finger)
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.032, 4, 8), neo)
    thumb.position.set(-0.04, 0.01, 0.0)
    thumb.rotation.z = 0.8
    g.add(thumb)
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 12), brass)
    cuff.position.y = -0.055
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
