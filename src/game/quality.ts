export type QualityTier = 'high' | 'medium' | 'low'

export interface QualitySettings {
  tier: QualityTier
  dpr: number
  bloom: boolean
  bloomStrength: number
  bloomRadius: number
  bloomThreshold: number
  particleScale: number
  shadows: boolean
  composer: boolean
  godRays: number
  kelpLeaves: number
}

const STORAGE_KEY = 'shenlan-quality'

export function loadQuality(): QualityTier {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'high' || raw === 'medium' || raw === 'low') return raw
  } catch {
    /* ignore quota / private mode */
  }
  return 'high'
}

export function saveQuality(tier: QualityTier): void {
  try {
    localStorage.setItem(STORAGE_KEY, tier)
  } catch {
    /* ignore quota / private mode */
  }
}

export function settingsFor(tier: QualityTier): QualitySettings {
  if (tier === 'low') {
    return {
      tier,
      dpr: 1,
      bloom: false,
      bloomStrength: 0,
      bloomRadius: 0.2,
      bloomThreshold: 0.92,
      particleScale: 0.35,
      shadows: false,
      composer: false,
      godRays: 4,
      kelpLeaves: 8,
    }
  }
  if (tier === 'medium') {
    return {
      tier,
      dpr: Math.min(window.devicePixelRatio, 1.25),
      bloom: true,
      bloomStrength: 0.12,
      bloomRadius: 0.28,
      bloomThreshold: 0.92,
      particleScale: 0.7,
      shadows: true,
      composer: true,
      godRays: 8,
      kelpLeaves: 14,
    }
  }
  return {
    tier: 'high',
    dpr: Math.min(window.devicePixelRatio, 1.6),
    bloom: true,
    bloomStrength: 0.16,
    bloomRadius: 0.32,
    bloomThreshold: 0.88,
    particleScale: 1,
    shadows: true,
    composer: true,
      godRays: 10,
    kelpLeaves: 22,
  }
}

export const QUALITY_LABEL: Record<QualityTier, string> = {
  high: '高',
  medium: '中',
  low: '低',
}
