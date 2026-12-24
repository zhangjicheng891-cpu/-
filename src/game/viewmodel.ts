import * as THREE from 'three'
import type { HeroLibrary } from './assets.ts'
import { BEAM_FRAG, BEAM_VERT } from './shaders.ts'

export class Viewmodel {
  readonly group = new THREE.Group()
  readonly beam: THREE.Mesh
  readonly lamp: THREE.SpotLight
  private ledMat: THREE.MeshStandardMaterial
  private beamMat: THREE.ShaderMaterial
  private bob = 0
  private swayX = 0
  private swayY = 0
  readonly usedGlb: boolean

  constructor(camera: THREE.Camera, assets?: HeroLibrary | null) {
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.03, 5.1, 48, 18, true), this.beamMat)
    this.beam.rotation.x = -Math.PI / 2
    this.beam.position.set(0, 0, -2.35)

    this.lamp = new THREE.SpotLight(0xffe6c0, 0, 36, 0.48, 0.35, 1.05)
    this.lamp.position.set(0.02, 0.02, -0.1)
    const target = new THREE.Object3D()
    target.position.set(0, 0, -1)
    this.group.add(this.lamp, target)
    this.lamp.target = target

    const scanner = assets?.clone('scanner_tool') ?? null
    this.usedGlb = Boolean(scanner)
    if (scanner) {
      scanner.updateMatrixWorld(true)
      const groups = new Map<string, THREE.Mesh[]>()
      scanner.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh || mesh.name === 'StatusLed' || mesh.name === 'LensGlass') return
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        const std = mat as THREE.MeshStandardMaterial
        const key = `${mat?.name ?? ''}:${std?.map?.uuid ?? ''}:${std?.color?.getHexString?.() ?? ''}`
        const list = groups.get(key) ?? []
        list.push(mesh)
        groups.set(key, list)
      })
      for (const meshes of groups.values()) {
        if (meshes.length < 2) continue
        const positions: number[] = []
        const normals: number[] = []
        const uvs: number[] = []
        for (const mesh of meshes) {
          const geo = mesh.geometry
          const p = geo.getAttribute('position')
          const n = geo.getAttribute('normal')
          const uv = geo.getAttribute('uv')
          const idx = geo.getIndex()
          const push = (vi: number) => {
            const v = new THREE.Vector3(p.getX(vi), p.getY(vi), p.getZ(vi)).applyMatrix4(mesh.matrixWorld)
            positions.push(v.x, v.y, v.z)
            if (n) normals.push(n.getX(vi), n.getY(vi), n.getZ(vi))
            else normals.push(0, 1, 0)
            if (uv) uvs.push(uv.getX(vi), uv.getY(vi))
            else uvs.push(0, 0)
          }
          if (idx) for (let i = 0; i < idx.count; i++) push(idx.getX(i))
          else for (let i = 0; i < p.count; i++) push(i)
          mesh.parent?.remove(mesh)
        }
        const merged = new THREE.BufferGeometry()
        merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
        merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
        scanner.add(new THREE.Mesh(merged, Array.isArray(meshes[0].material) ? meshes[0].material[0] : meshes[0].material))
      }
      scanner.scale.setScalar(1.05)
      scanner.rotation.set(0.08, 0.18, 0.04)
      scanner.position.set(0.02, -0.02, 0.04)
      this.group.add(scanner)
      const ledNode = scanner.getObjectByName('StatusLed')
      const mesh = (ledNode as THREE.Mesh | undefined) ?? null
      this.ledMat =
        mesh && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial
          ? (mesh.material as THREE.MeshStandardMaterial)
          : new THREE.MeshStandardMaterial({ color: 0x6dffb0, emissive: 0x3dff90, emissiveIntensity: 1.8 })
      const lens = scanner.getObjectByName('LensGlass') as THREE.Mesh | undefined
      if (lens && (lens.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const lensMat = lens.material as THREE.MeshStandardMaterial
        lensMat.emissiveIntensity = 4.8
        lensMat.envMapIntensity = 1.4
      }
    } else {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a3842, metalness: 0.7, roughness: 0.32 })
      const accent = new THREE.MeshStandardMaterial({
        color: 0x3ee0ea,
        emissive: 0x1aa8c4,
        emissiveIntensity: 0.8,
        metalness: 0.4,
        roughness: 0.3,
      })
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.26), bodyMat)
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.05), bodyMat)
      grip.position.set(0, -0.06, 0.07)
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.028, 12), accent)
      dish.rotation.x = Math.PI / 2
      dish.position.set(0, 0.008, -0.14)
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x6dffb0, emissive: 0x3dff90, emissiveIntensity: 1.8 }),
      )
      led.position.set(0.04, 0.04, -0.05)
      this.ledMat = led.material as THREE.MeshStandardMaterial
      this.group.add(body, grip, dish, led)
    }

    this.group.add(this.beam)
    this.group.position.set(0.26, -0.22, -0.5)
    this.group.rotation.set(0.04, 0.1, 0.02)
    this.group.scale.setScalar(this.usedGlb ? 1.18 : 0.85)
    camera.add(this.group)
  }

  update(dt: number, opts: { moving: boolean; scanning: boolean; lampOn: boolean; visible: boolean; time: number }): void {
    this.group.visible = opts.visible
    const targetBob = opts.moving ? 1 : 0.25
    this.bob = THREE.MathUtils.lerp(this.bob, targetBob, 1 - Math.exp(-dt * 4))
    this.swayX = THREE.MathUtils.lerp(this.swayX, Math.sin(opts.time * 1.6) * 0.012 * this.bob, 0.12)
    this.swayY = THREE.MathUtils.lerp(this.swayY, Math.cos(opts.time * 1.9) * 0.01 * this.bob, 0.12)
    this.group.position.set(0.26 + this.swayX, -0.22 + this.swayY + Math.sin(opts.time * 2.2) * 0.006 * this.bob, -0.5)
    this.beamMat.uniforms.uTime.value = opts.time
    const opacity = this.beamMat.uniforms.uOpacity
    opacity.value = THREE.MathUtils.lerp(opacity.value, opts.scanning ? 0.72 : 0, 1 - Math.exp(-dt * 8))
    this.beam.visible = opacity.value > 0.01
    this.lamp.intensity = opts.lampOn ? 4.2 : 0
    this.ledMat.emissiveIntensity = opts.scanning ? 3.4 : 1.6
    this.ledMat.color.set(opts.scanning ? 0x66f0ff : 0x6dffb0)
    this.ledMat.emissive.set(opts.scanning ? 0x33d4ee : 0x3dff90)
  }
}
