import * as THREE from 'three'
import { clamp } from './math.ts'
import { PLAY_RADIUS } from './worldgen.ts'
import type { World } from './world.ts'

export class Player {
  yaw = 0
  pitch = 0
  readonly pos = new THREE.Vector3(4, -3.2, 8)
  readonly vel = new THREE.Vector3()
  insidePod = false
  private saved = new THREE.Vector3()
  dragging = false
  lastX = 0
  lastY = 0

  reset(): void {
    this.yaw = 0.55
    this.pitch = -0.12
    this.pos.set(6, -3.4, 10)
    this.vel.set(0, 0, 0)
    this.insidePod = false
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx * 0.0022
    this.pitch = clamp(this.pitch - dy * 0.0022, -1.35, 1.35)
  }

  enterPod(): void {
    this.saved.copy(this.pos)
    this.insidePod = true
    this.pos.set(0, 399.35, 1.8)
    this.vel.set(0, 0, 0)
    this.yaw = 0
    this.pitch = -0.04
  }

  exitPod(): void {
    this.insidePod = false
    this.pos.copy(this.saved)
    this.pos.y = Math.min(this.pos.y, -1.4)
    this.vel.set(0, 0, 0)
  }

  update(
    dt: number,
    keys: Set<string>,
    world: World,
    boost: boolean,
  ): { swimming: boolean; nearBound: boolean; splashed: boolean } {
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight')
    if (this.insidePod) {
      const speed = 4.2
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
      const wish = new THREE.Vector3()
      if (keys.has('KeyW')) wish.add(forward)
      if (keys.has('KeyS')) wish.sub(forward)
      if (keys.has('KeyD')) wish.add(right)
      if (keys.has('KeyA')) wish.sub(right)
      if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed)
      this.pos.x = clamp(this.pos.x + wish.x * dt, -3.2, 3.2)
      this.pos.z = clamp(this.pos.z + wish.z * dt, -3.2, 3.2)
      this.pos.y = 399.2
      return { swimming: false, nearBound: false, splashed: false }
    }

    const swimSpeed = (fast ? 11.5 : 6.4) * (boost ? 1.35 : 1)
    const forward = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    )
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    const wish = new THREE.Vector3()
    if (keys.has('KeyW')) wish.add(forward)
    if (keys.has('KeyS')) wish.sub(forward)
    if (keys.has('KeyD')) wish.add(right)
    if (keys.has('KeyA')) wish.sub(right)
    if (keys.has('Space')) wish.y += 1
    if (keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight')) wish.y -= 1
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(swimSpeed)

    this.vel.lerp(wish, 1 - Math.exp(-dt * 6))
    this.vel.multiplyScalar(Math.exp(-dt * 0.35))

    const prevY = this.pos.y
    this.pos.addScaledVector(this.vel, dt)

    const floor = world.sampleHeight(this.pos.x, this.pos.z) + 1.15
    if (this.pos.y < floor) {
      this.pos.y = floor
      if (this.vel.y < 0) this.vel.y = 0
    }
    if (this.pos.y > 1.6) {
      this.pos.y = 1.6
      if (this.vel.y > 0) this.vel.y *= 0.2
    }

    const r = Math.hypot(this.pos.x, this.pos.z)
    let nearBound = false
    if (r > PLAY_RADIUS - 10) nearBound = true
    if (r > PLAY_RADIUS) {
      const s = PLAY_RADIUS / r
      this.pos.x *= s
      this.pos.z *= s
      this.vel.x *= 0.2
      this.vel.z *= 0.2
    }

    const splashed = (prevY < 0 && this.pos.y >= 0) || (prevY >= 0 && this.pos.y < 0)
    return { swimming: wish.lengthSq() > 0.01, nearBound, splashed }
  }

  applyCamera(camera: THREE.PerspectiveCamera): void {
    camera.up.set(0, 1, 0)
    camera.position.copy(this.pos)
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
  }

  get underwater(): boolean {
    return !this.insidePod && this.pos.y < 0.05
  }

  nearPod(): boolean {
    return !this.insidePod && this.pos.distanceTo(new THREE.Vector3(0, 0.4, 0)) < 7.5
  }
}
