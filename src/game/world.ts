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
  PARTICLE_FRAG,
  PARTICLE_VERT,
  SEABED_FRAG,
  SEABED_VERT,
  SHAFT_FRAG,
  SHAFT_VERT,
  SKY_FRAG,
  SKY_VERT,
  WATER_FRAG,
  WATER_VERT,
} from './shaders.ts'
import { createTextureLibrary, applyPbr, makeConsoleScreen, type TextureLibrary } from './textures.ts'
import {
  createAnemoneGeometry,
  createArchGeometry,
  createBrainCoralGeometry,
  createFishGeometry,
  createJellyGeometry,
  createKelpLeafGeometry,
  createKelpStalkGeometry,
  createPillarGeometry,
  createPlateCoralGeometry,
  createRockGeometry,
  createSeaFanGeometry,
  createSeagrassGeometry,
  createSeedClusterGeometry,
  createStaghornGeometry,
  createTableCoralGeometry,
  createTubeSpongeGeometry,
  createTubeWormGeometry,
  createVentGeometry,
  createInterior,
  createLifepod,
  createWreck,
} from './models.ts'
import { loadQuality, settingsFor, type QualitySettings, type QualityTier } from './quality.ts'
import { PostPipeline } from './post.ts'
import { Viewmodel } from './viewmodel.ts'
import type { HeroLibrary } from './assets.ts'
import {
  applySwimShader,
  extractSchoolGeometry,
  faceMinusZ,
  groundToTerrain,
  tintMaterials,
  type Cc0Library,
  type Cc0ModelId,
} from './cc0.ts'
import {
  ChunkedInstances,
  DynamicInstances,
  geometryBounds,
  groundedY,
  type ExtractedPrim,
  type Placement,
} from './instancing.ts'

export interface WorldUniforms {
  time: { value: number }
  night: { value: number }
  fogColor: { value: THREE.Color }
  fogDensity: { value: number }
  sunDir: { value: THREE.Vector3 }
  underwater: { value: number }
}

export class World {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer
  readonly height: HeightField
  readonly sun = new THREE.DirectionalLight(0xfff1d0, 1.35)
  readonly hemi = new THREE.HemisphereLight(0xb8f0ff, 0x1a4034, 0.85)
  readonly ambient = new THREE.AmbientLight(0x8ec8d4, 0.32)
  readonly fill = new THREE.PointLight(0xb8f0ff, 1.4, 36)
  readonly rim = new THREE.DirectionalLight(0x66d0e8, 0.35)
  readonly headlamp = new THREE.SpotLight(0xe8fbff, 0, 42, 0.55, 0.4, 1.1)
  readonly uniforms: WorldUniforms
  readonly kelpMat: THREE.ShaderMaterial
  readonly pod = new THREE.Group()
  readonly interior = new THREE.Group()
  readonly wrecks: THREE.Group[] = []
  readonly viewmodel: Viewmodel
  readonly textures: TextureLibrary
  readonly assets: HeroLibrary | null
  readonly cc0: Cc0Library | null
  timeOfDay = 0.28
  quality: QualitySettings
  glowFish!: THREE.InstancedMesh
  saltFish!: THREE.InstancedMesh
  glowFishState: { x: number; y: number; z: number; a: number; s: number }[] = []
  saltFishState: { x: number; y: number; z: number; a: number; s: number }[] = []
  private koiSchools: DynamicInstances | null = null
  private goldSchools: DynamicInstances | null = null
  private koiSchoolState: { x: number; y: number; z: number; a: number; s: number }[] = []
  private goldSchoolState: { x: number; y: number; z: number; a: number; s: number }[] = []
  private instanceBatches: ChunkedInstances[] = []
  private instancePlacements = new Map<Cc0ModelId, Placement[]>()

  private bubbles: THREE.Points
  private bubbleVel: Float32Array
  private plankton: THREE.Points
  private shafts: THREE.Mesh[] = []
  private vents: THREE.Points[] = []
  private smoke: THREE.Points[] = []
  private jellies: THREE.Group[] = []
  private fishDummy = new THREE.Object3D()
  private post: PostPipeline
  private skyMat: THREE.ShaderMaterial
  private water: THREE.Mesh
  private beaconPulse = 0
  private envMap: THREE.Texture | null = null
  private fauna: { mesh: THREE.Group; kind: 'shark' | 'manta' | 'whale' | 'orca' | 'octopus'; home: THREE.Vector3; angle: number; speed: number; radius: number; yOff: number }[] = []
  private portalRT: THREE.WebGLRenderTarget | null = null
  private portalCam = new THREE.PerspectiveCamera(68, 1, 0.12, 420)
  landmarks: { id: string; x: number; y: number; z: number }[] = []

  faunaSnapshot(): { kind: string; x: number; y: number; z: number; fx: number; fz: number }[] {
    const forward = new THREE.Vector3()
    return this.fauna.map((f) => {
      forward.set(0, 0, -1).applyQuaternion(f.mesh.quaternion)
      return { kind: f.kind, x: f.mesh.position.x, y: f.mesh.position.y, z: f.mesh.position.z, fx: forward.x, fz: forward.z }
    })
  }

  shotFreeze = false

  parkFaunaShowcase(): void {
    const slots: Record<string, [number, number, number, number]> = {
      shark: [3.4, 1.35, 7.6, 1.38],
      manta: [-3.8, 6.4, 17.6, 1.85],
      whale: [21.4, 5.1, 23.6, 1.42],
      orca: [11.4, 1.7, 5.4, 1.28],
      octopus: [-6.4, 0, 13.6, 3.05],
    }
    const used = new Set<string>()
    for (const f of this.fauna) {
      if (used.has(f.kind)) continue
      const slot = slots[f.kind]
      if (!slot) continue
      used.add(f.kind)
      const [x, yOff, z, scale] = slot
      const y = this.sampleHeight(x, z) + 3.4 + yOff
      f.mesh.position.set(x, y, z)
      f.mesh.scale.setScalar(scale)
      faceMinusZ(f.mesh, new THREE.Vector3(x - 12, y, z))
      f.home.set(x, y, z)
      f.yOff = y - this.sampleHeight(x, z)
      f.radius = 0
      f.speed = 0
    }
    this.shotFreeze = true
  }

  parkFaunaAway(keepOctopus = false): void {
    for (const f of this.fauna) {
      if (keepOctopus && f.kind === 'octopus') {
        f.radius = 0
        f.speed = 0
        continue
      }
      f.mesh.position.set(-40, this.sampleHeight(-40, -40) + 18, -40)
      f.home.copy(f.mesh.position)
      f.radius = 0
      f.speed = 0
    }
    this.shotFreeze = true
  }

