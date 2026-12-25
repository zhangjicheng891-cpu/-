import * as THREE from 'three'
import { fbm, hash2, saturate } from './math.ts'

export interface PbrSet {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

export interface TextureLibrary {
  sand: PbrSet
  rock: PbrSet
  coral: PbrSet
  hull: PbrSet
  kelp: { map: THREE.CanvasTexture; alphaMap: THREE.CanvasTexture }
  bubble: THREE.CanvasTexture
  plankton: THREE.CanvasTexture
  smoke: THREE.CanvasTexture
  glow: THREE.CanvasTexture
  droplet: THREE.CanvasTexture
}

const SIZE = 512

function canvas(size = SIZE): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) throw new Error('canvas 2d unavailable')
  return { c, g }
}

function wrapTex(c: HTMLCanvasElement, srgb: boolean, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 8
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

function spriteTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function heightNormal(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const { c, g } = canvas(size)
  const img = g.createImageData(size, size)
  const at = (x: number, y: number): number => {
    const xx = (x + size) % size
    const yy = (y + size) % size
    return height[yy * size + xx]
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const nx = -dx
      const ny = -dy
      const nz = 1
      const inv = 1 / Math.hypot(nx, ny, nz)
      const i = (y * size + x) * 4
      img.data[i] = Math.round((nx * inv * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

function grayMap(values: Float32Array, size: number): HTMLCanvasElement {
  const { c, g } = canvas(size)
  const img = g.createImageData(size, size)
  for (let i = 0; i < values.length; i++) {
    const v = Math.round(saturate(values[i]) * 255)
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return c
}

function makeSand(): PbrSet {
  const size = SIZE
  const { c, g } = canvas(size)
  const img = g.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const ripple = Math.sin((u * 18 + fbm(u * 6, v * 6, 3) * 2.4) * Math.PI * 2) * 0.5 + 0.5
      const grain = fbm(u * 42, v * 42, 4)
      const pebble = hash2(Math.floor(u * 28), Math.floor(v * 28))
      const n = fbm(u * 9.5, v * 9.5, 5)
      const h = ripple * 0.42 + grain * 0.28 + n * 0.3 + (pebble > 0.82 ? 0.22 : 0)
      height[y * size + x] = h
      const warm = 0.62 + n * 0.16 + ripple * 0.08
      const r = saturate(warm + grain * 0.08)
      const gg = saturate(0.54 + n * 0.12 + ripple * 0.05)
      const b = saturate(0.34 + grain * 0.08)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(r * 255)
      img.data[i + 1] = Math.round(gg * 255)
      img.data[i + 2] = Math.round(b * 255)
      img.data[i + 3] = 255
      rough[y * size + x] = 0.72 + grain * 0.18 - (pebble > 0.82 ? 0.12 : 0)
    }
  }
  g.putImageData(img, 0, 0)
  return {
    map: wrapTex(c, true),
    normalMap: wrapTex(heightNormal(height, size, 6.4), false),
    roughnessMap: wrapTex(grayMap(rough, size), false),
  }
}

function makeRock(): PbrSet {
  const size = SIZE
  const { c, g } = canvas(size)
  const img = g.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const strata = Math.sin((v * 14 + fbm(u * 3, v * 3, 3) * 1.8) * Math.PI * 2) * 0.5 + 0.5
      const crack = Math.abs(fbm(u * 11, v * 11, 4) - 0.5)
      const n = fbm(u * 7.2, v * 7.2, 5)
      const h = n * 0.55 + strata * 0.28 + (1 - crack) * 0.22
      height[y * size + x] = h
      const basalt = 0.16 + n * 0.14 + strata * 0.06
      const i = (y * size + x) * 4
      img.data[i] = Math.round(saturate(basalt + 0.04) * 255)
      img.data[i + 1] = Math.round(saturate(basalt + 0.03) * 255)
      img.data[i + 2] = Math.round(saturate(basalt + 0.07) * 255)
      img.data[i + 3] = 255
      rough[y * size + x] = 0.62 + crack * 0.28
    }
  }
  g.putImageData(img, 0, 0)
  return {
    map: wrapTex(c, true),
    normalMap: wrapTex(heightNormal(height, size, 9.5), false),
    roughnessMap: wrapTex(grayMap(rough, size), false),
  }
}

function makeCoral(): PbrSet {
  const size = SIZE
  const { c, g } = canvas(size)
  const img = g.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const pores = fbm(u * 28, v * 28, 3)
      const ridge = Math.abs(Math.sin((u * 16 + fbm(u * 5, v * 5, 3) * 3) * Math.PI))
      const n = fbm(u * 8, v * 8, 4)
      const h = ridge * 0.45 + pores * 0.35 + n * 0.2
      height[y * size + x] = h
      const i = (y * size + x) * 4
      img.data[i] = Math.round(saturate(0.78 + n * 0.16) * 255)
      img.data[i + 1] = Math.round(saturate(0.42 + ridge * 0.18 + pores * 0.1) * 255)
      img.data[i + 2] = Math.round(saturate(0.38 + n * 0.12) * 255)
      img.data[i + 3] = 255
      rough[y * size + x] = 0.48 + pores * 0.3
    }
  }
  g.putImageData(img, 0, 0)
  return {
    map: wrapTex(c, true),
    normalMap: wrapTex(heightNormal(height, size, 7.2), false),
    roughnessMap: wrapTex(grayMap(rough, size), false),
  }
}

