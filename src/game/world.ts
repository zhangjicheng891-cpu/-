import * as THREE from 'three'
import { randRange } from './math.ts'
import {
  GRID,
  HeightField,
  WORLD_SIZE,
  districtAt,
  seabedColor,
  terrainHeight,
  DISTRICT_FOG,
  type DistrictId,
} from './worldgen.ts'
import {
  BEAM_FRAG,
  BEAM_VERT,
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
  KINTSUGI_FRAG,
  KINTSUGI_VERT,
} from './shaders.ts'
import { createTextureLibrary, type TextureLibrary } from './textures.ts'
import { loadQuality, settingsFor, type QualitySettings, type QualityTier } from './quality.ts'
import { PostPipeline } from './post.ts'
import { Viewmodel } from './viewmodel.ts'
import type { CityLibrary } from './city.ts'
import {
  CITY_GATE_IDS,
  CITY_MARKET_IDS,
  CITY_PALACE_IDS,
  CITY_TOMB_IDS,
  CITY_TOWER_IDS,
} from './city.ts'
import { applySwimShader, faceMinusZ, type Cc0Library, type Cc0ModelId } from './cc0.ts'
import { ChunkedInstances, geometryBounds, groundedY, type Placement } from './instancing.ts'
import { INSCRIPTIONS } from './lore.ts'

export interface WorldUniforms {
  time: { value: number }
  night: { value: number }
  fogColor: { value: THREE.Color }
  fogDensity: { value: number }
  sunDir: { value: THREE.Vector3 }
  underwater: { value: number }
}

export interface SiteMarker {
  id: string
  kind: 'inscription' | 'fragment' | 'puzzle' | 'base' | 'restore' | 'seal'
  label: string
  x: number
  y: number
  z: number
  radius: number
}

export class World {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer
  readonly height: HeightField
  readonly sun = new THREE.DirectionalLight(0xffe2b0, 1.45)
  readonly hemi = new THREE.HemisphereLight(0xd8c8a0, 0x1a3028, 0.9)
  readonly ambient = new THREE.AmbientLight(0x8aa8a0, 0.34)
  readonly fill = new THREE.PointLight(0xffe6c0, 1.1, 28)
  readonly lantern = new THREE.SpotLight(0xffc878, 0, 36, 0.55, 0.42, 1.05)
  readonly uniforms: WorldUniforms
  readonly textures: TextureLibrary
  readonly city: CityLibrary
  readonly cc0: Cc0Library | null
  readonly viewmodel: Viewmodel
  readonly markers: SiteMarker[] = []
  readonly colliders: THREE.Box3[] = []
  timeOfDay = 0.22
  quality: QualitySettings
  lastTriangles = 0
  lastCalls = 0
  frames = 0
  shotFreeze = false
  siltCover = new Map<string, THREE.Mesh>()
  gateRings: THREE.Group[] = []
  bells: THREE.Group[] = []
  mirrors: THREE.Group[] = []
  mallet: THREE.Group | null = null
  private malletSwing = 0
  beam: THREE.Mesh
  palaceSeal: THREE.Mesh
  tombSeal: THREE.Mesh
  displayRoot = new THREE.Group()
  restoreRoot = new THREE.Group()
  restorePieces: THREE.Group[] = []
  private post: PostPipeline
  private skyMat: THREE.ShaderMaterial
  private water: THREE.Mesh
  private plankton: THREE.Points
  private siltPuffs: THREE.Points
  private shafts: THREE.Mesh[] = []
  private instanceBatches: ChunkedInstances[] = []
  private floraReady = false
  private instancePlacements = new Map<Cc0ModelId, Placement[]>()
  private schools: {
    meshes: THREE.InstancedMesh[]
    fish: { pos: THREE.Vector3; vel: THREE.Vector3; home: THREE.Vector3; scale: number; phase: number }[]
  }[] = []
  private schoolDummy = new THREE.Object3D()
  private jellies: THREE.Group[] = []
  private manta: THREE.Group | null = null
  private sharks: THREE.Group[] = []
  private lanternLights: THREE.PointLight[] = []
  private props: THREE.Object3D[] = []
  private readonly propFrustum = new THREE.Frustum()
  private readonly propProj = new THREE.Matrix4()
  private loadedDistricts = new Set<string>(['base'])
  private districtLoads = new Map<string, Promise<void>>()
  onDistrictProgress: ((text: string, progress: number) => void) | null = null

  constructor(canvas: HTMLCanvasElement, city: CityLibrary, cc0: Cc0Library | null = null) {
    this.city = city
    this.cc0 = cc0
    this.height = new HeightField()
    this.quality = settingsFor(loadQuality())
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.08, 240)
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
    this.renderer.setPixelRatio(this.quality.dpr)
    this.renderer.setSize(window.innerWidth, window.innerHeight, false)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.06
    this.renderer.shadowMap.enabled = false
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.textures = createTextureLibrary()
    this.uniforms = {
      time: { value: 0 },
      night: { value: 0 },
      fogColor: { value: new THREE.Color('#b8924e') },
      fogDensity: { value: 0.013 },
      sunDir: { value: new THREE.Vector3(0.35, 0.82, 0.22) },
      underwater: { value: 1 },
    }

    this.scene.fog = new THREE.FogExp2(0xb8924e, 0.0062)
    this.scene.background = new THREE.Color('#b8924e')
    this.scene.add(this.hemi, this.ambient, this.sun, this.sun.target)
    this.camera.add(this.fill)
    this.fill.position.set(0, 0.3, 0)
    this.sun.position.set(30, 70, 18)
    this.sun.castShadow = false
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.camera.near = 8
    this.sun.shadow.camera.far = 180
    this.sun.shadow.camera.left = -60
    this.sun.shadow.camera.right = 60
    this.sun.shadow.camera.top = 60
    this.sun.shadow.camera.bottom = -60
    this.scene.add(this.camera)
    this.lantern.castShadow = false
    this.camera.add(this.lantern)
    this.lantern.position.set(0.12, -0.08, 0)
    this.lantern.target.position.set(0, 0, -1)
    this.camera.add(this.lantern.target)

