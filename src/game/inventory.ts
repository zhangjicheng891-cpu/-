export type ItemId =
  | 'glowFish'
  | 'saltFish'
  | 'cookedFish'
  | 'filteredWater'
  | 'titanium'
  | 'copper'
  | 'quartz'
  | 'kelpSeed'
  | 'glowCrystal'
  | 'scrapMetal'
  | 'medkit'
  | 'beaconPart'
  | 'o2Tank'
  | 'swimFins'
  | 'headlamp'
  | 'depthModule'
  | 'rescueBeacon'

export const ITEM_NAME: Record<ItemId, string> = {
  glowFish: '荧光鱼',
  saltFish: '盐囊鱼',
  cookedFish: '烤鱼',
  filteredWater: '过滤水',
  titanium: '钛矿',
  copper: '铜矿',
  quartz: '石英',
  kelpSeed: '海藻种子',
  glowCrystal: '发光晶体',
  scrapMetal: '废金属残骸',
  medkit: '医疗包',
  beaconPart: '信标零件',
  o2Tank: '高压氧气罐',
  swimFins: '推进鳍',
  headlamp: '头灯',
  depthModule: '抗压模块',
  rescueBeacon: '救援信标核心',
}

export const ITEM_DESC: Record<ItemId, string> = {
  glowFish: '浅滩常见的小型发光鱼，可烤制食用。',
  saltFish: '体内富含可过滤水分的小型鱼类。',
  cookedFish: '恢复饱食。',
  filteredWater: '恢复水分。',
  titanium: '救生舱与装备的基础金属。',
  copper: '导电与工具零件材料。',
  quartz: '透明晶体，用于灯具与面罩。',
  kelpSeed: '海藻森林的发光种子簇。',
  glowCrystal: '热泉裂谷的稀有生物结晶。',
  scrapMetal: '沉船与残骸上剥落的金属。',
  medkit: '恢复生命值。',
  beaconPart: '修复救援信标所需的关键零件。',
  o2Tank: '提升氧气上限。',
  swimFins: '提升游动速度。',
  headlamp: '按 L 开关的潜水头灯。',
  depthModule: '提高安全抗压深度。',
  rescueBeacon: '向轨道发出救援信号。',
}

export type BlueprintId =
  | 'cookedFish'
  | 'filteredWater'
  | 'medkit'
  | 'o2Tank'
  | 'swimFins'
  | 'headlamp'
  | 'depthModule'
  | 'rescueBeacon'

export interface Recipe {
  id: BlueprintId
  name: string
  output: ItemId
  outputCount: number
  inputs: Partial<Record<ItemId, number>>
  hint: string
}

export const RECIPES: Recipe[] = [
  { id: 'cookedFish', name: '烤鱼', output: 'cookedFish', outputCount: 1, inputs: { glowFish: 1 }, hint: '恢复饱食' },
  { id: 'filteredWater', name: '过滤水', output: 'filteredWater', outputCount: 1, inputs: { saltFish: 1 }, hint: '恢复水分' },
  { id: 'medkit', name: '医疗包', output: 'medkit', outputCount: 1, inputs: { kelpSeed: 2 }, hint: '恢复生命' },
  { id: 'o2Tank', name: '高压氧气罐', output: 'o2Tank', outputCount: 1, inputs: { titanium: 3, copper: 1 }, hint: '氧气上限提升至 90' },
  { id: 'swimFins', name: '推进鳍', output: 'swimFins', outputCount: 1, inputs: { titanium: 1, kelpSeed: 2, scrapMetal: 1 }, hint: '游速提升' },
  { id: 'headlamp', name: '头灯', output: 'headlamp', outputCount: 1, inputs: { titanium: 1, copper: 1, quartz: 1 }, hint: 'L 开关照明' },
  { id: 'depthModule', name: '抗压模块', output: 'depthModule', outputCount: 1, inputs: { titanium: 3, copper: 2, glowCrystal: 1 }, hint: '安全深度提升至 140 m' },
  { id: 'rescueBeacon', name: '救援信标核心', output: 'rescueBeacon', outputCount: 1, inputs: { beaconPart: 3, titanium: 2, glowCrystal: 2 }, hint: '修复信标并完成求生目标' },
]

