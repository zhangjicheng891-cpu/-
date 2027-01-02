import * as THREE from 'three'
import { GameAudio } from './audio.ts'
import { Hud } from './hud.ts'
import { markerAngle } from './compass.ts'
import { Player } from './player.ts'
import { World } from './world.ts'
import { districtAt } from './worldgen.ts'
import { loadQuality, saveQuality, QUALITY_LABEL, type QualityTier } from './quality.ts'
import type { CityLibrary } from './city.ts'
import type { Cc0Library } from './cc0.ts'
import { isTouchCapable, TouchControls } from './touch.ts'
import { INTRO_CARDS, INSCRIPTIONS, ENDING_TEXT, FRAGMENT_LABELS, fragmentFlavor } from './lore.ts'
import { clearSave, defaultSave, loadSave, writeSave, type SaveState } from './save.ts'
import {
  ARTIFACTS,
  BELL_FREQ,
  BELL_NAMES,
  BELL_ORDER,
  GATE_LABELS,
  bellsSolved,
  gateSolved,
  mirrorsSolved,
} from './puzzles.ts'
import type { ToolId } from './viewmodel.ts'

type Mode = 'title' | 'intro' | 'playing' | 'paused' | 'journal' | 'puzzle' | 'restore' | 'victory'

const TOOLS: ToolId[] = ['compass', 'brush', 'rubbing', 'lantern']

export class Game {
  private world: World
  private player = new Player()
  private hud = new Hud()
  private audio = new GameAudio()
  private keys = new Set<string>()
  private mode: Mode = 'title'
  private tool: ToolId = 'compass'
  private time = 0
  private last = performance.now()
  private pointerLocked = false
  private lampOn = false
  private canvas: HTMLCanvasElement
  private quality: QualityTier = loadQuality()
  private lastMoving = false
  private touch: TouchControls
  private touchPref: 'auto' | 'on' | 'off' = 'auto'
  private shotLock = false
  private save: SaveState = loadSave()
  private introIndex = 0
  private brushId: string | null = null
  private brushProgress = 0
  private silt = new Map<string, number>()
  private puzzleKind: 'gate' | 'bells' | 'mirrors' | null = null
  private restoreTurns = new Map<string, number>()
  private restoreDrag = false
  private restoreSelected = 'ding-a'
  private saveTimer = 0
  private glideToGate = 0
  private city: CityLibrary

  constructor(canvas: HTMLCanvasElement, city: CityLibrary, cc0: Cc0Library | null = null) {
    this.canvas = canvas
    this.city = city
    this.hud.showLoading('正在生成澜城…', 0.7)
    this.world = new World(canvas, city, cc0)
    this.world.onDistrictProgress = (text, progress) => {
      if (this.mode === 'playing' || this.mode === 'restore' || this.mode === 'journal' || this.mode === 'puzzle') {
        this.hud.showDistrictLoad(text, progress)
      }
    }
    this.touch = new TouchControls({
      onPause: () => this.togglePause(),
      onTool: (tool) => this.selectTool(tool),
      onAction: (code) => this.handleAction(code),
    })
    this.bind()
    this.syncTouchMode()
    for (const ins of INSCRIPTIONS) this.silt.set(ins.id, this.save.brushed.includes(ins.id) ? 0 : 1)
    this.applySaveToWorld()
    void this.world.preloadSlice((text, progress) => this.hud.showLoading(text, progress)).then(() => {
      this.applySaveToWorld()
      this.hud.hideLoading()
      this.hud.showTitle()
    })
    this.loop(this.last)
    this.exposeDebug()
  }

