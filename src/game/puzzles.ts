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
  { id: 'ding', name: '潮祭铜鼎', fragments: ['ding-a', 'ding-b', 'ding-c'], desc: '太庙潮祭用鼎。三足两耳，腹有祭潮铭。不是炊器。' },
  { id: 'vase', name: '龙泉青瓷梅瓶', fragments: ['vase-a', 'vase-b', 'vase-c'], desc: '东市顾氏铺中的龙泉青瓷，釉色粉青，开片细密。顾汀兰曾把它们藏到桥下。' },
  { id: 'bi', name: '礼水玉璧', fragments: ['bi-a', 'bi-b'], desc: '地宫潮祭结尾所用玉璧。旧信仰说它礼水，其实只是把仪式做完。' },
] as const

export type ArtifactId = (typeof ARTIFACTS)[number]['id']
