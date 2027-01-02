// Real Action, Rót Trà — the phone is the teapot: the further it leans, the faster it pours. Stop at the line.
import { dice } from './birds'
import type { Size } from './games'
import type { Vec } from './spin'

/** Glasses in a game. */
export const TEA_ROUNDS: readonly [number, number, number] = [3, 4, 5]
export const TEA_LIMIT_MS = 15000
/** What a glass holds. Levels are in percent of it. */
export const GLASS_ML = 300
/** Running over costs this much more. */
export const SPILL_ML = 60
/** Degrees: from here on it flows; here it flows at its fastest. */
export const POUR_FROM = 25
const POUR_FULL = 85
/** Percent of a glass in a second, at most. */
const FLOW: readonly [number, number, number] = [30, 42, 42]
/** Upright for so long: that was it. */
export const STOP_MS = 1000
/** In the hardest size a cloth hides the glass from here on. */
export const HIDDEN_FROM = 35

/** Where the line is, in percent of the glass. */
export function lineOf(seed: number, size: Size, round: number): number {
  const rnd = dice(seed * 617 + round * 2903 + size * 19 + 7)
  return 45 + Math.round(rnd() * 45)
}
export const flow = (degrees: number, size: Size) => FLOW[size] * Math.pow(Math.min(1, Math.max(0, (degrees - POUR_FROM) / (POUR_FULL - POUR_FROM))), 1.25)
/** How far off, in ml. An empty glass is as bad as it gets for that line. */
export const offBy = (level: number, line: number) => Math.round((Math.abs(Math.min(100, level) - line) / 100) * GLASS_ML) + (level > 100 ? SPILL_ML : 0)

/** One glass being filled. */
export class Pour {
  level = 0
  /** Put down, ms after the start. */
  ms: number | null = null
  private flowed = 0
  constructor(private size: Size, level = 0, private at = 0) { this.level = level; this.flowed = at }
  tick(ms: number, degrees: number) {
    if (this.ms !== null) return
    const dt = Math.min(0.2, Math.max(0, (ms - this.at) / 1000)), now = flow(degrees, this.size)
    this.at = ms
    this.level = Math.min(104, this.level + now * dt)
    if (now > 0) this.flowed = ms
    if ((this.level > 2 && ms - this.flowed >= STOP_MS) || ms >= TEA_LIMIT_MS || this.level >= 104) this.ms = ms
  }
}

/** How far a phone leans away from the way it was held, whatever way that was. From gravity. */
export class Tilt {
  private at: number | null = null
  private soft: Vec | null = null
  private upright: Vec | null = null
  push(a: Vec, t: number) {
    const dt = this.at === null ? 0 : (t - this.at) / 1000
    if (this.at !== null && dt <= 0) return
    this.at = t
    const k = dt === 0 || dt > 0.25 ? 1 : 1 - Math.exp(-dt / 0.1), s = this.soft ?? a
    this.soft = { x: s.x + (a.x - s.x) * k, y: s.y + (a.y - s.y) * k, z: s.z + (a.z - s.z) * k }
    this.upright ??= this.soft
  }
  /** This is how it is held. */
  level() { this.upright = this.soft }
  get degrees() {
    const { soft: a, upright: b } = this
    const long = a && b ? Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z) : 0
    return a && b && long ? (Math.acos(Math.min(1, Math.max(-1, (a.x * b.x + a.y * b.y + a.z * b.z) / long))) * 180) / Math.PI : 0
  }
}
/** A finger on the button leans it little by little. */
export class Press {
  private from: number | null = null
  press(t: number) { this.from ??= t }
  release() { this.from = null }
  degrees(t: number) { return this.from === null ? 0 : Math.min(70, 30 + (t - this.from) * 0.05) }
}
