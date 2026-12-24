import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { GRADE_FRAG, GRADE_VERT } from './shaders.ts'
import type { QualitySettings } from './quality.ts'

export class PostPipeline {
  readonly composer: EffectComposer
  readonly bloom: UnrealBloomPass
  readonly grade: ShaderPass
  private renderer: THREE.WebGLRenderer
  private enabled = true

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    droplet: THREE.Texture,
    quality: QualitySettings,
  ) {
    this.renderer = renderer
    this.composer = new EffectComposer(renderer)
    this.composer.addPass(new RenderPass(scene, camera))
    const size = renderer.getSize(new THREE.Vector2())
    this.bloom = new UnrealBloomPass(size, quality.bloomStrength, quality.bloomRadius, quality.bloomThreshold)
    this.composer.addPass(this.bloom)
    this.grade = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uUnderwater: { value: 1 },
        uVignette: { value: 1.15 },
        uAberration: { value: 0.0018 },
        uLowO2: { value: 0 },
        uCrush: { value: 0 },
        uDroplet: { value: 0 },
        uDropletMap: { value: droplet },
      },
      vertexShader: GRADE_VERT,
      fragmentShader: GRADE_FRAG,
    })
    this.composer.addPass(this.grade)
    this.composer.addPass(new OutputPass())
    this.applyQuality(quality)
  }

  applyQuality(quality: QualitySettings): void {
    this.enabled = quality.composer
    this.bloom.enabled = quality.bloom
    this.bloom.strength = quality.bloomStrength
    this.bloom.radius = quality.bloomRadius
    this.bloom.threshold = quality.bloomThreshold
  }

  setSize(width: number, height: number, dpr: number): void {
    this.composer.setPixelRatio(dpr)
    this.composer.setSize(width, height)
    this.bloom.setSize(width * dpr, height * dpr)
  }

  update(opts: {
    time: number
    underwater: boolean
    lowO2: boolean
    crush: boolean
    droplet: number
  }): void {
    this.grade.uniforms.uTime.value = opts.time
    this.grade.uniforms.uUnderwater.value = opts.underwater ? 1 : 0
    this.grade.uniforms.uLowO2.value = opts.lowO2 ? 1 : 0
    this.grade.uniforms.uCrush.value = opts.crush ? 1 : 0
    this.grade.uniforms.uDroplet.value = opts.droplet
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.enabled) this.composer.render()
    else this.renderer.render(scene, camera)
  }
}