function makeHull(): PbrSet {
  const size = SIZE
  const { c, g } = canvas(size)
  g.fillStyle = '#c5d0d6'
  g.fillRect(0, 0, size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const img = g.getImageData(0, 0, size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const panelX = Math.abs(((u * 6) % 1) - 0.5)
      const panelY = Math.abs(((v * 4) % 1) - 0.5)
      const seam = panelX > 0.46 || panelY > 0.46 ? 1 : 0
      const rivetU = (u * 6) % 1
      const rivetV = (v * 4) % 1
      const rivet =
        (Math.hypot(rivetU - 0.12, rivetV - 0.12) < 0.035 ||
          Math.hypot(rivetU - 0.88, rivetV - 0.12) < 0.035 ||
          Math.hypot(rivetU - 0.12, rivetV - 0.88) < 0.035 ||
          Math.hypot(rivetU - 0.88, rivetV - 0.88) < 0.035)
          ? 1
          : 0
      const brush = fbm(u * 80, v * 6, 3)
      const grime = fbm(u * 5.5, v * 5.5, 4)
      const stripe = v > 0.46 && v < 0.54 ? 1 : 0
      let r = 0.72 + brush * 0.08 - seam * 0.18 - grime * 0.12
      let gg = 0.76 + brush * 0.07 - seam * 0.16 - grime * 0.1
      let b = 0.8 + brush * 0.06 - seam * 0.14 - grime * 0.08
      if (stripe) {
        r = 0.92
        gg = 0.42
        b = 0.16
      }
      if (rivet) {
        r += 0.12
        gg += 0.12
        b += 0.12
      }
      const i = (y * size + x) * 4
      img.data[i] = Math.round(saturate(r) * 255)
      img.data[i + 1] = Math.round(saturate(gg) * 255)
      img.data[i + 2] = Math.round(saturate(b) * 255)
      img.data[i + 3] = 255
      height[y * size + x] = 0.45 + brush * 0.08 - seam * 0.28 + rivet * 0.35
      rough[y * size + x] = stripe ? 0.42 : 0.28 + grime * 0.35 + seam * 0.15
    }
  }
  g.putImageData(img, 0, 0)
  return {
    map: wrapTex(c, true),
    normalMap: wrapTex(heightNormal(height, size, 8.8), false),
    roughnessMap: wrapTex(grayMap(rough, size), false),
  }
}

