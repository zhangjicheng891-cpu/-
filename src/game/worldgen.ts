import { fbm, lerp, smoothstep } from './math.ts'

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

export const WORLD_SIZE = 520
export const WORLD_HALF = WORLD_SIZE / 2
export const GRID = 192
export const PLAY_RADIUS = 232
export const WATER_Y = 0

export type BiomeId = 'shallows' | 'kelp' | 'trench' | 'rim'

export const BIOME_NAME: Record<BiomeId, string> = {
  shallows: '浅滩珊瑚礁',
  kelp: '海藻森林',
  trench: '深海热泉裂谷',
  rim: '陨坑边缘',
}

export function radiusXZ(x: number, z: number): number {
  return Math.hypot(x, z)
}

export function terrainHeight(x: number, z: number): number {
  const r = radiusXZ(x, z)
  const n = fbm(x * 0.018 + 8.2, z * 0.018 - 3.4, 5)
  const n2 = fbm(x * 0.055 - 2.1, z * 0.055 + 6.7, 4)
  const ridge = fbm(x * 0.03 + 19, z * 0.03 - 11, 3)

  let h: number
  const terrace = Math.round((-11.5 - n * 4.4) * 1.6) / 1.6
  const valley = Math.sin(x * 0.045 + n * 2.2) * Math.cos(z * 0.038 - n2) * 1.6
  const shelf = Math.max(0, 1 - Math.hypot(x - 8, z - 10) / 22) * 1.8
  const shallowsH = terrace - n2 * 1.4 + valley - shelf
  const kelpT = smoothstep(70, 96, r)
  const kelpH = lerp(-15, -40, clamp01((r - 78) / 70)) - n * 7 - n2 * 2.4
  if (r < 148) {
    h = lerp(shallowsH, kelpH, kelpT)
  } else if (r < 208) {
    const t = (r - 148) / 60
    h = lerp(-42, -92, t) - n * 9 - ridge * 4
    const trench = Math.exp(-((z - 18) * (z - 18)) / 920) * smoothstep(150, 188, r)
    h -= trench * 22
    const wall = smoothstep(6, 42, Math.abs(z - 18)) * trench
    h += wall * 22
    h += fbm(x * 0.11, z * 0.11, 3) * 5.2 * trench
    h += Math.max(0, fbm(x * 0.07 + 4, z * 0.07, 3) - 0.55) * 18 * trench
  } else {
    const t = smoothstep(208, 246, r)
    h = lerp(-78 - n * 6, -3.5, t * t)
  }

  if (r > 236) {
    h = lerp(h, 3.2, smoothstep(236, 258, r))
  }
  return h
}

export function biomeAt(x: number, z: number, height = terrainHeight(x, z)): BiomeId {
  const r = radiusXZ(x, z)
  if (r > 214) return 'rim'
  if (r < 82 && height > -24) return 'shallows'
  if (r < 152 && height > -58) return 'kelp'
  return 'trench'
}

export class HeightField {
  readonly size = GRID
  readonly data: Float32Array

  constructor() {
    this.data = new Float32Array((GRID + 1) * (GRID + 1))
    for (let iz = 0; iz <= GRID; iz++) {
      for (let ix = 0; ix <= GRID; ix++) {
        const x = -WORLD_HALF + (ix / GRID) * WORLD_SIZE
        const z = -WORLD_HALF + (iz / GRID) * WORLD_SIZE
        this.data[iz * (GRID + 1) + ix] = terrainHeight(x, z)
      }
    }
    this.smoothSteepSlopes()
    this.smoothSteepSlopes()
    this.smoothSteepSlopes()
    this.smoothSteepSlopes()
    this.smoothSteepSlopes()
    this.smoothSteepSlopes()
  }

  private smoothSteepSlopes(): void {
    const stride = GRID + 1
    const src = this.data.slice()
    for (let iz = 1; iz < GRID; iz++) {
      for (let ix = 1; ix < GRID; ix++) {
        const i = iz * stride + ix
        const c = src[i]
        const avg =
          (src[i - 1] + src[i + 1] + src[i - stride] + src[i + stride] + src[i - stride - 1] + src[i - stride + 1] + src[i + stride - 1] + src[i + stride + 1]) /
          8
        const steep = Math.abs(c - avg)
        const w = Math.min(0.72, steep * 0.28)
        this.data[i] = c * (1 - w) + avg * w
      }
    }
  }

  sample(x: number, z: number): number {
    const u = ((x + WORLD_HALF) / WORLD_SIZE) * GRID
    const v = ((z + WORLD_HALF) / WORLD_SIZE) * GRID
    const x0 = Math.max(0, Math.min(GRID - 1, Math.floor(u)))
    const z0 = Math.max(0, Math.min(GRID - 1, Math.floor(v)))
    const tx = Math.max(0, Math.min(1, u - x0))
    const tz = Math.max(0, Math.min(1, v - z0))
    const stride = GRID + 1
    const h00 = this.data[z0 * stride + x0]
    const h10 = this.data[z0 * stride + x0 + 1]
    const h01 = this.data[(z0 + 1) * stride + x0]
    const h11 = this.data[(z0 + 1) * stride + x0 + 1]
    const hx0 = h00 + (h10 - h00) * tx
    const hx1 = h01 + (h11 - h01) * tx
    return hx0 + (hx1 - hx0) * tz
  }
}

export function seabedColor(x: number, z: number, h: number): [number, number, number] {
  const biome = biomeAt(x, z, h)
  const n = fbm(x * 0.08, z * 0.08, 3)
  if (biome === 'shallows') {
    return [0.92 + n * 0.06, 0.86 + n * 0.05, 0.62 + n * 0.04]
  }
  if (biome === 'kelp') {
    return [0.28 + n * 0.05, 0.46 + n * 0.08, 0.3 + n * 0.04]
  }
  if (biome === 'trench') {
    const heat = Math.max(0, 1 - Math.hypot(x - 168, z - 22) / 28)
    return [0.22 + heat * 0.42 + n * 0.05, 0.2 + heat * 0.16, 0.26 + n * 0.05]
  }
  return [0.32 + n * 0.05, 0.34 + n * 0.04, 0.3]
}
