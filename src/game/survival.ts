import { clamp } from './math.ts'
import type { Inventory } from './inventory.ts'

export class Survival {
  oxygen = 45
  maxOxygen = 45
  health = 100
  hunger = 100
  hydration = 100
  dead = false
  deathReason = ''

  reset(): void {
    this.oxygen = 45
    this.maxOxygen = 45
    this.health = 100
    this.hunger = 100
    this.hydration = 100
    this.dead = false
    this.deathReason = ''
  }

  applyUpgrades(inv: Inventory): void {
    this.maxOxygen = inv.upgrades.o2Tank ? 90 : 45
    this.oxygen = Math.min(this.oxygen, this.maxOxygen)
  }

  safeDepth(inv: Inventory): number {
    return inv.upgrades.depthModule ? 140 : 52
  }

  update(dt: number, opts: {
    underwater: boolean
    nearPod: boolean
    insidePod: boolean
    depth: number
    inv: Inventory
  }): { crush: boolean; lowO2: boolean } {
    if (this.dead) return { crush: false, lowO2: false }

    this.applyUpgrades(opts.inv)
    const refill = !opts.underwater || opts.nearPod || opts.insidePod
    if (refill) this.oxygen = Math.min(this.maxOxygen, this.oxygen + dt * 18)
    else this.oxygen = Math.max(0, this.oxygen - dt * (opts.inv.upgrades.o2Tank ? 0.85 : 1))

    this.hunger = Math.max(0, this.hunger - dt * 0.28)
    this.hydration = Math.max(0, this.hydration - dt * 0.34)

    if (this.oxygen <= 0) this.hurt(dt * 9, '氧气耗尽，意识沉入黑暗。')
    if (this.hunger <= 0) this.hurt(dt * 2.2, '饥渴耗尽了最后的体力。')
    if (this.hydration <= 0) this.hurt(dt * 2.6, '严重脱水导致生命体征消失。')

    const safe = this.safeDepth(opts.inv)
    const crush = opts.depth > safe
    if (crush) this.hurt(dt * (6 + (opts.depth - safe) * 0.18), '深水压力压垮了身体。')

    return { crush, lowO2: this.oxygen < this.maxOxygen * 0.25 }
  }

  hurt(amount: number, reason: string): void {
    if (this.dead) return
    this.health = clamp(this.health - amount, 0, 100)
    if (this.health <= 0) {
      this.dead = true
      this.deathReason = reason
    }
  }

  consume(kind: 'cookedFish' | 'filteredWater' | 'medkit', inv: Inventory): boolean {
    if (!inv.take(kind, 1)) return false
    if (kind === 'cookedFish') this.hunger = clamp(this.hunger + 38, 0, 100)
    if (kind === 'filteredWater') this.hydration = clamp(this.hydration + 42, 0, 100)
    if (kind === 'medkit') this.health = clamp(this.health + 45, 0, 100)
    return true
  }
}
