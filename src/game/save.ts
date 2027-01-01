export interface SaveState {
  introDone: boolean
  brushed: string[]
  rubbings: string[]
  fragments: string[]
  restored: string[]
  puzzles: {
    gate: number[]
    gateSolved: boolean
    bells: number[]
    bellsSolved: boolean
    mirrors: number[]
    mirrorsSolved: boolean
  }
  lanternOil: number
  bellAir: number
  ended: boolean
  pos: { x: number; y: number; z: number; yaw: number; pitch: number }
}

const KEY = 'shenlan-lancheng-save-v8'

export function defaultSave(): SaveState {
  return {
    introDone: false,
    brushed: [],
    rubbings: [],
    fragments: [],
    restored: [],
    puzzles: {
      gate: [0, 2, 5],
      gateSolved: false,
      bells: [],
      bellsSolved: false,
      mirrors: [0.4, -0.6, 0.2],
      mirrorsSolved: false,
    },
    lanternOil: 100,
    bellAir: 100,
    ended: false,
    pos: { x: 0, y: -6.2, z: 42, yaw: Math.PI, pitch: -0.12 },
  }
}

export function loadSave(): SaveState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultSave()
    const parsed = JSON.parse(raw) as Partial<SaveState>
    const base = defaultSave()
    return {
      ...base,
      ...parsed,
      puzzles: { ...base.puzzles, ...(parsed.puzzles ?? {}) },
      pos: { ...base.pos, ...(parsed.pos ?? {}) },
      brushed: parsed.brushed ?? [],
      rubbings: parsed.rubbings ?? [],
      fragments: parsed.fragments ?? [],
      restored: parsed.restored ?? [],
    }
  } catch {
    return defaultSave()
  }
}

export function writeSave(state: SaveState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