    this.skyMat = this.buildSky()
    this.buildEnvironment()
    this.buildSeabed()
    this.water = this.buildWater()
    this.buildShafts()
    this.plankton = this.buildPlankton()
    this.siltPuffs = this.buildSiltPuffs()
    this.placeBase()
    this.beam = this.makeBeam()
    this.palaceSeal = this.makeSeal(0x3a6a58)
    this.tombSeal = this.makeSeal(0x8a3020)
    this.scene.add(this.displayRoot, this.restoreRoot)
    this.viewmodel = new Viewmodel(this.camera, city)
    this.post = new PostPipeline(this.renderer, this.scene, this.camera, this.textures.droplet, this.quality)
    this.buildMarkers()
    this.resize()
  }

  async ensureDistrict(id: DistrictId): Promise<void> {
    if (id === 'rim' || this.loadedDistricts.has(id)) return
    const pending = this.districtLoads.get(id)
    if (pending) return pending
    const task = this.loadDistrict(id)
    this.districtLoads.set(id, task)
    try {
      await task
    } finally {
      this.districtLoads.delete(id)
    }
  }

  private async loadDistrict(id: DistrictId): Promise<void> {
    const report = (text: string, progress: number) => this.onDistrictProgress?.(text, progress)
    if (id === 'gate') {
      await this.city.loadIds(CITY_GATE_IDS, report)
      this.placeGate()
    } else if (id === 'market') {
      await this.city.loadIds(CITY_MARKET_IDS, report)
      this.placeMarket()
    } else if (id === 'palace') {
      await this.city.loadIds(CITY_PALACE_IDS, report)
      this.placePalace()
    } else if (id === 'tower') {
      await this.city.loadIds(CITY_TOWER_IDS, report)
      this.placeTower()
    } else if (id === 'tomb') {
      await this.city.loadIds(CITY_TOMB_IDS, report)
      this.placeTomb()
    }
    this.loadedDistricts.add(id)
    if (!this.floraReady) {
      this.buildOvergrowth()
      this.flushInstances()
      this.floraReady = true
    }
  }

  async preloadSlice(onProgress?: (text: string, progress: number) => void): Promise<void> {
    onProgress?.('正在装载城门牌坊…', 0.72)
    await this.ensureDistrict('gate')
    onProgress?.('城门已可进入，其余城区靠近后再装载', 0.92)
    this.buildFauna()
    this.buildFishSchools()
    onProgress?.('澜城就绪', 1)
  }

  sampleHeight(x: number, z: number): number {
    return this.height.sample(x, z)
  }

  resize(): void {
    const w = Math.max(1, Math.round(window.innerWidth))
    const h = Math.max(1, Math.round(window.innerHeight))
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(this.quality.dpr)
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100dvh'
    this.post.setSize(w, h, this.quality.dpr)
  }

  setQuality(tier: QualityTier): void {
    this.quality = settingsFor(tier)
    this.renderer.shadowMap.enabled = false
    this.sun.castShadow = false
    this.post.applyQuality(this.quality)
    this.plankton.visible = this.quality.particleScale > 0.4
    for (const shaft of this.shafts) shaft.visible = this.quality.godRays > 0
    this.resize()
  }

  updateTitleCamera(time: number): void {
    const y = this.sampleHeight(6, 28) + 5.6
    this.camera.position.set(8 + Math.sin(time * 0.12) * 2.2, y, 30 + Math.cos(time * 0.1) * 1.6)
    this.camera.lookAt(0, this.sampleHeight(0, 16) + 9.2, 14)
  }

  updateAtmosphere(dt: number, camY: number, x: number, z: number): void {
    this.timeOfDay = (this.timeOfDay + dt / 520) % 1
    const sunAngle = this.timeOfDay * Math.PI * 2
    const sunY = Math.sin(sunAngle)
    const night = THREE.MathUtils.clamp(0.12 - sunY, 0, 1)
    this.uniforms.night.value = night
    this.uniforms.sunDir.value.set(Math.cos(sunAngle), Math.max(0.2, sunY), 0.26).normalize()
    this.sun.position.copy(this.uniforms.sunDir.value).multiplyScalar(110)
    this.sun.target.position.set(x, 0, z)
    const district = districtAt(x, z, this.sampleHeight(x, z))
    const palette = DISTRICT_FOG[district]
    const depth = Math.max(0, -camY)
    const fog = new THREE.Color(palette.color)
    fog.lerp(new THREE.Color('#0a1820'), Math.min(0.28, depth * 0.01) + night * 0.28)
    const heightFog = THREE.MathUtils.clamp(0.62 + depth * 0.016, 0.62, 1.08)
    const density = (palette.density * 0.32 + depth * 0.00003) * heightFog
    const underwater = camY < 0.15
    this.uniforms.underwater.value = underwater ? 1 : 0
    this.skyMat.uniforms.uUnderwater.value = underwater ? 1 : 0
    this.uniforms.fogColor.value.copy(fog)
    this.uniforms.fogDensity.value = density
    this.skyMat.uniforms.uFogColor.value.copy(fog)
    const sceneFog = this.scene.fog as THREE.FogExp2
    sceneFog.color.copy(fog)
    sceneFog.density = density
    this.scene.background = fog
    this.water.visible = true
    this.ambient.intensity = district === 'palace' || district === 'tomb' ? 0.34 : 0.46
    this.hemi.intensity = district === 'gate' ? 1.05 : district === 'tomb' ? 0.55 : 0.88
    this.hemi.color.set(0xe6d3b0)
    this.hemi.groundColor.set(district === 'palace' ? 0x4a3a2c : 0x3e4a3c)
    this.fill.intensity = district === 'palace' || district === 'tomb' ? 0.62 : 0.78
    this.sun.intensity = 1.22
    for (const light of this.lanternLights) {
      light.intensity = district === 'palace' || district === 'tomb' || district === 'base' ? 1.05 : 1.05
    }
  }

  updateDecor(dt: number, time: number): void {
    this.uniforms.time.value = time
    this.tickMallet(dt)
    const pos = this.plankton.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, pos.getY(i) + Math.sin(time * 0.4 + i) * 0.002)
    }
    pos.needsUpdate = true
    this.updateFish(dt, time)
    for (const jelly of this.jellies) {
      jelly.position.y += Math.sin(time * 1.2 + jelly.position.x) * 0.004
      jelly.rotation.y += dt * 0.15
    }
    for (let i = 0; i < this.sharks.length; i++) {
      const shark = this.sharks[i]
      if (this.shotFreeze) {
        const sx = i === 0 ? 1.4 : 8.6
        const sz = -18.6 - i * 1.2
        shark.position.set(sx, this.sampleHeight(sx, sz) + 3.35 + i * 0.2, sz)
        shark.rotation.y = i === 0 ? 1.15 : -0.95
        continue
      }
      const a = time * 0.08 + i * 2.1
      const sx = Math.cos(a) * (22 + i * 3)
      const sz = -20 + Math.sin(a) * 14
      shark.position.set(sx, this.sampleHeight(sx, sz) + 4.2 + i * 0.35, sz)
      shark.rotation.y = a + Math.PI * 0.5
    }
    if (this.manta && !this.shotFreeze) {
      const a = time * 0.12
      const mx = Math.cos(a) * 22
      const mz = -8 + Math.sin(a) * 14
      this.manta.position.set(mx, this.sampleHeight(mx, mz) + 5.2, mz)
      faceMinusZ(this.manta, new THREE.Vector3(this.manta.position.x + Math.sin(a), this.manta.position.y, this.manta.position.z + Math.cos(a)))
    } else if (this.manta && this.shotFreeze) {
      this.manta.position.set(-2.4, this.sampleHeight(-2.4, -27.5) + 6.6, -27.5)
      faceMinusZ(this.manta, new THREE.Vector3(1.2, this.sampleHeight(1.2, -28.6) + 6.2, -28.6))
    }
    void dt
  }

  updatePlayView(opts: {
    dt: number
    time: number
    moving: boolean
    tool: 'compass' | 'brush' | 'rubbing' | 'lantern'
    lampOn: boolean
    underwater: boolean
    lowAir: boolean
    brushing?: boolean
    visible?: boolean
  }): void {
    this.viewmodel.update(opts.dt, {
      moving: opts.moving,
      tool: opts.tool,
      lampOn: opts.lampOn,
      visible: opts.visible ?? true,
      time: opts.time,
      brushing: opts.brushing,
    })
    this.lantern.intensity = opts.lampOn ? 5.2 : 0
    this.post.update({
      time: opts.time,
      underwater: opts.underwater,
      lowO2: opts.lowAir,
      crush: false,
      droplet: opts.underwater ? 0.02 : 0,
    })
    const wide = this.camera.aspect > 1.7
    for (const batch of this.instanceBatches) batch.update(this.camera, wide ? 42 : 56, wide ? 28 : 36)
  }

  render(): void {
    const cam = this.camera.position
    const smallCull = this.camera.aspect > 1.7 ? 10 : 18
    this.camera.updateMatrixWorld()
    this.propFrustum.setFromProjectionMatrix(
      this.propProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse),
    )
    const closeup = this.viewmodel.closeupActive
    for (const batch of this.instanceBatches) batch.group.visible = !closeup
    for (const school of this.schools) {
      const insidePalace = cam.z < -58 && cam.z > -74 && Math.abs(cam.x) < 9
      const near = !closeup && !insidePalace && school.fish.some((f) => f.home.distanceTo(cam) < (this.camera.aspect > 1.7 ? 42 : 54))
      for (const mesh of school.meshes) mesh.visible = near
    }
    for (const prop of this.props) {
      if ((prop as THREE.InstancedMesh).isInstancedMesh) {
        prop.visible = true
        continue
      }
      if (prop.userData.skyline) {
        const farBand = prop.position.z < -36
        prop.visible = !closeup && cam.z > 2 && !(farBand && this.camera.aspect > 1.7)
        continue
      }
      const sphere = prop.userData.cullSphere as THREE.Sphere | undefined
      const radius = sphere?.radius ?? 1.2
      const fauna = Boolean(prop.userData.fauna)
      const insidePalace = cam.z < -58 && cam.z > -74 && Math.abs(cam.x) < 9
      if (fauna && insidePalace) {
        prop.visible = false
        continue
      }
      if (closeup && (fauna || prop.position.distanceTo(cam) > 16)) {
        prop.visible = false
        continue
      }
      const gateView = cam.z > 14
      if (gateView && radius > 3.2 && prop.position.distanceTo(cam) > 40) {
        prop.visible = false
        continue
      }
      if (cam.z > 12 && radius > 3.2 && prop.position.distanceTo(cam) > 68) {
        prop.visible = false
        continue
      }
      const cull = closeup ? 18 : fauna ? 42 : radius > 3.2 ? (gateView ? 36 : this.camera.aspect > 1.7 ? 46 : 52) : smallCull
      if (prop.position.distanceTo(cam) - radius >= cull) {
        prop.visible = false
        continue
      }
      prop.visible = !sphere || this.propFrustum.intersectsSphere(sphere)
    }
    this.renderer.info.autoReset = false
    this.renderer.info.reset()
    this.syncRestoreAnchor()
    this.post.render(this.scene, this.camera)
    this.lastTriangles = this.renderer.info.render.triangles
    this.lastCalls = this.renderer.info.render.calls
    this.frames += 1
  }

  setSilt(id: string, remain: number): void {
    const mesh = this.siltCover.get(id)
    if (!mesh) return
    const mat = mesh.material as THREE.MeshStandardMaterial
    mat.opacity = THREE.MathUtils.clamp(remain, 0, 0.92)
    mesh.visible = remain > 0.04
  }

  setGateRings(values: number[]): void {
    this.gateRings.forEach((ring, i) => {
      ring.rotation.z = ((values[i] ?? 0) / 8) * Math.PI * 2
    })
  }

  setMirrors(angles: number[]): void {
    this.mirrors.forEach((mirror, i) => {
      mirror.rotation.y = Math.PI + (angles[i] ?? 0)
    })
  }

  setBeamVisible(on: boolean, hit: boolean): void {
    this.beam.visible = on
    const mat = this.beam.material as THREE.ShaderMaterial
    mat.uniforms.uOpacity.value = hit ? 0.95 : 0.4
    if (this.mirrors.length >= 1) {
      const a = this.mirrors[0].position
      const b = this.palaceSeal.position
      const mid = a.clone().lerp(b, 0.5)
      this.beam.position.copy(mid)
      this.beam.scale.set(1, 1, Math.max(0.2, a.distanceTo(b) / 12))
      this.beam.lookAt(b)
      this.beam.rotateX(Math.PI / 2)
    }
  }

  pickPuzzle(origin: THREE.Vector3, dir: THREE.Vector3): { kind: 'gate' | 'bell' | 'mirror'; index: number } | null {
    const ray = new THREE.Raycaster(origin, dir, 0.1, 12)
    const targets = [...this.gateRings, ...this.bells, ...this.mirrors]
    for (const target of targets) target.updateMatrixWorld(true)
    const hits = ray.intersectObjects(targets, true)
    if (!hits.length) return null
    let obj: THREE.Object3D | null = hits[0].object
    while (obj && !obj.userData.puzzle) obj = obj.parent
    if (!obj?.userData.puzzle) return null
    return { kind: obj.userData.puzzle, index: obj.userData.index ?? 0 }
  }

  swingBell(index: number, time: number): void {
    const bell = this.bells[index]
    if (!bell) return
    bell.rotation.z = Math.sin(time * 18) * 0.18
    this.malletSwing = 1
    if (this.mallet) {
      this.mallet.position.x = bell.position.x
      this.mallet.position.z = bell.position.z + 0.55
      this.mallet.rotation.x = -0.9
    }
  }

  tickMallet(dt: number): void {
    if (!this.mallet || this.malletSwing <= 0) return
    this.malletSwing = Math.max(0, this.malletSwing - dt * 2.4)
    this.mallet.rotation.x = -0.2 - Math.sin((1 - this.malletSwing) * Math.PI) * 0.9
  }

  pickRestorePiece(origin: THREE.Vector3, dir: THREE.Vector3): number {
    const ray = new THREE.Raycaster(origin, dir, 0.05, 4)
    const hits = ray.intersectObjects(this.restorePieces, true)
    if (!hits.length) return -1
    let obj: THREE.Object3D | null = hits[0].object
    while (obj && !this.restorePieces.includes(obj as THREE.Group)) obj = obj.parent
    return obj ? this.restorePieces.indexOf(obj as THREE.Group) : -1
  }

  setSeals(palaceOpen: boolean, tombOpen: boolean): void {
    this.palaceSeal.visible = !palaceOpen
    this.tombSeal.visible = !tombOpen
  }

  showRestorePieces(turns: Record<string, number>, assembled = false): void {
    this.restoreRoot.clear()
    this.restorePieces = []
    const ids = ['fragment_ding', 'fragment_ding_b', 'fragment_ding_c', 'fragment_vase', 'fragment_bi']
    ids.forEach((id, i) => {
      const source = this.city.clone(id) ?? new THREE.Group()
      if (source.children.length === 0) {
        source.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.22, 0.18),
            new THREE.MeshStandardMaterial({ color: 0xc4a060, metalness: 0.7, roughness: 0.35 }),
          ),
        )
      }
      source.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(source)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      const maxDim = Math.max(size.x, size.y, size.z, 0.001)
      source.position.sub(center)
      const piece = new THREE.Group()
      piece.userData.restoreId = id
      piece.add(source)
      piece.position.set(-0.36 + (i % 3) * 0.34, 0.2 - Math.floor(i / 3) * 0.32, -0.96)
      const yaw = ((turns[id] ?? 18) * Math.PI) / 180
      const pitch = ((turns[`${id}-x`] ?? 62) * Math.PI) / 180
      piece.rotation.y = yaw
      piece.rotation.x = pitch
      piece.scale.setScalar(0.3 / maxDim)
      piece.frustumCulled = false
      const snapped =
        Math.abs((((turns[id] ?? 40) % 360) + 360) % 360) < 14 &&
        Math.abs((((turns[`${id}-x`] ?? 18) % 360) + 360) % 360) < 16
      const metal = id.includes('bi') ? 0.08 : id.includes('vase') ? 0.18 : 0.78
      piece.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        const src = mesh.material
        const cloned = Array.isArray(src) ? src.map((mat) => mat.clone()) : src.clone()
        const apply = (mat: THREE.Material) => {
          const std = mat as THREE.MeshStandardMaterial
          std.fog = false
          std.depthTest = false
          std.side = THREE.DoubleSide
          std.envMapIntensity = 0.7
          if (std.isMeshStandardMaterial) {
            std.emissive = new THREE.Color(0x000000)
            std.emissiveIntensity = 0
            if (/fracture/i.test(std.name)) {
              std.map = null
              std.normalMap = null
              std.color = new THREE.Color(0xc8b898)
              std.metalness = 0.06
              std.roughness = 0.72
              std.transparent = false
              std.opacity = 1
            } else if (id.includes('bi') && !/fracture/i.test(std.name)) {
              std.map = null
              std.normalMap = null
              std.roughnessMap = null
              std.metalnessMap = null
              std.color = new THREE.Color(0x1a6e42)
              std.metalness = 0.04
              std.roughness = 0.28
              std.transparent = false
              std.opacity = 1
            } else {
              std.color = new THREE.Color(id.includes('vase') ? 0x5e947c : id.includes('bi') ? 0x1a6e42 : 0x6e4a22)
              std.metalness = id.includes('ding') ? 0.82 : metal
              std.roughness = id.includes('vase') ? 0.18 : id.includes('bi') ? 0.24 : 0.32
              std.transparent = false
              std.opacity = 1
            }
          }
          std.needsUpdate = true
        }
        if (Array.isArray(cloned)) cloned.forEach(apply)
        else apply(cloned)
        mesh.material = cloned
        mesh.renderOrder = 80
        mesh.frustumCulled = false
      })
      if (snapped || assembled) {
        const glow = new THREE.Mesh(
          new THREE.TorusGeometry(0.15, 0.004, 6, 20),
          new THREE.MeshBasicMaterial({
            color: 0xc9a24a,
            transparent: true,
            opacity: 0.55,
            depthTest: false,
            toneMapped: true,
            fog: false,
          }),
        )
        glow.rotation.x = Math.PI / 2
        glow.renderOrder = 81
        piece.add(glow)
      }
      this.restoreRoot.add(piece)
      this.restorePieces.push(piece)
    })
    if (assembled) {
      const seam = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.012, 8, 28),
        new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uGlow: { value: 1 } },
          vertexShader: KINTSUGI_VERT,
          fragmentShader: KINTSUGI_FRAG,
          transparent: true,
          depthWrite: false,
        }),
      )
      seam.position.set(-0.3, -0.05, -1.05)
      this.restoreRoot.add(seam)
    }
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.1),
      new THREE.ShaderMaterial({
        uniforms: {},
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying vec2 vUv; void main(){ vec2 p = vUv - vec2(0.46, 0.58); float r = length(p * vec2(1.05, 0.9)); vec3 c = mix(vec3(0.86, 0.82, 0.76), vec3(0.46, 0.42, 0.38), smoothstep(0.02, 0.78, r)); float floor = smoothstep(0.42, 0.18, vUv.y); c = mix(c, vec3(0.62, 0.58, 0.52), floor * 0.55); gl_FragColor = vec4(c, 1.0); }',
        fog: false,
        depthTest: false,
      }),
    )
    backdrop.position.set(-0.08, 0.04, -1.32)
    backdrop.renderOrder = 70
    this.restoreRoot.add(backdrop)
    const key = new THREE.PointLight(0xffe6c8, 0.92, 3.4, 1.6)
    key.position.set(0.22, 0.28, -0.38)
    this.restoreRoot.add(key)
    const fill = new THREE.PointLight(0xd8c8b0, 0.55, 3.0, 1.8)
    fill.position.set(-0.3, 0.05, -0.55)
    this.restoreRoot.add(fill)
    const rim = new THREE.PointLight(0xc8d0c4, 0.45, 2.6, 1.8)
    rim.position.set(-0.18, 0.16, -0.82)
    this.restoreRoot.add(rim)
    this.restoreRoot.visible = true
    if (this.restoreRoot.parent !== this.scene) this.scene.add(this.restoreRoot)
    this.syncRestoreAnchor()
  }

  syncRestoreAnchor(): void {
    if (!this.restoreRoot.visible) return
    this.camera.updateMatrixWorld(true)
    this.restoreRoot.position.copy(this.camera.position)
    this.restoreRoot.quaternion.copy(this.camera.quaternion)
    this.restoreRoot.translateX(-0.12)
    this.restoreRoot.translateY(-0.06)
    this.restoreRoot.updateMatrixWorld(true)
  }

  hideRestorePieces(): void {
    this.restoreRoot.visible = false
    this.restoreRoot.clear()
    if (this.restoreRoot.parent !== this.scene) this.scene.add(this.restoreRoot)
  }

  showRestored(ids: string[]): void {
    this.displayRoot.clear()
    ids.forEach((id, i) => {
      const model =
        id === 'ding' ? this.city.clone('ding') : id === 'vase' ? this.city.clone('celadon_vase') : this.city.clone('jade_bi')
      if (!model) return
      model.position.set(-1.1 + i * 1.1, 1.15, 0)
      model.scale.setScalar(0.55)
      this.displayRoot.add(model)
    })
  }

  private buildSky(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: this.uniforms.sunDir,
        uNight: this.uniforms.night,
        uHorizon: { value: new THREE.Color('#d8b878') },
        uZenith: { value: new THREE.Color('#3a6a88') },
        uFogColor: this.uniforms.fogColor,
        uUnderwater: this.uniforms.underwater,
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    })
    const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), mat)
    this.scene.add(sky)
    return mat
  }

  private buildEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envScene = new THREE.Scene()
    envScene.add(new THREE.HemisphereLight(0xd8c8a0, 0x1a3028, 1))
    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture
    this.scene.environmentIntensity = 0.48
    pmrem.dispose()
  }

  private buildSeabed(): void {
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID, GRID)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const h = terrainHeight(x, z)
      pos.setY(i, h)
      const c = seabedColor(x, z, h)
      colors[i * 3] = c[0]
      colors[i * 3 + 1] = c[1]
      colors[i * 3 + 2] = c[2]
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    const sand = this.cc0?.textures?.sand
    const rock = this.cc0?.textures?.rock
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.time,
        uSunDir: this.uniforms.sunDir,
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uCaustic: { value: 0.85 },
        uNight: this.uniforms.night,
        uSandMap: { value: sand?.map ?? this.textures.sand.map },
        uSandNormal: { value: sand?.normalMap ?? this.textures.sand.normalMap },
        uSandRough: { value: sand?.roughnessMap ?? this.textures.sand.roughnessMap },
        uSandAo: { value: sand?.aoMap ?? this.textures.sand.roughnessMap },
        uRockMap: { value: rock?.map ?? this.textures.rock.map },
        uRockNormal: { value: rock?.normalMap ?? this.textures.rock.normalMap },
        uRockRough: { value: rock?.roughnessMap ?? this.textures.rock.roughnessMap },
        uRockAo: { value: rock?.aoMap ?? this.textures.rock.roughnessMap },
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
        uDeepColor: { value: new THREE.Color('#1a4a52') },
        uShallowColor: { value: new THREE.Color('#8ec8b4') },
        uFogColor: this.uniforms.fogColor,
        uFogDensity: this.uniforms.fogDensity,
        uNight: this.uniforms.night,
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(420, 420, 96, 96), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = 0
    this.scene.add(mesh)
    return mesh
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
    for (let i = 0; i < this.quality.godRays; i++) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 2.4, 22, 8, 1, true), mat)
      const palace = i < 4
      const gate = i >= 4 && i < 7
      shaft.position.set(
        palace ? -1.8 + i * 1.2 : gate ? -3.2 + (i - 4) * 3.2 : randRange(-18, 18),
        palace ? this.sampleHeight(0, -67.4) + 3.1 : gate ? 5.2 : -8,
        palace ? -67.6 : gate ? 10.5 - (i - 4) * 5.5 : randRange(-10, 30),
      )
      if (palace) shaft.scale.set(0.08, 0.06, 0.08)
      if (gate) shaft.scale.set(3.15, 2.35, 3.15)
      this.shafts.push(shaft)
      this.scene.add(shaft)
    }
    if (this.quality.godRays > 0) {
      for (let i = 0; i < 2; i++) {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 3.2, 24, 8, 1, true), mat)
        shaft.position.set(-1.6 + i * 3.4, 6.4, 2 - i * 10)
        shaft.scale.set(0.85, 1.05, 0.85)
        this.shafts.push(shaft)
        this.scene.add(shaft)
      }
    }
  }

  private placeSkyline(): void {
    const node = this.city.clone('skyline')
    if (!node) return
    node.position.set(0, this.sampleHeight(0, -28) + 2.2, -26)
    node.scale.setScalar(1.72)
    node.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.material = new THREE.MeshBasicMaterial({ color: 0x2c4a54, fog: true })
      mesh.renderOrder = -2
    })
    const far = this.city.clone('skyline')
    if (far) {
      far.position.set(2.4, this.sampleHeight(2.4, -48) + 1.1, -46)
      far.scale.setScalar(2.35)
      far.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.material = new THREE.MeshBasicMaterial({ color: 0x1c343c, fog: true })
        mesh.renderOrder = -3
      })
      far.userData.skyline = true
      far.userData.cullSphere = new THREE.Sphere(new THREE.Vector3(2.4, 8, -46), 62)
      this.scene.add(far)
      this.props.push(far)
    }
    node.userData.skyline = true
    node.userData.cullSphere = new THREE.Sphere(new THREE.Vector3(0, 10, -26), 54)
    this.scene.add(node)
    this.props.push(node)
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

  private buildPlankton(): THREE.Points {
    const count = Math.round(380 * this.quality.particleScale)
    const points = this.makePoints(count, this.textures.plankton, 0xe8d8b0, 0.26, (i, pos, sizes, phases) => {
      pos[i * 3] = randRange(-70, 70)
      pos[i * 3 + 1] = randRange(-26, -1)
      pos[i * 3 + 2] = randRange(-100, 50)
      sizes[i] = randRange(0.03, 0.08)
      phases[i] = Math.random() * Math.PI * 2
    })
    this.scene.add(points)
    return points
  }

  private buildSiltPuffs(): THREE.Points {
    const points = this.makePoints(48, this.textures.plankton, 0xc8b48a, 0.0, (i, pos, sizes, phases) => {
      pos[i * 3] = 0
      pos[i * 3 + 1] = -40
      pos[i * 3 + 2] = 0
      sizes[i] = 0.04 + (i % 5) * 0.01
      phases[i] = i
    })
    this.scene.add(points)
    return points
  }

  puffSilt(x: number, y: number, z: number): void {
    const pos = this.siltPuffs.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, x + randRange(-0.25, 0.25), y + randRange(-0.1, 0.3), z + randRange(-0.25, 0.25))
    }
    pos.needsUpdate = true
    const mat = this.siltPuffs.material as THREE.ShaderMaterial
    mat.uniforms.uOpacity.value = 0.55
  }

  private placeClone(id: string, x: number, z: number, yaw = 0, scale = 1, yOff = 0): THREE.Group | null {
    const node = this.city.clone(id)
    if (!node) return null
    const y = this.sampleHeight(x, z) + yOff
    node.position.set(x, y, z)
    node.rotation.y = yaw
    node.scale.setScalar(scale)
    this.scene.add(node)
    this.props.push(node)
    node.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(node)
    const sphere = new THREE.Sphere()
    box.getBoundingSphere(sphere)
    node.userData.cullSphere = sphere
    if (id !== 'palace_hall' && id !== 'hall_xieshan' && id !== 'hall_wudian' && box.max.y - box.min.y > 1.4) {
      this.colliders.push(box)
    }
    return node
  }

  private addLantern(x: number, z: number, yOff = 2.4, color = 0xffb060): void {
    const lamp = this.city.clone('lantern')
    const y = this.sampleHeight(x, z) + yOff
    if (lamp) {
      lamp.position.set(x, y, z)
      lamp.userData.cullSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), 1.4)
      this.scene.add(lamp)
      this.props.push(lamp)
    }
    const light = new THREE.PointLight(color, 1.8, 14, 1.6)
    light.position.set(x, y, z)
    this.scene.add(light)
    this.lanternLights.push(light)
  }

  private addSilt(id: string, x: number, z: number, w = 1.4, h = 1.8): void {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        color: 0x6a5a40,
        roughness: 0.95,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }),
    )
    mesh.position.set(x, this.sampleHeight(x, z) + 1.5, z + 0.18)
    this.scene.add(mesh)
    this.siltCover.set(id, mesh)
  }

  private placeBase(): void {
    this.placeClone('research_junk', 0, 46, 0.1, 1.15, 7.6)
    this.placeClone('diving_bell', 3.4, 42, 0, 1, 0.2)
    const table = this.placeClone('restoration_table', -3.2, 45.2, 0.2, 1, 8.55)
    const shelf = this.placeClone('museum_shelf', 3.4, 45.4, -0.2, 1, 8.55)
    if (table) this.displayRoot.position.copy(table.position)
    if (shelf) {
      this.displayRoot.position.set(3.4, this.sampleHeight(3.4, 45.4) + 8.55, 45.4)
    }
    this.addLantern(-2.2, 46.4, 10.2)
    this.addLantern(2.4, 46.2, 10.2)
    this.addLantern(0.2, 42.2, 3.2, 0xffd090)
    this.placeClone('stele', 5.6, 36.5, 0.4, 0.72)
    this.addSilt('sluice-tablet', 5.6, 36.5, 1.1, 1.4)
    for (const z of [38, 33, 28, 23, 18]) {
      this.addLantern(z % 2 === 0 ? -1.6 : 1.6, z, 2.6, 0xffc878)
    }
  }

  private placeGate(): void {
    this.placeClone('paifang', 0, 16, Math.PI, 1.15)
    this.placeClone('city_wall', -12, 12, 0.08, 1)
    this.placeClone('city_wall', 12, 12, -0.08, 1)
    this.placeClone('stone_lion', -5.4, 11.2, 0.2, 1.15)
    this.placeClone('stone_lion', 5.4, 11.2, -0.2, 1.15)
    this.placeClone('stele', 0, 13.4, Math.PI, 1)
    this.placeClone('hall_xieshan', -16, 6, Math.PI + 0.15, 0.85)
    this.placeSkyline()
    this.addSilt('gate-stele', 0, 13.4)
    this.addSilt('lion-base', -5.4, 11.2, 1.1, 0.8)
    for (let i = 0; i < 3; i++) {
      const ring = this.city.clone('bagua_ring') ?? new THREE.Group()
      ring.position.set(-2.2 + i * 2.2, this.sampleHeight(-2.2 + i * 2.2, 8.4) + 2.15, 8.4)
      ring.scale.setScalar(1.05)
      ring.userData.puzzle = 'gate'
      ring.userData.index = i
      this.scene.add(ring)
      this.gateRings.push(ring)
    }
    this.addLantern(-3.2, 16.4, 4.6)
    this.addLantern(3.2, 16.4, 4.6)
  }

  private placeMarket(): void {
    this.placeClone('stone_bridge', 0, -26, 0, 1.05)
    this.placeClone('hall_xieshan', -12, -18, Math.PI + 0.08, 0.9)
    this.placeClone('hall_xieshan', 12, -20, Math.PI - 0.12, 0.88)
    this.placeClone('stele', -8, -16, Math.PI, 0.95)
    this.placeClone('stele', 4, -28.6, 0, 0.9)
    this.addSilt('market-wall', -8, -16)
    this.addSilt('bridge-rail', 4, -28.6)
    this.scatterTiles(-10, -22, 18)
    this.scatterCoins(-7.2, -15.2, 18)
    this.scatterCoins(-3.5, -22, 14)
    this.addLantern(-6, -18, 3.4)
    this.addLantern(7, -21, 3.4)
  }

  private placePalace(): void {
    this.placeClone('palace_gate', 0, -52, Math.PI, 1.05)
    this.placeClone('palace_hall', 0, -66, Math.PI, 1.0)
    this.placeClone('stele', 0, -54.5, 0, 1)
    this.placeClone('ding', 6.2, -68, 0.3, 1)
    this.addSilt('palace-screen', 0, -54.5)
    this.addSilt('palace-ding', 6.2, -68, 1.2, 1.1)
    for (let i = 0; i < 3; i++) {
      const mirror = this.city.clone('bronze_mirror') ?? new THREE.Group()
      mirror.position.set(-3.2 + i * 3.2, this.sampleHeight(-3.2 + i * 3.2, -63.5) + 0.02, -63.5)
      mirror.rotation.y = Math.PI
      mirror.userData.puzzle = 'mirror'
      mirror.userData.index = i
      this.scene.add(mirror)
      this.mirrors.push(mirror)
    }
    this.palaceSeal.position.set(0, this.sampleHeight(0, -69.4) + 1.55, -69.4)
    this.scene.add(this.palaceSeal)
    this.beam.position.set(-6, this.sampleHeight(-6, -60) + 1.6, -60)
    this.scene.add(this.beam)
    this.addLantern(-5, -64, 3.8, 0xffc070)
    this.addLantern(5, -64, 3.8, 0xffc070)
    this.addLantern(0, -70, 4.4, 0xffa050)
    const throneKey = new THREE.SpotLight(0xe8c8a0, 1.45, 16, 0.42, 0.48, 1.2)
    throneKey.position.set(0.2, this.sampleHeight(0, -66) + 4.8, -63.6)
    throneKey.target.position.set(0, this.sampleHeight(0, -69.2) + 1.85, -69.2)
    this.scene.add(throneKey, throneKey.target)
    const eaveFill = new THREE.HemisphereLight(0xffe8cc, 0x7a6848, 0.48)
    this.scene.add(eaveFill)
    const altarWarm = new THREE.PointLight(0xffc890, 0.85, 12, 1.6)
    altarWarm.position.set(0.15, this.sampleHeight(0.15, -68.6) + 2.05, -68.6)
    this.scene.add(altarWarm)
    this.lanternLights.push(altarWarm)
    const sealKey = new THREE.PointLight(0xffe0b0, 1.35, 6, 1.4)
    sealKey.position.set(0, this.sampleHeight(0, -69.2) + 2.15, -68.7)
    this.scene.add(sealKey)
    this.lanternLights.push(sealKey)
  }

  private placeTower(): void {
    this.placeClone('pagoda', 34, -36, 0, 0.92)
    this.placeClone('bell_tower', 28, -42, 0.2, 1)
    this.placeClone('stele', 34, -36.8, 0.4, 0.85)
    this.placeClone('bell_rack', 27.9, -41.2, 0, 1)
    this.addSilt('tower-mural', 34, -36.8)
    const bellScale = [1.28, 1.14, 1.0, 0.88, 0.76]
    for (let i = 0; i < 5; i++) {
      const bell = this.city.clone('bronze_bell') ?? new THREE.Group()
      const scale = bellScale[i] ?? 1
      bell.scale.setScalar(scale)
      bell.position.set(25.2 + i * 1.35, this.sampleHeight(25.2 + i * 1.35, -42) + 1.55, -41.2)
      bell.userData.puzzle = 'bell'
      bell.userData.index = i
      this.scene.add(bell)
      this.bells.push(bell)
    }
    const mallet = this.city.clone('mallet')
    if (mallet) {
      mallet.position.set(27.9, this.sampleHeight(27.9, -40.2) + 1.1, -40.2)
      mallet.userData.mallet = true
      this.scene.add(mallet)
      this.mallet = mallet
    }
    this.addLantern(30, -40, 4.2)
  }

  private placeTomb(): void {
    this.placeClone('stele', 0, -92, 0, 1.05)
    this.addSilt('tomb-epitaph', 0, -92)
    this.tombSeal.position.set(0, this.sampleHeight(0, -98) + 2.0, -98)
    this.scene.add(this.tombSeal)
    this.addLantern(-2.4, -94, 2.6, 0xff6040)
    this.addLantern(2.4, -94, 2.6, 0xff6040)
    const candle = new THREE.PointLight(0xff7040, 2.2, 16, 1.5)
    candle.position.set(0, this.sampleHeight(0, -96) + 2.2, -96)
    this.scene.add(candle)
    this.lanternLights.push(candle)
  }

  private scatterTiles(x: number, z: number, n: number): void {
    const src = this.city.clone('roof_tile')
    if (!src) return
    let geo: THREE.BufferGeometry | null = null
    let mat: THREE.Material | null = null
    src.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || geo) return
      geo = mesh.geometry
      mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    })
    if (!geo || !mat) return
    const inst = new THREE.InstancedMesh(geo, mat, n)
    const dummy = new THREE.Object3D()
    for (let i = 0; i < n; i++) {
      const px = x + randRange(-8, 8)
      const pz = z + randRange(-8, 8)
      dummy.position.set(px, this.sampleHeight(px, pz) + 0.05, pz)
      dummy.rotation.set(randRange(-0.4, 0.4), randRange(0, Math.PI * 2), randRange(-0.3, 0.3))
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
    this.scene.add(inst)
    this.props.push(inst)
  }

  private scatterCoins(x: number, z: number, n: number): void {
    const geo = new THREE.CylinderGeometry(0.08, 0.08, 0.01, 12)
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a7040, metalness: 0.72, roughness: 0.46 })
    const inst = new THREE.InstancedMesh(geo, mat, n)
    const hole = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.04, 0.012, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 0.9 }),
      n,
    )
    const dummy = new THREE.Object3D()
    for (let i = 0; i < n; i++) {
      const px = x + randRange(-7, 7)
      const pz = z + randRange(-7, 7)
      const y = this.sampleHeight(px, pz) + 0.03
      dummy.position.set(px, y, pz)
      dummy.rotation.set(randRange(-0.2, 0.2), randRange(0, Math.PI * 2), randRange(-0.15, 0.15))
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
      dummy.position.y = y + 0.002
      dummy.updateMatrix()
      hole.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
    hole.instanceMatrix.needsUpdate = true
    this.scene.add(inst, hole)
    this.props.push(inst, hole)
  }

  private queueFlora(id: Cc0ModelId, x: number, z: number, scale: number, yaw: number): void {
    const list = this.instancePlacements.get(id) ?? []
    const y = groundedY(this.sampleHeight(x, z), scale, geometryBounds(this.cc0?.primitives(id) ?? []), 0.12)
    list.push({ x, y, z, yaw, scale, phase: Math.random() * Math.PI * 2 })
    this.instancePlacements.set(id, list)
  }

  private buildOvergrowth(): void {
    if (!this.cc0) return
    const spots: [number, number][] = [
      [-4, 12],
      [5, 10],
      [-11, -17],
      [10, -19],
      [2, -27],
      [-3, -54],
      [4, -67],
      [32, -38],
      [1, -93],
    ]
    for (const [x, z] of spots) {
      this.queueFlora('coral-branch', x + 1.2, z + 0.6, randRange(0.35, 0.55), randRange(0, 6))
      this.queueFlora('seaweed', x - 1.1, z - 0.4, randRange(0.4, 0.7), randRange(0, 6))
      this.queueFlora('coral-fan-purple', x + 0.4, z - 1.2, randRange(0.3, 0.5), randRange(0, 6))
    }
  }

  private flushInstances(): void {
    if (!this.cc0) return
    for (const [id, placements] of this.instancePlacements) {
      const prims = this.cc0.primitives(id)
      if (!prims || placements.length === 0) continue
      const batch = new ChunkedInstances(prims, placements, {
        chunkSize: 28,
        anim: id.includes('kelp') || id.includes('seaweed') ? 'kelp' : 'none',
        time: this.uniforms.time,
      })
      this.scene.add(batch.group)
      this.instanceBatches.push(batch)
    }
    this.instancePlacements.clear()
  }

  private buildFishSchools(): void {
    this.instanceSchool(() => this.city.clone('silver_fish'), 22, 3.2, -17.5, 0.62)
    this.instanceSchool(() => this.city.clone('silver_fish'), 18, 6.4, -15.2, 0.56)
    this.instanceSchool(() => this.city.clone('silver_fish'), 16, 4, 6, 0.50)
    this.instanceSchool(() => this.city.clone('silver_fish'), 18, -2.4, -4.5, 0.48)
    this.instanceSchool(() => this.city.clone('silver_fish'), 16, 2, -48, 0.66)
    this.instanceSchool(() => this.city.clone('silver_fish'), 16, 0, -62, 0.60)
    this.instanceSchool(() => this.city.clone('silver_fish'), 18, -1.2, 4.5, 0.58)
  }

  private mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
    const positions: number[] = []
    const normals: number[] = []
    const colors: number[] = []
    for (const geo of geos) {
      const p = geo.getAttribute('position')
      const nrm = geo.getAttribute('normal')
      const col = geo.getAttribute('color')
      const idx = geo.getIndex()
      const push = (vi: number) => {
        positions.push(p.getX(vi), p.getY(vi), p.getZ(vi))
        if (nrm) normals.push(nrm.getX(vi), nrm.getY(vi), nrm.getZ(vi))
        else normals.push(0, 1, 0)
        if (col) colors.push(col.getX(vi), col.getY(vi), col.getZ(vi))
      }
      if (idx) for (let i = 0; i < idx.count; i++) push(idx.getX(i))
      else for (let i = 0; i < p.count; i++) push(i)
    }
    if (!positions.length) return null
    const merged = new THREE.BufferGeometry()
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    if (colors.length === positions.length) merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    merged.computeBoundingSphere()
    return merged
  }

  private instanceSchool(make: () => THREE.Group | null, n: number, cx: number, cz: number, scale: number): void {
    const src = make()
    if (!src) return
    src.updateMatrixWorld(true)
    const meshes: THREE.InstancedMesh[] = []
    const geos: THREE.BufferGeometry[] = []
    src.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      const geo = mesh.geometry.clone()
      geo.applyMatrix4(mesh.matrixWorld)
      geos.push(geo)
    })
    const schoolMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: geos.some((geo) => Boolean(geo.getAttribute('color'))),
      metalness: 0.34,
      roughness: 0.32,
    })
    for (const mat of [schoolMat]) {
      const merged = geos.length === 1 ? geos[0] : this.mergeGeometries(geos)
      if (!merged) continue
      const inst = new THREE.InstancedMesh(merged, mat, n)
      inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3)
      inst.frustumCulled = false
      inst.castShadow = false
      inst.receiveShadow = false
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.scene.add(inst)
      meshes.push(inst)
    }
    const fish = []
    for (let i = 0; i < n; i++) {
      const home = new THREE.Vector3(cx + randRange(-3.4, 3.4), this.sampleHeight(cx, cz) + randRange(1.6, 2.8), cz + randRange(-3.4, 3.4))
      fish.push({
        pos: home.clone(),
        vel: new THREE.Vector3(randRange(-0.4, 0.4), 0, randRange(-0.4, 0.4)),
        home,
        scale: scale * randRange(0.72, 1.28),
        phase: Math.random() * Math.PI * 2,
      })
    }
    this.schools.push({ meshes, fish })
    this.updateFish(0, 0)
  }

  private updateFish(dt: number, time: number): void {
    const step = Math.min(dt, 0.05)
    for (const school of this.schools) {
      const center = new THREE.Vector3()
      const avgVel = new THREE.Vector3()
      for (const f of school.fish) {
        center.add(f.pos)
        avgVel.add(f.vel)
      }
      center.multiplyScalar(1 / Math.max(1, school.fish.length))
      avgVel.multiplyScalar(1 / Math.max(1, school.fish.length))
      for (let i = 0; i < school.fish.length; i++) {
        const f = school.fish[i]
        const cohesion = center.clone().sub(f.pos).multiplyScalar(0.35)
        const align = avgVel.clone().sub(f.vel).multiplyScalar(0.45)
        const sep = new THREE.Vector3()
        for (let j = 0; j < school.fish.length; j++) {
          if (i === j) continue
          const d = f.pos.distanceTo(school.fish[j].pos)
          if (d < 0.72 && d > 1e-4) sep.add(f.pos.clone().sub(school.fish[j].pos).multiplyScalar((0.72 - d) / d))
        }
        const wave = Math.sin(time * 0.55 + f.home.x * 0.18 + f.phase * 0.35) * 0.72
        const turn = new THREE.Vector3(-f.vel.z, 0, f.vel.x).multiplyScalar(wave)
        const homePull = f.home.clone().sub(f.pos).multiplyScalar(0.18)
        f.vel.add(cohesion.add(align).add(sep).add(turn).add(homePull).multiplyScalar(step))
        if (f.vel.length() > 1.15) f.vel.setLength(1.15)
        if (f.vel.length() < 0.28) f.vel.setLength(0.28)
        f.pos.addScaledVector(f.vel, step)
        f.pos.y = f.home.y + Math.sin(time * 1.4 + f.phase) * 0.18
        const heading = Math.atan2(f.vel.x, f.vel.z)
        this.schoolDummy.position.copy(f.pos)
        this.schoolDummy.rotation.set(0, heading, Math.sin(time * 6 + f.phase) * 0.12)
        this.schoolDummy.scale.setScalar(f.scale)
        this.schoolDummy.updateMatrix()
        const dist = f.pos.distanceTo(this.camera.position)
        const tint = THREE.MathUtils.clamp(1 - dist / 52, 0.28, 1)
        for (const mesh of school.meshes) {
          mesh.setMatrixAt(i, this.schoolDummy.matrix)
          mesh.setColorAt(i, new THREE.Color(0.62 + 0.28 * tint, 0.74 + 0.18 * tint, 0.82 + 0.12 * tint))
        }
      }
      for (const mesh of school.meshes) {
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    }
  }

  private buildFauna(): void {
    for (let i = 0; i < 7; i++) {
      const jelly = this.city.clone('jellyfish') ?? new THREE.Group()
      jelly.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        const mat = mesh.material as THREE.MeshStandardMaterial
        if (mat?.isMeshStandardMaterial) {
          mat.transparent = true
          mat.opacity = 0.48
          mat.depthWrite = false
          mat.emissive = new THREE.Color(0x3a6a78)
          mat.emissiveIntensity = 0.35
        }
      })
      jelly.scale.setScalar(randRange(0.7, 1.15))
      jelly.position.set(randRange(-16, 16), randRange(2.2, 5.4), randRange(-40, 10))
      jelly.userData.cullSphere = new THREE.Sphere(jelly.position.clone(), 1.2)
      this.scene.add(jelly)
      this.props.push(jelly)
      this.jellies.push(jelly)
    }
    const manta = this.cc0?.clone('giant-manta-ray')
    if (manta) {
      applySwimShader(manta, this.uniforms.time, 'manta')
      manta.scale.setScalar(2.15)
      manta.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        const mat = mesh.material as THREE.MeshStandardMaterial
        if (mat?.isMeshStandardMaterial) {
          mat.color = new THREE.Color(0x1a2830)
          mat.roughness = 0.62
        }
      })
      this.scene.add(manta)
      this.props.push(manta)
      manta.userData.fauna = true
      manta.userData.cullSphere = new THREE.Sphere(new THREE.Vector3(0, 6, -8), 36)
      this.manta = manta
    }
    for (let i = 0; i < 2; i++) {
      const shark = this.city.clone('reef_shark')
      if (!shark) continue
      shark.scale.setScalar(7.2)
      shark.position.set(i === 0 ? 5.2 : -1.4, 4.6 + i * 0.35, -16.8 - i * 2.2)
      shark.userData.fauna = true
      shark.userData.cullSphere = new THREE.Sphere(shark.position.clone(), 6)
      shark.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh) return
        const mat = mesh.material as THREE.MeshStandardMaterial
        if (mat?.isMeshStandardMaterial) {
          mat.color = new THREE.Color(0x24343c)
          mat.roughness = 0.55
        }
      })
      this.scene.add(shark)
      this.props.push(shark)
      this.sharks.push(shark)
    }
    const seabedLife: [string, number, number, number][] = [
      ['crab', -6.2, -14.5, 0.9],
      ['crab', 5.4, -19.2, 0.75],
      ['crab', -2.2, -58.5, 0.8],
      ['sea_star', -8.1, -15.8, 1.1],
      ['sea_star', 4.2, -17.4, 0.95],
      ['sea_star', 1.4, -64.2, 1.0],
      ['barnacle', -11.4, -17.2, 1.4],
      ['barnacle', 11.2, -19.4, 1.3],
      ['barnacle', -3.6, 16.4, 1.5],
      ['barnacle', 2.8, -53.2, 1.6],
      ['crab', -3.4, -15.6, 1.15],
      ['sea_star', -5.2, -16.8, 1.35],
      ['barnacle', -6.6, -17.4, 1.8],
    ]
    for (const [id, x, z, scale] of seabedLife) {
      const node = this.city.clone(id)
      if (!node) continue
      node.position.set(x, this.sampleHeight(x, z) + 0.04, z)
      node.rotation.y = randRange(0, Math.PI * 2)
      node.scale.setScalar(scale)
      node.userData.cullSphere = new THREE.Sphere(node.position.clone(), 1.4)
      this.scene.add(node)
      this.props.push(node)
    }
  }

  private makeBeam(): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.12, 12, 10, 1, true),
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0.9 },
          uTime: this.uniforms.time,
        },
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    )
    mesh.rotation.x = Math.PI / 2
    mesh.visible = false
    return mesh
  }

  private makeSeal(color: number): THREE.Mesh {
    return new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.3, 0.28, 20),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.35, emissive: color, emissiveIntensity: 0.25 }),
    )
  }

  private buildMarkers(): void {
    for (const ins of INSCRIPTIONS) {
      this.markers.push({
        id: ins.id,
        kind: 'inscription',
        label: ins.title,
        x: ins.x,
        y: this.sampleHeight(ins.x, ins.z) + 1.6,
        z: ins.z,
        radius: 3.2,
      })
    }
    const frags: [string, string, number, number][] = [
      ['ding-a', '鼎足残片', 7.4, -69],
      ['ding-b', '鼎耳残片', 5.1, -67.2],
      ['ding-c', '鼎腹残片', 6.8, -66.4],
      ['vase-a', '瓷口残片', -2.2, -27.4],
      ['vase-b', '瓷腹残片', 1.6, -25.8],
      ['vase-c', '瓷足残片', 0.2, -29.2],
      ['bi-a', '璧缘残片', -1.4, -93.5],
      ['bi-b', '璧心残片', 1.5, -94.2],
    ]
    for (const [id, label, x, z] of frags) {
      this.markers.push({
        id,
        kind: 'fragment',
        label,
        x,
        y: this.sampleHeight(x, z) + 0.6,
        z,
        radius: 2.4,
      })
    }
    this.markers.push(
      { id: 'puzzle-gate', kind: 'puzzle', label: '城门石环', x: 0, y: this.sampleHeight(0, 8) + 2.2, z: 8, radius: 4 },
      { id: 'puzzle-bells', kind: 'puzzle', label: '编钟', x: 28, y: this.sampleHeight(28, -42) + 2.4, z: -41, radius: 5 },
      { id: 'puzzle-mirrors', kind: 'puzzle', label: '铜镜光路', x: 0, y: this.sampleHeight(0, -60) + 1.4, z: -60, radius: 5 },
      { id: 'base', kind: 'base', label: '考古船坞', x: 0, y: 1.2, z: 46, radius: 8 },
      { id: 'restore', kind: 'restore', label: '修复案', x: -3.2, y: 9.4, z: 45.2, radius: 3.2 },
      { id: 'seal', kind: 'seal', label: '地宫石印', x: 0, y: this.sampleHeight(0, -98) + 2, z: -98, radius: 3.4 },
    )
  }
}
