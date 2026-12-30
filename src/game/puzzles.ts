export const GATE_TARGET = [0, 2, 4] // 乾 离 坎 indices on 8-mark rings
export const GATE_LABELS = ['乾', '兑', '离', '震', '坎', '艮', '巽', '坤']

export const BELL_ORDER = [4, 0, 3, 1, 2] // 徵 宫 羽 商 角 mapped to bells 0-4 as 宫商角徵羽
export const BELL_NAMES = ['宫', '商', '角', '徵', '羽']
export const BELL_FREQ = [262, 294, 330, 392, 440]

export const MIRROR_TARGET = [0.0, 0.55, -0.35]
export const MIRROR_TOLERANCE = 0.18

export function gateSolved(rings: number[]): boolean {
  return rings.length === 3 && rings.every((v, i) => ((v % 8) + 8) % 8 === GATE_TARGET[i])
}

export function bellsSolved(seq: number[]): boolean {
  return seq.length === BELL_ORDER.length && seq.every((v, i) => v === BELL_ORDER[i])
}

export function mirrorsSolved(angles: number[]): boolean {
  return angles.length === 3 && angles.every((v, i) => Math.abs(wrap(v) - MIRROR_TARGET[i]) <= MIRROR_TOLERANCE)
}

function wrap(a: number): number {
  let x = a
  while (x > Math.PI) x -= Math.PI * 2
  while (x < -Math.PI) x += Math.PI * 2
  return x
}

export const ARTIFACTS = [
  { id: 'ding', name: '青铜鼎', fragments: ['ding-a', 'ding-b', 'ding-c'] },
  { id: 'vase', name: '青瓷瓶', fragments: ['vase-a', 'vase-b', 'vase-c'] },
  { id: 'bi', name: '玉璧', fragments: ['bi-a', 'bi-b'] },
] as const

export type ArtifactId = (typeof ARTIFACTS)[number]['id']
