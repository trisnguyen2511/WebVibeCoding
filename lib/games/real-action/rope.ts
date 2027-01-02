// Real Action, Kéo Co — two sides, one rope, and a beat: "hò… dô!". Only a pull on the beat moves the rope, so strength
// and wild shaking gain nothing. The phone judges its own pulls, the TV adds them up.
import type { Size } from './games'

/** Ahead by so many clean pulls a head: won. */
export const ROPE_GOAL = 3
export const ROPE_LIMIT_MS = 45000
export const FIRST_MS = 1600
/** From one "dô" to the next, at the start; it gets faster down to `FASTEST` of that. */
const PACE: readonly [number, number, number] = [1500, 1250, 1000]
const FASTEST = 0.68
const HURRY = 0.018
/** Early and late, in ms. Sound and picture of a TV lag a little: late is forgiven more. */
const CLEAN: readonly [number, number] = [130, 180]
const SOFT: readonly [number, number] = [260, 320]

const made: number[][] = []
/** Every "dô" of a game, ms after the start. */
export function beats(size: Size): readonly number[] {
  if (made[size]) return made[size]
  const all: number[] = []
  for (let at = FIRST_MS, n = 0; at < ROPE_LIMIT_MS; n++) { all.push(Math.round(at)); at += PACE[size] * Math.max(FASTEST, 1 - n * HURRY) }
  return (made[size] = all)
}
/** The next "dô" and how far the one before is behind: for whoever draws or sounds it. */
export function beatAt(size: Size, ms: number): { n: number; left: number; gap: number; since: number } {
  const all = beats(size), i = all.findIndex((b) => b > ms), n = i < 0 ? all.length : i
  const before = n ? all[n - 1] : 0, next = all[n] ?? before + PACE[size]
  return { n, left: next - ms, gap: next - before, since: n ? ms - before : Infinity }
}

export const PULLS = ['none', 'miss', 'soft', 'clean'] as const
export type Pull = (typeof PULLS)[number]
export const WORTH: Record<Pull, number> = { none: 0, miss: 0, soft: 0.6, clean: 1 }
export function judgePull(size: Size, ms: number, wide = 1): { n: number; pull: Pull } {
  const all = beats(size)
  let n = 0
  for (let i = 1; i < all.length; i++) if (Math.abs(all[i] - ms) < Math.abs(all[n] - ms)) n = i
  const off = ms - all[n], within = ([early, late]: readonly [number, number]) => off >= -early * wide && off <= late * wide
  return { n, pull: within(CLEAN) ? 'clean' : within(SOFT) ? 'soft' : 'miss' }
}

/** One person's pulls. The first one near a beat counts for that beat. */
export class Puller {
  power = 0
  last: Pull = 'none'
  pulls = 0
  private used = -1
  private seen = 0
  constructor(private size: Size, power = 0, private wide = 1) { this.power = power }
  /** `swings` only grows; `ms`: when the latest one was. True: that was a pull. */
  tick(swings: number, ms: number): boolean {
    if (swings <= this.seen) return false
    this.seen = swings
    const { n, pull } = judgePull(this.size, ms, this.wide)
    if (n <= this.used) return false
    this.used = n
    this.pulls++
    this.last = pull
    this.power += WORTH[pull]
    return true
  }
  /** For the TV: changes with every pull and says how it was. */
  get code() { return this.pulls ? (this.pulls % 8) * 4 + PULLS.indexOf(this.last) : 0 }
}
export const pullOf = (code: number): Pull => PULLS[code % 4]

/** Who pulls with whom: 0 left, 1 right. Changes from game to game; an odd one out is alone against two. */
export function sidesOf(n: number, run: number): (0 | 1)[] {
  const pick = run % 3
  return Array.from({ length: n }, (_, i) => (n === 4 ? (i === 0 || i === 1 + pick ? 0 : 1) : n === 3 ? (i === pick ? 1 : 0) : ((i % 2) as 0 | 1)))
}
/** How far the rope has gone, −1 left side won … 1 right side won. Sides count by the head. */
export function ropeAt(pulling: readonly { side: 0 | 1; turns: number }[]): number {
  const mean = (side: 0 | 1) => { const all = pulling.filter((p) => p.side === side); return all.reduce((a, p) => a + p.turns, 0) / (all.length || 1) }
  return Math.min(1, Math.max(-1, (mean(1) - mean(0)) / ROPE_GOAL))
}
