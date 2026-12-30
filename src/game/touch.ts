export interface TouchState {
  keys: Set<string>
  lookDX: number
  lookDY: number
}

export function isTouchCapable(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window
}

export class TouchControls {
  readonly root: HTMLElement
  readonly state: TouchState = { keys: new Set(), lookDX: 0, lookDY: 0 }
  enabled = false
  private stick: HTMLElement
  private knob: HTMLElement
  private look: HTMLElement
  private stickId: number | null = null
  private lookId: number | null = null
  private stickOrigin = { x: 0, y: 0 }
  private lookLast = { x: 0, y: 0 }
  private onPause: () => void
  private onTool: (tool: '1' | '2' | '3' | '4') => void
  private onAction: (code: string) => void

  constructor(opts: {
    onPause: () => void
    onTool: (tool: '1' | '2' | '3' | '4') => void
    onAction: (code: string) => void
  }) {
    this.onPause = opts.onPause
    this.onTool = opts.onTool
    this.onAction = opts.onAction
    this.root = document.getElementById('touch-controls') as HTMLElement
    this.stick = document.getElementById('touch-stick') as HTMLElement
    this.knob = document.getElementById('touch-knob') as HTMLElement
    this.look = document.getElementById('touch-look') as HTMLElement
    this.bind()
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    document.body.classList.toggle('touch-mode', on)
    if (!on) {
      this.root.classList.add('hidden')
      this.reset()
    }
  }

  setPlayVisible(on: boolean): void {
    this.root.classList.toggle('hidden', !this.enabled || !on)
  }

  consumeLook(): { dx: number; dy: number } {
    const dx = this.state.lookDX
    const dy = this.state.lookDY
    this.state.lookDX = 0
    this.state.lookDY = 0
    return { dx, dy }
  }

  private reset(): void {
    this.state.keys.clear()
    this.state.lookDX = 0
    this.state.lookDY = 0
    this.stickId = null
    this.lookId = null
    this.knob.style.transform = 'translate(-50%, -50%)'
  }

  private bind(): void {
    const hold = (el: HTMLElement, code: string) => {
      const down = (e: PointerEvent) => {
        if (!this.enabled) return
        e.preventDefault()
        e.stopPropagation()
        el.setPointerCapture(e.pointerId)
        this.state.keys.add(code)
        el.classList.add('active')
      }
      const up = (e: PointerEvent) => {
        e.preventDefault()
        this.state.keys.delete(code)
        el.classList.remove('active')
      }
      el.addEventListener('pointerdown', down)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', up)
    }

    hold(document.getElementById('btn-touch-up') as HTMLElement, 'Space')
    hold(document.getElementById('btn-touch-down') as HTMLElement, 'KeyC')

    document.getElementById('btn-touch-use')?.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      e.preventDefault()
      e.stopPropagation()
      this.onAction('KeyE')
    })
    document.getElementById('btn-touch-inv')?.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      e.preventDefault()
      e.stopPropagation()
      this.onAction('Tab')
    })
    document.getElementById('btn-touch-pause')?.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      e.preventDefault()
      e.stopPropagation()
      this.onPause()
    })
    for (const btn of Array.from(document.querySelectorAll<HTMLElement>('[data-touch-tool]'))) {
      btn.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return
        e.preventDefault()
        e.stopPropagation()
        const tool = btn.getAttribute('data-touch-tool')
        if (tool === '1' || tool === '2' || tool === '3' || tool === '4') this.onTool(tool)
      })
    }

    this.stick.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      e.preventDefault()
      this.stick.setPointerCapture(e.pointerId)
      this.stickId = e.pointerId
      const rect = this.stick.getBoundingClientRect()
      this.stickOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      this.updateStick(e.clientX, e.clientY)
    })
    this.stick.addEventListener('pointermove', (e) => {
      if (this.stickId !== e.pointerId) return
      this.updateStick(e.clientX, e.clientY)
    })
    const endStick = (e: PointerEvent) => {
      if (this.stickId !== e.pointerId) return
      this.stickId = null
      this.state.keys.delete('KeyW')
      this.state.keys.delete('KeyA')
      this.state.keys.delete('KeyS')
      this.state.keys.delete('KeyD')
      this.knob.style.transform = 'translate(-50%, -50%)'
    }
    this.stick.addEventListener('pointerup', endStick)
    this.stick.addEventListener('pointercancel', endStick)

    this.look.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return
      e.preventDefault()
      this.look.setPointerCapture(e.pointerId)
      this.lookId = e.pointerId
      this.lookLast = { x: e.clientX, y: e.clientY }
    })
    this.look.addEventListener('pointermove', (e) => {
      if (this.lookId !== e.pointerId) return
      this.state.lookDX += e.clientX - this.lookLast.x
      this.state.lookDY += e.clientY - this.lookLast.y
      this.lookLast = { x: e.clientX, y: e.clientY }
    })
    const endLook = (e: PointerEvent) => {
      if (this.lookId !== e.pointerId) return
      this.lookId = null
    }
    this.look.addEventListener('pointerup', endLook)
    this.look.addEventListener('pointercancel', endLook)
  }

  private updateStick(x: number, y: number): void {
    const dx = x - this.stickOrigin.x
    const dy = y - this.stickOrigin.y
    const max = 46
    const len = Math.hypot(dx, dy)
    const scale = len > max ? max / len : 1
    const kx = dx * scale
    const ky = dy * scale
    this.knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`
    const nx = kx / max
    const ny = ky / max
    this.state.keys.delete('KeyW')
    this.state.keys.delete('KeyA')
    this.state.keys.delete('KeyS')
    this.state.keys.delete('KeyD')
    if (ny < -0.28) this.state.keys.add('KeyW')
    if (ny > 0.28) this.state.keys.add('KeyS')
    if (nx < -0.28) this.state.keys.add('KeyA')
    if (nx > 0.28) this.state.keys.add('KeyD')
  }
}
