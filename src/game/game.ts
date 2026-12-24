import * as THREE from 'three'
import { GameAudio } from './audio.ts'
import { Entities, type Interactable } from './entities.ts'
import { Hud } from './hud.ts'
import { Inventory, ITEM_NAME, RECIPES, type BlueprintId, type ItemId } from './inventory.ts'
import { wrapAngle } from './math.ts'
import { Player } from './player.ts'
import { Survival } from './survival.ts'
import { World } from './world.ts'
import { biomeAt } from './worldgen.ts'
import { loadQuality, saveQuality, QUALITY_LABEL, type QualityTier } from './quality.ts'
import type { HeroLibrary } from './assets.ts'
import { faceMinusZ, type Cc0Library } from './cc0.ts'
import { isTouchCapable, TouchControls } from './touch.ts'

type Mode = 'title' | 'playing' | 'paused' | 'inventory' | 'dead' | 'victory'

const WRECK_UNLOCK: { scan: string; blueprints: BlueprintId[]; part: boolean }[] = [
  { scan: 'wreckShallows', blueprints: ['medkit'], part: true },
  { scan: 'wreckKelp', blueprints: ['swimFins', 'headlamp'], part: true },
  { scan: 'wreckTrench', blueprints: ['depthModule'], part: true },
  { scan: 'wreckVent', blueprints: ['rescueBeacon'], part: false },
]

function formatScanLabel(label: string): string {
  const trimmed = label.replace(/^扫描\s*/, '').trim()
  return trimmed ? `扫描 ${trimmed}` : '扫描中'
}

export class Game {
  private world: World
  private player = new Player()
  private survival = new Survival()
  private inv = new Inventory()
  private hud = new Hud()
  private audio = new GameAudio()
  private entities: Entities
  private keys = new Set<string>()
  private mode: Mode = 'title'
  private tool: 'hand' | 'scan' | 'light' = 'hand'
  private time = 0
  private last = performance.now()
  private scanTarget: Interactable | null = null
  private scanProgress = 0
  private pointerLocked = false
  private headlampOn = false
  private won = false
  private canvas: HTMLCanvasElement
  private quality: QualityTier = loadQuality()
  private lastCrush = false
  private lastLowO2 = false
  private lastMoving = false
  private touch: TouchControls
  private touchPref: 'auto' | 'on' | 'off' = 'auto'
  private shotLock = false

  constructor(canvas: HTMLCanvasElement, assets: HeroLibrary | null = null, cc0: Cc0Library | null = null) {
    this.canvas = canvas
    this.hud.showLoading('正在生成海底陨坑…')
    this.world = new World(canvas, assets, cc0)
    this.entities = new Entities(this.world)
    this.touch = new TouchControls({
      onPause: () => this.togglePause(),
      onTool: (tool) => this.selectTool(tool),
      onAction: (code) => this.handleAction(code),
    })
    this.bind()
    this.syncTouchMode()
    this.hud.hideLoading()
    this.hud.showTitle()
    this.loop(this.last)
    this.exposeDebug()
  }

