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
  private instancePlacements = new Map<Cc0ModelId, Placement[]>()
  private fish: { mesh: THREE.Group; a: number; home: THREE.Vector3 }[] = []
  private jellies: THREE.Group[] = []
  private manta: THREE.Group | null = null
  private lanternLights: THREE.PointLight[] = []
  private props: THREE.Object3D[] = []
  private loadedDistricts = new Set<string>(['base'])

  constructor(canvas: HTMLCanvasElement, city: CityLibrary, cc0: Cc0Library | null = null) {
    this.city = city
    this.cc0 = cc0
    this.height = new HeightField()
    this.quality = settingsFor(loadQuality())
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.08, 78)
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
    this.renderer.setPixelRatio(this.quality.dpr)
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.18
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

    this.scene.fog = new THREE.FogExp2(0xb8924e, 0.013)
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
    if (this.loadedDistricts.has(id) || id === 'rim') return
    this.loadedDistricts.add(id)
    if (id === 'gate') {
      await this.city.loadIds(CITY_GATE_IDS)
      this.placeGate()
    } else if (id === 'market') {
      await this.city.loadIds(CITY_MARKET_IDS)
      this.placeMarket()
    } else if (id === 'palace') {
      await this.city.loadIds(CITY_PALACE_IDS)
      this.placePalace()
    } else if (id === 'tower') {
      await this.city.loadIds(CITY_TOWER_IDS)
      this.placeTower()
    } else if (id === 'tomb') {
      await this.city.loadIds(CITY_TOMB_IDS)
      this.placeTomb()
    }
    this.buildOvergrowth()
    this.flushInstances()
  }

  async preloadSlice(): Promise<void> {
    await this.ensureDistrict('gate')
    await this.ensureDistrict('market')
    await this.ensureDistrict('palace')
    await this.ensureDistrict('tower')
    await this.ensureDistrict('tomb')
    this.buildFauna()
    this.buildFishSchools()
  }

  sampleHeight(x: number, z: number): number {
    return this.height.sample(x, z)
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
    fog.lerp(new THREE.Color('#061018'), Math.min(0.42, depth * 0.012) + night * 0.35)
    const density = palette.density + depth * 0.00022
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
    this.ambient.intensity = district === 'palace' || district === 'tomb' ? 0.22 : 0.36
    this.hemi.intensity = district === 'gate' ? 1.05 : district === 'tomb' ? 0.42 : 0.78
    this.fill.intensity = district === 'palace' || district === 'tomb' ? 0.35 : 0.7
    for (const light of this.lanternLights) {
      light.intensity = district === 'palace' || district === 'tomb' || district === 'base' ? 2.4 : 1.1
    }
  }

  updateDecor(dt: number, time: number): void {
    this.uniforms.time.value = time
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
    if (this.manta && !this.shotFreeze) {
      const a = time * 0.12
      this.manta.position.set(Math.cos(a) * 22, -6.5, -8 + Math.sin(a) * 16)
      faceMinusZ(this.manta, new THREE.Vector3(this.manta.position.x + Math.sin(a), this.manta.position.y, this.manta.position.z + Math.cos(a)))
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
  }): void {
    this.viewmodel.update(opts.dt, {
      moving: opts.moving,
      tool: opts.tool,
      lampOn: opts.lampOn,
      visible: true,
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
    for (const batch of this.instanceBatches) batch.update(this.camera, 96, 38)
  }

  render(): void {
    const cam = this.camera.position
    for (const prop of this.props) {
      prop.visible = prop.position.distanceTo(cam) < 36
    }
    this.renderer.info.autoReset = false
    this.renderer.info.reset()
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
      mirror.rotation.y = angles[i] ?? 0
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
  }

  setSeals(palaceOpen: boolean, tombOpen: boolean): void {
    this.palaceSeal.visible = !palaceOpen
    this.tombSeal.visible = !tombOpen
  }

  showRestorePieces(turns: Record<string, number>): void {
    this.restoreRoot.clear()
    this.restorePieces = []
    const ids = ['fragment_ding', 'fragment_ding_b', 'fragment_ding_c', 'fragment_vase', 'fragment_bi']
    ids.forEach((id, i) => {
      const piece = this.city.clone(id)
      if (!piece) return
      piece.position.set(-0.95 + (i % 3) * 0.38, -0.28 + Math.floor(i / 3) * 0.28, -1.15)
      piece.rotation.y = ((turns[id] ?? 40) * Math.PI) / 180
      piece.rotation.x = 0.45
      piece.scale.setScalar(0.42)
      const snapped = Math.abs((((turns[id] ?? 40) % 360) + 360) % 360) < 14
      if (snapped) {
        const glow = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.012, 6, 18),
          new THREE.MeshBasicMaterial({ color: 0xe0b040 }),
        )
        glow.rotation.x = Math.PI / 2
        piece.add(glow)
      }
      this.restoreRoot.add(piece)
      this.restorePieces.push(piece)
    })
    this.restoreRoot.visible = true
    this.camera.add(this.restoreRoot)
    this.restoreRoot.position.set(-0.15, -0.05, 0)
    this.restoreRoot.quaternion.identity()
  }

  hideRestorePieces(): void {
    this.restoreRoot.visible = false
    this.restoreRoot.clear()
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
      const palace = i < 3
      shaft.position.set(palace ? -1.6 + i * 1.6 : randRange(-18, 18), palace ? this.sampleHeight(0, -66) + 4.2 : -8, palace ? -66 : randRange(-10, 30))
      if (palace) shaft.scale.set(0.7, 0.45, 0.7)
      this.shafts.push(shaft)
      this.scene.add(shaft)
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
  }

  private placeGate(): void {
    this.placeClone('paifang', 0, 16, Math.PI, 1.15)
    this.placeClone('city_wall', -12, 12, 0.08, 1)
    this.placeClone('city_wall', 12, 12, -0.08, 1)
    this.placeClone('stone_lion', -5.4, 11.2, 0.2, 1.15)
    this.placeClone('stone_lion', 5.4, 11.2, -0.2, 1.15)
    this.placeClone('stele', 0, 13.4, Math.PI, 1)
    this.placeClone('hall_xieshan', -16, 6, Math.PI + 0.15, 0.85)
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
      mirror.position.set(-3.2 + i * 3.2, this.sampleHeight(-3.2 + i * 3.2, -63.5) + 1.45, -63.5)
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
    const algae = new THREE.PointLight(0x66ffcc, 1.4, 12, 1.8)
    algae.position.set(2, this.sampleHeight(2, -67) + 1.2, -67)
    this.scene.add(algae)
    this.lanternLights.push(algae)
  }

  private placeTower(): void {
    this.placeClone('pagoda', 34, -36, 0, 0.92)
    this.placeClone('bell_tower', 28, -42, 0.2, 1)
    this.placeClone('stele', 34, -36.8, 0.4, 0.85)
    this.addSilt('tower-mural', 34, -36.8)
    for (let i = 0; i < 5; i++) {
      const bell = this.city.clone('bronze_bell') ?? new THREE.Group()
      bell.position.set(25.2 + i * 1.35, this.sampleHeight(25.2 + i * 1.35, -42) + 2.4, -41.2)
      bell.userData.puzzle = 'bell'
      bell.userData.index = i
      this.scene.add(bell)
      this.bells.push(bell)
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
    if (!this.cc0) return
    const spawn = (id: 'koi-set-three-fish' | 'goldfish-set-three-fish' | 'barramundi-fish', n: number, cx: number, cz: number) => {
      for (let i = 0; i < n; i++) {
        const mesh = this.cc0?.clone(id)
        if (!mesh) continue
        applySwimShader(mesh, this.uniforms.time, id === 'barramundi-fish' ? 'fish' : 'fishX')
        const home = new THREE.Vector3(cx + randRange(-7, 7), this.sampleHeight(cx, cz) + randRange(2.4, 5.2), cz + randRange(-7, 7))
        mesh.position.copy(home)
        mesh.scale.setScalar(randRange(0.7, 1.05))
        this.scene.add(mesh)
        this.props.push(mesh)
        this.fish.push({ mesh, a: Math.random() * Math.PI * 2, home })
      }
    }
    spawn('koi-set-three-fish', 4, -6, -18)
    spawn('goldfish-set-three-fish', 4, 8, 8)
    spawn('barramundi-fish', 5, 2, -50)
  }

  private updateFish(dt: number, time: number): void {
    for (const f of this.fish) {
      f.a += dt * 0.4
      f.mesh.position.x = f.home.x + Math.cos(f.a) * 3.2
      f.mesh.position.z = f.home.z + Math.sin(f.a * 0.85) * 2.6
      f.mesh.position.y = f.home.y + Math.sin(time * 1.3 + f.a) * 0.25
      f.mesh.rotation.y = f.a
    }
  }

  private buildFauna(): void {
    const jellySrc = this.city.clone('lantern')
    void jellySrc
    for (let i = 0; i < 6; i++) {
      const jelly = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 10, 8),
        new THREE.MeshStandardMaterial({
          color: 0xa8e8ff,
          transparent: true,
          opacity: 0.45,
          emissive: 0x4488aa,
          emissiveIntensity: 0.6,
          roughness: 0.2,
        }),
      )
      const g = new THREE.Group()
      g.add(jelly)
      g.position.set(randRange(-16, 16), randRange(-10, -4), randRange(-40, 10))
      this.scene.add(g)
      this.props.push(g)
      this.jellies.push(g)
    }
    const manta = this.cc0?.clone('giant-manta-ray')
    if (manta) {
      applySwimShader(manta, this.uniforms.time, 'manta')
      manta.scale.setScalar(1.15)
      this.scene.add(manta)
      this.props.push(manta)
      this.manta = manta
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
