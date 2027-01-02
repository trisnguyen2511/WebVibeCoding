// Real Action, Xếp Bánh — one tower of cakes for the whole family. The next cake swings to and fro above it, and whoever's
// turn it is lets it go with a swing of the arm. What hangs over the edge breaks off, so the tower gets thinner.
import { Lag, NEWS_MS, Swings, type Crew, type CrewSays, type Hand, type Stars } from './crew'
import type { Size } from './games'

const LEVELS: readonly { period: number; lives: number; three: number; two: number }[] = [
  { period: 5200, lives: 4, three: 12, two: 7 },
  { period: 4300, lives: 3, three: 12, two: 7 },
  { period: 3600, lives: 3, three: 12, two: 7 },
]
export const TOWER_MS = 75000
/** How far it swings to either side, in widths of a whole cake. */
export const WIDE = 1.15
const HURRY = 0.985
/** So near is perfect: nothing breaks off, and the cake grows a little again. */
export const PERFECT = 0.11
const GROW = 0.07
const KID = 1.6
const FIRST_MS = 900
/** From the arm to the top of the tower. */
export const DROP_MS = 320
const NEXT_MS = 620
/** Then the next one may try. */
const PATIENCE_MS = 7500
/** Thinner than this nobody can hit it. */
const THIN = 0.22

export interface Tier { x: number; w: number; /** Who put it there. */ by: string; perfect: boolean }
/** `w`: what has landed; 0: missed. */
export interface Dropped { by: string; /** Let go at, seen by the TV. */ at: number; x: number; w: number; /** As wide as it was. */ was: number; perfect: boolean }

export class Tower implements Crew {
  /** From the plate up. */
  tiers: Tier[] = []
  x = 0
  w = 1
  lives: number
  row = 0
  turn: string | null = null
  last: Dropped | null = null
  over = false
  /** The cake that hangs there: since when, and how long it takes to and fro. */
  from = FIRST_MS
  private n = 0
  private nth = 0
  private swings = new Swings()
  private lags = new Map<string, Lag>()
  constructor(readonly size: Size) { this.lives = LEVELS[size].lives }

  get height() { return this.tiers.length }
  get cost() { return -this.height }
  get stars(): Stars { const { three, two } = LEVELS[this.size]; return this.height >= three ? 3 : this.height >= two ? 2 : 1 }
  get period() { return LEVELS[this.size].period * Math.max(0.62, HURRY ** this.n) }
  /** Every other one begins on the other side. */
  swing(ms: number) { return Math.cos(((ms - this.from) / this.period) * Math.PI * 2) * WIDE * (this.n % 2 ? 1 : -1) }
  hanging(ms: number) { return !this.over && ms >= this.from }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const fresh = this.swings.news(hands), here = hands.filter((h) => h.here)
    if (!here.length) return
    if (!here.some((h) => h.id === this.turn)) this.pass(here)
    if (ms >= this.from) {
      const h = fresh.find((q) => q.id === this.turn && q.at > this.from + 120)
      if (h) this.drop(h, ms, here)
      else if (ms - this.from > PATIENCE_MS) { this.from = ms + 300; this.pass(here) }
    }
    if (ms >= TOWER_MS + NEWS_MS) this.over = true
  }
  private pass(here: readonly Hand[]) { this.turn = here[this.nth++ % here.length].id }

  private drop(h: Hand, ms: number, here: readonly Hand[]) {
    const lag = this.lags.get(h.id) ?? new Lag(), at = h.at - lag.ms, x = this.swing(at), easy = h.kid ? KID : 1
    this.lags.set(h.id, lag)
    lag.add(this.late(h.at))
    const off = (x - this.x) / easy, was = this.w, perfect = Math.abs(off) <= PERFECT, w = perfect ? Math.min(1, was + (this.row >= 1 ? GROW : 0)) : was - Math.abs(off)
    const landed = w > 0.04
    this.last = { by: h.id, at: ms, x, w: landed ? w : 0, was, perfect }
    if (landed) {
      if (!perfect) this.x += off / 2
      this.w = Math.max(THIN, w)
      this.row = perfect ? this.row + 1 : 0
      this.tiers.push({ x: this.x, w: this.w, by: h.id, perfect })
    } else {
      this.row = 0
      this.lives--
      if (this.lives <= 0) this.over = true
    }
    this.n++
    this.from = ms + DROP_MS + NEXT_MS
    this.pass(here)
  }

  /** How long after the cake was right above the tower. Before or after the nearest such moment. */
  private late(at: number): number {
    let best = Infinity
    for (let d = -400; d <= 420; d += 10) {
      const a = this.swing(at - d) - this.x, b = this.swing(at - d - 10) - this.x
      if (a * b <= 0 && Math.abs(d) < Math.abs(best)) best = d
    }
    return best
  }

  says(ms: number): CrewSays { return { mine: this.turn && ms >= this.from - 400 && !this.over ? [this.turn] : [], act: null, got: this.height, bad: LEVELS[this.size].lives - this.lives } }

  bot(id: string, skill: number, ms: number) {
    if (id !== this.turn || ms < this.from + this.period * 0.3) return { x: 0, swing: false }
    // It lets go when it thinks the cake is right; how well it looks changes from cake to cake.
    const wrong = Math.sin(this.n * 12.9898 + 4) * (1 - skill) * 0.34, now = this.swing(ms - 60) - this.x - wrong, soon = this.swing(ms - 20) - this.x - wrong
    return { x: 0, swing: now * soon <= 0 || Math.abs(now) < 0.03 }
  }
}