  private bind(): void {
    window.addEventListener('resize', () => this.world.resize())
    window.addEventListener('keydown', (e) => this.onKey(e, true))
    window.addEventListener('keyup', (e) => this.onKey(e, false))
    window.addEventListener('mousemove', (e) => this.onMouse(e))
    this.canvas.addEventListener('mousedown', (e) => this.onCanvasDown(e))
    window.addEventListener('mouseup', () => {
      this.player.dragging = false
    })
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas
    })

    document.getElementById('btn-start')?.addEventListener('click', () => this.start())
    document.getElementById('btn-resume')?.addEventListener('click', () => this.resume())
    document.getElementById('btn-restart')?.addEventListener('click', () => this.restart())
    document.getElementById('btn-retry')?.addEventListener('click', () => this.restart())
    document.getElementById('btn-keep')?.addEventListener('click', () => this.keepExploring())
    document.getElementById('btn-controls')?.addEventListener('click', () => {
      document.getElementById('controls-help')?.classList.toggle('hidden')
    })
    document.getElementById('btn-mute')?.addEventListener('click', () => this.toggleMute())
    document.getElementById('btn-touch-toggle')?.addEventListener('click', () => this.cycleTouchPref())
    document.getElementById('btn-close-inv')?.addEventListener('click', () => this.closeInventory())
    document.getElementById('quality-row')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button')
      const tier = btn?.getAttribute('data-quality')
      if (tier === 'high' || tier === 'medium' || tier === 'low') this.setQuality(tier)
    })
    this.syncQualityButtons()

    document.getElementById('inventory-panel')?.addEventListener('click', (e) => {
      const t = e.target as HTMLElement
      const tab = t.getAttribute('data-tab')
      if (tab === 'items' || tab === 'craft' || tab === 'codex') {
        this.hud.tab = tab
        this.hud.renderInventory(this.inv, this.canCraftHere())
      }
      const use = t.getAttribute('data-use') as ItemId | null
      if (use === 'cookedFish' || use === 'filteredWater' || use === 'medkit') {
        if (this.survival.consume(use, this.inv)) {
          this.hud.toast(`已使用${ITEM_NAME[use]}`)
          this.hud.renderInventory(this.inv, this.canCraftHere())
        }
      }
      const craft = t.getAttribute('data-craft') as BlueprintId | null
      if (craft) this.tryCraft(craft)
    })
  }

  private start(): void {
    this.audio.unlock()
    this.player.reset()
    this.mode = 'playing'
    this.hud.showPlay()
    this.requestLock()
  }

  private restart(): void {
    this.player.reset()
    this.survival.reset()
    this.inv.reset()
    this.entities.reset()
    this.won = false
    this.headlampOn = false
    this.world.headlamp.intensity = 0
    this.hud.setDeath(false)
    this.hud.setVictory(false)
    this.hud.setPaused(false)
    this.hud.setInventory(false)
    this.mode = 'playing'
    this.hud.showPlay()
    this.requestLock()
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

  private onCanvasDown(e: MouseEvent): void {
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

  private selectTool(digit: '1' | '2' | '3'): void {
    if (digit === '1') this.tool = 'hand'
    if (digit === '2') this.tool = 'scan'
    if (digit === '3') this.tool = this.inv.upgrades.headlamp ? 'light' : this.tool
  }

  private handleAction(code: string): void {
    if (code === 'Tab') {
      if (this.mode === 'inventory') this.closeInventory()
      else if (this.mode === 'playing') this.openInventory()
      return
    }
    if (this.mode !== 'playing') return
    if (code === 'KeyE') this.interact()
  }

  private togglePause(): void {
    if (this.mode === 'inventory') this.closeInventory()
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

    if (this.mode === 'title') return

    if (e.code === 'Escape') {
      this.togglePause()
      return
    }

    if (this.mode === 'paused' || this.mode === 'dead' || this.mode === 'victory') return

    if (e.code === 'Tab' || e.code === 'KeyI') {
      if (this.mode === 'inventory') this.closeInventory()
      else this.openInventory()
      return
    }

    if (this.mode !== 'playing') return

    if (e.code === 'Digit1') this.selectTool('1')
    if (e.code === 'Digit2' || e.code === 'KeyF') this.selectTool('2')
    if (e.code === 'Digit3') this.selectTool('3')
    if (e.code === 'KeyL' && this.inv.upgrades.headlamp) {
      this.headlampOn = !this.headlampOn
      this.world.headlamp.intensity = this.headlampOn ? 3.4 : 0
      this.hud.toast(this.headlampOn ? '头灯已开启' : '头灯已关闭')
    }
    if (e.code === 'KeyE') this.interact()
  }

  private openInventory(): void {
    this.mode = 'inventory'
    this.hud.setInventory(true)
    this.hud.renderInventory(this.inv, this.canCraftHere())
    document.exitPointerLock()
  }

  private closeInventory(): void {
    this.hud.setInventory(false)
    this.mode = 'playing'
    this.requestLock()
  }

  private canCraftHere(): boolean {
    return this.player.insidePod || this.player.nearPod()
  }

  private tryCraft(id: BlueprintId): void {
    if (!this.canCraftHere()) {
      this.hud.toast('需要靠近救生舱制造台')
      return
    }
    const recipe = RECIPES.find((r) => r.id === id)
    if (!recipe) return
    if (!this.inv.craft(recipe)) {
      this.hud.toast('材料不足或图纸未解锁')
      return
    }
    this.audio.fabricator()
    this.survival.applyUpgrades(this.inv)
    this.hud.toast(`已制造 ${recipe.name}`)
    this.hud.renderInventory(this.inv, true)
    if (recipe.output === 'rescueBeacon') {
      this.won = true
      this.mode = 'victory'
      this.hud.setVictory(true)
      document.exitPointerLock()
    }
  }

  private interact(): void {
    const target = this.entities.nearest(this.player.pos, this.player.yaw, this.player.pitch, this.player.insidePod)
    if (!target) return
    if (target.kind === 'pod') {
      this.player.enterPod()
      this.hud.toast('已进入救生舱，氧气正在补充')
      return
    }
    if (target.kind === 'exit') {
      this.player.exitPod()
      this.hud.toast('离开救生舱')
      return
    }
    if (target.kind === 'fabricator') {
      this.openInventory()
      this.hud.tab = 'craft'
      this.hud.renderInventory(this.inv, true)
      return
    }
    if (target.kind === 'resource' || target.kind === 'fish') {
      if (!target.item) return
      this.entities.take(target)
      this.inv.add(target.item, 1)
      this.audio.pickup()
      this.hud.toast(`获得 ${ITEM_NAME[target.item]}`)
      return
    }
    if (target.kind === 'wreck') {
      this.collectWreck(target)
    }
  }

  private collectWreck(target: Interactable): void {
    const idx = target.wreckIndex ?? 0
    const info = WRECK_UNLOCK[idx]
    if (!this.inv.scanned.has(info.scan)) {
      this.hud.toast('请先扫描残骸以解读数据')
      return
    }
    if (target.taken) return
    if (info.part) {
      this.inv.add('beaconPart', 1)
      this.hud.toast('获得 信标零件')
    } else {
      this.inv.add('glowCrystal', 1)
      this.hud.toast('科技舱中发现发光晶体')
    }
    this.inv.add('scrapMetal', 1)
    target.taken = true
    this.audio.pickup()
  }

  private updateScan(dt: number, target: Interactable | null): void {
    const scanning = this.tool === 'scan' || this.activeKeys().has('KeyF')
    if (!scanning || !target?.scanId) {
      this.scanTarget = null
      this.scanProgress = 0
      this.hud.setScan(null)
      return
    }
    if (this.scanTarget !== target) {
      this.scanTarget = target
      this.scanProgress = 0
    }
    this.scanProgress += dt / 2.1
    this.audio.scanner()
    this.hud.setScan(Math.min(1, this.scanProgress), formatScanLabel(target.label))
    if (this.scanProgress >= 1 && target.scanId) {
      const first = !this.inv.scanned.has(target.scanId)
      this.inv.scanned.add(target.scanId)
      if (target.kind === 'wreck' && target.wreckIndex !== undefined) {
        const info = WRECK_UNLOCK[target.wreckIndex]
        for (const bp of info.blueprints) {
          if (this.inv.unlock(bp)) this.hud.toast(`解锁图纸：${RECIPES.find((r) => r.id === bp)?.name ?? bp}`)
        }
      }
      if (first) this.hud.toast('图鉴已记录')
      this.scanProgress = 0
      this.hud.setScan(null)
    }
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.time += dt

    const cam = this.world.camera
    if (this.mode === 'title') {
      this.world.updateTitleCamera(this.time)
      this.world.updateAtmosphere(dt, cam.position.y, cam.position.x, cam.position.z, false)
      this.world.updateDecor(dt, this.time)
      this.entities.update(dt, cam.position, false, false)
      this.world.updatePlayView({
        dt,
        time: this.time,
        moving: false,
        scanning: false,
        lampOn: false,
        inside: false,
        underwater: cam.position.y < 0.2,
        lowO2: false,
        crush: false,
        showTools: false,
      })
    } else if (this.mode === 'playing') {
      this.tickPlay(dt)
    } else {
      this.player.applyCamera(cam)
      this.world.updateAtmosphere(dt, cam.position.y, this.player.pos.x, this.player.pos.z, this.player.insidePod)
      this.world.updateDecor(dt, this.time)
      this.world.updatePlayView({
        dt,
        time: this.time,
        moving: false,
        scanning: false,
        lampOn: this.headlampOn,
        inside: this.player.insidePod,
        underwater: this.player.underwater,
        lowO2: this.lastLowO2,
        crush: this.lastCrush,
      })
    }

    this.touch.setPlayVisible(this.mode === 'playing')
    this.world.render(this.player.insidePod && this.mode !== 'title')
    requestAnimationFrame(this.loop)
  }

  private tickPlay(dt: number): void {
    if (this.touch.enabled) {
      const look = this.touch.consumeLook()
      if (look.dx || look.dy) this.player.look(look.dx, look.dy)
    }
    const move = this.shotLock
      ? { swimming: false, nearBound: false, splashed: false }
      : this.player.update(dt, this.activeKeys(), this.world, this.inv.upgrades.swimFins)
    this.player.applyCamera(this.world.camera)
    const depth = this.player.insidePod ? 0 : Math.max(0, -this.player.pos.y)
    const biome = biomeAt(this.player.pos.x, this.player.pos.z, this.world.sampleHeight(this.player.pos.x, this.player.pos.z))
    this.world.updateAtmosphere(dt, this.world.camera.position.y, this.player.pos.x, this.player.pos.z, this.player.insidePod)
    this.world.updateDecor(dt, this.time)

    const threat = this.entities.update(dt, this.player.pos, this.player.insidePod, this.shotLock)
    if (threat.hit > 0 && !this.shotLock) {
      this.survival.hurt(threat.hit, '被深海掠食者撕咬，生命信号中断。')
      this.hud.flashDamage()
    }
    if (threat.roar > 0.15) this.audio.roar(this.time, threat.roar)

    const surv = this.shotLock
      ? { crush: false, lowO2: false }
      : this.survival.update(dt, {
          underwater: this.player.underwater,
          nearPod: this.player.nearPod(),
          insidePod: this.player.insidePod,
          depth,
          inv: this.inv,
        })
    this.lastCrush = surv.crush
    this.lastLowO2 = surv.lowO2
    this.lastMoving = move.swimming
    const scanning = this.tool === 'scan' || this.activeKeys().has('KeyF')
    this.world.updatePlayView({
      dt,
      time: this.time,
      moving: this.lastMoving,
      scanning,
      lampOn: this.headlampOn,
      inside: this.player.insidePod,
      underwater: this.player.underwater,
      lowO2: surv.lowO2,
      crush: surv.crush,
    })

    this.audio.setUnderwater(this.player.underwater, depth)
    if (move.swimming && this.player.underwater && Math.random() < dt * 3) this.audio.swim()
    if (move.splashed) this.audio.splash()
    if (this.player.underwater && Math.random() < dt * 0.8) this.audio.bubble()
    if (surv.lowO2) this.audio.warnOxygen(this.time)
    if (surv.crush) this.audio.warnDepth(this.time)

    const target = this.entities.nearest(this.player.pos, this.player.yaw, this.player.pitch, this.player.insidePod)
    if (this.shotLock) {
      this.hud.setScan(null)
      this.hud.setPrompt(null)
      this.hud.setLockHint(false)
    } else if (this.tool === 'scan') this.updateScan(dt, target)
    else {
      this.hud.setScan(null)
      if (target) {
        const key = target.kind === 'scan'
          ? this.touch.enabled
            ? '靠近后点 2 扫描'
            : '靠近后按 2 / F 扫描'
          : this.touch.enabled
            ? `互动 ${target.label}`
            : `[E] ${target.label}`
        this.hud.setPrompt(
          target.kind === 'resource'
            ? this.touch.enabled
              ? `采集 ${ITEM_NAME[target.item ?? 'titanium']}`
              : `[E] 采集 ${ITEM_NAME[target.item ?? 'titanium']}`
            : key,
        )
      } else this.hud.setPrompt(null)
    }

    const beacons = [
      { label: '救生舱', pos: new THREE.Vector3(0, 0, 0) },
      ...this.world.wrecks.map((w, i) => ({
        label: this.inv.scanned.has(WRECK_UNLOCK[i].scan) ? `残骸${i + 1}` : `未知信号${i + 1}`,
        pos: w.position,
      })),
    ].map((b) => ({
      label: b.label,
      angle: wrapAngle(Math.atan2(b.pos.x - this.player.pos.x, b.pos.z - this.player.pos.z) - this.player.yaw),
    }))

    this.hud.update({
      dt,
      survival: this.survival,
      depth,
      biome: this.player.insidePod ? 'pod' : biome,
      yaw: this.player.yaw,
      tool: this.tool,
      crush: surv.crush,
      bound: move.nearBound,
      lowO2: surv.lowO2,
      beacons: this.player.insidePod ? [{ label: '救生舱内部', angle: 0 }] : beacons,
    })
    this.hud.setLockHint(!this.shotLock && !this.pointerLocked && !this.touch.enabled)

    if (this.survival.dead) {
      this.mode = 'dead'
      this.hud.setDeath(true, this.survival.deathReason)
      document.exitPointerLock()
    }
  }

  private exposeDebug(): void {
    const api = {
      start: () => this.start(),
      teleport: (x: number, y: number, z: number, yaw = 0, pitch = 0) => {
        this.player.insidePod = false
        this.player.pos.set(x, y, z)
        this.player.yaw = yaw
        this.player.pitch = pitch
        this.player.vel.set(0, 0, 0)
      },
      getState: () => ({
        mode: this.mode,
        oxygen: this.survival.oxygen,
        health: this.survival.health,
        depth: Math.max(0, -this.player.pos.y),
        insidePod: this.player.insidePod,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        won: this.won,
        quality: this.quality,
        assets: this.world.assets?.records ?? [],
        cc0: this.world.cc0?.records ?? [],
        landmarks: this.world.landmarks,
        fauna: this.world.faunaSnapshot(),
        scannerGlb: this.world.viewmodel.usedGlb,
        triangles: this.world.lastTriangles,
        calls: this.world.lastCalls,
        frames: this.world.frames,
        leviathan: (() => {
          const p = this.entities.predators.find((pred) => pred.kind === 'leviathan')
          return p ? { x: p.mesh.position.x, y: p.mesh.position.y, z: p.mesh.position.z } : null
        })(),
      }),
      look: (yaw: number, pitch: number) => {
        this.player.yaw = yaw
        this.player.pitch = pitch
      },
      enterPod: () => this.player.enterPod(),
      setQuality: (tier: QualityTier) => this.setQuality(tier),
      setTitle: () => {
        this.mode = 'title'
        this.hud.showTitle()
      },
      setTool: (tool: 'hand' | 'scan' | 'light') => {
        this.tool = tool
      },
      forceTouch: (on: boolean) => {
        this.touchPref = on ? 'on' : 'off'
        this.syncTouchMode()
      },
      place: (x: number, y: number, z: number, yaw = 0, pitch = 0) => {
        this.player.insidePod = false
        this.player.pos.set(x, y, z)
        this.player.yaw = yaw
        this.player.pitch = pitch
        this.player.vel.set(0, 0, 0)
      },
      shot: (name: string) => this.applyShot(name),
    }
    ;(window as unknown as { __SHENLAN__: typeof api }).__SHENLAN__ = api
  }

  private applyShot(name: string): void {
    this.hud.hideLoading()
    this.mode = 'playing'
    this.hud.showPlay()
    this.hud.setPaused(false)
    this.player.insidePod = false
    this.tool = 'hand'
    this.shotLock = true
    this.world.shotFreeze = false
    this.forceTouchPublic(name === 'mobile')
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
      return
    }
    if (name === 'safe') {
      this.player.pos.set(8, h(8, 12) + 2.8, 12)
      this.player.yaw = 0.55
      this.player.pitch = -0.18
    } else if (name === 'scanner') {
      this.tool = 'scan'
      this.world.parkFaunaAway()
      this.player.pos.set(-14, h(-14, 28) + 3.1, 28)
      lookAt(4, h(4, 16) + 1.4, 16)
    } else if (name === 'kelp') {
      this.player.pos.set(138, h(138, -8) + 7.4, -8)
      this.player.yaw = Math.atan2(-(110 - 138), -(16 - -8))
      this.player.pitch = 0.04
    } else if (name === 'trench') {
      const lev = this.entities.predators.find((p) => p.kind === 'leviathan')
      if (lev) {
        const y = h(184, 12) + 8.2
        lev.mesh.position.set(184, y, 12)
        lev.home.copy(lev.mesh.position)
        lev.radius = 0
        lev.speed = 0
        faceMinusZ(lev.mesh, new THREE.Vector3(184, y, -4))
      }
      this.world.parkFaunaAway(true)
      this.player.pos.set(158, h(158, 12) + 5.4, 12)
      lookAt(176, h(176, 14) + 4.0, 13)
    } else if (name === 'leviathan') {
      const lev = this.entities.predators.find((p) => p.kind === 'leviathan')
      const x = 42
      const z = -46
      const y = h(x, z) + 8.6
      if (lev) {
        lev.mesh.position.set(x, y, z)
        lev.home.set(x, y, z)
        lev.radius = 0
        lev.speed = 0
        faceMinusZ(lev.mesh, new THREE.Vector3(x + 16, y, z))
      }
      this.world.parkFaunaAway()
      this.player.pos.set(40, y + 1.4, -24)
      lookAt(x - 1.5, y + 0.1, z)
    } else if (name === 'fauna') {
      this.world.parkFaunaShowcase()
      this.player.pos.set(9.2, h(9.2, -5.5) + 4.6, -5.5)
      lookAt(11.4, h(11.4, 12) + 5.4, 12)
    } else if (name === 'shipwreck') {
      this.world.parkFaunaAway()
      this.player.pos.set(24.5, h(24.5, -34) + 4.2, -34)
      lookAt(35.5, h(35.5, -22) + 2.4, -22)
    } else if (name === 'interior') {
      this.player.enterPod()
      this.player.yaw = Math.PI - 0.18
      this.player.pitch = 0.02
      this.player.pos.set(-0.35, 399.28, -0.55)
    } else if (name === 'mobile') {
      this.player.pos.set(8, h(8, 16) + 3.2, 16)
      this.player.yaw = 0.4
      this.player.pitch = -0.1
    }
    this.player.vel.set(0, 0, 0)
  }

  private forceTouchPublic(on: boolean): void {
    this.touchPref = on ? 'on' : 'off'
    this.syncTouchMode()
  }
}
