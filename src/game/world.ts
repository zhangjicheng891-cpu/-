import * as THREE from 'three'
import { fbm, randRange } from './math.ts'
import {
  GRID,
  HeightField,
  WORLD_SIZE,
  biomeAt,
  seabedColor,
  terrainHeight,
} from './worldgen.ts'
import {
  KELP_FRAG,
  KELP_VERT,
  SEABED_FRAG,
  SEABED_VERT,
  SHAFT_FRAG,
  SHAFT_VERT,
  SKY_FRAG,
  SKY_VERT,
  WATER_FRAG,
  WATER_VERT,
} from './shaders.ts'

export interface WorldUniforms {
  time: { value: number }
  night: { value: number }
  fogColor: { value: THREE.Color }
  fogDensity: { value: number }
  sunDir: { value: THREE.Vector3 }
}

export class World {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer
  readonly height: HeightField
  readonly sun = new THREE.DirectionalLight(0xfff1d0, 1.15)
  readonly hemi = new THREE.HemisphereLight(0x9fe7ff, 0x143028, 0.7)
  readonly ambient = new THREE.AmbientLight(0x7eb8c8, 0.38)
  readonly fill = new THREE.PointLight(0xb8f0ff, 1.4, 36)
  readonly headlamp = new THREE.SpotLight(0xe8fbff, 0, 42, 0.55, 0.4, 1.1)
  readonly uniforms: WorldUniforms
  readonly kelpMat: THREE.ShaderMaterial
  readonly pod = new THREE.Group()
  readonly interior = new THREE.Group()
  readonly wrecks: THREE.Group[] = []
  timeOfDay = 0.28
  private bubbles: THREE.Points
  private bubbleVel: Float32Array
  private shafts: THREE.Mesh[] = []
  private vents: THREE.Points[] = []
  private fishDummy = new THREE.Object3D()
  glowFish!: THREE.InstancedMesh
  saltFish!: THREE.InstancedMesh
  glowFishState: { x: number; y: number; z: number; a: number; s: number }[] = []
  saltFishState: { x: number; y: number; z: number; a: number; s: number }[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.height = new HeightField()
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.08, 700)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05

