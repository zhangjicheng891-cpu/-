export class GameAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private underwaterFilter: BiquadFilterNode | null = null
  private droneGain: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  muted = false
  private started = false
  private o2PulseAt = 0
  private depthPulseAt = 0
  private roarAt = 0

  unlock(): void {
    if (this.started) {
      void this.ctx?.resume()
      return
    }
    const ctx = new AudioContext()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.22
    this.master.connect(ctx.destination)

    this.underwaterFilter = ctx.createBiquadFilter()
    this.underwaterFilter.type = 'lowpass'
    this.underwaterFilter.frequency.value = 900
    this.underwaterFilter.connect(this.master)

    this.droneGain = ctx.createGain()
    this.droneGain.gain.value = 0.0
    this.droneGain.connect(this.underwaterFilter)

    const oscA = ctx.createOscillator()
    oscA.type = 'sine'
    oscA.frequency.value = 58
    const oscB = ctx.createOscillator()
    oscB.type = 'triangle'
    oscB.frequency.value = 87
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.07
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 12
    lfo.connect(lfoGain)
    lfoGain.connect(oscA.frequency)
    oscA.connect(this.droneGain)
    oscB.connect(this.droneGain)
    oscA.start()
    oscB.start()
    lfo.start()

    this.noiseBuffer = this.makeNoise(ctx)
    this.started = true
    void ctx.resume()
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.22, this.ctx.currentTime, 0.03)
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted)
    return this.muted
  }

  setUnderwater(under: boolean, depth: number): void {
    if (!this.ctx || !this.underwaterFilter || !this.droneGain) return
    const t = this.ctx.currentTime
    this.underwaterFilter.frequency.setTargetAtTime(under ? 700 + Math.max(0, 40 - depth) * 8 : 4200, t, 0.08)
    this.droneGain.gain.setTargetAtTime(under ? 0.18 : 0.04, t, 0.12)
  }

  bubble(): void {
    this.blip(420 + Math.random() * 380, 0.07, 0.05, 'sine')
  }

  swim(): void {
    this.noiseBurst(0.08, 0.04, 500)
  }

  splash(): void {
    this.noiseBurst(0.22, 0.12, 1400)
    this.blip(180, 0.16, 0.08, 'triangle')
  }

  pickup(): void {
    this.blip(660, 0.09, 0.08, 'sine')
    this.blip(990, 0.12, 0.06, 'sine', 0.05)
  }

  scanner(): void {
    this.blip(240, 0.18, 0.05, 'sawtooth')
  }

  brush(): void {
    this.noiseBurst(0.12, 0.06, 900)
  }

  rubbing(): void {
    this.noiseBurst(0.18, 0.05, 600)
    this.blip(180, 0.1, 0.04, 'triangle')
  }

  bell(freq: number): void {
    this.blip(freq, 0.55, 0.12, 'sine')
    this.blip(freq * 2.01, 0.32, 0.05, 'triangle', 0.02)
    this.blip(freq * 2.76, 0.22, 0.03, 'sine', 0.04)
  }

  fabricator(): void {
    this.blip(520, 0.08, 0.07, 'square')
    this.blip(780, 0.1, 0.05, 'square', 0.08)
  }

  warnOxygen(now: number): void {
    if (now - this.o2PulseAt < 0.7) return
    this.o2PulseAt = now
    this.blip(880, 0.12, 0.07, 'square')
  }

  warnDepth(now: number): void {
    if (now - this.depthPulseAt < 1.1) return
    this.depthPulseAt = now
    this.blip(140, 0.2, 0.08, 'sawtooth')
  }

  roar(now: number, intensity: number): void {
    if (now - this.roarAt < 7.5) return
    this.roarAt = now
    if (!this.ctx || !this.master) return
    const osc = this.ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 48
    const gain = this.ctx.createGain()
    const t = this.ctx.currentTime
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.12 * intensity, t + 0.2)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8)
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 220
    osc.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    osc.start(t)
    osc.stop(t + 1.9)
    osc.frequency.exponentialRampToValueAtTime(28, t + 1.6)
  }

  private blip(freq: number, dur: number, vol: number, type: OscillatorType, delay = 0): void {
    if (!this.ctx || !this.master) return
    const t = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.value = freq
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  private noiseBurst(dur: number, vol: number, cutoff: number): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = cutoff
    const gain = this.ctx.createGain()
    const t = this.ctx.currentTime
    gain.gain.setValueAtTime(vol, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start(t)
    src.stop(t + dur + 0.02)
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }
}
