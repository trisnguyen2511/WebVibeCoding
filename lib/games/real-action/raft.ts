// Real Action, Chèo Thuyền — the one game that everybody plays together: all sit in one boat, and it goes where they lean
// on the average. Pick up the lotus, keep off the rocks. There is only one boat, so the TV decides.
import { dice } from './birds'
import type { Size } from './games'
import { KID } from './kid'

/** What comes down the river. `at`: when it is level with the boat, ms after the start. `x`: −1 left bank … 1 right bank. */
export interface Drift { at: number; x: number; rock: boolean }
const LEVELS: readonly { ms: number; gap: number; fall: number; rocks: number; bend: number }[] = [
  { ms: 38000, gap: 1150, fall: 3600, rocks: 0.28, bend: 0.45 },
  { ms: 44000, gap: 950, fall: 3100, rocks: 0.42, bend: 0.55 },
  { ms: 48000, gap: 790, fall: 2600, rocks: 0.58, bend: 0.6 },
]
/** How long something is on its way from the top of the picture. */
export const driftMs = (size: Size) => LEVELS[size].fall
/** So near is in the boat, and so near is a bump. */
export const REACH = 0.34
export const HULL = 0.3
/** A bump costs as much as so many lotus flowers. */
export const ROCK_COST = 3
/** All lean all the way: so much river a second; and how soon the boat obeys. */
const SPEED = 1.5
const LAZY_S = 0.22
/** After a bump the boat only drifts. */
export const DAZED_MS = 700
const STEP_MS = 10

export function river(seed: number, size: Size): Drift[] {
  const rnd = dice(seed * 617 + size * 31 + 7), { ms, gap, fall, rocks, bend } = LEVELS[size], all: Drift[] = []
  let x = 0, to = rnd() < 0.5 ? -0.7 : 0.7
  for (let at = fall + 400, n = 0; at < ms; at += gap, n++) {
    // The flowers lie in a line that winds from one side to the other.
    const step = Math.min(bend, Math.abs(to - x)) * (0.55 + rnd() * 0.45)
    x += Math.sign(to - x) * step
    if (Math.abs(to - x) < 0.15) to = (to > 0 ? -1 : 1) * (0.25 + rnd() * 0.6)
    all.push({ at: Math.round(at), x, rock: false })
    // A rock lies beside the line, so there always is a way.
    if (n < 3 || rnd() >= rocks) continue
    const side = x > 0.35 ? -1 : x < -0.35 ? 1 : rnd() < 0.5 ? -1 : 1, far = x + side * (HULL + 0.18 + rnd() * 0.35)
    if (Math.abs(far) <= 0.98) all.push({ at: Math.round(at), x: far, rock: true })
  }
  return all
}
export const riverEnd = (all: readonly Drift[]) => (all.length ? all[all.length - 1].at : 0) + 900
export const flowers = (all: readonly Drift[]) => all.filter((d) => !d.rock).length

export interface Rower { id: string; here: boolean; kid: boolean; /** −1 … 1. */ x: number }
export class Raft {
  x = 0
  v = 0
  got = 0
  lost = 0
  bumps = 0
  hitAt = -Infinity
  gotAt = -Infinity
  /** By number in `all`: taken on board. */
  taken: number[] = []
  private next = 0
  private at = 0
  constructor(readonly all: readonly Drift[]) {}
  /** Less is better. */
  get bad() { return this.lost + this.bumps * ROCK_COST }
  tick(ms: number, crew: readonly Rower[]) {
    // A TV that was asleep does not catch up on the steering, but the river went on.
    this.at = Math.max(this.at, ms - 300)
    for (; this.at + STEP_MS <= ms; this.at += STEP_MS) this.step(this.at + STEP_MS, crew)
  }
  private step(ms: number, crew: readonly Rower[]) {
    const dt = STEP_MS / 1000, on = crew.filter((c) => c.here), dazed = ms - this.hitAt < DAZED_MS
    const lean = on.length ? on.reduce((sum, c) => sum + c.x, 0) / on.length : 0
    this.v += ((dazed ? 0 : lean * SPEED) - this.v) * (1 - Math.exp(-dt / LAZY_S))
    this.x += this.v * dt
    if (Math.abs(this.x) > 1) { this.x = Math.sign(this.x); this.v = 0 }
    const reach = REACH * (on.some((c) => c.kid) ? KID.reach : 1)
    for (; this.next < this.all.length && this.all[this.next].at <= ms; this.next++) {
      const d = this.all[this.next], off = Math.abs(d.x - this.x)
      if (d.rock) { if (off < HULL) { this.bumps++; this.hitAt = ms; this.v = Math.sign(this.x - d.x || 1) * 0.5 } }
      else if (off <= reach) { this.got++; this.gotAt = ms; this.taken.push(this.next) }
      else this.lost++
    }
  }
  /** For the end: whatever has not come by yet is lost. */
  get left() { return flowers(this.all.slice(this.next)) }
  /** How a player without a phone leans: to the next flower, and off a rock that is in the way. Half-heartedly, or the
   * people on board would have nothing left to do. */
  lean(skill: number, ms: number): number {
    const at = this.all.slice(this.next).find((d) => !d.rock), rock = this.all.slice(this.next).find((d) => d.rock && d.at - ms < 900)
    let to = at ? at.x : 0
    if (rock && Math.abs(rock.x - to) < HULL + 0.06) to = rock.x + Math.sign(to - rock.x || 1) * (HULL + 0.06)
    const pull = (to - this.x - this.v * 0.18) * (1.4 + skill * 2.4)
    return Math.min(1, Math.max(-1, pull)) * (0.45 + skill * 0.4)
  }
}

/** One to three, for the whole crew. */
export const starsOf = (bad: number, all: number): 1 | 2 | 3 => { const share = all ? 1 - bad / all : 0; return share >= 0.88 ? 3 : share >= 0.6 ? 2 : 1 }
