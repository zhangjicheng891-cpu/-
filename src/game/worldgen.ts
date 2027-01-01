import { fbm, lerp, smoothstep } from './math.ts'


export const WORLD_SIZE = 280
export const WORLD_HALF = WORLD_SIZE / 2
export const GRID = 160
export const PLAY_RADIUS = 128
export const WATER_Y = 0

export type DistrictId = 'base' | 'gate' | 'market' | 'palace' | 'tower' | 'tomb' | 'rim'

export const DISTRICT_NAME: Record<DistrictId, string> = {
  base: '考古船坞',
  gate: '城门与瓮城',
  market: '市坊街巷',
  palace: '水下宫殿',
  tower: '藏经阁钟楼',
  tomb: '地宫',
  rim: '城外淤滩',
}

export const DISTRICT_FOG: Record<DistrictId, { color: string; density: number }> = {
  base: { color: '#8a7048', density: 0.0042 },
  gate: { color: '#9a7a48', density: 0.0036 },
  market: { color: '#1a5c50', density: 0.0074 },
  palace: { color: '#10243c', density: 0.0052 },
  tower: { color: '#143444', density: 0.0054 },
  tomb: { color: '#3a1814', density: 0.0072 },
  rim: { color: '#24484c', density: 0.0058 },
}

export function radiusXZ(x: number, z: number): number {
  return Math.hypot(x, z)
}

export function terrainHeight(x: number, z: number): number {
  const n = fbm(x * 0.028 + 4.2, z * 0.028 - 2.1, 5)
  const n2 = fbm(x * 0.07 - 1.4, z * 0.07 + 3.8, 4)
  const street = Math.exp(-((x * x) / 90)) * 0.35
  let h = -15.4 - n * 1.6 - n2 * 0.7 + street

  const gate = Math.max(0, 1 - Math.hypot(x, z - 18) / 28)
  h = lerp(h, -13.6 - n * 0.8, gate * 0.7)

  const market = Math.max(0, 1 - Math.hypot(x, z + 18) / 32)
  h = lerp(h, -16.2 - n * 0.9, market * 0.55)

  const palace = Math.max(0, 1 - Math.hypot(x, z + 62) / 30)
  h = lerp(h, -18.4 - n * 0.6, palace * 0.7)

  const tower = Math.max(0, 1 - Math.hypot(x - 34, z + 36) / 18)
  h = lerp(h, -15.8 - n * 0.5, tower * 0.6)

  const tomb = Math.max(0, 1 - Math.hypot(x, z + 96) / 22)
  h = lerp(h, -27.5 - n * 0.8, tomb)

  const base = Math.max(0, 1 - Math.hypot(x, z - 48) / 18)
  h = lerp(h, -8.5, base * 0.35)

  const r = radiusXZ(x, z)
  if (r > 108) h = lerp(h, -6.5 + n * 1.2, smoothstep(108, 136, r))
  return h
}

export function districtAt(x: number, z: number, height = terrainHeight(x, z)): DistrictId {
  if (Math.hypot(x, z - 48) < 16) return 'base'
  if (Math.hypot(x, z + 96) < 20 || height < -24) return 'tomb'
  if (Math.hypot(x - 34, z + 36) < 16) return 'tower'
  if (Math.hypot(x, z + 62) < 26) return 'palace'
  if (Math.hypot(x, z + 18) < 28) return 'market'
  if (Math.hypot(x, z - 18) < 26) return 'gate'
  if (radiusXZ(x, z) > 108) return 'rim'
  return 'market'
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
  }

  private smoothSteepSlopes(): void {
    const stride = GRID + 1
    const src = this.data.slice()
    for (let iz = 1; iz < GRID; iz++) {
      for (let ix = 1; ix < GRID; ix++) {
        const i = iz * stride + ix
        const c = src[i]
        const avg =
          (src[i - 1] + src[i + 1] + src[i - stride] + src[i + stride]) / 4
        const steep = Math.abs(c - avg)
        const w = Math.min(0.55, steep * 0.22)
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
  const district = districtAt(x, z, h)
  const n = fbm(x * 0.08, z * 0.08, 3)
  if (district === 'gate' || district === 'base') return [0.78 + n * 0.08, 0.66 + n * 0.06, 0.38 + n * 0.04]
  if (district === 'market') return [0.32 + n * 0.05, 0.52 + n * 0.08, 0.38 + n * 0.04]
  if (district === 'palace' || district === 'tower') return [0.18 + n * 0.04, 0.24 + n * 0.04, 0.34 + n * 0.05]
  if (district === 'tomb') return [0.38 + n * 0.05, 0.16 + n * 0.03, 0.12 + n * 0.03]
  return [0.42 + n * 0.05, 0.46 + n * 0.04, 0.36]
}

export const BIOME_NAME = DISTRICT_NAME
export type BiomeId = DistrictId
export const biomeAt = districtAt