  constructor(canvas: HTMLCanvasElement, assets: HeroLibrary | null = null, cc0: Cc0Library | null = null) {
    this.assets = assets
    this.cc0 = cc0
    this.height = new HeightField()
    this.quality = settingsFor(loadQuality())
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.08, 900)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(this.quality.dpr)
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.98
    this.renderer.shadowMap.enabled = this.quality.shadows
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.textures = createTextureLibrary()
    this.uniforms = {
      time: { value: 0 },
      night: { value: 0 },
      fogColor: { value: new THREE.Color('#2aa8b4') },
      fogDensity: { value: 0.012 },
      sunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2) },
      underwater: { value: 1 },
    }

    this.scene.fog = new THREE.FogExp2(0x2aa8b4, 0.012)
    this.scene.background = new THREE.Color('#2aa8b4')
    this.scene.add(this.hemi)
    this.scene.add(this.ambient)
    this.camera.add(this.fill)
    this.fill.position.set(0, 0.4, 0)
    this.sun.position.set(40, 80, 20)
    this.sun.castShadow = this.quality.shadows
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.camera.near = 10
    this.sun.shadow.camera.far = 220
    this.sun.shadow.camera.left = -70
    this.sun.shadow.camera.right = 70
    this.sun.shadow.camera.top = 70
    this.sun.shadow.camera.bottom = -70
    this.sun.shadow.bias = -0.0008
    this.scene.add(this.sun)
    this.scene.add(this.sun.target)
    this.rim.position.set(-40, 20, -30)
    this.scene.add(this.rim)
    this.headlamp.castShadow = false
    this.headlamp.distance = 58
    this.headlamp.angle = 0.62
    this.headlamp.penumbra = 0.48
    this.camera.add(this.headlamp)
    this.headlamp.position.set(0, 0, 0)
    this.headlamp.target.position.set(0, 0, -1)
    this.camera.add(this.headlamp.target)
    this.scene.add(this.camera)

    this.skyMat = this.buildSky()
    this.buildEnvironment()
    this.buildSeabed()
    this.water = this.buildWater()
    this.buildPod()
    this.buildInterior()
    this.buildFlora()
    this.kelpMat = (this.scene.userData.kelpMat as THREE.ShaderMaterial) ?? this.makeFallbackKelpMat()
    this.buildShafts()
    const bubblePack = this.buildBubbles()
    this.bubbles = bubblePack.points
    this.bubbleVel = bubblePack.vel
    this.plankton = this.buildPlankton()
    this.buildVents()
    this.buildTrenchProps()
    this.buildWrecks()
    this.buildLandmarks()
    this.buildFishSchools()
    this.buildFauna()
    this.viewmodel = new Viewmodel(this.camera, this.assets)
    this.post = new PostPipeline(this.renderer, this.scene, this.camera, this.textures.droplet, this.quality)
    this.limitShadowCasters()
    this.resize()
  }

  private limitShadowCasters(): void {
    this.scene.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      const label = `${mesh.name} ${mesh.parent?.name ?? ''} ${mesh.parent?.parent?.name ?? ''}`
      const keep = /lifepod_hull|beacon|great-white-shark|giant-manta-ray|humpback-whale|orca-light|plesiosaur|common-octopus|shipwreck|sunken-ship/i.test(label)
      mesh.castShadow = keep
    })
    this.sun.shadow.mapSize.set(512, 512)
  }

  resize(): void {
    const w = window.innerWidth
    const h = window.innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(this.quality.dpr)
    this.renderer.setSize(w, h)
    this.post.setSize(w, h, this.quality.dpr)
  }

  setQuality(tier: QualityTier): void {
    this.quality = settingsFor(tier)
    this.renderer.shadowMap.enabled = this.quality.shadows
    this.sun.castShadow = this.quality.shadows
    this.post.applyQuality(this.quality)
    this.plankton.visible = this.quality.particleScale > 0.4
    for (const shaft of this.shafts) shaft.visible = this.quality.godRays > 0
    this.resize()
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
    this.uniforms.sunDir.value.set(Math.cos(sunAngle), Math.max(0.18, sunY), 0.28).normalize()
    this.sun.position.copy(this.uniforms.sunDir.value).multiplyScalar(120)
    this.sun.target.position.set(x, 0, z)
    this.sun.intensity = THREE.MathUtils.lerp(0.4, 1.45, 1 - night)
    this.hemi.intensity = THREE.MathUtils.lerp(0.55, 0.95, 1 - night)
    this.ambient.intensity = inside ? 0.62 : camY < 0 ? 0.34 : 0.28
    this.fill.intensity = inside ? 0.48 : camY < 0 ? 0.52 : 0.25
    this.rim.intensity = inside ? 0.16 : 0.28
    this.scene.environmentIntensity = inside ? 0.7 : camY < 0 ? 0.42 : 0.85

    const biome = biomeAt(x, z, this.sampleHeight(x, z))
    const depth = Math.max(0, -camY)
    let fog = new THREE.Color('#9fd4ee')
    let density = 0.0028
    const underwater = !inside && camY < 0.2
    this.uniforms.underwater.value = underwater ? 1 : 0
    this.skyMat.uniforms.uUnderwater.value = underwater ? 1 : 0
    if (inside) {
      fog = new THREE.Color('#1a242c')
      density = 0.012
    } else if (underwater) {
      if (biome === 'shallows') {
        fog = new THREE.Color('#249aa6')
        density = 0.0148 + depth * 0.00016
      } else if (biome === 'kelp') {
        fog = new THREE.Color('#0f5a48')
        density = 0.016 + depth * 0.00018
      } else {
        fog = new THREE.Color('#24586a')
        density = 0.0096 + depth * 0.00006
        this.ambient.intensity = 0.68
        this.hemi.intensity = Math.max(this.hemi.intensity, 0.92)
        this.fill.intensity = 0.95
        this.rim.intensity = 0.52
        if (this.headlamp.intensity < 2) this.headlamp.intensity = 1.55
      }
      if (biome !== 'trench' && this.headlamp.intensity > 0 && this.headlamp.intensity < 2) {
        this.headlamp.intensity = 0
      }
      fog.lerp(new THREE.Color('#041018'), night * 0.5)
      fog.lerp(new THREE.Color('#06202c'), Math.min(0.45, depth * 0.004))
    }
    this.uniforms.fogColor.value.copy(fog)
    this.uniforms.fogDensity.value = density
    this.skyMat.uniforms.uFogColor.value.copy(fog)
    const sceneFog = this.scene.fog as THREE.FogExp2
    sceneFog.color.copy(fog)
    sceneFog.density = density
    this.scene.background = fog
    this.water.visible = !inside && (!underwater || this.camera.rotation.x > 0.58)
    this.interior.visible = inside
    this.bubbles.visible = !inside
    this.plankton.visible = !inside && this.quality.particleScale > 0.4
    for (const shaft of this.shafts) shaft.visible = !inside && this.quality.godRays > 0
  }

  updateDecor(dt: number, time: number): void {
    this.uniforms.time.value = time
    this.pod.position.y = 0.42 + Math.sin(time * 0.8) * 0.1
    this.pod.rotation.y = Math.sin(time * 0.15) * 0.04
    this.beaconPulse += dt
    const beacon = this.pod.getObjectByName('beacon')
    const beaconLight = this.pod.getObjectByName('beaconLight') as THREE.PointLight | undefined
    const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.beaconPulse * 5.5))
    if (beacon) {
      const mat = (beacon as THREE.Mesh).material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = 1.4 + pulse * 2.2
    }
    if (beaconLight) beaconLight.intensity = 1.2 + pulse * 2.4

    const holo = this.interior.getObjectByName('holo')
    if (holo) holo.rotation.z = time * 0.8

    const pos = this.bubbles.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + this.bubbleVel[i] * dt
      if (y > 0.4) y = this.sampleHeight(pos.getX(i), pos.getZ(i)) + 0.4
      pos.setY(i, y)
    }
    pos.needsUpdate = true

    for (let i = 0; i < this.shafts.length; i++) {
      const shaft = this.shafts[i]
      shaft.rotation.z = (shaft.userData.baseZ as number) + Math.sin(time * 0.18 + i) * 0.04
    }

    for (const jelly of this.jellies) {
      jelly.position.y += Math.sin(time * 1.2 + jelly.position.x) * dt * 0.35
      jelly.rotation.y += dt * 0.15
    }

    for (const pts of this.vents) this.liftPoints(pts, dt, 1.4, 10)
    for (const pts of this.smoke) this.liftPoints(pts, dt, 0.9, 14)

    this.animateSchool(this.glowFish, this.glowFishState, time, 0.55)
    this.animateSchool(this.saltFish, this.saltFishState, time, 0.42)
    this.animateInstancedSchools(this.koiSchools, this.koiSchoolState, time, 0.18, true)
    this.animateInstancedSchools(this.goldSchools, this.goldSchoolState, time, 0.16, false)
    this.animateFauna(time)
  }

  updateTitleCamera(time: number): void {
    const t = time * 0.045
    this.camera.up.set(0, 1, 0)
    this.camera.position.set(8.6 + Math.sin(t) * 0.45, -2.35 + Math.sin(t * 1.4) * 0.08, 7.4 + Math.cos(t * 0.7) * 0.35)
    this.camera.lookAt(1.4, 0.15, 1.1)
    this.viewmodel.group.visible = false
  }

  updatePlayView(opts: {
    dt: number
    time: number
    moving: boolean
    scanning: boolean
    lampOn: boolean
    inside: boolean
    underwater: boolean
    lowO2: boolean
    crush: boolean
    showTools?: boolean
  }): void {
    this.viewmodel.update(opts.dt, {
      moving: opts.moving,
      scanning: opts.scanning,
      lampOn: opts.lampOn,
      visible: (opts.showTools ?? true) && !opts.inside,
      time: opts.time,
    })
    this.post.update({
      time: opts.time,
      underwater: opts.underwater,
      lowO2: opts.lowO2,
      crush: opts.crush,
      droplet: opts.underwater ? 0.025 : 0,
    })
  }

  lastTriangles = 0
  lastCalls = 0
  frames = 0

  render(inside = false): void {
    this.renderer.info.autoReset = false
    this.renderer.info.reset()
    this.updateInstanceCulling(this.camera)
    if (inside) this.renderPortal()
    this.post.render(this.scene, this.camera)
    this.lastTriangles = this.renderer.info.render.triangles
    this.lastCalls = this.renderer.info.render.calls
    this.frames += 1
  }

  private liftPoints(pts: THREE.Points, dt: number, speed: number, maxRise: number): void {
    const attr = pts.geometry.getAttribute('position') as THREE.BufferAttribute
    const baseY = pts.userData.baseY as number
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + speed * dt * (0.6 + (i % 5) * 0.12)
      if (y > baseY + maxRise) y = baseY
      attr.setY(i, y)
    }
    attr.needsUpdate = true
  }

  private buildSky(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: this.uniforms.sunDir,
        uNight: this.uniforms.night,
        uHorizon: { value: new THREE.Color('#f3d2a8') },
        uZenith: { value: new THREE.Color('#4aa8dc') },
        uFogColor: { value: this.uniforms.fogColor.value.clone() },
        uUnderwater: this.uniforms.underwater,
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    })
    const sky = new THREE.Mesh(new THREE.SphereGeometry(820, 32, 20), mat)
    this.scene.add(sky)
    return mat
  }

  private buildEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envScene = new THREE.Scene()
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0.4, 0.85, 0.2) },
          uNight: { value: 0 },
          uHorizon: { value: new THREE.Color('#f3d2a8') },
          uZenith: { value: new THREE.Color('#4aa8dc') },
          uFogColor: { value: new THREE.Color('#2bb8c4') },
          uUnderwater: { value: 0 },
        },
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
      }),
    )
    envScene.add(envSky)
    const rt = pmrem.fromScene(envScene, 0.04)
    this.envMap = rt.texture
    this.scene.environment = this.envMap
    pmrem.dispose()
    envSky.geometry.dispose()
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
    const normals = new Float32Array(pos.count * 3)
    const eps = WORLD_SIZE / GRID
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const hL = this.height.sample(x - eps, z)
      const hR = this.height.sample(x + eps, z)
      const hD = this.height.sample(x, z - eps)
      const hU = this.height.sample(x, z + eps)
      const nx = hL - hR
      const ny = 2 * eps
      const nz = hD - hU
      const len = Math.hypot(nx, ny, nz) || 1
      normals[i * 3] = nx / len
      normals[i * 3 + 1] = ny / len
      normals[i * 3 + 2] = nz / len
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uSunDir: this.uniforms.sunDir,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uCaustic: { value: 0.22 },
        uNight: this.uniforms.night,
        uSandMap: { value: this.cc0?.textures?.sand.map ?? this.textures.sand.map },
        uSandNormal: { value: this.cc0?.textures?.sand.normalMap ?? this.textures.sand.normalMap },
        uSandRough: { value: this.cc0?.textures?.sand.roughnessMap ?? this.textures.sand.roughnessMap },
        uSandAo: { value: this.cc0?.textures?.sand.aoMap ?? this.textures.sand.roughnessMap },
        uRockMap: { value: this.cc0?.textures?.rock.map ?? this.textures.rock.map },
        uRockNormal: { value: this.cc0?.textures?.rock.normalMap ?? this.textures.rock.normalMap },
        uRockRough: { value: this.cc0?.textures?.rock.roughnessMap ?? this.textures.rock.roughnessMap },
        uRockAo: { value: this.cc0?.textures?.rock.aoMap ?? this.textures.rock.roughnessMap },
      },
      vertexShader: SEABED_VERT,
      fragmentShader: SEABED_FRAG,
      vertexColors: true,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    this.scene.add(mesh)
  }

  private buildWater(): THREE.Mesh {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uSunDir: this.uniforms.sunDir,
        uDeepColor: { value: new THREE.Color('#0b5a72') },
        uShallowColor: { value: new THREE.Color('#3ad4d0') },
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uNight: this.uniforms.night,
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2800, 2800, 96, 96), mat)
    water.rotation.x = -Math.PI / 2
    water.position.y = 0
    this.scene.add(water)
    return water
  }

  private buildPod(): void {
      const hull = this.assets?.clone('lifepod_hull') ?? null
    if (hull) {
      this.mergeByMaterial(hull, ['beacon'])
      hull.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial
          if (!std?.isMeshStandardMaterial) continue
          const glassLike = /glass|viewport/i.test(std.name) || /viewport|glass/i.test(mesh.name)
          if (glassLike) {
            std.transparent = false
            std.opacity = 1
            std.depthWrite = true
            std.side = THREE.FrontSide
            std.metalness = Math.max(std.metalness, 0.82)
            std.roughness = Math.min(std.roughness, 0.08)
          } else {
            std.transparent = false
            std.opacity = 1
            std.depthWrite = true
            std.side = THREE.FrontSide
          }
          std.needsUpdate = true
        }
      })
      const beacon = hull.getObjectByName('beacon')
      if (beacon) beacon.name = 'beacon'
      const beaconLight = new THREE.PointLight(0xff5533, 2.4, 18)
      beaconLight.position.set(-0.15, 2.15, 0)
      beaconLight.name = 'beaconLight'
      const interiorGlow = new THREE.PointLight(0xffd8a0, 2.2, 10)
      interiorGlow.position.set(0.4, 0.2, 0)
      const fill = new THREE.PointLight(0x7fe7ff, 1.6, 22)
      fill.position.set(0, 1.4, 0)
      this.pod.add(hull, beaconLight, interiorGlow, fill)
    } else {
      this.pod.add(createLifepod(this.textures))
    }
    this.pod.position.set(0, 0.42, 0)
    this.scene.add(this.pod)

    // Waterline foam is drawn by the water shader; a hard ring read as a toy halo.
  }

  private buildInterior(): void {
    this.interior.position.set(0, 400, 0)
    const props = this.assembleInteriorProps()
    this.portalRT = new THREE.WebGLRenderTarget(768, 768, { samples: 0 })
    this.portalRT.texture.colorSpace = THREE.SRGBColorSpace
    this.interior.add(createInterior(this.textures, props, this.cc0?.textures?.deck ?? null, this.portalRT.texture))
    this.interior.visible = false
    this.scene.add(this.interior)
  }

  renderPortal(): void {
    if (!this.portalRT) return
    const prevTarget = this.renderer.getRenderTarget()
    const prevInterior = this.interior.visible
    const prevPod = this.pod.visible
    this.interior.visible = false
    this.pod.visible = true
    this.portalCam.aspect = 1
    this.portalCam.near = 0.16
    this.portalCam.far = 380
    this.portalCam.updateProjectionMatrix()
    this.portalCam.position.set(0.08, -1.05, 5.15)
    this.portalCam.lookAt(6.2, -3.4, 16.4)
    this.water.visible = false
    const fog = this.scene.fog as THREE.FogExp2
    const prevFog = fog.color.clone()
    const prevDensity = fog.density
    const prevBg = (this.scene.background as THREE.Color).clone()
    const prevWater = this.water.visible
    const prevUnder = this.uniforms.underwater.value
    const prevSkyUnder = this.skyMat.uniforms.uUnderwater.value
    const prevSkyFog = (this.skyMat.uniforms.uFogColor.value as THREE.Color).clone()
    const prevUniformFog = this.uniforms.fogColor.value.clone()
    const prevUniformDensity = this.uniforms.fogDensity.value
    this.water.visible = true
    fog.color.set('#249aa6')
    fog.density = 0.0135
    ;(this.scene.background as THREE.Color).copy(fog.color)
    this.uniforms.underwater.value = 1
    this.uniforms.fogColor.value.copy(fog.color)
    this.uniforms.fogDensity.value = fog.density
    this.skyMat.uniforms.uUnderwater.value = 1
    this.skyMat.uniforms.uFogColor.value.copy(fog.color)
    this.updateInstanceCulling(this.portalCam)
    this.renderer.setRenderTarget(this.portalRT)
    this.renderer.render(this.scene, this.portalCam)
    this.water.visible = prevWater
    fog.color.copy(prevFog)
    fog.density = prevDensity
    ;(this.scene.background as THREE.Color).copy(prevBg)
    this.uniforms.underwater.value = prevUnder
    this.uniforms.fogColor.value.copy(prevUniformFog)
    this.uniforms.fogDensity.value = prevUniformDensity
    this.skyMat.uniforms.uUnderwater.value = prevSkyUnder
    this.skyMat.uniforms.uFogColor.value.copy(prevSkyFog)
    this.renderer.setRenderTarget(prevTarget)
    this.interior.visible = prevInterior
    this.pod.visible = prevPod
  }

  private assembleInteriorProps(): THREE.Group | null {
    const fab = this.assets?.clone('fabricator') ?? null
    const consoleMesh = this.assets?.clone('console') ?? null
    const locker = this.assets?.clone('storage_locker') ?? null
    if (!fab && !consoleMesh && !locker) {
      const fallback = this.assets?.clone('lifepod_interior_props') ?? null
      if (fallback) this.dressConsoleScreens(fallback)
      return fallback
    }
    const g = new THREE.Group()
    if (fab) {
      fab.position.set(0, 0, -2.5)
      this.mergeByMaterial(fab, ['holo'])
      g.add(fab)
    }
    if (consoleMesh) {
      this.dressConsoleScreens(consoleMesh)
      consoleMesh.position.set(-2.15, 0, 0.35)
      consoleMesh.rotation.y = Math.PI / 2
      this.mergeByMaterial(consoleMesh, ['ScreenL', 'ScreenR'])
      g.add(consoleMesh)
    }
    if (locker) {
      locker.position.set(2.2, 0, -1.55)
      locker.rotation.y = -0.35
      this.mergeByMaterial(locker)
      g.add(locker)
    }
    return g
  }

  private dressConsoleScreens(root: THREE.Object3D): void {
    const radar = makeConsoleScreen('radar')
    const vitals = makeConsoleScreen('vitals')
    const apply = (name: string, map: THREE.CanvasTexture) => {
      const node = root.getObjectByName(name) as THREE.Mesh | undefined
      if (!node?.isMesh) return
      const src = node.material as THREE.MeshStandardMaterial
      const mat = src.clone()
      mat.map = map
      mat.emissiveMap = map
      mat.emissive = new THREE.Color(0x9ef6ff)
      mat.emissiveIntensity = 1.15
      mat.color = new THREE.Color(0xffffff)
      mat.roughness = 0.22
      mat.metalness = 0.05
      mat.toneMapped = true
      mat.needsUpdate = true
      node.material = mat

      const makePanel = (z: number) => {
        const panel = new THREE.Mesh(
          new THREE.PlaneGeometry(0.62, 0.34),
          new THREE.MeshBasicMaterial({
            map,
            toneMapped: false,
            side: THREE.DoubleSide,
            depthTest: false,
            depthWrite: false,
          }),
        )
        panel.name = `${name}Display`
        panel.position.z = z
        panel.renderOrder = 3
        node.add(panel)
      }
      makePanel(0.022)
      makePanel(-0.022)
    }
    apply('ScreenL', radar)
    apply('ScreenR', vitals)
  }

  private coralMat(color: number, emissive = 0x000000, emit = 0): THREE.MeshStandardMaterial {
    const mat = applyPbr(
      new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.04, emissive, emissiveIntensity: emit }),
      this.textures.coral,
      { roughness: 0.7, metalness: 0.04 },
    )
    mat.envMapIntensity = 0.45
    return mat
  }

  private rockMat(): THREE.MeshStandardMaterial {
    const mat = applyPbr(
      new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 0.82, metalness: 0.06 }),
      this.textures.rock,
      { roughness: 0.88, metalness: 0.05 },
    )
    return mat
  }

  private makeFallbackKelpMat(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uNight: this.uniforms.night,
        uSunDir: this.uniforms.sunDir,
        uColor: { value: new THREE.Color('#1f7a48') },
        uGlow: { value: new THREE.Color('#8fdc62') },
        uKelpMap: { value: this.textures.kelp.map },
        uKelpAlpha: { value: this.textures.kelp.alphaMap },
        uUseMap: { value: 0 },
      },
      vertexShader: KELP_VERT,
      fragmentShader: KELP_FRAG,
      side: THREE.DoubleSide,
    })
  }

  private placeCc0(
    id: Cc0ModelId,
    x: number,
    z: number,
    scale: number,
    yaw: number,
    sink: number,
    tint?: number,
  ): THREE.Group | null {
    const node = this.cc0?.clone(id) ?? null
    if (!node) return null
    node.scale.setScalar(scale)
    node.rotation.y = yaw
    const y = this.sampleHeight(x, z)
    groundToTerrain(node, x, z, y, sink)
    if (tint !== undefined) tintMaterials(node, tint, id.includes('rock') || id.includes('arch') ? 0.62 : 0.34)
    const flora = /coral|kelp|seaweed/.test(id)
    if (flora) {
      node.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (mesh.isMesh) mesh.castShadow = false
      })
    }
    this.scene.add(node)
    return node
  }

  mergeCreature(root: THREE.Object3D): void {
    this.mergeByMaterial(root, ['tail', 'wingL', 'wingR'])
  }

  private mergeByMaterial(root: THREE.Object3D, keep: string[] = []): void {
    root.updateMatrixWorld(true)
    const groups = new Map<string, THREE.Mesh[]>()
    const keepSet = new Set(keep)
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || keepSet.has(mesh.name)) return
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      const std = mat as THREE.MeshStandardMaterial
      const key = `${mat?.type ?? 'mat'}:${mat?.name ?? ''}:${std?.map?.uuid ?? ''}:${std?.color?.getHexString?.() ?? ''}:${std?.transparent ? 1 : 0}`
      const list = groups.get(key) ?? []
      list.push(mesh)
      groups.set(key, list)
    })
    for (const meshes of groups.values()) {
      if (meshes.length < 2) continue
      const geos: THREE.BufferGeometry[] = []
      for (const mesh of meshes) {
        const geo = mesh.geometry.clone()
        geo.applyMatrix4(mesh.matrixWorld)
        geos.push(geo)
        mesh.parent?.remove(mesh)
      }
      const merged = this.mergeGeometries(geos)
      for (const geo of geos) geo.dispose()
      const material = Array.isArray(meshes[0].material) ? meshes[0].material[0] : meshes[0].material
      const combined = new THREE.Mesh(merged, material)
      combined.castShadow = false
      combined.receiveShadow = true
      root.add(combined)
    }
  }

  private mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
    const positions: number[] = []
    const normals: number[] = []
    const uvs: number[] = []
    for (const g of geos) {
      const p = g.getAttribute('position')
      const n = g.getAttribute('normal')
      const uv = g.getAttribute('uv')
      const idx = g.getIndex()
      const push = (vi: number): void => {
        positions.push(p.getX(vi), p.getY(vi), p.getZ(vi))
        if (n) normals.push(n.getX(vi), n.getY(vi), n.getZ(vi))
        else normals.push(0, 1, 0)
        if (uv) uvs.push(uv.getX(vi), uv.getY(vi))
        else uvs.push(0, 0)
      }
      if (idx) for (let i = 0; i < idx.count; i++) push(idx.getX(i))
      else for (let i = 0; i < p.count; i++) push(i)
    }
    const out = new THREE.BufferGeometry()
    out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    return out
  }

  private queuePlacement(
    id: Cc0ModelId,
    x: number,
    z: number,
    scale: number,
    yaw: number,
    sink: number,
    tint?: number,
  ): Placement | null {
    const prims = this.cc0?.primitives(id)
    if (!prims?.length) return null
    const box = geometryBounds(prims)
    const y = groundedY(this.sampleHeight(x, z), scale, box, sink)
    const item: Placement = { x, y, z, yaw, scale, phase: Math.random() * Math.PI * 2, tint }
    const list = this.instancePlacements.get(id) ?? []
    list.push(item)
    this.instancePlacements.set(id, list)
    return item
  }

  private tintPrims(prims: ExtractedPrim[], color: number, amount: number): ExtractedPrim[] {
    const tint = new THREE.Color(color)
    return prims.map((prim) => {
      const material = prim.material.clone()
      const std = material as THREE.MeshStandardMaterial
      if (std?.isMeshStandardMaterial) std.color = std.color.clone().lerp(tint, amount)
      return { geometry: prim.geometry, lodGeometry: prim.lodGeometry, material }
    })
  }

  private flushInstanceBatches(): void {
    const kelpIds = new Set<Cc0ModelId>(['kelp-forest-cluster-light', 'kelp-strand-tall', 'seaweed'])
    const rockIds = new Set<Cc0ModelId>(['underwater-rock-pillar-light', 'sea-rock-arch-light'])
    for (const [id, placements] of this.instancePlacements) {
      const src = this.cc0?.primitives(id)
      if (!src?.length || !placements.length) continue
      let prims = src
      if (kelpIds.has(id)) prims = this.tintPrims(src, 0x0d4a28, 0.46)
      else if (rockIds.has(id)) prims = this.tintPrims(src, 0x242220, 0.62)
      const batch = new ChunkedInstances(prims, placements, {
        chunkSize: 88,
        anim: kelpIds.has(id) ? 'kelp' : 'none',
        time: this.uniforms.time,
        castShadow: false,
        receiveShadow: true,
        useTint: !kelpIds.has(id) && !rockIds.has(id),
      })
      this.scene.add(batch.group)
      this.instanceBatches.push(batch)
    }
    this.instancePlacements.clear()
  }

  private updateInstanceCulling(camera: THREE.Camera): void {
    const fog = this.scene.fog as THREE.FogExp2 | null
    const density = fog?.density ?? 0.014
    const wide = camera instanceof THREE.PerspectiveCamera && camera.aspect > 1.7
    const cull = THREE.MathUtils.clamp(1.08 / Math.max(0.008, density), 36, 48) * (wide ? 0.82 : 1)
    const lod = cull * 0.5
    for (const batch of this.instanceBatches) batch.update(camera, cull, lod)
    const cam = camera.position
    for (const jelly of this.jellies) jelly.visible = cam.distanceTo(jelly.position) < cull + 10
    for (const wreck of this.wrecks) wreck.visible = cam.distanceTo(wreck.position) < cull + 16
    for (const fauna of this.fauna) {
      if (this.shotFreeze) {
        fauna.mesh.visible = true
        continue
      }
      fauna.mesh.visible = cam.distanceTo(fauna.mesh.position) < cull + 28
    }
  }

  private buildCc0Flora(): boolean {
    if (!this.cc0) return false
    const corals: Cc0ModelId[] = ['coral-brain-round', 'coral-branch', 'coral-fan-purple', 'coral-reef-cluster-light']
    if (!corals.every((id) => this.cc0?.has(id) && this.cc0.primitives(id))) return false
    const coralTint = [0xffb08a, 0xff8f78, 0xd978c8, 0x7ec8c0, 0xf0c070, 0x88d0b0]
    const heroCorals: [Cc0ModelId, number, number, number, number][] = [
      ['coral-reef-cluster-light', 12, 16, 1.8, 0.4],
      ['coral-brain-round', 6, 14, 2.2, 1.1],
      ['coral-fan-purple', 15, 11, 2.0, 2.2],
      ['coral-branch', 9, 19, 3.4, 0.7],
      ['coral-reef-cluster-light', -6, 18, 1.6, 1.8],
      ['coral-brain-round', 18, 8, 2.0, 0.2],
    ]
    for (const [id, x, z, scale, yaw] of heroCorals) {
      this.queuePlacement(id, x, z, scale, yaw, 0.16, 0xffb08a)
    }
    let placed = 0
    for (let i = 0; i < 1400 && placed < 112; i++) {
      const x = randRange(-70, 70)
      const z = randRange(-70, 70)
      const r = Math.hypot(x, z)
      if (r < 7 || r > 72) continue
      if (r > 44 && placed > 72) continue
      const y = this.sampleHeight(x, z)
      if (biomeAt(x, z, y) !== 'shallows') continue
      const id = corals[placed % corals.length]
      const scale =
        id === 'coral-branch' ? randRange(2.6, 4.6) : id === 'coral-reef-cluster-light' ? randRange(1.4, 2.4) : randRange(1.7, 3.0)
      this.queuePlacement(id, x, z, scale, randRange(0, Math.PI * 2), 0.16, coralTint[placed % coralTint.length])
      placed++
    }

    if (this.cc0.has('seaweed')) {
      let weed = 0
      for (let i = 0; i < 900 && weed < 52; i++) {
        const x = randRange(-66, 66)
        const z = randRange(-66, 66)
        const wr = Math.hypot(x, z)
        if (wr < 6 || wr > 68) continue
        if (wr > 42 && weed > 36) continue
        this.queuePlacement('seaweed', x, z, randRange(1.35, 2.15), randRange(0, Math.PI * 2), 0.12)
        weed++
      }
    }

    const kelpIds: Cc0ModelId[] = ['kelp-forest-cluster-light', 'kelp-strand-tall', 'seaweed']
    const heroKelp: [Cc0ModelId, number, number, number][] = [
      ['kelp-forest-cluster-light', 108, 22, 3.2],
      ['kelp-strand-tall', 112, 14, 3.8],
      ['kelp-forest-cluster-light', 98, 26, 3.0],
      ['seaweed', 104, 12, 2.8],
      ['kelp-strand-tall', 116, 28, 4.0],
      ['kelp-forest-cluster-light', 94, 8, 3.1],
    ]
    const bladderAnchors: { x: number; z: number; scale: number }[] = []
    for (const [id, x, z, scale] of heroKelp) {
      this.queuePlacement(id, x, z, scale * 1.25, randRange(0, Math.PI * 2), 0.14)
      bladderAnchors.push({ x, z, scale: scale * 1.25 })
    }
    let kelpPlaced = 0
    const groveCenters: [number, number][] = [
      [110, 18],
      [104, 28],
      [118, 8],
      [96, 12],
      [-108, 24],
      [40, 112],
      [-36, -118],
    ]
    for (let i = 0; i < 2200 && kelpPlaced < 248; i++) {
      const grove = groveCenters[kelpPlaced % groveCenters.length]
      const clustered = kelpPlaced < 176
      const x = clustered ? grove[0] + randRange(-16, 16) : randRange(-148, 148)
      const z = clustered ? grove[1] + randRange(-16, 16) : randRange(-148, 148)
      const r = Math.hypot(x, z)
      if (r < 82 || r > 148) continue
      const id = kelpIds[kelpPlaced % kelpIds.length]
      const scale = id === 'kelp-forest-cluster-light' ? randRange(3.0, 4.4) : id === 'kelp-strand-tall' ? randRange(3.4, 5.2) : randRange(2.8, 4.2)
      this.queuePlacement(id, x, z, scale, randRange(0, Math.PI * 2), 0.14)
      bladderAnchors.push({ x, z, scale })
      kelpPlaced++
    }
    this.buildKelpBladders(bladderAnchors)
    this.scene.userData.kelpMat = this.makeFallbackKelpMat()
    return placed > 20 && kelpPlaced > 20
  }

  private buildKelpBladders(anchors: { x: number; z: number; scale: number }[]): void {
    const geo = new THREE.SphereGeometry(0.07, 8, 6)
    geo.scale(0.7, 1.22, 0.7)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe8bc68,
      emissive: 0xc88830,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.04,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    })
    const count = anchors.length * 2
    const mesh = new THREE.InstancedMesh(geo, mat, count)
    const dummy = new THREE.Object3D()
    let i = 0
    for (const kelp of anchors) {
      const base = this.sampleHeight(kelp.x, kelp.z)
      for (let k = 0; k < 2; k++) {
        dummy.position.set(
          kelp.x + Math.sin(kelp.x * 0.7 + k) * 0.26,
          base + kelp.scale * (1.7 + k * 0.85),
          kelp.z + Math.cos(kelp.z * 0.6 + k) * 0.22,
        )
        dummy.rotation.set(0.15, kelp.x * 0.2 + k, 0.08)
        dummy.scale.setScalar(0.92 + k * 0.12)
        dummy.updateMatrix()
        mesh.setMatrixAt(i++, dummy.matrix)
      }
    }
    mesh.count = i
    mesh.castShadow = false
    this.scene.add(mesh)
    const seedLight = new THREE.PointLight(0xffc060, 0.55, 14)
    seedLight.position.set(110, this.sampleHeight(110, 0) + 8, 0)
    this.scene.add(seedLight)
  }

  private buildFlora(): void {
    if (this.buildCc0Flora()) return
    const dummy = new THREE.Object3D()
    const brains = new THREE.InstancedMesh(createBrainCoralGeometry(), this.coralMat(0xff8a72), 220)
    const plates = new THREE.InstancedMesh(createPlateCoralGeometry(), this.coralMat(0xf0c070, 0xffaa55, 0.12), 80)
    const tables = new THREE.InstancedMesh(createTableCoralGeometry(), this.coralMat(0xffc090, 0xffaa66, 0.08), 140)
    const horns = new THREE.InstancedMesh(createStaghornGeometry(), this.coralMat(0xffb08a), 200)
    const sponges = new THREE.InstancedMesh(createTubeSpongeGeometry(), this.coralMat(0xff7a58, 0xff5522, 0.1), 90)
    const fans = new THREE.InstancedMesh(
      createSeaFanGeometry(),
      new THREE.MeshStandardMaterial({
        color: 0xff6a8a,
        roughness: 0.55,
        side: THREE.DoubleSide,
        emissive: 0x661828,
        emissiveIntensity: 0.15,
      }),
      90,
    )
    const anemones = new THREE.InstancedMesh(createAnemoneGeometry(), this.coralMat(0xff88aa, 0xff6688, 0.25), 90)
    const rocks = new THREE.InstancedMesh(createRockGeometry(2), this.rockMat(), 120)
    const grass = new THREE.InstancedMesh(
      createSeagrassGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x3cb86a, roughness: 0.62, side: THREE.DoubleSide, emissive: 0x145028, emissiveIntensity: 0.12 }),
      900,
    )
    brains.castShadow = plates.castShadow = horns.castShadow = rocks.castShadow = tables.castShadow = true

    let bi = 0
    let pi = 0
    let ti = 0
    let hi = 0
    let si = 0
    let fi = 0
    let ai = 0
    let ri = 0
    let grassI = 0
    for (let i = 0; i < 2600; i++) {
      const x = randRange(-72, 72)
      const z = randRange(-72, 72)
      const r = Math.hypot(x, z)
      if (r > 74 || r < 6) continue
      const y = terrainHeight(x, z)
      if (biomeAt(x, z, y) !== 'shallows') continue
      dummy.position.set(x, y, z)
      dummy.rotation.set(randRange(-0.15, 0.15), randRange(0, Math.PI * 2), randRange(-0.15, 0.15))
      const roll = Math.random()
      if (roll < 0.16 && bi < 220) {
        dummy.position.y = y + 0.35
        dummy.scale.setScalar(randRange(0.9, 2.1))
        dummy.updateMatrix()
        brains.setMatrixAt(bi++, dummy.matrix)
      } else if (roll < 0.24 && pi < 80) {
        dummy.position.y = y + 0.45
        dummy.scale.set(randRange(0.7, 1.4), 1, randRange(0.7, 1.4))
        dummy.updateMatrix()
        plates.setMatrixAt(pi++, dummy.matrix)
      } else if (roll < 0.38 && ti < 140) {
        dummy.position.y = y + 0.1
        dummy.scale.setScalar(randRange(1.15, 2.05))
        dummy.updateMatrix()
        tables.setMatrixAt(ti++, dummy.matrix)
      } else if (roll < 0.54 && hi < 200) {
        dummy.scale.setScalar(randRange(1.1, 2.2))
        dummy.updateMatrix()
        horns.setMatrixAt(hi++, dummy.matrix)
      } else if (roll < 0.62 && si < 90) {
        dummy.scale.setScalar(randRange(0.8, 1.5))
        dummy.updateMatrix()
        sponges.setMatrixAt(si++, dummy.matrix)
      } else if (roll < 0.7 && fi < 90) {
        dummy.scale.setScalar(randRange(0.8, 1.5))
        dummy.updateMatrix()
        fans.setMatrixAt(fi++, dummy.matrix)
      } else if (roll < 0.78 && ai < 90) {
        dummy.scale.setScalar(randRange(0.8, 1.4))
        dummy.updateMatrix()
        anemones.setMatrixAt(ai++, dummy.matrix)
      } else if (ri < 120) {
        dummy.position.y = y + 0.2
        dummy.scale.set(randRange(0.8, 2.4), randRange(0.5, 1.5), randRange(0.8, 2.4))
        dummy.updateMatrix()
        rocks.setMatrixAt(ri++, dummy.matrix)
      }
    }
    for (let i = 0; i < 1600 && grassI < 900; i++) {
      const x = randRange(-68, 68)
      const z = randRange(-68, 68)
      if (Math.hypot(x, z) < 5.5 || Math.hypot(x, z) > 70) continue
      const y = terrainHeight(x, z)
      dummy.position.set(x, y, z)
      dummy.rotation.set(randRange(-0.12, 0.12), randRange(0, Math.PI * 2), randRange(-0.1, 0.1))
      dummy.scale.set(randRange(1.1, 1.8), randRange(1.2, 2.2), randRange(1.1, 1.8))
      dummy.updateMatrix()
      grass.setMatrixAt(grassI++, dummy.matrix)
    }
    brains.count = bi
    plates.count = pi
    tables.count = ti
    horns.count = hi
    sponges.count = si
    fans.count = fi
    anemones.count = ai
    rocks.count = ri
    grass.count = grassI
    this.scene.add(brains, plates, tables, horns, sponges, fans, anemones, rocks, grass)

    const archMat = this.coralMat(0xe09078)
    const heroArch = new THREE.Mesh(createArchGeometry(), archMat)
    heroArch.position.set(6.5, terrainHeight(6.5, 8.5) + 0.1, 8.5)
    heroArch.rotation.y = 0.7
    heroArch.castShadow = true
    this.scene.add(heroArch)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4
      const rad = 34 + (i % 3) * 9
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad
      const arch = new THREE.Mesh(createArchGeometry(), archMat)
      arch.position.set(x, terrainHeight(x, z) + 0.15, z)
      arch.rotation.y = a
      this.scene.add(arch)
    }

    const kelpGeo = createKelpStalkGeometry()
    const phases = new Float32Array(480)
    const kelpMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uNight: this.uniforms.night,
        uSunDir: this.uniforms.sunDir,
        uColor: { value: new THREE.Color('#1f7a48') },
        uGlow: { value: new THREE.Color('#8fdc62') },
        uKelpMap: { value: this.textures.kelp.map },
        uKelpAlpha: { value: this.textures.kelp.alphaMap },
        uUseMap: { value: 0 },
      },
      vertexShader: KELP_VERT,
      fragmentShader: KELP_FRAG,
      side: THREE.DoubleSide,
    })
    const kelp = new THREE.InstancedMesh(kelpGeo, kelpMat, 480)
    const leafMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uNight: this.uniforms.night,
        uSunDir: this.uniforms.sunDir,
        uColor: { value: new THREE.Color('#2f9a58') },
        uGlow: { value: new THREE.Color('#c8f07a') },
        uKelpMap: { value: this.textures.kelp.map },
        uKelpAlpha: { value: this.textures.kelp.alphaMap },
        uUseMap: { value: 1 },
      },
      vertexShader: KELP_VERT,
      fragmentShader: KELP_FRAG,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
    })
    const leavesPer = this.quality.kelpLeaves
    const leaves = new THREE.InstancedMesh(createKelpLeafGeometry(), leafMat, 480 * leavesPer)
    const leafPhases = new Float32Array(480 * leavesPer)
    let ki = 0
    for (let i = 0; i < 1400 && ki < 480; i++) {
      const x = randRange(-150, 150)
      const z = randRange(-150, 150)
      const r = Math.hypot(x, z)
      if (r < 80 || r > 150) continue
      const y = terrainHeight(x, z)
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, randRange(0, Math.PI * 2), 0)
      dummy.scale.set(1, randRange(12, 22), 1)
      dummy.updateMatrix()
      kelp.setMatrixAt(ki, dummy.matrix)
      phases[ki] = Math.random() * Math.PI * 2
      ki++
    }
    kelp.count = ki
    kelpGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1))

    const kelpMatrix = new THREE.Matrix4()
    const kelpPos = new THREE.Vector3()
    const kelpQuat = new THREE.Quaternion()
    const kelpScale = new THREE.Vector3()
    let li = 0
    for (let i = 0; i < ki; i++) {
      kelp.getMatrixAt(i, kelpMatrix)
      kelpMatrix.decompose(kelpPos, kelpQuat, kelpScale)
      for (let k = 0; k < leavesPer; k++) {
        const t = 0.18 + (k / leavesPer) * 0.78
        dummy.position.set(kelpPos.x, kelpPos.y + kelpScale.y * t, kelpPos.z)
        dummy.quaternion.copy(kelpQuat)
        dummy.rotateY((k * 2.3) % (Math.PI * 2))
        dummy.rotateZ(0.55)
        dummy.scale.setScalar(randRange(0.75, 1.2))
        dummy.updateMatrix()
        leaves.setMatrixAt(li, dummy.matrix)
        leafPhases[li] = phases[i] + k * 0.2
        li++
      }
    }
    leaves.count = li
    leaves.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(leafPhases, 1))
    this.scene.add(kelp, leaves)
    this.scene.userData.kelpMat = kelpMat

    const seedGeo = createSeedClusterGeometry()
    const seedMat = new THREE.MeshStandardMaterial({
      color: 0xffd56a,
      emissive: 0xffb43a,
      emissiveIntensity: 1.8,
      roughness: 0.35,
    })
    const seeds = new THREE.InstancedMesh(seedGeo, seedMat, ki)
    const seedDummy = new THREE.Object3D()
    for (let i = 0; i < ki; i++) {
      kelp.getMatrixAt(i, kelpMatrix)
      kelpMatrix.decompose(kelpPos, kelpQuat, kelpScale)
      seedDummy.position.set(kelpPos.x, kelpPos.y + kelpScale.y * 0.9, kelpPos.z)
      seedDummy.scale.setScalar(1.15)
      seedDummy.updateMatrix()
      seeds.setMatrixAt(i, seedDummy.matrix)
    }
    this.scene.add(seeds)
    const seedLight = new THREE.PointLight(0xffc060, 1.4, 18)
    seedLight.position.set(110, terrainHeight(110, 0) + 10, 0)
    this.scene.add(seedLight)

    const ferns = new THREE.InstancedMesh(
      createSeaFanGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x3cb37a, roughness: 0.7, side: THREE.DoubleSide }),
      160,
    )
    let gi = 0
    for (let i = 0; i < 400 && gi < 160; i++) {
      const x = randRange(-145, 145)
      const z = randRange(-145, 145)
      const r = Math.hypot(x, z)
      if (r < 82 || r > 148) continue
      dummy.position.set(x, terrainHeight(x, z), z)
      dummy.rotation.set(randRange(-0.2, 0.2), randRange(0, 6), randRange(-0.2, 0.2))
      dummy.scale.setScalar(randRange(0.45, 0.9))
      dummy.updateMatrix()
      ferns.setMatrixAt(gi++, dummy.matrix)
    }
    ferns.count = gi
    this.scene.add(ferns)

    const kelpRocks = new THREE.InstancedMesh(createRockGeometry(5), this.rockMat(), 70)
    let kri = 0
    for (let i = 0; i < 200 && kri < 70; i++) {
      const x = randRange(-145, 145)
      const z = randRange(-145, 145)
      const r = Math.hypot(x, z)
      if (r < 84 || r > 148) continue
      dummy.position.set(x, terrainHeight(x, z) + 0.2, z)
      dummy.rotation.set(0, randRange(0, 6), 0)
      dummy.scale.set(randRange(1.2, 3.2), randRange(0.7, 1.8), randRange(1.2, 3.2))
      dummy.updateMatrix()
      kelpRocks.setMatrixAt(kri++, dummy.matrix)
    }
    kelpRocks.count = kri
    this.scene.add(kelpRocks)

    const glowGeo = new THREE.OctahedronGeometry(0.22, 0)
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x66f0ff, emissive: 0x33ccee, emissiveIntensity: 1.8 })
    const glow = new THREE.InstancedMesh(glowGeo, glowMat, 90)
    let lgi = 0
    for (let i = 0; i < 200 && lgi < 90; i++) {
      const x = randRange(-200, 200)
      const z = randRange(-200, 200)
      if (Math.hypot(x, z) < 150) continue
      dummy.position.set(x, terrainHeight(x, z) + 0.3, z)
      dummy.scale.setScalar(randRange(0.7, 1.6))
      dummy.updateMatrix()
      glow.setMatrixAt(lgi++, dummy.matrix)
    }
    glow.count = lgi
    this.scene.add(glow)
  }

  private buildShafts(): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uNight: this.uniforms.night,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    const count = 12
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 28), mat)
      const a = (i / count) * Math.PI * 2
      const rad = 10 + (i % 4) * 8
      mesh.position.set(Math.cos(a) * rad, -9, Math.sin(a) * rad)
      mesh.rotation.y = a
      mesh.rotation.z = 0.38
      mesh.rotation.x = 0.16
      mesh.userData.baseZ = 0.38
      this.shafts.push(mesh)
      this.scene.add(mesh)
    }
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 30), mat)
      const a = (i / 6) * Math.PI * 2
      mesh.position.set(Math.cos(a) * 112, terrainHeight(Math.cos(a) * 112, Math.sin(a) * 112) + 12, Math.sin(a) * 112)
      mesh.rotation.y = a
      mesh.rotation.z = 0.32
      mesh.userData.baseZ = 0.32
      this.shafts.push(mesh)
      this.scene.add(mesh)
    }
  }

  private makePoints(
    count: number,
    map: THREE.Texture,
    color: number,
    opacity: number,
    fill: (i: number, pos: Float32Array, sizes: Float32Array, phases: Float32Array) => void,
  ): THREE.Points {
    const pos = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)
    for (let i = 0; i < count; i++) fill(i, pos, sizes, phases)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uPixelRatio: { value: this.quality.dpr },
        uMap: { value: map },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    return new THREE.Points(geo, mat)
  }

  private buildBubbles(): { points: THREE.Points; vel: Float32Array } {
    const count = Math.round(180 * this.quality.particleScale)
    const vel = new Float32Array(count)
    const points = this.makePoints(count, this.textures.bubble, 0xd8fbff, 0.42, (i, pos, sizes, phases) => {
      const x = randRange(-70, 70)
      const z = randRange(-70, 70)
      pos[i * 3] = x
      pos[i * 3 + 1] = randRange(terrainHeight(x, z) + 0.5, -0.4)
      pos[i * 3 + 2] = z
      sizes[i] = randRange(0.018, 0.042)
      phases[i] = Math.random() * Math.PI * 2
      vel[i] = randRange(0.55, 1.7)
    })
    this.scene.add(points)
    return { points, vel }
  }

  private buildPlankton(): THREE.Points {
    const count = Math.round(420 * this.quality.particleScale)
    const points = this.makePoints(count, this.textures.plankton, 0xc8f4ff, 0.28, (i, pos, sizes, phases) => {
      pos[i * 3] = randRange(-80, 80)
      pos[i * 3 + 1] = randRange(-28, -1)
      pos[i * 3 + 2] = randRange(-80, 80)
      sizes[i] = randRange(0.028, 0.07)
      phases[i] = Math.random() * Math.PI * 2
    })
    this.scene.add(points)
    return points
  }

  private buildVents(): void {
    const spots = [
      [168, 22],
      [154, -30],
      [-170, 40],
      [40, 176],
    ]
    const ventGeo = createVentGeometry()
    const ventMat = applyPbr(
      new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 0.78, metalness: 0.08, emissive: 0x331000, emissiveIntensity: 0.2 }),
      this.textures.rock,
    )
    const magmaMat = new THREE.MeshStandardMaterial({ color: 0xff7a22, emissive: 0xff5510, emissiveIntensity: 2.6, roughness: 0.35 })
    for (const [x, z] of spots) {
      const y = terrainHeight(x, z)
      const sculpted = this.assets?.clone('thermal_vent') ?? null
      if (sculpted) {
        sculpted.scale.setScalar(randRange(1.05, 1.28))
        sculpted.rotation.y = randRange(0, Math.PI * 2)
        sculpted.position.set(x, y, z)
        sculpted.traverse((node) => {
          const mesh = node as THREE.Mesh
          if (!mesh.isMesh) return
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial
            if (!std?.isMeshStandardMaterial) continue
            const rockLike = /rock|crust/i.test(std.name)
            if (rockLike) {
              std.emissive.setHex(0x000000)
              std.emissiveIntensity = 0
            } else {
              std.emissiveIntensity = Math.min(std.emissiveIntensity ?? 1, 1.35)
            }
            std.toneMapped = true
          }
        })
        sculpted.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(sculpted)
        sculpted.position.y += y - box.min.y - 0.35
        this.mergeByMaterial(sculpted)
        this.scene.add(sculpted)
      } else {
        const chimney = new THREE.Mesh(ventGeo, ventMat)
        chimney.position.set(x, y, z)
        chimney.scale.setScalar(randRange(0.9, 1.25))
        this.scene.add(chimney)
        const magma = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), magmaMat)
        magma.position.set(x, y + 5.4, z)
        this.scene.add(magma)
      }
      const light = new THREE.PointLight(0xff8a3a, sculpted ? 4.6 : 9.2, 46)
      light.position.set(x, y + 4.2, z)
      this.scene.add(light)

      const count = Math.round(48 * this.quality.particleScale)
      const pts = this.makePoints(count, this.textures.glow, 0xffb066, 0.9, (i, pos, sizes, phases) => {
        pos[i * 3] = x + randRange(-0.5, 0.5)
        pos[i * 3 + 1] = y + 5.2 + Math.random() * 8
        pos[i * 3 + 2] = z + randRange(-0.5, 0.5)
        sizes[i] = randRange(0.12, 0.32)
        phases[i] = Math.random() * 6
      })
      pts.userData.baseY = y + 5.2
      this.vents.push(pts)
      this.scene.add(pts)

      const smokeCount = Math.round(36 * this.quality.particleScale)
      const smoke = this.makePoints(smokeCount, this.textures.smoke, 0x2a2420, 0.45, (i, pos, sizes, phases) => {
        pos[i * 3] = x + randRange(-0.7, 0.7)
        pos[i * 3 + 1] = y + 5.4 + Math.random() * 12
        pos[i * 3 + 2] = z + randRange(-0.7, 0.7)
        sizes[i] = randRange(0.4, 0.9)
        phases[i] = Math.random() * 6
      })
      smoke.userData.baseY = y + 5.4
      const smokeMat = smoke.material as THREE.ShaderMaterial
      smokeMat.blending = THREE.NormalBlending
      this.smoke.push(smoke)
      this.scene.add(smoke)
    }
  }

  private buildTrenchProps(): void {
    const dummy = new THREE.Object3D()
    if (this.cc0?.has('underwater-rock-pillar-light') && this.cc0.primitives('underwater-rock-pillar-light')) {
      let pi = 0
      const heroPillars: [number, number, number, number][] = [
        [176, 2, 4.8, 0.4],
        [158, -8, 4.2, 1.2],
        [186, 28, 5.1, 2.1],
        [-172, 22, 4.6, 0.8],
      ]
      for (const [x, z, scale, yaw] of heroPillars) {
        this.queuePlacement('underwater-rock-pillar-light', x, z, scale, yaw, 0.26)
        pi++
      }
      for (let i = 0; i < 160 && pi < 28; i++) {
        const x = randRange(-200, 200)
        const z = randRange(-200, 200)
        if (Math.hypot(x, z) < 150) continue
        if (Math.hypot(x - 168, z - 12) < 26) continue
        const scale = randRange(3.4, 6.2)
        this.queuePlacement('underwater-rock-pillar-light', x, z, scale, randRange(0, Math.PI * 2), 0.26)
        pi++
      }
    } else {
      const pillars = new THREE.InstancedMesh(createPillarGeometry(), this.rockMat(), 56)
      let pi = 0
      for (let i = 0; i < 160 && pi < 56; i++) {
        const x = randRange(-200, 200)
        const z = randRange(-200, 200)
        if (Math.hypot(x, z) < 150) continue
        const y = this.sampleHeight(x, z)
        dummy.position.set(x, y + 6.2, z)
        dummy.rotation.set(randRange(-0.08, 0.08), randRange(0, 6), randRange(-0.08, 0.08))
        dummy.scale.set(randRange(0.85, 1.7), randRange(1.0, 2.1), randRange(0.85, 1.7))
        dummy.updateMatrix()
        pillars.setMatrixAt(pi++, dummy.matrix)
      }
      pillars.count = pi
      this.scene.add(pillars)
    }

    const worms = new THREE.InstancedMesh(
      createTubeWormGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xff66aa, emissive: 0xff3388, emissiveIntensity: 1.1, roughness: 0.4 }),
      50,
    )
    let wi = 0
    for (let i = 0; i < 120 && wi < 50; i++) {
      const x = randRange(-200, 200)
      const z = randRange(-200, 200)
      if (Math.hypot(x, z) < 152) continue
      dummy.position.set(x, terrainHeight(x, z), z)
      dummy.rotation.set(0, randRange(0, 6), 0)
      dummy.scale.setScalar(randRange(0.8, 1.5))
      dummy.updateMatrix()
      worms.setMatrixAt(wi++, dummy.matrix)
    }
    worms.count = wi
    this.scene.add(worms)

    for (let i = 0; i < 10; i++) {
      const jelly = this.assets?.clone('jellyfish') ?? createJellyGeometry()
      const a = (i / 10) * Math.PI * 2
      const r = 160 + (i % 3) * 12
      jelly.position.set(Math.cos(a) * r, terrainHeight(Math.cos(a) * r, Math.sin(a) * r) + 8 + (i % 4), Math.sin(a) * r)
      jelly.scale.setScalar(1.15)
      this.mergeByMaterial(jelly)
      jelly.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (mesh.isMesh) mesh.castShadow = false
      })
      this.jellies.push(jelly)
      this.scene.add(jelly)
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
      const sculpted = this.assets?.clone('wreckage_pod') ?? null
      const g = sculpted ?? createWreck(this.textures, color)
      const y = terrainHeight(x, z)
      g.position.set(x, y + 1.1, z)
      g.rotation.y = fbm(x, z) * 4
      if (sculpted) this.mergeByMaterial(sculpted)
      if (sculpted) {
        const glow = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 10, 10),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 }),
        )
        glow.position.set(0.2, 1.15, 0)
        glow.name = 'beacon'
        const light = new THREE.PointLight(color, 2.6, 16)
        light.position.y = 1.4
        g.add(glow, light)
      }
      this.wrecks.push(g)
      this.scene.add(g)
    }
  }

  private buildLandmarks(): void {
    const sites: { id: Cc0ModelId; x: number; z: number; scale: number; yaw: number; sink: number }[] = [
      { id: 'sea-rock-arch-light', x: 18, z: 22, scale: 2.6, yaw: 0.7, sink: 0.2 },
      { id: 'sea-rock-arch-light', x: -28, z: 16, scale: 2.2, yaw: 2.1, sink: 0.22 },
      { id: 'sea-rock-arch-light', x: 31, z: -18, scale: 2.15, yaw: 1.15, sink: 0.22 },
      { id: 'shipwreck-light', x: 36, z: -24, scale: 1.18, yaw: 0.55, sink: 0.32 },
      { id: 'sunken-ship-bow-light', x: -34, z: -30, scale: 1.35, yaw: -0.8, sink: 0.26 },
      { id: 'underwater-rock-pillar-light', x: 52, z: 8, scale: 3.8, yaw: 0.4, sink: 0.24 },
      { id: 'shipwreck-light', x: 118, z: -42, scale: 0.8, yaw: 1.4, sink: 0.28 },
    ]
    for (const site of sites) {
      const instanced = site.id.includes('rock') || site.id.includes('arch')
      if (instanced && this.cc0?.primitives(site.id)) {
        const item = this.queuePlacement(site.id, site.x, site.z, site.scale, site.yaw, site.sink)
        if (item) this.landmarks.push({ id: site.id, x: site.x, y: item.y, z: site.z })
      } else {
        const tint = site.id.includes('ship') ? 0x5a3c28 : undefined
        const node = this.placeCc0(site.id, site.x, site.z, site.scale, site.yaw, site.sink, tint)
        if (!node) continue
        if (site.id.includes('ship')) {
          node.traverse((child) => {
            const mesh = child as THREE.Mesh
            if (!mesh.isMesh) return
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            for (const mat of mats) {
              const std = mat as THREE.MeshStandardMaterial
              if (!std?.isMeshStandardMaterial) continue
              std.roughness = Math.min(0.92, (std.roughness ?? 0.6) + 0.12)
              std.metalness = Math.max(0.04, (std.metalness ?? 0.1) * 0.7)
            }
          })
        }
        this.landmarks.push({ id: site.id, x: site.x, y: node.position.y, z: site.z })
      }
      if (site.id.includes('ship') || site.id.includes('arch')) {
        this.queuePlacement('coral-fan-purple', site.x + 2.4, site.z + 1.6, 1.7, 0.4, 0.18, 0xd978c8)
        this.queuePlacement('coral-brain-round', site.x - 2.1, site.z - 1.2, 2.0, 1.2, 0.18, 0xffb08a)
      }
    }
    this.flushInstanceBatches()
  }

  private buildFauna(): void {
    const specs: { id: Cc0ModelId; kind: 'shark' | 'manta' | 'whale' | 'orca' | 'octopus'; home: [number, number]; scale: number; yOff: number; radius: number; speed: number; shader: 'shark' | 'manta' | 'whale' | 'octopus' | 'orca' }[] = [
      { id: 'great-white-shark', kind: 'shark', home: [78, 18], scale: 1.15, yOff: 5.5, radius: 22, speed: 0.28, shader: 'shark' },
      { id: 'great-white-shark', kind: 'shark', home: [-70, 64], scale: 1.05, yOff: 6.2, radius: 18, speed: 0.24, shader: 'shark' },
      { id: 'giant-manta-ray', kind: 'manta', home: [22, -36], scale: 1.45, yOff: 7.5, radius: 16, speed: 0.16, shader: 'manta' },
      { id: 'giant-manta-ray', kind: 'manta', home: [-18, 40], scale: 1.25, yOff: 6.8, radius: 14, speed: 0.14, shader: 'manta' },
      { id: 'humpback-whale', kind: 'whale', home: [40, 150], scale: 1.15, yOff: 16, radius: 36, speed: 0.07, shader: 'whale' },
      { id: 'orca-light', kind: 'orca', home: [-90, -110], scale: 1.05, yOff: 10, radius: 26, speed: 0.18, shader: 'orca' },
      { id: 'common-octopus', kind: 'octopus', home: [164, 16], scale: 4.6, yOff: 0.4, radius: 0.2, speed: 0.02, shader: 'octopus' },
      { id: 'common-octopus', kind: 'octopus', home: [-160, 36], scale: 3.1, yOff: 0.35, radius: 0.2, speed: 0.02, shader: 'octopus' },
    ]
    for (const spec of specs) {
      const mesh = this.cc0?.clone(spec.id)
      if (!mesh) continue
      mesh.scale.setScalar(spec.scale)
      applySwimShader(mesh, this.uniforms.time, spec.shader)
      const x = spec.home[0]
      const z = spec.home[1]
      const y = this.sampleHeight(x, z) + spec.yOff
      mesh.position.set(x, y, z)
      if (spec.kind === 'octopus') groundToTerrain(mesh, x, z, this.sampleHeight(x, z), 0.04)
      this.scene.add(mesh)
      this.fauna.push({
        mesh,
        kind: spec.kind,
        home: new THREE.Vector3(x, y, z),
        angle: Math.random() * Math.PI * 2,
        speed: spec.speed,
        radius: spec.radius,
        yOff: spec.yOff,
      })
    }
  }

  private animateFauna(time: number): void {
    if (this.shotFreeze) return
    for (const f of this.fauna) {
      if (f.kind === 'octopus') {
        f.mesh.position.y = this.sampleHeight(f.mesh.position.x, f.mesh.position.z) + f.yOff + Math.sin(time * 1.7) * 0.04
        continue
      }
      f.angle += f.speed * 0.016
      const x = f.home.x + Math.cos(f.angle) * f.radius
      const z = f.home.z + Math.sin(f.angle) * f.radius
      const y = this.sampleHeight(x, z) + f.yOff + Math.sin(time * (f.kind === 'whale' ? 0.6 : 1.1) + f.angle) * (f.kind === 'manta' ? 0.45 : 0.25)
      const next = new THREE.Vector3(
        f.home.x + Math.cos(f.angle + 0.08) * f.radius,
        y,
        f.home.z + Math.sin(f.angle + 0.08) * f.radius,
      )
      f.mesh.position.lerp(new THREE.Vector3(x, y, z), 0.08)
      faceMinusZ(f.mesh, next)
    }
  }

  private makeFishMaterial(color: number, emissive: number, intensity: number): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.38, metalness: 0.08 })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.time
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float swim = sin(uTime * 8.0 + transformed.x * 7.0);
         transformed.z += swim * 0.1 * smoothstep(0.15, -0.45, transformed.x);
         transformed.y += swim * 0.02;`,
      )
    }
    mat.customProgramCacheKey = () => 'fish-swim'
    return mat
  }

  private applyInstancedFishSwim(mat: THREE.Material): void {
    const std = mat as THREE.MeshStandardMaterial
    if (!std?.isMeshStandardMaterial) return
    std.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.time
      shader.vertexShader = `uniform float uTime;\nattribute float aPhase;\n${shader.vertexShader}`
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float tail = smoothstep(-0.02, 0.32, transformed.z);
         transformed.x += sin(uTime * 8.0 + aPhase + transformed.z * 7.0) * 0.08 * tail;
         transformed.y += sin(uTime * 8.0 + aPhase + transformed.z * 6.0) * 0.015 * tail;`,
      )
    }
    std.customProgramCacheKey = () => 'cc0-fish-school'
    std.needsUpdate = true
  }

  private extractBodyMesh(root: THREE.Object3D, hint: string): { geometry: THREE.BufferGeometry; material: THREE.Material } | null {
    root.updateMatrixWorld(true)
    let found: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (found || !mesh.isMesh) return
      const label = `${mesh.name} ${(Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name ?? ''}`
      if (!label.toLowerCase().includes(hint)) return
      const geo = mesh.geometry.clone()
      geo.applyMatrix4(mesh.matrixWorld)
      const mat = Array.isArray(mesh.material) ? mesh.material[0].clone() : mesh.material.clone()
      found = { geometry: geo, material: mat }
    })
    return found
  }

  private schoolMaterialFrom(id: Cc0ModelId, fallback: THREE.Material): THREE.Material {
    const clone = this.cc0?.clone(id)
    if (!clone) return fallback
    let found: THREE.Material | null = null
    clone.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!found && mesh.isMesh) {
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        found = mat.clone()
      }
    })
    return found ?? fallback
  }

  private buildFishSchools(): void {
    const barra = this.cc0?.clone('barramundi-fish')
    const gold = this.cc0?.clone('goldfish-set-three-fish')
    const barraPrim = this.cc0?.primitives('barramundi-fish')?.[0]
    const glowGeo = barraPrim ? barraPrim.geometry.clone() : (barra && extractSchoolGeometry(barra)) || createFishGeometry('glow')
    const goldBody = gold ? this.extractBodyMesh(gold, 'orange') : null
    const saltGeo = goldBody?.geometry || createFishGeometry('salt')
    if (barra) glowGeo.scale(1.85, 1.85, 1.85)
    if (goldBody) saltGeo.scale(8.6, 8.6, 8.6)
    const glowMat = this.schoolMaterialFrom('barramundi-fish', this.makeFishMaterial(0x2ad4ff, 0x0a6a88, 0.22))
    const saltMat = (goldBody?.material as THREE.MeshStandardMaterial | undefined) ?? this.makeFishMaterial(0xff9a2e, 0x662200, 0.08)
    this.applyInstancedFishSwim(glowMat)
    this.applyInstancedFishSwim(saltMat)
    const glowPhases = new Float32Array(40)
    const saltPhases = new Float32Array(28)
    for (let i = 0; i < 40; i++) glowPhases[i] = Math.random() * Math.PI * 2
    for (let i = 0; i < 28; i++) saltPhases[i] = Math.random() * Math.PI * 2
    glowGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(glowPhases, 1))
    saltGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(saltPhases, 1))
    this.glowFish = new THREE.InstancedMesh(glowGeo, glowMat, 40)
    this.saltFish = new THREE.InstancedMesh(saltGeo, saltMat, 28)
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 12 + Math.random() * 40
      this.glowFishState.push({
        x: Math.cos(a) * r,
        y: terrainHeight(Math.cos(a) * r, Math.sin(a) * r) + 3.1,
        z: Math.sin(a) * r,
        a,
        s: randRange(0.85, 1.2),
      })
    }
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 16 + Math.random() * 36
      this.saltFishState.push({
        x: Math.cos(a) * r,
        y: terrainHeight(Math.cos(a) * r, Math.sin(a) * r) + 2.8,
        z: Math.sin(a) * r,
        a,
        s: randRange(0.8, 1.15),
      })
    }
    this.scene.add(this.glowFish, this.saltFish)
    this.koiSchools = this.makeSchoolInstances('koi-set-three-fish', 12, 2.6, this.koiSchoolState, 0)
    this.goldSchools = this.makeSchoolInstances('goldfish-set-three-fish', 12, 8.2, this.goldSchoolState, 0.4)
  }

  private makeSchoolInstances(
    id: Cc0ModelId,
    count: number,
    scale: number,
    state: { x: number; y: number; z: number; a: number; s: number }[],
    yawOff: number,
  ): DynamicInstances | null {
    const prims = this.cc0?.primitives(id)
    if (!prims?.length) return null
    const cloned = prims.map((prim) => ({ geometry: prim.geometry, material: prim.material.clone() }))
    const batch = new DynamicInstances(cloned, count, this.uniforms.time, 'fishX')
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + yawOff
      const r = 12 + (i % 5) * 5
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      state.push({ x, y: this.sampleHeight(x, z) + 3.4, z, a, s: scale })
      batch.setAt(i, x, state[i].y, z, Math.atan2(-Math.cos(a), -Math.sin(a)), scale)
    }
    batch.commit()
    for (const mesh of batch.meshes) this.scene.add(mesh)
    return batch
  }

  private animateInstancedSchools(
    batch: DynamicInstances | null,
    state: { x: number; y: number; z: number; a: number; s: number }[],
    time: number,
    speed: number,
    koi: boolean,
  ): void {
    if (!batch) return
    for (let i = 0; i < state.length; i++) {
      const fish = state[i]
      const a = time * speed + i
      fish.x += Math.cos(a) * 0.01
      fish.z += Math.sin(a * 0.9) * 0.01
      fish.y = this.sampleHeight(fish.x, fish.z) + 3.3 + Math.sin(time + i) * 0.25
      const yaw = Math.atan2(-Math.cos(a), -Math.sin(a))
      batch.setAt(i, fish.x, fish.y, fish.z, yaw, fish.s, Math.sin(time * 2 + i) * (koi ? 0.04 : 0.03))
    }
    batch.commit()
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
      const floor = this.sampleHeight(f.x, f.z) + 1.6
      f.y = THREE.MathUtils.lerp(f.y, floor + 1.8 + Math.sin(time * 1.4 + i) * 0.35, 0.04)
      this.fishDummy.position.set(f.x, f.y, f.z)
      this.fishDummy.rotation.set(0, Math.atan2(-Math.cos(f.a), -Math.sin(f.a * 0.9)), Math.sin(time * 6 + i) * 0.12)
      this.fishDummy.scale.setScalar(f.s)
      this.fishDummy.updateMatrix()
      mesh.setMatrixAt(i, this.fishDummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

export { createFishGeometry }
