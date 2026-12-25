import { BIOME_NAME, type BiomeId } from './worldgen.ts'
import { CODEX, ITEM_DESC, ITEM_NAME, RECIPES, type Inventory, type ItemId } from './inventory.ts'
import type { Survival } from './survival.ts'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing #${id}`)
  return node as T
}

export class Hud {
  readonly loading = el<HTMLDivElement>('loading')
  readonly title = el<HTMLDivElement>('title-screen')
  readonly hud = el<HTMLDivElement>('hud')
  readonly pause = el<HTMLDivElement>('pause-menu')
  readonly inventory = el<HTMLDivElement>('inventory-panel')
  readonly death = el<HTMLDivElement>('death-screen')
  readonly victory = el<HTMLDivElement>('victory-screen')
  private toastTimer = 0
  tab: 'items' | 'craft' | 'codex' = 'items'

  showLoading(text: string): void {
    this.loading.classList.remove('hidden')
    el('loading-text').textContent = text
  }

  hideLoading(): void {
    this.loading.classList.add('hidden')
  }

  showTitle(): void {
    this.title.classList.remove('hidden')
    this.hud.classList.add('hidden')
  }

  showPlay(): void {
    this.title.classList.add('hidden')
    this.hud.classList.remove('hidden')
  }

  setPaused(on: boolean): void {
    this.pause.classList.toggle('hidden', !on)
  }

  setInventory(on: boolean): void {
    this.inventory.classList.toggle('hidden', !on)
  }

  setDeath(on: boolean, reason = ''): void {
    this.death.classList.toggle('hidden', !on)
    if (on) el('death-reason').textContent = reason
  }

  setVictory(on: boolean): void {
    this.victory.classList.toggle('hidden', !on)
  }

  toast(text: string): void {
    const node = el('toast')
    node.textContent = text
    node.classList.remove('hidden')
    this.toastTimer = 2.6
  }

  setPrompt(text: string | null): void {
    const node = el('interact-prompt')
    if (!text) {
      node.classList.add('hidden')
      return
    }
    node.textContent = text
    node.classList.remove('hidden')
  }

  setScan(progress: number | null, label = '扫描中'): void {
    const wrap = el('scan-wrap')
    if (progress === null) {
      wrap.classList.add('hidden')
      return
    }
    wrap.classList.remove('hidden')
    el('scan-label').textContent = label
    el<HTMLElement>('scan-fill').style.width = `${Math.round(progress * 100)}%`
  }

  setLockHint(on: boolean): void {
    el('lock-hint').classList.toggle('hidden', !on)
  }

  setTouchToggleLabel(text: string): void {
    const btn = document.getElementById('btn-touch-toggle')
    if (btn) btn.textContent = text
  }

  flashDamage(): void {
    const flash = el('damage-flash')
    flash.style.background = 'rgba(180, 10, 20, 0.28)'
    window.setTimeout(() => {
      flash.style.background = 'rgba(180, 10, 20, 0)'
    }, 90)
  }

  update(opts: {
    dt: number
    survival: Survival
    depth: number
    biome: BiomeId | 'pod'
    yaw: number
    tool: string
    crush: boolean
    bound: boolean
    lowO2: boolean
    beacons: { label: string; angle: number }[]
  }): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= opts.dt
      if (this.toastTimer <= 0) el('toast').classList.add('hidden')
    }

    const s = opts.survival
    this.setBar('o2', s.oxygen / s.maxOxygen, Math.ceil(s.oxygen).toString())
    this.setBar('hp', s.health / 100, Math.ceil(s.health).toString())
    this.setBar('food', s.hunger / 100, Math.ceil(s.hunger).toString())
    this.setBar('water', s.hydration / 100, Math.ceil(s.hydration).toString())
    el('depth-value').textContent = `${Math.max(0, opts.depth).toFixed(0)} m`
    el('biome-label').textContent = opts.biome === 'pod' ? '救生舱内部' : BIOME_NAME[opts.biome]

    const heading = ((-opts.yaw * 180) / Math.PI + 360) % 360
    const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
    const dir = dirs[Math.round(heading / 45) % 8]
    el('compass-strip').textContent = `${dir}  ${heading.toFixed(0)}°`

    const row = el('beacon-row')
    row.innerHTML = opts.beacons
      .map((b) => {
        const rel = ((b.angle * 180) / Math.PI + 540) % 360 - 180
        const arrow = rel > 18 ? '→' : rel < -18 ? '←' : '↑'
        return `<span>${arrow} ${b.label}</span>`
      })
      .join('')

    el('warn-depth').classList.toggle('hidden', !opts.crush)
    el('warn-bound').classList.toggle('hidden', !opts.bound)
    el('warn-o2').classList.toggle('hidden', !opts.lowO2)
    el('o2-vignette').classList.toggle('on', opts.lowO2)
    el('crush-vignette').classList.toggle('on', opts.crush)

    for (const span of Array.from(el('tool-row').querySelectorAll('span'))) {
      span.classList.toggle('active', span.getAttribute('data-tool') === opts.tool)
    }
  }

  renderInventory(inv: Inventory, canCraft: boolean): void {
    el('craft-hint').textContent = canCraft
      ? '制造台已连接。选择图纸进行制造。'
      : '快捷查看可随时打开。完整制造需靠近或进入救生舱。'

    const items = el('tab-items')
    const craft = el('tab-craft')
    const codex = el('tab-codex')
    items.classList.toggle('hidden', this.tab !== 'items')
    craft.classList.toggle('hidden', this.tab !== 'craft')
    codex.classList.toggle('hidden', this.tab !== 'codex')
    for (const btn of Array.from(this.inventory.querySelectorAll('.tab'))) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === this.tab)
    }

    const owned = (Object.keys(ITEM_NAME) as ItemId[]).filter((id) => inv.get(id) > 0)
    items.innerHTML = owned.length
      ? owned
          .map((id) => {
            const usable = id === 'cookedFish' || id === 'filteredWater' || id === 'medkit'
            return `<div class="item-row"><div><strong>${ITEM_NAME[id]} × ${inv.get(id)}</strong><small>${ITEM_DESC[id]}</small></div>${
              usable ? `<button type="button" data-use="${id}">使用</button>` : ''
            }</div>`
          })
          .join('')
      : '<p class="muted">背包是空的。去采集、捕鱼或扫描残骸吧。</p>'

    craft.innerHTML = RECIPES.map((recipe) => {
      const unlocked = inv.blueprints.has(recipe.id)
      const inputs = Object.entries(recipe.inputs)
        .map(([id, n]) => `${ITEM_NAME[id as ItemId]} ${inv.get(id as ItemId)}/${n}`)
        .join(' · ')
      const disabled = !canCraft || !inv.canCraft(recipe)
      return `<div class="recipe ${unlocked ? '' : 'locked'}"><div><strong>${recipe.name}</strong><small>${
        unlocked ? inputs : '尚未解锁图纸'
      } · ${recipe.hint}</small></div><button type="button" data-craft="${recipe.id}" ${disabled ? 'disabled' : ''}>制造</button></div>`
    }).join('')

    const entries = Object.entries(CODEX)
    codex.innerHTML = entries
      .map(([id, entry]) => {
        const known = inv.scanned.has(id)
        return `<div class="codex-entry"><div><strong>${known ? entry.title : '未扫描条目'}</strong><p>${
          known ? entry.body : '使用扫描器记录该目标后解锁。'
        }</p></div></div>`
      })
      .join('')
  }

  private setBar(id: string, ratio: number, label: string): void {
    el<HTMLElement>(`bar-${id}`).style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`
    el(`val-${id}`).textContent = label
  }
}
