import { DISTRICT_NAME, type DistrictId } from './worldgen.ts'
import { ARTIFACT_FLAVOR, INSCRIPTIONS, JOURNAL_PREFACE } from './lore.ts'
import type { SaveState } from './save.ts'
import { ARTIFACTS } from './puzzles.ts'
import { headingDegrees, markerArrow } from './compass.ts'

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
  readonly journal = el<HTMLDivElement>('journal-panel')
  readonly intro = el<HTMLDivElement>('intro-screen')
  readonly puzzle = el<HTMLDivElement>('puzzle-panel')
  readonly restore = el<HTMLDivElement>('restore-panel')
  readonly victory = el<HTMLDivElement>('victory-screen')
  private toastTimer = 0

  showLoading(text: string, progress = 0): void {
    this.loading.classList.remove('hidden')
    el('loading-text').textContent = text
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)))
    const fill = document.getElementById('loading-fill')
    const label = document.getElementById('loading-pct')
    if (fill) fill.style.width = `${pct}%`
    if (label) label.textContent = `${pct}%`
  }

  hideLoading(): void {
    this.loading.classList.add('hidden')
  }

  showDistrictLoad(text: string, progress: number): void {
    const wrap = document.getElementById('district-load')
    const fill = document.getElementById('district-fill')
    const label = document.getElementById('district-pct')
    const caption = document.getElementById('district-text')
    if (!wrap) return
    wrap.classList.remove('hidden')
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)))
    if (fill) fill.style.width = `${pct}%`
    if (label) label.textContent = `${pct}%`
    if (caption) caption.textContent = text
  }

  hideDistrictLoad(): void {
    document.getElementById('district-load')?.classList.add('hidden')
  }

  showTitle(): void {
    this.title.classList.remove('hidden')
    this.hud.classList.add('hidden')
    this.intro.classList.add('hidden')
  }

  showIntro(): void {
    this.title.classList.add('hidden')
    this.intro.classList.remove('hidden')
    this.hud.classList.add('hidden')
  }

  showPlay(): void {
    this.title.classList.add('hidden')
    this.intro.classList.add('hidden')
    this.hud.classList.remove('hidden')
  }

  setPaused(on: boolean): void {
    this.pause.classList.toggle('hidden', !on)
  }

  setJournal(on: boolean): void {
    this.journal.classList.toggle('hidden', !on)
  }

  setPuzzle(on: boolean): void {
    this.puzzle.classList.toggle('hidden', !on)
  }

  setRestore(on: boolean): void {
    this.restore.classList.toggle('hidden', !on)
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

  setWork(progress: number | null, label = '清理淤泥'): void {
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

  update(opts: {
    dt: number
    oil: number
    air: number
    depth: number
    district: DistrictId | 'deck'
    yaw: number
    tool: string
    bound: boolean
    lowAir: boolean
    marks: { label: string; angle: number }[]
  }): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= opts.dt
      if (this.toastTimer <= 0) el('toast').classList.add('hidden')
    }
    this.setBar('oil', opts.oil / 100, Math.ceil(opts.oil).toString())
    this.setBar('air', opts.air / 100, Math.ceil(opts.air).toString())
    el('depth-value').textContent = `${Math.max(0, opts.depth).toFixed(0)} m`
    el('biome-label').textContent = opts.district === 'deck' ? '考古船坞' : DISTRICT_NAME[opts.district]

    const heading = headingDegrees(opts.yaw)
    const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
    const dir = dirs[Math.round(heading / 45) % 8]
    el('compass-dir').textContent = dir
    el('compass-deg').textContent = `${heading.toFixed(0)}°`

    const row = el('beacon-row')
    row.innerHTML = opts.marks
      .map((b) => `<span>${markerArrow(b.angle)} ${b.label}</span>`)
      .join('')

    el('warn-bound').classList.toggle('hidden', !opts.bound)
    el('warn-o2').classList.toggle('hidden', !opts.lowAir)
    el('o2-vignette').classList.toggle('on', opts.lowAir)

    for (const span of Array.from(el('tool-row').querySelectorAll('span'))) {
      span.classList.toggle('active', span.getAttribute('data-tool') === opts.tool)
    }
  }

  renderJournal(save: SaveState): void {
    const body = el('journal-body')
    const entries = INSCRIPTIONS.map((ins) => {
      const known = save.rubbings.includes(ins.id)
      const brushed = save.brushed.includes(ins.id)
      return `<article class="journal-entry ${known ? '' : 'locked'}">
        <div class="thumb">${known ? '拓' : brushed ? '碑' : '？'}</div>
        <div>
          <strong>${known ? ins.title : brushed ? '已清淤，尚未拓印' : '未发现的铭文'}</strong>
          <small>${ins.district}</small>
          <p>${known ? ins.text : '用软毛刷清理淤泥，再用拓包收取文字。'}</p>
          ${known ? `<p class="muted">${ins.flavor}</p>` : ''}
        </div>
      </article>`
    }).join('')
    const arts = ARTIFACTS.map((a) => {
      const have = a.fragments.filter((f) => save.fragments.includes(f)).length
      const done = save.restored.includes(a.id)
      const flavor = ARTIFACT_FLAVOR[a.id]
      return `<div class="item-row"><div><strong>${a.name}</strong><small>${done ? '已修复并陈列' : `残片 ${have}/${a.fragments.length}`}</small><p>${flavor?.desc ?? a.desc}</p></div></div>`
    }).join('')
    body.innerHTML = `<p class="muted">${JOURNAL_PREFACE}</p><h3>拓片日志</h3>${entries}<h3>文物</h3>${arts}`
  }

  private setBar(id: string, ratio: number, label: string): void {
    el<HTMLElement>(`bar-${id}`).style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`
    el(`val-${id}`).textContent = label
  }
}