export const CODEX: Record<string, { title: string; body: string }> = {
  glowFish: { title: '荧光鱼', body: '栖息于浅滩珊瑚礁的小型鱼类，腹部发出微光。可徒手捕捉。' },
  saltFish: { title: '盐囊鱼', body: '体侧有半透明水囊，是过滤淡水的可靠来源。' },
  stalker: { title: '裂齿巡游鱼', body: '海藻森林中的中型掠食者，会循声靠近并撕咬潜水员。' },
  leviathan: { title: '裂谷巨影', body: '热泉裂谷的大型掠食者。低吼是它巡游的警告，切勿在无抗压装备时深入。' },
  brainCoral: { title: '脑纹珊瑚', body: '浅滩常见的圆丘状珊瑚，表面沟回能折射阳光。' },
  tableCoral: { title: '桌形珊瑚', body: '平板状珊瑚群落，为小型鱼类提供遮蔽。' },
  kelp: { title: '缠绕海藻', body: '高耸的海藻茎秆，种子簇在暗处发出黄绿色光。' },
  vent: { title: '热泉喷口', body: '裂谷底部喷出富含矿物的热水，周围沉积着发光晶体。' },
  lifepod: { title: '救生舱', body: '坠落时弹出的单人舱。舱内有制造台，靠近舱体可快速补充氧气。' },
  wreckShallows: { title: '浅滩残骸', body: '坠落碎片散落在珊瑚礁边缘，可扫描出基础生存图纸。' },
  wreckKelp: { title: '海藻残骸', body: '被海藻缠住的设备舱，记录着推进与照明图纸。' },
  wreckTrench: { title: '裂谷残骸', body: '深渊边缘的耐压舱段，保存着抗压模块数据。' },
  wreckVent: { title: '热泉科技舱', body: '靠近喷口的密封舱，内存有救援信标核心图纸。' },
  titanium: { title: '钛矿', body: '浅滩岩缝中的银白矿结。' },
  copper: { title: '铜矿', body: '带绿色锈迹的导电矿石。' },
  quartz: { title: '石英', body: '清澈晶体，常嵌在珊瑚底座附近。' },
  scrapMetal: { title: '废金属残骸', body: '海藻森林与残骸周围的金属碎片。' },
  glowCrystal: { title: '发光晶体', body: '热泉附近的稀有结晶，是深层装备的关键材料。' },
}

export class Inventory {
  counts = new Map<ItemId, number>()
  blueprints = new Set<BlueprintId>(['cookedFish', 'filteredWater'])
  scanned = new Set<string>()
  upgrades = {
    o2Tank: false,
    swimFins: false,
    headlamp: false,
    depthModule: false,
  }

  reset(): void {
    this.counts.clear()
    this.blueprints = new Set(['cookedFish', 'filteredWater'])
    this.scanned.clear()
    this.upgrades = { o2Tank: false, swimFins: false, headlamp: false, depthModule: false }
  }

  add(id: ItemId, n = 1): void {
    this.counts.set(id, (this.counts.get(id) ?? 0) + n)
  }

  get(id: ItemId): number {
    return this.counts.get(id) ?? 0
  }

  take(id: ItemId, n = 1): boolean {
    const have = this.get(id)
    if (have < n) return false
    this.counts.set(id, have - n)
    return true
  }

  unlock(id: BlueprintId): boolean {
    if (this.blueprints.has(id)) return false
    this.blueprints.add(id)
    return true
  }

  canCraft(recipe: Recipe): boolean {
    if (!this.blueprints.has(recipe.id)) return false
    for (const [item, need] of Object.entries(recipe.inputs) as [ItemId, number][]) {
      if (this.get(item) < need) return false
    }
    return true
  }

  craft(recipe: Recipe): boolean {
    if (!this.canCraft(recipe)) return false
    for (const [item, need] of Object.entries(recipe.inputs) as [ItemId, number][]) {
      this.take(item, need)
    }
    this.add(recipe.output, recipe.outputCount)
    if (recipe.output === 'o2Tank') this.upgrades.o2Tank = true
    if (recipe.output === 'swimFins') this.upgrades.swimFins = true
    if (recipe.output === 'headlamp') this.upgrades.headlamp = true
    if (recipe.output === 'depthModule') this.upgrades.depthModule = true
    return true
  }
}
