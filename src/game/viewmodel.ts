import * as THREE from 'three'

export class Viewmodel {
  readonly group = new THREE.Group()
  readonly beam: THREE.Mesh
  readonly lamp: THREE.SpotLight
  private led: THREE.Mesh
  private bob = 0
  private swayX = 0
  private swayY = 0

  constructor(camera: THREE.Camera) {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a3842, metalness: 0.7, roughness: 0.32 })
    const accent = new THREE.MeshStandardMaterial({ color: 0x3ee0ea, emissive: 0x1aa8c4, emissiveIntensity: 0.8, metalness: 0.4, roughness: 0.3 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.26), bodyMat)
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.05), bodyMat)
    grip.position.set(0, -0.06, 0.07)
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.028, 12), accent)
    dish.rotation.x = Math.PI / 2
    dish.position.set(0, 0.008, -0.14)
    this.led = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x6dffb0, emissive: 0x3dff90, emissiveIntensity: 1.8 }),
    )
    this.led.position.set(0.04, 0.04, -0.05)

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x66f0ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    this.beam = new THREE.Mesh(new THREE.ConeGeometry(0.18, 4.4, 14, 1, true), beamMat)
    this.beam.rotation.x = -Math.PI / 2
    this.beam.position.set(0, 0, -2.3)

    this.lamp = new THREE.SpotLight(0xffe6c0, 0, 36, 0.48, 0.35, 1.05)
    this.lamp.position.set(0.02, 0.02, -0.1)
    const target = new THREE.Object3D()
    target.position.set(0, 0, -1)
    this.group.add(this.lamp, target)
    this.lamp.target = target

    this.group.add(body, grip, dish, this.led, this.beam)
    this.group.position.set(0.26, -0.22, -0.62)
    this.group.rotation.set(0.05, 0.12, 0.02)
    this.group.scale.setScalar(0.85)
    camera.add(this.group)
  }

  update(dt: number, opts: { moving: boolean; scanning: boolean; lampOn: boolean; visible: boolean; time: number }): void {
    this.group.visible = opts.visible
    const targetBob = opts.moving ? 1 : 0.25
    this.bob = THREE.MathUtils.lerp(this.bob, targetBob, 1 - Math.exp(-dt * 4))
    this.swayX = THREE.MathUtils.lerp(this.swayX, Math.sin(opts.time * 1.6) * 0.012 * this.bob, 0.12)
    this.swayY = THREE.MathUtils.lerp(this.swayY, Math.cos(opts.time * 1.9) * 0.01 * this.bob, 0.12)
    this.group.position.set(0.26 + this.swayX, -0.22 + this.swayY + Math.sin(opts.time * 2.2) * 0.006 * this.bob, -0.62)
    const beamMat = this.beam.material as THREE.MeshBasicMaterial
    beamMat.opacity = THREE.MathUtils.lerp(beamMat.opacity, opts.scanning ? 0.1 : 0, 1 - Math.exp(-dt * 8))
    this.beam.visible = beamMat.opacity > 0.01
    this.lamp.intensity = opts.lampOn ? 4.2 : 0
    const ledMat = this.led.material as THREE.MeshStandardMaterial
    ledMat.emissiveIntensity = opts.scanning ? 2.6 : 1.4
    ledMat.color.set(opts.scanning ? 0x66f0ff : 0x6dffb0)
  }
}