  private bind(): void {
    window.addEventListener('resize', () => this.world.resize())
    window.addEventListener('orientationchange', () => this.world.resize())
    window.visualViewport?.addEventListener('resize', () => this.world.resize())
    window.addEventListener('keydown', (e) => this.onKey(e, true))
    window.addEventListener('keyup', (e) => this.onKey(e, false))
    window.addEventListener('mousemove', (e) => this.onMouse(e))
    this.canvas.addEventListener('mousedown', (e) => this.onCanvasDown(e))
    this.canvas.addEventListener('click', (e) => this.onCanvasClick(e))
    this.canvas.addEventListener('pointerdown', (e) => this.onRestorePointerDown(e))
    window.addEventListener('pointermove', (e) => this.onRestoreDrag(e))
    window.addEventListener('mouseup', () => {
      this.player.dragging = false
      this.restoreDrag = false
    })
    window.addEventListener('pointerup', () => {
      this.restoreDrag = false
    })
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas
    })

    document.getElementById('btn-start')?.addEventListener('click', () => this.start())
    document.getElementById('btn-continue')?.addEventListener('click', () => this.continueGame())
    document.getElementById('btn-resume')?.addEventListener('click', () => this.resume())
    document.getElementById('btn-restart')?.addEventListener('click', () => this.restart())
    document.getElementById('btn-keep')?.addEventListener('click', () => this.keepExploring())
    document.getElementById('btn-intro-next')?.addEventListener('click', () => this.advanceIntro())
    document.getElementById('btn-controls')?.addEventListener('click', () => {
      document.getElementById('controls-help')?.classList.toggle('hidden')
    })
    document.getElementById('btn-mute')?.addEventListener('click', () => this.toggleMute())
    document.getElementById('btn-touch-toggle')?.addEventListener('click', () => this.cycleTouchPref())
    document.getElementById('btn-close-journal')?.addEventListener('click', () => this.closeJournal())
    document.getElementById('btn-close-puzzle')?.addEventListener('click', () => this.closePuzzle())
    document.getElementById('btn-close-restore')?.addEventListener('click', () => this.closeRestore())
    document.getElementById('quality-row')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button')
      const tier = btn?.getAttribute('data-quality')
      if (tier === 'high' || tier === 'medium' || tier === 'low') this.setQuality(tier)
    })
    this.syncQualityButtons()
    document.getElementById('puzzle-body')?.addEventListener('click', (e) => this.onPuzzleClick(e))
    document.getElementById('restore-body')?.addEventListener('click', (e) => this.onRestoreClick(e))
  }

  private start(): void {
    this.audio.unlock()
    this.save = defaultSave()
    this.player.reset()
    this.introIndex = 0
    this.mode = 'intro'
    this.renderIntro()
    this.hud.showIntro()
  }

  private continueGame(): void {
    this.audio.unlock()
    this.save = loadSave()
    this.player.pos.set(this.save.pos.x, this.save.pos.y, this.save.pos.z)
    this.player.yaw = this.save.pos.yaw
    this.player.pitch = this.save.pos.pitch
    if (!this.save.introDone) {
      this.mode = 'intro'
      this.introIndex = 0
      this.renderIntro()
      this.hud.showIntro()
      return
    }
    this.mode = 'playing'
    this.hud.showPlay()
    this.requestLock()
  }

  private restart(): void {
    clearSave()
    this.start()
    this.hud.setPaused(false)
    this.hud.setVictory(false)
  }

  private resume(): void {
    this.mode = 'playing'
    this.hud.setPaused(false)
    this.requestLock()
  }

  private keepExploring(): void {
    this.hud.setVictory(false)
    this.mode = 'playing'
    this.requestLock()
  }

  private renderIntro(): void {
    const card = INTRO_CARDS[this.introIndex]
    const eye = document.getElementById('intro-eyebrow')
    const title = document.getElementById('intro-title')
    const body = document.getElementById('intro-body')
    if (eye) eye.textContent = card.eyebrow
    if (title) title.textContent = card.title
    if (body) body.textContent = card.body
  }

  private advanceIntro(): void {
    this.introIndex += 1
    if (this.introIndex >= INTRO_CARDS.length) {
      this.save.introDone = true
      this.persist()
      this.mode = 'playing'
      this.hud.showPlay()
      this.glideToGate = 1.4
      this.requestLock()
      return
    }
    this.renderIntro()
  }

  private toggleMute(): void {
    this.audio.unlock()
    const muted = this.audio.toggleMute()
    this.hud.toast(muted ? '已静音' : '声音已开启')
  }

  private setQuality(tier: QualityTier): void {
    this.quality = tier
    saveQuality(tier)
    this.world.setQuality(tier)
    this.syncQualityButtons()
    this.hud.toast(`画质已设为${QUALITY_LABEL[tier]}`)
  }

  private syncQualityButtons(): void {
    for (const btn of Array.from(document.querySelectorAll('#quality-row button'))) {
      btn.classList.toggle('active', btn.getAttribute('data-quality') === this.quality)
    }
  }

  private requestLock(): void {
    if (this.touch.enabled) return
    const req = this.canvas.requestPointerLock()
    if (req && typeof (req as Promise<void>).catch === 'function') {
      void (req as Promise<void>).catch(() => undefined)
    }
  }

  private onCanvasClick(e: MouseEvent): void {
    if (this.mode === 'restore') {
      this.restoreDrag = true
      return
    }
    if (this.mode !== 'playing') return
    this.tryWorldPuzzle()
    void e
  }

  private restorePieceKey(index: number): string {
    return ['ding-a', 'ding-b', 'ding-c', 'vase-a', 'bi-a'][index] ?? 'ding-a'
  }

  private onRestorePointerDown(e: PointerEvent): void {
    if (this.mode !== 'restore') return
    const rect = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.world.camera)
    const index = this.world.pickRestorePiece(ray.ray.origin, ray.ray.direction)
    if (index >= 0) this.restoreSelected = this.restorePieceKey(index)
    this.restoreDrag = true
  }

  private onRestoreDrag(e: PointerEvent): void {
    if (this.mode !== 'restore' || !this.restoreDrag) return
    const id = this.restoreSelected
    const yaw = (this.restoreTurns.get(id) ?? 40) + e.movementX * 0.55
    const pitchKey = `${id}-x`
    const pitch = (this.restoreTurns.get(pitchKey) ?? 18) + e.movementY * 0.4
    this.restoreTurns.set(id, yaw)
    this.restoreTurns.set(pitchKey, pitch)
    this.syncRestore3D()
    const yawN = ((yaw % 360) + 360) % 360
    const pitchN = ((pitch % 360) + 360) % 360
    if ((yawN < 12 || yawN > 348) && (pitchN < 14 || pitchN > 346)) {
      this.restoreTurns.set(id, 0)
      this.restoreTurns.set(pitchKey, 0)
      this.hud.toast('残片吻合')
      this.syncRestore3D()
    }
  }

  private tryWorldPuzzle(): void {
    const dir = new THREE.Vector3()
    this.world.camera.getWorldDirection(dir)
    const hit = this.world.pickPuzzle(this.world.camera.position, dir)
    if (!hit) return
    if (hit.kind === 'gate') {
      this.save.puzzles.gate[hit.index] = (((this.save.puzzles.gate[hit.index] + 1) % 8) + 8) % 8
      this.world.setGateRings(this.save.puzzles.gate)
      this.hud.toast(`石环转至 ${GATE_LABELS[this.save.puzzles.gate[hit.index]]}`)
      if (gateSolved(this.save.puzzles.gate)) {
        this.save.puzzles.gateSolved = true
        this.hud.toast('三环归位，瓮城石门开启')
      }
      this.persist()
    } else if (hit.kind === 'bell') {
      this.audio.bell(BELL_FREQ[hit.index])
      this.world.swingBell(hit.index, this.time)
      const next = [...this.save.puzzles.bells, hit.index]
      if (next[next.length - 1] !== BELL_ORDER[next.length - 1]) {
        this.save.puzzles.bells = []
        this.hud.toast('钟序不合，余音散去')
      } else {
        this.save.puzzles.bells = next
        if (bellsSolved(next)) {
          this.save.puzzles.bellsSolved = true
          this.hud.toast('五音既正，钟楼门开')
        }
      }
      this.persist()
    } else if (hit.kind === 'mirror') {
      this.save.puzzles.mirrors[hit.index] += 0.18
      this.world.setMirrors(this.save.puzzles.mirrors)
      const ok = mirrorsSolved(this.save.puzzles.mirrors)
      this.world.setBeamVisible(true, ok)
      if (ok) {
        this.save.puzzles.mirrorsSolved = true
        this.hud.toast('光束穿过大殿，落在殿印上')
      }
      this.persist()
    }
  }

  private onCanvasDown(e: MouseEvent): void {
    if (this.mode === 'restore') {
      this.restoreDrag = true
      return
    }
    if (this.mode !== 'playing') return
    this.audio.unlock()
    if (this.touch.enabled) return
    if (!this.pointerLocked) {
      this.requestLock()
      this.player.dragging = true
      this.player.lastX = e.clientX
      this.player.lastY = e.clientY
    }
  }

  private onMouse(e: MouseEvent): void {
    if (this.mode !== 'playing') return
    if (this.touch.enabled) return
    if (this.pointerLocked) {
      this.player.look(e.movementX, e.movementY)
      return
    }
    if (this.player.dragging) {
      this.player.look(e.clientX - this.player.lastX, e.clientY - this.player.lastY)
      this.player.lastX = e.clientX
      this.player.lastY = e.clientY
    }
  }

  private cycleTouchPref(): void {
    this.touchPref = this.touchPref === 'auto' ? 'on' : this.touchPref === 'on' ? 'off' : 'auto'
    this.syncTouchMode()
  }

  private syncTouchMode(): void {
    const autoOn = isTouchCapable()
    const on = this.touchPref === 'on' || (this.touchPref === 'auto' && autoOn)
    this.touch.setEnabled(on)
    const label = this.touchPref === 'auto' ? `触控按钮：自动（${on ? '开' : '关'}）` : this.touchPref === 'on' ? '触控按钮：开' : '触控按钮：关'
    this.hud.setTouchToggleLabel(label)
  }

  private selectTool(digit: '1' | '2' | '3' | '4'): void {
    const idx = Number(digit) - 1
    this.tool = TOOLS[idx] ?? 'compass'
    if (this.tool === 'lantern') this.lampOn = true
  }

  private handleAction(code: string): void {
    if (code === 'Tab') {
      if (this.mode === 'journal') this.closeJournal()
      else if (this.mode === 'playing') this.openJournal()
      return
    }
    if (this.mode !== 'playing') return
    if (code === 'KeyE') this.interact()
  }

  private togglePause(): void {
    if (this.mode === 'journal') this.closeJournal()
    else if (this.mode === 'puzzle') this.closePuzzle()
    else if (this.mode === 'restore') this.closeRestore()
    else if (this.mode === 'paused') this.resume()
    else if (this.mode === 'playing') {
      this.mode = 'paused'
      this.hud.setPaused(true)
      document.exitPointerLock()
    }
  }

  private activeKeys(): Set<string> {
    if (!this.touch.enabled) return this.keys
    const merged = new Set(this.keys)
    for (const code of this.touch.state.keys) merged.add(code)
    return merged
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (['Tab', 'Space'].includes(e.code)) e.preventDefault()
    if (down) this.keys.add(e.code)
    else this.keys.delete(e.code)
    if (!down) return
    if (e.code === 'KeyM') this.toggleMute()
    if (this.mode === 'title' || this.mode === 'intro') return
    if (e.code === 'Escape') {
      this.togglePause()
      return
    }
    if (this.mode === 'paused' || this.mode === 'victory') return
    if (e.code === 'Tab' || e.code === 'KeyI') {
      if (this.mode === 'journal') this.closeJournal()
      else this.openJournal()
      return
    }
    if (this.mode !== 'playing') return
    if (e.code === 'Digit1') this.selectTool('1')
    if (e.code === 'Digit2') this.selectTool('2')
    if (e.code === 'Digit3') this.selectTool('3')
    if (e.code === 'Digit4' || e.code === 'KeyL') this.selectTool('4')
    if (e.code === 'KeyE') this.interact()
  }

  private openJournal(): void {
    this.mode = 'journal'
    this.hud.setJournal(true)
    this.hud.renderJournal(this.save)
    document.exitPointerLock()
  }

  private closeJournal(): void {
    this.hud.setJournal(false)
    this.mode = 'playing'
    this.requestLock()
  }

  private closePuzzle(): void {
    this.hud.setPuzzle(false)
    this.puzzleKind = null
    this.mode = 'playing'
    this.requestLock()
  }

  private closeRestore(): void {
    this.hud.setRestore(false)
    this.world.hideRestorePieces()
    this.mode = 'playing'
    this.requestLock()
  }

  private nearest() {
    let best = null as (typeof this.world.markers)[number] | null
    let bestD = 999
    for (const m of this.world.markers) {
      const d = this.player.pos.distanceTo(new THREE.Vector3(m.x, m.y, m.z))
      if (d < m.radius && d < bestD) {
        best = m
        bestD = d
      }
    }
    return best
  }

  private interact(): void {
    const target = this.nearest()
    if (!target) {
      if (this.player.nearBase() && !this.player.onDeck) {
        this.player.boardDeck()
        this.save.lanternOil = 100
        this.save.bellAir = 100
        this.hud.toast('回到船坞，灯油与潜水钟气量已补满')
        this.persist()
      }
      return
    }
    if (target.kind === 'base') {
      if (this.player.onDeck) {
        this.player.leaveDeck()
        this.hud.toast('离开船坞，下潜澜城')
      } else {
        this.player.boardDeck()
        this.save.lanternOil = 100
        this.save.bellAir = 100
        this.hud.toast('登上船坞，灯油与气量已补满')
      }
      this.persist()
      return
    }
    if (target.kind === 'restore') {
      this.openRestore()
      return
    }
    if (target.kind === 'puzzle') {
      if (target.id === 'puzzle-gate' || target.id === 'puzzle-bells' || target.id === 'puzzle-mirrors') {
        this.tryWorldPuzzle()
        this.hud.toast('对准石环、编钟或铜镜后点击即可操作')
      }
      return
    }
    if (target.kind === 'fragment') {
      if (!this.save.fragments.includes(target.id)) {
        this.save.fragments.push(target.id)
        this.audio.pickup()
        this.hud.toast(fragmentFlavor(target.id))
        this.persist()
      }
      return
    }
    if (target.kind === 'inscription') {
      this.handleInscription(target.id)
      return
    }
    if (target.kind === 'seal') this.tryEnding()
  }

  private handleInscription(id: string): void {
    const remain = this.silt.get(id) ?? 0
    if (remain > 0.05) {
      if (this.tool !== 'brush') {
        this.hud.toast('先换上软毛刷清理淤泥')
        return
      }
      this.brushId = id
      return
    }
    if (this.tool !== 'rubbing') {
      this.hud.toast('铭文已露出，换上拓包收取文字')
      return
    }
    if (!this.save.rubbings.includes(id)) {
      this.save.rubbings.push(id)
      this.audio.rubbing()
      const ins = INSCRIPTIONS.find((i) => i.id === id)
      this.hud.toast(`拓得《${ins?.title ?? '铭文'}》，已写入考古日志`)
      this.persist()
    }
  }

  private updateBrush(dt: number): void {
    const holding = this.tool === 'brush' && (this.activeKeys().has('KeyE') || this.brushId)
    const target = this.nearest()
    if (!holding || !target || target.kind !== 'inscription') {
      this.brushId = null
      this.brushProgress = 0
      this.hud.setWork(null)
      return
    }
    const remain = this.silt.get(target.id) ?? 0
    if (remain <= 0.05) {
      this.hud.setWork(null)
      return
    }
    this.brushId = target.id
    this.brushProgress += dt / 1.6
    this.audio.brush()
    this.world.puffSilt(target.x, target.y, target.z)
    this.hud.setWork(Math.min(1, this.brushProgress), `清淤 ${target.label}`)
    if (this.brushProgress >= 1) {
      this.silt.set(target.id, 0)
      this.world.setSilt(target.id, 0)
      if (!this.save.brushed.includes(target.id)) this.save.brushed.push(target.id)
      this.brushProgress = 0
      this.hud.setWork(null)
      this.hud.toast('淤泥已去，可以拓印')
      this.persist()
    } else {
      const next = Math.max(0, remain - dt / 1.6)
      this.silt.set(target.id, next)
      this.world.setSilt(target.id, next)
    }
  }

  private openPuzzle(kind: 'gate' | 'bells' | 'mirrors'): void {
    this.puzzleKind = kind
    this.hud.toast(kind === 'gate' ? '对准石环点击旋转' : kind === 'bells' ? '对准铜钟点击敲击' : '对准铜镜点击转向，观察光束')
  }

  private renderPuzzle(): void {
    const title = document.getElementById('puzzle-title')
    const body = document.getElementById('puzzle-body')
    if (!title || !body || !this.puzzleKind) return
    if (this.puzzleKind === 'gate') {
      title.textContent = '城门机关 · 三环'
      const clue = this.save.rubbings.includes('gate-stele') ? '门额：潮落三更，外乾、中离、内坎。这是开闸的旧凭证。' : '先拓瓮城门额，可知石环次序。'
      body.innerHTML = `<p class="muted">${clue}</p>${this.save.puzzles.gate
        .map(
          (v, i) =>
            `<div class="puzzle-row"><strong>${['外环', '中环', '内环'][i]} · ${GATE_LABELS[((v % 8) + 8) % 8]}</strong>
            <button type="button" data-gate="${i}" data-dir="-1">左转</button>
            <button type="button" data-gate="${i}" data-dir="1">右转</button></div>`,
        )
        .join('')}<p>${this.save.puzzles.gateSolved ? '石门已开。' : '三环对齐后，瓮城石门升起。'}</p>`
    } else if (this.puzzleKind === 'bells') {
      title.textContent = '编钟谜题'
      const clue = this.save.rubbings.includes('tower-mural') || this.save.rubbings.includes('bridge-rail')
        ? '潮祭次序：徵、宫、羽、商、角。先定城，后顺潮。'
        : '先读钟楼壁画或桥栏上闻砧留下的刻字。'
      body.innerHTML = `<p class="muted">${clue}</p><div class="bell-row">${BELL_NAMES.map(
        (n, i) => `<button type="button" data-bell="${i}">${n}</button>`,
      ).join('')}</div><p>已击：${this.save.puzzles.bells.map((i) => BELL_NAMES[i]).join(' → ') || '尚未击钟'}</p>
      <p>${this.save.puzzles.bellsSolved ? '钟楼门开。' : '顺序错误会清空重来。'}</p>`
    } else {
      title.textContent = '铜镜光路'
      body.innerHTML = `<p class="muted">三面铜镜是旧日测潮光路。旋转镜面，使光束落到殿中潮印。</p>${this.save.puzzles.mirrors
        .map(
          (v, i) =>
            `<div class="puzzle-row"><strong>镜 ${i + 1} · ${((v * 180) / Math.PI).toFixed(0)}°</strong>
            <button type="button" data-mirror="${i}" data-dir="-1">左转</button>
            <button type="button" data-mirror="${i}" data-dir="1">右转</button></div>`,
        )
        .join('')}<p>${this.save.puzzles.mirrorsSolved ? '光束已落在殿印上。' : '对齐后宫殿深处的石印会亮起。'}</p>`
    }
  }

  private onPuzzleClick(e: Event): void {
    const t = e.target as HTMLElement
    if (t.dataset.gate) {
      const i = Number(t.dataset.gate)
      const dir = Number(t.dataset.dir)
      this.save.puzzles.gate[i] = (((this.save.puzzles.gate[i] + dir) % 8) + 8) % 8
      this.world.setGateRings(this.save.puzzles.gate)
      if (gateSolved(this.save.puzzles.gate)) {
        this.save.puzzles.gateSolved = true
        this.hud.toast('三环归位，瓮城石门开启')
        this.audio.pickup()
      }
      this.persist()
      this.renderPuzzle()
    }
    if (t.dataset.bell) {
      const i = Number(t.dataset.bell)
      this.audio.bell(BELL_FREQ[i])
      const next = [...this.save.puzzles.bells, i]
      if (next[next.length - 1] !== BELL_ORDER[next.length - 1]) {
        this.save.puzzles.bells = []
        this.hud.toast('钟序不合，余音散去')
      } else {
        this.save.puzzles.bells = next
        if (bellsSolved(next)) {
          this.save.puzzles.bellsSolved = true
          this.hud.toast('五音既正，钟楼门开')
        }
      }
      this.persist()
      this.renderPuzzle()
    }
    if (t.dataset.mirror) {
      const i = Number(t.dataset.mirror)
      const dir = Number(t.dataset.dir)
      this.save.puzzles.mirrors[i] += dir * 0.18
      this.world.setMirrors(this.save.puzzles.mirrors)
      const ok = mirrorsSolved(this.save.puzzles.mirrors)
      this.world.setBeamVisible(true, ok)
      if (ok) {
        this.save.puzzles.mirrorsSolved = true
        this.hud.toast('光束落印，宫殿深处传来石响')
      }
      this.persist()
      this.renderPuzzle()
    }
  }

  private openRestore(): void {
    this.mode = 'restore'
    this.hud.setRestore(true)
    this.renderRestore()
    void this.city.loadIds(['fragment_ding', 'fragment_ding_b', 'fragment_ding_c', 'fragment_vase', 'fragment_bi', 'ding', 'celadon_vase', 'jade_bi']).then(() => {
      if (this.mode === 'restore') this.syncRestore3D()
    })
    this.syncRestore3D()
    document.exitPointerLock()
  }

  private renderRestore(): void {
    const body = document.getElementById('restore-body')
    if (!body) return
    body.innerHTML = ARTIFACTS.map((art) => {
      const have = art.fragments.every((f) => this.save.fragments.includes(f))
      const done = this.save.restored.includes(art.id)
      const pieces = art.fragments
        .map((f) => {
          const turn = this.restoreTurns.get(f) ?? 0
          const snapped = Math.abs(((turn % 360) + 360) % 360) < 18 || Math.abs((((turn % 360) + 360) % 360) - 360) < 18
          return `<div class="puzzle-row"><span>${FRAGMENT_LABELS[f] ?? f} · ${snapped ? '已吻合' : `${turn}°`}</span>
            <button type="button" data-frag="${f}" data-dir="-15" ${have && !done ? '' : 'disabled'}>左转</button>
            <button type="button" data-frag="${f}" data-dir="15" ${have && !done ? '' : 'disabled'}>右转</button></div>`
        })
        .join('')
      return `<section class="restore-card"><h3>${art.name}</h3><p class="muted">${
        done ? '已陈列于船坞架上。' : have ? `${art.desc} 拖动残片旋转，吻合处会亮起一线金缮。` : `尚未集齐残片。${art.desc}`
      }</p>${pieces}<button type="button" data-assemble="${art.id}" ${have && !done ? '' : 'disabled'}>尝试合拢</button></section>`
    }).join('')
  }

  private syncRestore3D(): void {
    const turns: Record<string, number> = {
      fragment_ding: this.restoreTurns.get('ding-a') ?? 18,
      'fragment_ding-x': this.restoreTurns.get('ding-a-x') ?? 8,
      fragment_ding_b: this.restoreTurns.get('ding-b') ?? 24,
      'fragment_ding_b-x': this.restoreTurns.get('ding-b-x') ?? 10,
      fragment_ding_c: this.restoreTurns.get('ding-c') ?? 16,
      'fragment_ding_c-x': this.restoreTurns.get('ding-c-x') ?? 12,
      fragment_vase: this.restoreTurns.get('vase-a') ?? 40,
      'fragment_vase-x': this.restoreTurns.get('vase-a-x') ?? 18,
      fragment_bi: this.restoreTurns.get('bi-a') ?? 12,
      'fragment_bi-x': this.restoreTurns.get('bi-a-x') ?? 8,
    }
    this.world.showRestorePieces(turns, this.save.restored.includes('ding'))
  }

  private onRestoreClick(e: Event): void {
    const t = e.target as HTMLElement
    if (t.dataset.frag) {
      const id = t.dataset.frag
      const dir = Number(t.dataset.dir)
      this.restoreTurns.set(id, (this.restoreTurns.get(id) ?? 40) + dir)
      this.renderRestore()
      this.syncRestore3D()
    }
    if (t.dataset.assemble) {
      const art = ARTIFACTS.find((a) => a.id === t.dataset.assemble)
      if (!art) return
      const ready = art.fragments.every((f) => {
        const turn = ((this.restoreTurns.get(f) ?? 40) % 360 + 360) % 360
        return turn < 18 || turn > 342
      })
      if (!ready) {
        this.hud.toast('残片尚未转到吻合角度')
        return
      }
      if (!this.save.restored.includes(art.id)) this.save.restored.push(art.id)
      this.world.showRestored(this.save.restored)
      this.audio.pickup()
      this.hud.toast(`${art.name} 已修复，陈列于船坞`)
      this.persist()
      this.renderRestore()
    }
  }

  private tryEnding(): void {
    const ready =
      this.save.puzzles.gateSolved &&
      this.save.puzzles.bellsSolved &&
      this.save.puzzles.mirrorsSolved &&
      this.save.restored.length >= 1 &&
      this.save.rubbings.length >= 6
    if (!ready) {
      this.hud.toast('需解开石环、编钟与铜镜，修复至少一件礼器，并收录六份拓片')
      return
    }
    this.save.ended = true
    this.world.setSeals(true, true)
    this.persist()
    this.mode = 'victory'
    const p = document.getElementById('ending-body')
    if (p) p.textContent = ENDING_TEXT
    this.hud.setVictory(true)
    document.exitPointerLock()
  }

  private persist(): void {
    this.save.pos = {
      x: this.player.pos.x,
      y: this.player.pos.y,
      z: this.player.pos.z,
      yaw: this.player.yaw,
      pitch: this.player.pitch,
    }
    this.save.lanternOil = Math.max(0, this.save.lanternOil)
    this.save.bellAir = Math.max(0, this.save.bellAir)
    writeSave(this.save)
  }

  private applySaveToWorld(): void {
    for (const ins of INSCRIPTIONS) {
      const remain = this.save.brushed.includes(ins.id) ? 0 : (this.silt.get(ins.id) ?? 1)
      this.world.setSilt(ins.id, remain)
    }
    this.world.setGateRings(this.save.puzzles.gate)
    this.world.setMirrors(this.save.puzzles.mirrors)
    this.world.setBeamVisible(this.save.puzzles.mirrorsSolved, this.save.puzzles.mirrorsSolved)
    this.world.setSeals(this.save.puzzles.mirrorsSolved, this.save.ended)
    this.world.showRestored(this.save.restored)
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.time += dt
    const cam = this.world.camera
    if (this.mode === 'title' || this.mode === 'intro') {
      this.world.updateTitleCamera(this.time)
      this.world.updateAtmosphere(dt, cam.position.y, cam.position.x, cam.position.z)
      this.world.updateDecor(dt, this.time)
      this.world.updatePlayView({
        dt,
        time: this.time,
        moving: false,
        tool: this.tool,
        lampOn: false,
        underwater: cam.position.y < 0.2,
        lowAir: false,
        visible: false,
      })
    } else if (this.mode === 'playing') {
      this.tickPlay(dt)
    } else {
      this.player.applyCamera(cam)
      this.world.updateAtmosphere(dt, cam.position.y, this.player.pos.x, this.player.pos.z)
      this.world.updateDecor(dt, this.time)
      this.world.updatePlayView({
        dt,
        time: this.time,
        moving: false,
        tool: this.tool,
        lampOn: this.lampOn,
        underwater: this.player.underwater,
        lowAir: false,
        visible: false,
      })
      const depth = this.player.onDeck ? 0 : Math.max(0, -this.player.pos.y)
      const district = this.player.onDeck
        ? 'deck'
        : districtAt(this.player.pos.x, this.player.pos.z, this.world.sampleHeight(this.player.pos.x, this.player.pos.z))
      this.hud.update({
        dt,
        oil: this.save.lanternOil,
        air: this.save.bellAir,
        depth,
        district,
        yaw: this.player.yaw,
        tool: this.tool,
        bound: false,
        lowAir: false,
        marks: this.player.onDeck
          ? [{ label: '考古船坞', angle: 0 }]
          : [
              { label: '船坞', pos: { x: 0, z: 46 } },
              { label: '瓮城', pos: { x: 0, z: 12 } },
              { label: '市坊', pos: { x: 0, z: -20 } },
              { label: '钟楼', pos: { x: 34, z: -36 } },
              { label: '太庙', pos: { x: 0, z: -62 } },
              { label: '地宫', pos: { x: 0, z: -96 } },
            ].map((b) => ({
              label: b.label,
              angle: markerAngle(b.pos.x - this.player.pos.x, b.pos.z - this.player.pos.z, this.player.yaw),
            })),
      })
    }
    if (this.mode === 'restore') this.world.viewmodel.group.visible = false
    this.touch.setPlayVisible(this.mode === 'playing')
    this.world.render()
    requestAnimationFrame(this.loop)
  }

  private tickPlay(dt: number): void {
    if (this.touch.enabled) {
      const look = this.touch.consumeLook()
      if (look.dx || look.dy) this.player.look(look.dx, look.dy)
    }
    if (this.glideToGate > 0 && !this.shotLock) {
      this.glideToGate = Math.max(0, this.glideToGate - dt)
      this.player.yaw = 0
      this.player.pos.z -= dt * 2.2
    }
    const move = this.shotLock ? { swimming: false, nearBound: false, splashed: false } : this.player.update(dt, this.activeKeys(), this.world)
    this.player.applyCamera(this.world.camera)
    const depth = this.player.onDeck ? 0 : Math.max(0, -this.player.pos.y)
    const district = this.player.onDeck ? 'deck' : districtAt(this.player.pos.x, this.player.pos.z, this.world.sampleHeight(this.player.pos.x, this.player.pos.z))
    if (district !== 'deck') {
      void this.world.ensureDistrict(district).finally(() => this.hud.hideDistrictLoad())
    }
    this.world.updateAtmosphere(dt, this.world.camera.position.y, this.player.pos.x, this.player.pos.z)
    this.world.updateDecor(dt, this.time)

    if (!this.shotLock && this.player.underwater) {
      this.save.bellAir = Math.max(0, this.save.bellAir - dt * 0.55)
      if (this.lampOn) this.save.lanternOil = Math.max(0, this.save.lanternOil - dt * 0.7)
    }
    if (this.player.onDeck || this.player.nearBase()) {
      this.save.bellAir = Math.min(100, this.save.bellAir + dt * 18)
      this.save.lanternOil = Math.min(100, this.save.lanternOil + dt * 18)
    }
    if (this.save.bellAir <= 8 && this.player.underwater) {
      this.player.pos.y += dt * 1.4
    }

    this.lastMoving = move.swimming
    this.world.updatePlayView({
      dt,
      time: this.time,
      moving: this.lastMoving,
      tool: this.tool,
      lampOn: this.lampOn || this.tool === 'lantern',
      underwater: this.player.underwater,
      lowAir: this.save.bellAir < 18,
      brushing: this.brushId !== null,
    })
    this.audio.setUnderwater(this.player.underwater, depth)
    if (move.swimming && this.player.underwater && Math.random() < dt * 3) this.audio.swim()
    if (move.splashed) this.audio.splash()

    this.updateBrush(dt)
    const target = this.nearest()
    if (this.shotLock) {
      this.hud.setWork(null)
      this.hud.setPrompt(null)
      this.hud.setLockHint(false)
    } else if (target) {
      const ins = target.kind === 'inscription' ? INSCRIPTIONS.find((i) => i.id === target.id) : undefined
      const flavor = ins?.flavor
        ? ` · ${ins.flavor}`
        : target.kind === 'fragment'
          ? ` · ${fragmentFlavor(target.id)}`
          : target.kind === 'restore'
            ? ' · 把残片送回案上，以金缮承认裂痕。'
            : target.kind === 'seal'
              ? ' · 以礼启之，勿以力夺。'
              : ''
      this.hud.setPrompt(this.touch.enabled ? `互动 ${target.label}${flavor}` : `[E] ${target.label}${flavor}`)
    } else if (this.player.nearBase()) {
      this.hud.setPrompt(this.player.onDeck ? '[E] 离开船坞' : '[E] 登上船坞补给')
    } else this.hud.setPrompt(null)

    const marks = [
      { label: '船坞', pos: new THREE.Vector3(0, 0, 46) },
      { label: '瓮城', pos: new THREE.Vector3(0, 0, 12) },
      { label: '市坊', pos: new THREE.Vector3(0, 0, -20) },
      { label: '钟楼', pos: new THREE.Vector3(34, 0, -36) },
      { label: '太庙', pos: new THREE.Vector3(0, 0, -62) },
      { label: '地宫', pos: new THREE.Vector3(0, 0, -96) },
    ].map((b) => ({
      label: b.label,
      angle: markerAngle(b.pos.x - this.player.pos.x, b.pos.z - this.player.pos.z, this.player.yaw),
    }))

    this.hud.update({
      dt,
      oil: this.save.lanternOil,
      air: this.save.bellAir,
      depth,
      district,
      yaw: this.player.yaw,
      tool: this.tool,
      bound: move.nearBound,
      lowAir: this.save.bellAir < 18,
      marks: this.player.onDeck ? [{ label: '船坞甲板', angle: 0 }] : marks,
    })
    this.hud.setLockHint(!this.shotLock && !this.pointerLocked && !this.touch.enabled)

    this.saveTimer += dt
    if (this.saveTimer > 4) {
      this.saveTimer = 0
      this.persist()
    }
  }

  private exposeDebug(): void {
    const api = {
      start: () => this.start(),
      skipIntro: () => {
        this.save.introDone = true
        this.mode = 'playing'
        this.hud.showPlay()
      },
      teleport: (x: number, y: number, z: number, yaw = 0, pitch = 0) => {
        this.player.onDeck = false
        this.player.pos.set(x, y, z)
        this.player.yaw = yaw
        this.player.pitch = pitch
        this.player.vel.set(0, 0, 0)
      },
      ensureDistrict: (id: 'gate' | 'market' | 'palace' | 'tower' | 'tomb') => this.world.ensureDistrict(id),
      markerAngle: (dx: number, dz: number, yaw: number) => markerAngle(dx, dz, yaw),
      getState: () => ({
        mode: this.mode,
        oil: this.save.lanternOil,
        air: this.save.bellAir,
        depth: Math.max(0, -this.player.pos.y),
        onDeck: this.player.onDeck,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        tool: this.tool,
        save: this.save,
        quality: this.quality,
        city: this.city.records,
        cc0: this.world.cc0?.records ?? [],
        triangles: this.world.lastTriangles,
        calls: this.world.lastCalls,
        frames: this.world.frames,
        viewmodelGlb: this.world.viewmodel.usedGlb,
        restorePieces: this.world.restorePieces.length,
        handCount: this.world.viewmodel.countHands(),
      }),
      look: (yaw: number, pitch: number) => {
        this.player.yaw = yaw
        this.player.pitch = pitch
      },
      setQuality: (tier: QualityTier) => this.setQuality(tier),
      setTitle: () => {
        this.mode = 'title'
        this.hud.showTitle()
      },
      showIntro: () => {
        this.mode = 'intro'
        this.introIndex = 0
        this.renderIntro()
        this.hud.showIntro()
      },
      setTool: (tool: ToolId) => {
        this.tool = tool
      },
      forceTouch: (on: boolean) => {
        this.touchPref = on ? 'on' : 'off'
        this.syncTouchMode()
      },
      brushAll: () => {
        for (const ins of INSCRIPTIONS) {
          this.silt.set(ins.id, 0)
          this.world.setSilt(ins.id, 0)
          if (!this.save.brushed.includes(ins.id)) this.save.brushed.push(ins.id)
        }
        this.persist()
      },
      rubAll: () => {
        for (const ins of INSCRIPTIONS) {
          if (!this.save.rubbings.includes(ins.id)) this.save.rubbings.push(ins.id)
        }
        this.persist()
      },
      collectFragments: () => {
        for (const art of ARTIFACTS) for (const f of art.fragments) if (!this.save.fragments.includes(f)) this.save.fragments.push(f)
        this.persist()
      },
      solveGate: () => {
        this.player.pos.set(0, this.world.sampleHeight(0, 10) + 2.2, 10)
        for (let i = 0; i < 3; i++) {
          const ring = this.world.gateRings[i]
          if (!ring) continue
          this.player.yaw = Math.atan2(-(ring.position.x - this.player.pos.x), -(ring.position.z - this.player.pos.z))
          this.player.pitch = 0
          let guard = 0
          while ((((this.save.puzzles.gate[i] % 8) + 8) % 8) !== [0, 2, 4][i] && guard < 10) {
            this.save.puzzles.gate[i] = (((this.save.puzzles.gate[i] + 1) % 8) + 8) % 8
            guard += 1
          }
        }
        this.world.setGateRings(this.save.puzzles.gate)
        this.save.puzzles.gateSolved = gateSolved(this.save.puzzles.gate)
        this.persist()
      },
      solveBells: () => {
        this.player.pos.set(28, this.world.sampleHeight(28, -39) + 2.2, -39)
        for (const idx of BELL_ORDER) {
          const bell = this.world.bells[idx]
          if (bell) {
            this.player.yaw = Math.atan2(-(bell.position.x - this.player.pos.x), -(bell.position.z - this.player.pos.z))
          }
          this.audio.bell(BELL_FREQ[idx])
          this.world.swingBell(idx, this.time)
          this.save.puzzles.bells = [...this.save.puzzles.bells, idx]
        }
        this.save.puzzles.bellsSolved = bellsSolved(this.save.puzzles.bells)
        this.persist()
      },
      solveMirrors: () => {
        const target = [0, 0.55, -0.35]
        for (let i = 0; i < 3; i++) {
          const mirror = this.world.mirrors[i]
          if (mirror) {
            this.player.pos.set(mirror.position.x, mirror.position.y, mirror.position.z + 2.2)
            this.player.yaw = Math.PI
          }
          let guard = 0
          while (Math.abs(this.save.puzzles.mirrors[i] - target[i]) > 0.18 && guard < 40) {
            this.save.puzzles.mirrors[i] += this.save.puzzles.mirrors[i] < target[i] ? 0.18 : -0.18
            guard += 1
          }
        }
        this.world.setMirrors(this.save.puzzles.mirrors)
        this.save.puzzles.mirrorsSolved = mirrorsSolved(this.save.puzzles.mirrors)
        this.world.setBeamVisible(true, this.save.puzzles.mirrorsSolved)
        this.persist()
      },
      clickWorld: () => {
        this.player.applyCamera(this.world.camera)
        this.tryWorldPuzzle()
      },
      debugPick: () => {
        this.player.applyCamera(this.world.camera)
        const dir = new THREE.Vector3()
        this.world.camera.getWorldDirection(dir)
        return {
          bells: this.world.bells.map((b) => b.position.toArray()),
          cam: this.world.camera.position.toArray(),
          dir: dir.toArray(),
          hit: this.world.pickPuzzle(this.world.camera.position, dir),
        }
      },
      aimGate: (index = 0) => {
        const ring = this.world.gateRings[index]
        if (!ring) return
        this.player.pos.set(ring.position.x, ring.position.y, ring.position.z + 3.2)
        this.player.yaw = Math.atan2(-(ring.position.x - this.player.pos.x), -(ring.position.z - this.player.pos.z))
        this.player.pitch = 0
        this.player.applyCamera(this.world.camera)
      },
      aimBell: (index = 0) => {
        const bell = this.world.bells[index]
        if (!bell) return
        const ty = bell.position.y + 0.7
        this.player.pos.set(bell.position.x, ty, bell.position.z + 2.6)
        this.player.yaw = Math.atan2(-(bell.position.x - this.player.pos.x), -(bell.position.z - this.player.pos.z))
        this.player.pitch = 0
        this.player.applyCamera(this.world.camera)
      },
      aimMirror: (index = 0) => {
        const mirror = this.world.mirrors[index]
        if (!mirror) return
        this.player.pos.set(mirror.position.x, mirror.position.y + 1.15, mirror.position.z + 2.2)
        this.player.yaw = Math.atan2(-(mirror.position.x - this.player.pos.x), -(mirror.position.z - this.player.pos.z))
        this.player.pitch = 0
        this.player.applyCamera(this.world.camera)
      },
      restoreDrag: (dx = 40) => {
        this.restoreDrag = true
        this.onRestoreDrag({ movementX: dx } as PointerEvent)
        this.restoreDrag = false
      },
      openRestore: () => this.openRestore(),
      restoreOne: (id = 'ding') => {
        if (!this.save.restored.includes(id)) this.save.restored.push(id)
        this.world.showRestored(this.save.restored)
        this.persist()
      },
      finish: () => this.tryEnding(),
      openPuzzle: (kind: 'gate' | 'bells' | 'mirrors') => this.openPuzzle(kind),
      openJournal: () => this.openJournal(),
      shot: (name: string) => this.applyShot(name),
    }
    ;(window as unknown as { __SHENLAN__: typeof api; __LANCHENG__: typeof api }).__SHENLAN__ = api
    ;(window as unknown as { __LANCHENG__: typeof api }).__LANCHENG__ = api
  }

  private applyShot(name: string): void {
    this.hud.hideLoading()
    this.hud.setPaused(false)
    this.hud.setJournal(false)
    this.hud.setPuzzle(false)
    this.hud.setRestore(false)
    this.hud.setVictory(false)
    this.mode = 'playing'
    this.hud.showPlay()
    this.player.onDeck = false
    this.shotLock = true
    this.world.shotFreeze = true
    this.world.viewmodel.setCloseup(name.startsWith('tool-'))
    this.forceTouchPublic(name === 'mobile')
    this.world.hideRestorePieces()
    const h = (x: number, z: number) => this.world.sampleHeight(x, z)
    const lookAt = (tx: number, ty: number, tz: number) => {
      const dx = tx - this.player.pos.x
      const dy = ty - this.player.pos.y
      const dz = tz - this.player.pos.z
      this.player.yaw = Math.atan2(-dx, -dz)
      this.player.pitch = Math.atan2(dy, Math.hypot(dx, dz))
    }
    if (name === 'title') {
      this.mode = 'title'
      this.hud.showTitle()
      this.shotLock = false
      this.world.shotFreeze = false
      this.world.viewmodel.setCloseup(false)
      return
    }
    if (name === 'intro') {
      this.mode = 'intro'
      this.introIndex = 0
      this.renderIntro()
      this.hud.showIntro()
      this.shotLock = false
      this.world.shotFreeze = false
      this.world.viewmodel.setCloseup(false)
      return
    }
    if (name === 'gate') {
      this.tool = 'compass'
      this.player.pos.set(0.2, h(0.2, 24.8) + 2.15, 24.8)
      lookAt(0.1, h(0.1, 2.0) + 5.8, 2.0)
    }
    if (name === 'market') {
      this.tool = 'brush'
      this.player.pos.set(-6.4, h(-6.4, -13.2) + 1.95, -13.2)
      lookAt(-7.6, h(-7.6, -15.6) + 1.55, -15.6)
    } else if (name === 'journal') {
      this.tool = 'compass'
      this.brushAllPublic()
      this.rubAllPublic()
      this.openJournal()
    } else if (name === 'bells') {
      this.tool = 'compass'
      this.player.pos.set(27.8, h(27.8, -36.2) + 2.55, -36.2)
      lookAt(28.0, h(28.0, -41.2) + 2.0, -41.2)
    } else if (name === 'mirrors') {
      this.tool = 'compass'
      this.save.puzzles.mirrorsSolved = true
      this.world.setMirrors([0, 0.55, -0.35])
      this.world.setBeamVisible(true, true)
      this.player.pos.set(-2.05, h(-2.05, -62.35) + 1.5, -62.35)
      lookAt(-3.2, h(-3.2, -63.5) + 1.15, -63.5)
    } else if (name === 'restore') {
      this.tool = 'compass'
      this.collectPublic()
      this.player.onDeck = true
      this.player.pos.set(0.2, 10.55, 47.8)
      lookAt(0.2, 11.35, 45.2)
      this.openRestore()
    } else if (name === 'palace') {
      this.tool = 'compass'
      this.lampOn = false
      this.save.puzzles.mirrorsSolved = true
      this.world.setMirrors([0, 0.55, -0.35])
      this.world.setBeamVisible(false, false)
      // Stand in the central aisle, clear of the column grid at x=±1.4 and z=-63.2/-66.
      this.player.pos.set(0.0, h(0.0, -64.35) + 1.72, -64.35)
      lookAt(0.0, h(0.0, -69.1) + 2.55, -69.1)
    } else if (name === 'hall') {
      this.tool = 'compass'
      this.player.pos.set(-7.4, h(-7.4, -12.2) + 2.85, -12.2)
      lookAt(-12.0, h(-12.0, -17.6) + 4.15, -17.6)
    } else if (name === 'eave') {
      this.tool = 'lantern'
      this.lampOn = true
      this.player.pos.set(-11.2, h(-11.2, -15.6) + 2.55, -15.6)
      lookAt(-12.0, h(-12.0, -17.4) + 4.35, -17.2)
    } else if (name === 'bellclose') {
      this.tool = 'compass'
      const bell = this.world.bells[2] ?? this.world.bells[0]
      if (bell) {
        this.player.pos.set(bell.position.x + 0.15, bell.position.y + 0.85, bell.position.z + 1.55)
        lookAt(bell.position.x, bell.position.y + 0.7, bell.position.z)
      }
    } else if (name === 'fauna') {
      this.tool = 'compass'
      this.player.pos.set(5.6, h(5.6, -13.4) + 2.35, -13.4)
      lookAt(3.4, h(3.4, -17.4) + 2.55, -17.4)
    } else if (name === 'mobile') {
      this.tool = 'compass'
      this.player.pos.set(0.3, h(0.3, 24.4) + 2.15, 24.4)
      lookAt(0, h(0, 2) + 5.6, 2)
    } else if (name === 'tool-compass' || name === 'tool-brush' || name === 'tool-rubbing' || name === 'tool-lantern') {
      this.tool = name.slice(5) as typeof this.tool
      this.lampOn = name === 'tool-lantern'
      this.player.pos.set(3.2, h(3.2, -8.4) + 2.25, -8.4)
      lookAt(3.2, h(3.2, -16.0) + 2.15, -16.0)
    } else if (name === 'hall-ext') {
      this.tool = 'compass'
      // Stand in front of the hall so the platform, columns, lattice, and roof read together.
      this.player.pos.set(-11.2, h(-11.2, -6.2) + 2.85, -6.2)
      lookAt(-12.0, h(-12.0, -17.6) + 3.7, -17.6)
    } else if (name === 'belltower-ext') {
      this.tool = 'compass'
      this.player.pos.set(13.6, h(13.6, -26.8) + 3.15, -26.8)
      lookAt(27.2, h(27.2, -41.2) + 6.6, -41.2)
    } else if (name === 'pagoda-ext') {
      this.tool = 'compass'
      this.player.pos.set(53.6, h(53.6, -18.4) + 2.15, -18.4)
      lookAt(34.0, h(34.0, -36.0) + 8.8, -36.0)
    } else if (name === 'palace-ext') {
      this.tool = 'compass'
      this.player.pos.set(12.4, h(12.4, -53.6) + 2.65, -53.6)
      lookAt(0.2, h(0.2, -65.4) + 4.15, -65.4)
    }
    this.player.vel.set(0, 0, 0)
  }

  private brushAllPublic(): void {
    for (const ins of INSCRIPTIONS) {
      this.silt.set(ins.id, 0)
      this.world.setSilt(ins.id, 0)
      if (!this.save.brushed.includes(ins.id)) this.save.brushed.push(ins.id)
    }
  }

  private rubAllPublic(): void {
    for (const ins of INSCRIPTIONS) if (!this.save.rubbings.includes(ins.id)) this.save.rubbings.push(ins.id)
  }

  private collectPublic(): void {
    for (const art of ARTIFACTS) for (const f of art.fragments) if (!this.save.fragments.includes(f)) this.save.fragments.push(f)
  }

  private forceTouchPublic(on: boolean): void {
    this.touchPref = on ? 'on' : 'off'
    this.syncTouchMode()
  }
}