function makeKelp(): { map: THREE.CanvasTexture; alphaMap: THREE.CanvasTexture } {
  const size = SIZE
  const { c, g } = canvas(size)
  const { c: ac, g: ag } = canvas(size)
  const img = g.createImageData(size, size)
  const aimg = ag.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const mid = Math.abs(u - 0.5)
      const blade = saturate(1 - mid * 2.15 - Math.pow(Math.abs(v - 0.5) * 0.15, 2))
      const vein = Math.exp(-mid * 28) * 0.55 + Math.exp(-Math.abs(u - 0.32) * 40) * 0.2
      const n = fbm(u * 10, v * 14, 4)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(saturate(0.12 + n * 0.1 + vein * 0.15) * 255)
      img.data[i + 1] = Math.round(saturate(0.42 + n * 0.22 + vein * 0.25) * 255)
      img.data[i + 2] = Math.round(saturate(0.18 + n * 0.08) * 255)
      img.data[i + 3] = 255
      const alpha = blade > 0.08 ? saturate(blade * 1.4) : 0
      aimg.data[i] = Math.round(alpha * 255)
      aimg.data[i + 1] = aimg.data[i]
      aimg.data[i + 2] = aimg.data[i]
      aimg.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  ag.putImageData(aimg, 0, 0)
  return { map: wrapTex(c, true), alphaMap: wrapTex(ac, false) }
}

function radialSprite(inner: string, mid: string, size = 128): THREE.CanvasTexture {
  const { c, g } = canvas(size)
  const grd = g.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2 - 1)
  grd.addColorStop(0, inner)
  grd.addColorStop(0.38, mid)
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, size, size)
  return spriteTex(c)
}

function makeBubble(): THREE.CanvasTexture {
  const size = 64
  const { c, g } = canvas(size)
  g.clearRect(0, 0, size, size)
  const grd = g.createRadialGradient(26, 24, 1, 32, 32, 22)
  grd.addColorStop(0, 'rgba(255,255,255,0.95)')
  grd.addColorStop(0.18, 'rgba(210,245,255,0.55)')
  grd.addColorStop(0.42, 'rgba(170,230,245,0.16)')
  grd.addColorStop(0.72, 'rgba(190,240,255,0.05)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.beginPath()
  g.arc(32, 32, 22, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.85)'
  g.beginPath()
  g.ellipse(24, 23, 4.2, 2.4, -0.55, 0, Math.PI * 2)
  g.fill()
  return spriteTex(c)
}

function makeDroplet(): THREE.CanvasTexture {
  const size = 256
  const { c, g } = canvas(size)
  g.clearRect(0, 0, size, size)
  for (let i = 0; i < 18; i++) {
    const x = hash2(i, 2.2) * size
    const y = hash2(i, 7.7) * size
    const r = 8 + hash2(i, 4.1) * 22
    const grd = g.createRadialGradient(x, y, 1, x, y, r)
    grd.addColorStop(0, 'rgba(210,240,255,0.0)')
    grd.addColorStop(0.55, 'rgba(180,230,245,0.18)')
    grd.addColorStop(0.82, 'rgba(255,255,255,0.35)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  return spriteTex(c)
}

export function createTextureLibrary(): TextureLibrary {
  return {
    sand: makeSand(),
    rock: makeRock(),
    coral: makeCoral(),
    hull: makeHull(),
    kelp: makeKelp(),
    bubble: makeBubble(),
    plankton: radialSprite('rgba(220,245,255,0.95)', 'rgba(160,220,230,0.35)'),
    smoke: radialSprite('rgba(40,32,28,0.7)', 'rgba(30,24,22,0.28)', 128),
    glow: radialSprite('rgba(255,255,255,1)', 'rgba(255,220,140,0.45)'),
    droplet: makeDroplet(),
  }
}

export function applyPbr(
  mat: THREE.MeshStandardMaterial,
  set: PbrSet,
  extras?: { repeat?: number; roughness?: number; metalness?: number },
): THREE.MeshStandardMaterial {
  const repeat = extras?.repeat ?? 1
  mat.map = set.map
  mat.normalMap = set.normalMap
  mat.roughnessMap = set.roughnessMap
  mat.roughness = extras?.roughness ?? 1
  mat.metalness = extras?.metalness ?? 0.04
  if (repeat !== 1) {
    set.map.repeat.set(repeat, repeat)
    set.normalMap.repeat.set(repeat, repeat)
    set.roughnessMap.repeat.set(repeat, repeat)
  }
  mat.normalScale = new THREE.Vector2(1.15, 1.15)
  return mat
}

