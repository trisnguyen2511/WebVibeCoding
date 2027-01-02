// Real Action, Ném Vòng — ducks swim across the pond: lean the phone to aim, swing the arm to throw a ring around a neck.
// Everybody gets the same ducks, and each can ring every one of them once; the phone judges its own throws.
import { dice } from './birds'
import type { Size } from './games'

/** `at`: when it swims in, ms after the start. `side`: where from, −1 left, 1 right. */
export interface Duck { at: number; side: -1 | 1; cross: number }
const LEVELS: readonly { gap: number; cross: number; /** So near to the middle of a duck is around its neck. */ reach: number }[] = [{ gap: 2300, cross: 8200, reach: 0.27 }, { gap: 1750, cross: 6800, reach: 0.24 }, { gap: 1400, cross: 5400, reach: 0.21 }]
const LAST_MS = 32000
/** It swims from so far left to so far right; an arm reaches from −1 to 1. */
const EDGE = 1.3
/** A ring is in the air for so long, and so long after a throw the next one is at hand. */
export const FLY_MS = 520
export const RELOAD_MS = 850
export const reachOf = (size: Size) => LEVELS[size].reach

export function ducksOf(seed: number, size: Size): Duck[] {
  const rnd = dice(seed * 607 + size * 29 + 17), { gap, cross } = LEVELS[size], all: Duck[] = []
  for (let at = 300; at < LAST_MS; at += gap * (0.85 + rnd() * 0.3)) {
    // Never more than two from the same side in a row.
    const [a, b] = all.slice(-2), side = a && b && a.side === b.side ? (b.side === 1 ? -1 : 1) : rnd() < 0.5 ? -1 : 1
    all.push({ at: Math.round(at), side, cross })
  }
  return all
}
export const pondEnd = (all: readonly Duck[]) => (all.length ? all[all.length - 1].at + all[all.length - 1].cross : 0) + 300
/** Where it is, −1 left … 1 right; null before and after. */
export const duckX = (d: Duck, ms: number) => { const q = (ms - d.at) / d.cross; return q < 0 || q > 1 ? null : d.side * EDGE * (1 - 2 * q) }
/** The duck nearest to `x` that has no ring of this player yet; −1: none near enough. */
export function duckAt(all: readonly Duck[], ms: number, x: number, had: readonly number[], reach: number): number {
  let best = -1, near = reach
  all.forEach((d, i) => {
    const at = had.includes(i) ? null : duckX(d, ms), off = at === null ? Infinity : Math.abs(at - x)
    if (off <= near) { near = off; best = i }
  })
  return best
}

export type Thrown = 'throw' | 'hit' | 'miss'
/** One person's rings. */
export class Thrower {
  throws = 0
  last: 'hit' | 'miss' | null = null
  ms: number | null = null
  /** In the air: where to, and when it was let go. */
  private air: { x: number; at: number } | null = null
  private next = 0
  private seen = 0
  private had: number[] = []
  /** For a phone that comes in the middle: `before` ducks had their ring already, `from` ms after the start. */
  constructor(private all: readonly Duck[], private reach: number, private before = 0, throws = 0) { this.throws = throws }
  get hits() { return Math.min(this.all.length, this.before + this.had.length) }
  /** Where the hand points: a ring in the air can no longer be steered. */
  aim(x: number) { return this.air ? this.air.x : x }
  /** `swings` only grows; `aimed`: where the hand pointed just before the latest of them. */
  tick(ms: number, swings: number, aimed: number): Thrown | null {
    const fresh = swings > this.seen
    this.seen = swings
    if (this.ms !== null) return null
    if (this.air && ms - this.air.at >= FLY_MS) {
      const { x, at } = this.air, hit = duckAt(this.all, at + FLY_MS, x, this.had, this.reach)
      this.air = null
      if (hit >= 0) this.had.push(hit)
      this.last = hit >= 0 ? 'hit' : 'miss'
      return this.last
    }
    if (!this.air && ms >= pondEnd(this.all)) { this.ms = ms; return null }
    if (!fresh || this.air || ms < this.next) return null
    this.air = { x: Math.min(1, Math.max(-1, aimed)), at: ms }
    this.next = ms + RELOAD_MS
    this.throws++
    return 'throw'
  }
}

/** A swing throws the phone about, and with it the lean: what counts is where it pointed just before. */
const FROM_MS = 420
const TILL_MS = 130
export class Aim {
  private held: { x: number; t: number }[] = []
  push(x: number, t: number) {
    this.held.push({ x, t })
    while (this.held.length && this.held[0].t < t - FROM_MS) this.held.shift()
  }
  /** The middle one of what it was, so that the first jerk of the arm does not count either. */
  before(t: number): number | null {
    const then = this.held.filter((h) => h.t <= t - TILL_MS).map((h) => h.x).sort((a, b) => a - b)
    return then.length ? then[Math.floor(then.length / 2)] : this.held[0]?.x ?? null
  }
}
