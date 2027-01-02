// Real Action, Bưng Phở — the phone lies flat in the hand like a tray with a bowl on it. Walk as fast as it stays level:
// lean too far and it is spilt, and one has to stand still until the next bowl comes.
import type { Size } from './games'
import type { Vec } from './spin'

/** Steps to the table. */
export const TRAY_STEPS: readonly [number, number, number] = [30, 50, 70]
export const TRAY_LIMIT_MS = 90000
/** Degrees at which the soup runs over: the fuller the bowl, the sooner. */
const SLIP: readonly [number, number, number] = [27, 22, 17]
/** Leaning for a moment is no harm yet. */
const SLIP_MS = 140
/** A new bowl takes this long, and wants the tray level for a while. */
const NEXT_BOWL_MS = 1200
const CALM_MS = 500
/** At the very start nobody spills. */
const START_MS = 700

/** One person on the way with a bowl. */
export class Waiter {
  /** That count. */
  steps: number
  spills = 0
  /** Spilt: waiting for another bowl. */
  waiting = false
  /** How near the soup is to the rim, 1: over it. */
  lean = 0
  private at = 0
  private seen = 0
  private tipping = 0
  private calm = 0
  private spiltAt = 0
  /** `steps` and `spills` from before the phone was reloaded, and when it came back. */
  constructor(private size: Size, private slip = 1, steps = 0, spills = 0, private from = 0) { this.steps = steps; this.spills = spills; this.at = from }
  /** `steps` only grows; `slope` in degrees. True: it has just been spilt. */
  tick(ms: number, steps: number, slope: number): boolean {
    const dt = Math.min(200, Math.max(0, ms - this.at)), made = Math.max(0, steps - this.seen)
    this.at = ms
    this.seen = steps
    this.lean = slope / (SLIP[this.size] * this.slip)
    if (this.waiting) {
      this.calm = this.lean < 0.75 ? this.calm + dt : 0
      if (ms - this.spiltAt >= NEXT_BOWL_MS && this.calm >= CALM_MS) this.waiting = false
      return false
    }
    this.steps += made
    this.tipping = this.lean > 1 && ms - this.from > START_MS ? this.tipping + dt : 0
    if (this.tipping < SLIP_MS) return false
    this.tipping = this.calm = 0
    this.waiting = true
    this.spiltAt = ms
    this.spills++
    return true
  }
}

/** All the TV has to draw, in the one whole number that travels: how often spilt, waiting or not, how far it leans. */
export const packTray = (w: Pick<Waiter, 'spills' | 'waiting' | 'lean'>) => w.spills * 200 + (w.waiting ? 100 : 0) + Math.round(Math.min(1.6, Math.max(0, w.lean)) * 60)
export const readTray = (n: number) => ({ spills: Math.floor(n / 200), waiting: n % 200 >= 100, lean: (n % 100) / 60 })

/** How far a phone is from lying flat, face up or face down. Slow enough that steps do not shake it. */
export class Flat {
  private at: number | null = null
  private soft: Vec | null = null
  /** `calm`: seconds it takes to settle. */
  constructor(private calm = 0.3) {}
  push(a: Vec, t: number) {
    const dt = this.at === null ? 1 : (t - this.at) / 1000
    if (dt <= 0) return
    this.at = t
    const k = this.soft ? 1 - Math.exp(-dt / this.calm) : 1, s = this.soft ?? a
    this.soft = { x: s.x + (a.x - s.x) * k, y: s.y + (a.y - s.y) * k, z: s.z + (a.z - s.z) * k }
  }
  get degrees() {
    const long = this.soft ? Math.hypot(this.soft.x, this.soft.y, this.soft.z) : 0
    return this.soft && long ? (Math.acos(Math.min(1, Math.abs(this.soft.z) / long)) * 180) / Math.PI : 0
  }
}
/** With a finger: every tap shakes the tray, and it takes a moment to settle. */
export class Shaky {
  private v = 0
  private at = 0
  tap(t: number) { this.v = this.degrees(t) + 6.5; this.at = t }
  degrees(t: number) { return this.v * Math.exp(-Math.max(0, t - this.at) / 400) }
}