    this.uniforms = {
      time: { value: 0 },
      night: { value: 0 },
      fogColor: { value: new THREE.Color('#1a8a9a') },
      fogDensity: { value: 0.018 },
      sunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2) },
    }

    this.scene.fog = new THREE.FogExp2(0x1a8a9a, 0.018)
    this.scene.background = new THREE.Color('#1a8a9a')
    this.scene.add(this.hemi)
    this.scene.add(this.ambient)
    this.camera.add(this.fill)
    this.fill.position.set(0, 0.4, 0)
    this.sun.position.set(40, 80, 20)
    this.scene.add(this.sun)
    this.headlamp.castShadow = false
    this.camera.add(this.headlamp)
    this.headlamp.position.set(0, 0, 0)
    this.headlamp.target.position.set(0, 0, -1)
    this.camera.add(this.headlamp.target)
    this.scene.add(this.camera)

    this.buildSky()
    this.buildSeabed()
    this.buildWater()
    this.buildPod()
    this.buildInterior()
    this.buildFlora()
    this.kelpMat = this.scene.userData.kelpMat as THREE.ShaderMaterial
    this.buildShafts()
    const bubblePack = this.buildBubbles()
    this.bubbles = bubblePack.points
    this.bubbleVel = bubblePack.vel
    this.buildVents()
    this.buildWrecks()
    this.buildFishSchools()
    this.resize()
  }

  resize(): void {
    const w = window.innerWidth
    const h = window.innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    this.renderer.setSize(w, h)
  }

  sampleHeight(x: number, z: number): number {
    return this.height.sample(x, z)
  }

  updateAtmosphere(dt: number, camY: number, x: number, z: number, inside: boolean): void {
    this.timeOfDay = (this.timeOfDay + dt / 480) % 1
    const sunAngle = this.timeOfDay * Math.PI * 2
    const sunY = Math.sin(sunAngle)
    const night = THREE.MathUtils.clamp(0.15 - sunY, 0, 1)
    this.uniforms.night.value = night
    this.uniforms.sunDir.value.set(Math.cos(sunAngle), Math.max(0.12, sunY), 0.28).normalize()
    this.sun.position.copy(this.uniforms.sunDir.value).multiplyScalar(120)
    this.sun.intensity = THREE.MathUtils.lerp(0.35, 1.2, 1 - night)
    this.hemi.intensity = THREE.MathUtils.lerp(0.5, 0.88, 1 - night)
    this.ambient.intensity = inside ? 0.7 : camY < 0 ? 0.55 : 0.28
    this.fill.intensity = inside ? 0.4 : camY < 0 ? 2.4 : 0.3

    const biome = biomeAt(x, z, this.sampleHeight(x, z))
    const depth = Math.max(0, -camY)
    let fog = new THREE.Color('#87c6e8')
    let density = 0.0035
    if (inside) {
      fog = new THREE.Color('#1a242c')
      density = 0.01
    } else if (camY < 0.2) {
      if (biome === 'shallows') {
        fog = new THREE.Color('#1a8a9a')
        density = 0.014 + depth * 0.0002
      } else if (biome === 'kelp') {
        fog = new THREE.Color('#0d4a3a')
        density = 0.02 + depth * 0.00022
      } else {
        fog = new THREE.Color('#123044')
        density = 0.012 + depth * 0.0001
      }
      fog.lerp(new THREE.Color('#02060c'), night * 0.45)
    }
    this.uniforms.fogColor.value.copy(fog)
    this.uniforms.fogDensity.value = density
    const sceneFog = this.scene.fog as THREE.FogExp2
    sceneFog.color.copy(fog)
    sceneFog.density = density
    this.scene.background = fog
  }

  updateDecor(dt: number, time: number): void {
    this.uniforms.time.value = time
    this.pod.position.y = 0.55 + Math.sin(time * 0.8) * 0.12
    this.pod.rotation.y = Math.sin(time * 0.15) * 0.04

    const pos = this.bubbles.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + this.bubbleVel[i] * dt
      if (y > 0.4) y = this.sampleHeight(pos.getX(i), pos.getZ(i)) + 0.4
      pos.setY(i, y)
    }
    pos.needsUpdate = true

    for (const shaft of this.shafts) {
      shaft.rotation.z = Math.sin(time * 0.2 + shaft.position.x) * 0.05
    }

    this.animateSchool(this.glowFish, this.glowFishState, time, 0.55)
    this.animateSchool(this.saltFish, this.saltFishState, time, 0.42)
  }

  updateTitleCamera(time: number): void {
    const t = time * 0.07
    const r = 26 + Math.sin(t * 0.6) * 5
    this.camera.up.set(0, 1, 0)
    this.camera.position.set(Math.cos(t) * r, -4.6 + Math.sin(t * 1.3) * 0.5, Math.sin(t) * r)
    this.camera.lookAt(Math.cos(t + 0.7) * 4, -1.4, Math.sin(t + 0.7) * 4)
  }

  render(): void {
    this.renderer.render(this.scene, this.camera)
  }

  private buildSky(): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: this.uniforms.sunDir,
        uNight: this.uniforms.night,
        uHorizon: { value: new THREE.Color('#f0c9a0') },
        uZenith: { value: new THREE.Color('#4aa0d8') },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    })
    const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 16), mat)
    this.scene.add(sky)
  }

  private buildSeabed(): void {
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID, GRID)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const h = this.height.sample(x, z)
      pos.setY(i, h)
      const c = seabedColor(x, z, h)
      colors[i * 3] = c[0]
      colors[i * 3 + 1] = c[1]
      colors[i * 3 + 2] = c[2]
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uSunDir: this.uniforms.sunDir,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uCaustic: { value: 1 },
        uNight: this.uniforms.night,
      },
      vertexShader: SEABED_VERT,
      fragmentShader: SEABED_FRAG,
      vertexColors: true,
    })
    this.scene.add(new THREE.Mesh(geo, mat))
  }

  private buildWater(): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uSunDir: this.uniforms.sunDir,
        uDeepColor: { value: new THREE.Color('#0b4d66') },
        uShallowColor: { value: new THREE.Color('#2ec4c8') },
        uNight: this.uniforms.night,
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const water = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE + 40, WORLD_SIZE + 40, 120, 120), mat)
    water.rotation.x = -Math.PI / 2
    water.position.y = 0
    this.scene.add(water)
  }

  private buildPod(): void {
    const hull = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.5, 2.4, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4f8fa, metalness: 0.22, roughness: 0.34, emissive: 0x3a5a66, emissiveIntensity: 0.35 }),
    )
    hull.rotation.z = Math.PI / 2
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.14, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xff7a3a, emissive: 0xff5a22, emissiveIntensity: 0.7 }),
    )
    stripe.rotation.y = Math.PI / 2
    const hatch = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 16),
      new THREE.MeshStandardMaterial({ color: 0x16303a, emissive: 0x1ec8d4, emissiveIntensity: 0.85 }),
    )
    hatch.position.set(2.55, 0.1, 0)
    hatch.rotation.y = Math.PI / 2
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x9fefff, emissive: 0x3ad0e0, emissiveIntensity: 0.9 })
    const winL = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), windowMat)
    const winR = winL.clone()
    winL.position.set(0.4, 0.35, 1.48)
    winR.position.set(0.4, 0.35, -1.48)
    winR.rotation.y = Math.PI
    const light = new THREE.PointLight(0x7fe7ff, 3.4, 22)
    light.position.set(0, 1.2, 0)
    this.pod.add(hull, stripe, hatch, winL, winR, light)
    this.pod.position.set(0, 0.55, 0)
    this.scene.add(this.pod)
  }

  private buildInterior(): void {
    this.interior.position.set(0, 400, 0)
    const room = new THREE.Mesh(
      new THREE.BoxGeometry(8, 3.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x6d8490, side: THREE.BackSide, roughness: 0.62, emissive: 0x1a3038, emissiveIntensity: 0.25 }),
    )
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(3.6, 24),
      new THREE.MeshStandardMaterial({ color: 0x3d515c, roughness: 0.7 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -1.5
    const fab = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.2, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x3d5562, emissive: 0x145566, emissiveIntensity: 0.7 }),
    )
    fab.position.set(0, -0.8, -2.6)
    const lamp = new THREE.PointLight(0xd7f6ff, 5.5, 16)
    lamp.position.set(0, 1.1, 0)
    this.interior.add(room, floor, fab, lamp)
    this.scene.add(this.interior)
  }

  private buildFlora(): void {
    const coralGeo = new THREE.IcosahedronGeometry(1, 1)
    const coralMat = new THREE.MeshStandardMaterial({ color: 0xff7f6a, roughness: 0.7, flatShading: true })
    const tableGeo = new THREE.CylinderGeometry(1.4, 1.6, 0.28, 8)
    const tableMat = new THREE.MeshStandardMaterial({ color: 0xf0b35a, roughness: 0.65, flatShading: true })
    const brainCount = 220
    const tableCount = 140
    const brains = new THREE.InstancedMesh(coralGeo, coralMat, brainCount)
    const tables = new THREE.InstancedMesh(tableGeo, tableMat, tableCount)
    const dummy = new THREE.Object3D()
    let bi = 0
    let ti = 0
    for (let i = 0; i < 900 && (bi < brainCount || ti < tableCount); i++) {
      const x = randRange(-70, 70)
      const z = randRange(-70, 70)
      if (Math.hypot(x, z) > 74 || Math.hypot(x, z) < 8) continue
      const y = terrainHeight(x, z)
      if (biomeAt(x, z, y) !== 'shallows') continue
      dummy.position.set(x, y + 0.4, z)
      dummy.rotation.set(randRange(0, 0.4), randRange(0, Math.PI * 2), randRange(0, 0.4))
      if (bi < brainCount && Math.random() > 0.4) {
        dummy.scale.setScalar(randRange(0.5, 1.4))
        dummy.updateMatrix()
        brains.setMatrixAt(bi++, dummy.matrix)
      } else if (ti < tableCount) {
        dummy.scale.set(randRange(0.7, 1.5), 1, randRange(0.7, 1.5))
        dummy.updateMatrix()
        tables.setMatrixAt(ti++, dummy.matrix)
      }
    }
    brains.count = bi
    tables.count = ti
    this.scene.add(brains, tables)

    const archMat = new THREE.MeshStandardMaterial({ color: 0xd9846a, roughness: 0.72, flatShading: true })
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3
      const r = 36 + (i % 3) * 8
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const y = terrainHeight(x, z)
      const arch = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.55, 6, 12, Math.PI), archMat)
      arch.position.set(x, y + 0.2, z)
      arch.rotation.y = a
      this.scene.add(arch)
    }

    const kelpGeo = new THREE.CylinderGeometry(0.16, 0.34, 1, 6, 6, true)
    kelpGeo.translate(0, 0.5, 0)
    const phases = new Float32Array(280)
    const kelpMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uNight: this.uniforms.night,
        uColor: { value: new THREE.Color('#2f9a58') },
        uGlow: { value: new THREE.Color('#e7ff86') },
      },
      vertexShader: KELP_VERT,
      fragmentShader: KELP_FRAG,
      side: THREE.DoubleSide,
    })
    const kelp = new THREE.InstancedMesh(kelpGeo, kelpMat, 280)
    let ki = 0
    for (let i = 0; i < 700 && ki < 280; i++) {
      const x = randRange(-150, 150)
      const z = randRange(-150, 150)
      const r = Math.hypot(x, z)
      if (r < 80 || r > 150) continue
      const y = terrainHeight(x, z)
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, randRange(0, Math.PI * 2), 0)
      dummy.scale.set(1, randRange(8, 15), 1)
      dummy.updateMatrix()
      kelp.setMatrixAt(ki, dummy.matrix)
      phases[ki] = Math.random() * Math.PI * 2
      ki++
    }
    kelp.count = ki
    kelpGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1))
    this.scene.add(kelp)
    this.scene.userData.kelpMat = kelpMat

    const seedGeo = new THREE.SphereGeometry(0.28, 8, 8)
    const seedMat = new THREE.MeshStandardMaterial({ color: 0xe7ff86, emissive: 0xb6e04a, emissiveIntensity: 1.3 })
    const seeds = new THREE.InstancedMesh(seedGeo, seedMat, ki)
    const seedDummy = new THREE.Object3D()
    const kelpMatrix = new THREE.Matrix4()
    const kelpPos = new THREE.Vector3()
    const kelpQuat = new THREE.Quaternion()
    const kelpScale = new THREE.Vector3()
    for (let i = 0; i < ki; i++) {
      kelp.getMatrixAt(i, kelpMatrix)
      kelpMatrix.decompose(kelpPos, kelpQuat, kelpScale)
      seedDummy.position.set(kelpPos.x, kelpPos.y + kelpScale.y * 0.92, kelpPos.z)
      seedDummy.scale.setScalar(1)
      seedDummy.updateMatrix()
      seeds.setMatrixAt(i, seedDummy.matrix)
    }
    this.scene.add(seeds)

    const grassGeo = new THREE.ConeGeometry(0.08, 1.1, 4)
    grassGeo.translate(0, 0.55, 0)
    const grass = new THREE.InstancedMesh(
      grassGeo,
      new THREE.MeshStandardMaterial({ color: 0x3cb37a, roughness: 0.8 }),
      260,
    )
    let gi = 0
    for (let i = 0; i < 500 && gi < 260; i++) {
      const x = randRange(-68, 68)
      const z = randRange(-68, 68)
      if (Math.hypot(x, z) > 72) continue
      dummy.position.set(x, terrainHeight(x, z), z)
      dummy.rotation.set(randRange(-0.2, 0.2), randRange(0, 6), randRange(-0.2, 0.2))
      dummy.scale.setScalar(randRange(0.7, 1.4))
      dummy.updateMatrix()
      grass.setMatrixAt(gi++, dummy.matrix)
    }
    grass.count = gi
    this.scene.add(grass)

    const glowGeo = new THREE.SphereGeometry(0.18, 6, 6)
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x66f0ff, emissive: 0x33ccee, emissiveIntensity: 1.4 })
    const glow = new THREE.InstancedMesh(glowGeo, glowMat, 90)
    let li = 0
    for (let i = 0; i < 200 && li < 90; i++) {
      const x = randRange(-200, 200)
      const z = randRange(-200, 200)
      if (Math.hypot(x, z) < 150) continue
      dummy.position.set(x, terrainHeight(x, z) + 0.3, z)
      dummy.scale.setScalar(randRange(0.7, 1.6))
      dummy.updateMatrix()
      glow.setMatrixAt(li++, dummy.matrix)
    }
    glow.count = li
    this.scene.add(glow)
  }

  private buildShafts(): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uniforms.time, uNight: this.uniforms.night },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    for (let i = 0; i < 7; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6, 22), mat)
      const a = (i / 7) * Math.PI * 2
      mesh.position.set(Math.cos(a) * 22, -8, Math.sin(a) * 22)
      mesh.rotation.y = a
      this.shafts.push(mesh)
      this.scene.add(mesh)
    }
  }

  private buildBubbles(): { points: THREE.Points; vel: Float32Array } {
    const count = 140
    const pos = new Float32Array(count * 3)
    const vel = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const x = randRange(-60, 60)
      const z = randRange(-60, 60)
      pos[i * 3] = x
      pos[i * 3 + 1] = randRange(terrainHeight(x, z) + 0.5, -0.5)
      pos[i * 3 + 2] = z
      vel[i] = randRange(0.6, 1.6)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.PointsMaterial({ map: makeCircleSprite(), color: 0xd8fbff, size: 0.28, transparent: true, opacity: 0.8, depthWrite: false, alphaTest: 0.05 })
    const points = new THREE.Points(geo, mat)
    this.scene.add(points)
    return { points, vel }
  }

  private buildVents(): void {
    const spots = [
      [168, 22],
      [154, -30],
      [-170, 40],
      [40, 176],
    ]
    for (const [x, z] of spots) {
      const y = terrainHeight(x, z)
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 3.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x3a2a22, emissive: 0xff6a22, emissiveIntensity: 0.85, roughness: 0.8 }),
      )
      cone.position.set(x, y + 1.5, z)
      const light = new THREE.PointLight(0xff7a33, 6.5, 42)
      light.position.set(x, y + 3, z)
      this.scene.add(cone, light)

      const count = 40
      const pos = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) {
        pos[i * 3] = x + randRange(-0.6, 0.6)
        pos[i * 3 + 1] = y + 2 + Math.random() * 8
        pos[i * 3 + 2] = z + randRange(-0.6, 0.6)
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ map: makeCircleSprite(), color: 0xffb066, size: 0.42, transparent: true, opacity: 0.85, depthWrite: false, alphaTest: 0.05 }),
      )
      this.vents.push(pts)
      this.scene.add(pts)
    }
  }

  private buildWrecks(): void {
    const sites: [number, number, number][] = [
      [48, -36, 0x66d0ff],
      [-92, 70, 0x88ff99],
      [150, -80, 0xffaa55],
      [-40, 168, 0xff66cc],
    ]
    for (const [x, z, color] of sites) {
      const g = new THREE.Group()
      const y = terrainHeight(x, z)
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.8, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x4a5560, metalness: 0.5, roughness: 0.45 }),
      )
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 10, 10),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6 }),
      )
      glow.position.set(0, 1.3, 0)
      const light = new THREE.PointLight(color, 2.4, 16)
      light.position.y = 1.6
      g.add(body, glow, light)
      g.position.set(x, y + 1.0, z)
      g.rotation.y = fbm(x, z) * 4
      this.wrecks.push(g)
      this.scene.add(g)
    }
  }

  private buildFishSchools(): void {
    const geo = createFishGeometry()
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x7ef0ff, emissive: 0x2299aa, emissiveIntensity: 0.7 })
    const saltMat = new THREE.MeshStandardMaterial({ color: 0xf0d48a, emissive: 0x665522, emissiveIntensity: 0.25 })
    this.glowFish = new THREE.InstancedMesh(geo, glowMat, 36)
    this.saltFish = new THREE.InstancedMesh(geo, saltMat, 22)
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 12 + Math.random() * 40
      this.glowFishState.push({
        x: Math.cos(a) * r,
        y: terrainHeight(Math.cos(a) * r, Math.sin(a) * r) + 2.2,
        z: Math.sin(a) * r,
        a,
        s: randRange(1.5, 2.2),
      })
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 16 + Math.random() * 36
      this.saltFishState.push({
        x: Math.cos(a) * r,
        y: terrainHeight(Math.cos(a) * r, Math.sin(a) * r) + 1.8,
        z: Math.sin(a) * r,
        a,
        s: randRange(1.4, 2.0),
      })
    }
    this.scene.add(this.glowFish, this.saltFish)
  }

  private animateSchool(
    mesh: THREE.InstancedMesh,
    state: { x: number; y: number; z: number; a: number; s: number }[],
    time: number,
    speed: number,
  ): void {
    for (let i = 0; i < state.length; i++) {
      const f = state[i]
      if (f.s <= 0) {
        this.fishDummy.scale.setScalar(0)
        this.fishDummy.updateMatrix()
        mesh.setMatrixAt(i, this.fishDummy.matrix)
        continue
      }
      f.a += speed * 0.015
      f.x += Math.cos(f.a) * speed * 0.04
      f.z += Math.sin(f.a * 0.9) * speed * 0.04
      const r = Math.hypot(f.x, f.z)
      if (r > 70) {
        f.x *= 0.98
        f.z *= 0.98
      }
      const floor = this.sampleHeight(f.x, f.z) + 1.2
      f.y = THREE.MathUtils.lerp(f.y, floor + 1.4 + Math.sin(time * 1.4 + i) * 0.4, 0.04)
      this.fishDummy.position.set(f.x, f.y, f.z)
      this.fishDummy.rotation.set(0, -f.a, Math.sin(time * 6 + i) * 0.15)
      this.fishDummy.scale.setScalar(f.s)
      this.fishDummy.updateMatrix()
      mesh.setMatrixAt(i, this.fishDummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

export function createFishGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.28, 8, 6)
  body.scale(1.6, 0.7, 0.55)
  const tail = new THREE.ConeGeometry(0.16, 0.32, 5)
  tail.rotateZ(Math.PI / 2)
  tail.translate(-0.5, 0, 0)
  const merged = mergeSimple([body, tail])
  body.dispose()
  tail.dispose()
  return merged
}

function makeCircleSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d')
  if (g) {
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30)
    grd.addColorStop(0, 'rgba(255,255,255,1)')
    grd.addColorStop(0.45, 'rgba(255,255,255,0.7)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (const g of geos) {
    const p = g.getAttribute('position')
    const n = g.getAttribute('normal')
    const idx = g.getIndex()
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        const vi = idx.getX(i)
        positions.push(p.getX(vi), p.getY(vi), p.getZ(vi))
        normals.push(n.getX(vi), n.getY(vi), n.getZ(vi))
      }
    } else {
      for (let i = 0; i < p.count; i++) {
        positions.push(p.getX(i), p.getY(i), p.getZ(i))
        normals.push(n.getX(i), n.getY(i), n.getZ(i))
      }
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return out
}

