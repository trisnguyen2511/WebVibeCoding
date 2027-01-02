// Real Action, Đi Dây — walking a rope by itself is easy, staying on it is not: whoever leans goes on leaning, and the wind
// pushes. The phone is the pole: lean it the other way.
import { dice } from './birds'
import type { Size } from './games'

/** Metres of rope. */
export const WIRE_M: readonly [number, number, number] = [20, 28, 36]
export const WIRE_LIMIT_MS = 75000
/** Of each size: how quickly a lean grows (per second), and how strong the wind gets. */
const TILT: readonly [number, number, number] = [0.75, 0.95, 1.2]
const WIND: readonly [number, number, number] = [0.42, 0.6, 0.78]
/** What the phone at a full lean does against it. The lean is done long before the phone lies on its side. */
const POLE = 2.3
/** Metres in a second, upright and nearly falling. */
export const WIRE_FAST = 1.35
const SLOW = 0.45
/** Hanging from the rope for so long. */
export const HANG_MS = 1700
/** No wind at first, nor right after climbing up again. */
const LULL_MS = 900

/** The same wind for everybody, from the left and from the right. */
export function windOf(seed: number, size: Size): (ms: number) => number {
  const rnd = dice(seed * 419 + size * 31 + 5), waves = [0.9, 1.7, 2.9].map((w, i) => ({ w: w * (0.85 + rnd() * 0.3), at: rnd() * 6.28, k: [0.5, 0.35, 0.15][i] }))
  return (ms) => WIND[size] * waves.reduce((sum, { w, at, k }) => sum + k * Math.sin((ms / 1000) * w + at), 0) * 1.25
}

/** One walker on the rope. */
export class Walker {
  /** −1 falls to the left … 1 falls to the right. */
  tilt = 0
  falls = 0
  metres = 0
  /** Until when it hangs. */
  private until = -Infinity
  private calm: number
  private wind: (ms: number) => number
  /** `ease`: under 1 for a child. */
  constructor(seed: number, private size: Size, private ease = 1, metres = 0, falls = 0, private at = 0) {
    this.wind = windOf(seed, size)
    this.metres = metres
    this.falls = falls
    this.calm = at
  }
  hangs(ms: number) { return ms < this.until }
  /** `lean` of the phone, −1…1. True: fell just now. */
  tick(ms: number, lean: number): boolean {
    let fell = false
    // Small steps, however seldom the phone asks.
    for (const to = Math.min(ms, this.at + 400); this.at < to;) {
      const next = Math.min(to, this.at + 20), dt = (next - this.at) / 1000
      this.at = next
      if (this.hangs(next)) { this.calm = next; continue }
      const gust = this.wind(next) * Math.min(1, (next - this.calm) / LULL_MS)
      this.tilt += (TILT[this.size] * this.tilt * this.ease + gust * this.ease + POLE * Math.max(-1, Math.min(1, lean))) * dt
      if (Math.abs(this.tilt) >= 1) { this.tilt = 0; this.falls++; this.until = next + HANG_MS; fell = true; continue }
      this.metres += (WIRE_FAST + (SLOW - WIRE_FAST) * Math.abs(this.tilt)) * dt
    }
    this.at = Math.max(this.at, ms)
    return fell
  }
}

/** Falls, hanging or not, and the lean, in one whole number for the wire. */
export const packWalk = ({ falls, hangs, tilt }: { falls: number; hangs: boolean; tilt: number }) => Math.min(99, falls) * 100 + (hangs ? 99 : Math.round((Math.max(-1, Math.min(1, tilt)) + 1) * 49))
export const readWalk = (count: number) => { const n = count % 100; return { falls: Math.floor(count / 100), hangs: n === 99, tilt: n === 99 ? 0 : n / 49 - 1 } }
