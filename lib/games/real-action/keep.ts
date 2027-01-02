// Real Action, Tâng Bóng — the whole family keeps a balloon in the air. It comes down over one of them, whose arm sends
// it on to somebody else. In the last size there are two.
import { dice } from './birds'
import { NEWS_MS, Swings, type Crew, type CrewSays, type Hand, type Stars } from './crew'
import type { Size } from './games'

const LEVELS: readonly { ms: number; flight: number; sink: number; balls: number }[] = [
  { ms: 42000, flight: 2000, sink: 1250, balls: 1 },
  { ms: 46000, flight: 1400, sink: 760, balls: 1 },
  { ms: 50000, flight: 1950, sink: 950, balls: 2 },
]
/** It gets quicker with every blow, down to so much. */
const HURRY = 0.017
const QUICKEST = 0.55
/** One may hit it so long before it is at the head, and right on it is beautiful. */
const SOON_MS = 280
export const FINE_MS = 170
/** An arm that comes down even earlier has missed, and needs a moment. */
const WILD_MS = 950
const TIRED_MS = 500
const FIRST_MS = 2600
/** After it has burst on the floor. */
const AGAIN_MS = 1400
/** A burst balloon costs as much as so many blows. */
export const DROP_COST = 3
const KID_SINK = 1.4
/** Two balloons are never with the same person at once, if it can be helped. */
const APART_MS = 800

export interface Ball { n: number; /** Who hit it last; null: thrown in. */ from: string | null; to: string; start: number; /** When it is at the head. */ due: number; /** Until when it sinks to the floor. */ end: number; /** Burst at. */ burst: number | null }
export interface Blown { id: string; at: number; fine: boolean; wild: boolean }

export class Keep implements Crew {
  balls: Ball[] = []
  hits = 0
  drops = 0
  /** In a row, and the longest row. */
  row = 0
  longest = 0
  last: Blown | null = null
  over = false
  private n = 0
  private swings = new Swings()
  private tired = new Map<string, number>()
  private rnd: () => number
  private bots = new Map<number, number>()
  constructor(seed: number, readonly size: Size) { this.rnd = dice(seed * 733 + size * 19 + 5) }

  get ms() { return LEVELS[this.size].ms }
  get cost() { return -Math.max(0, this.hits - this.drops * DROP_COST) }
  get stars(): Stars { const share = this.hits / Math.max(1, this.hits + this.drops * DROP_COST); return share >= 0.88 ? 3 : share >= 0.6 ? 2 : 1 }

  private send(from: string | null, at: number, hands: readonly Hand[]): Ball | null {
    const here = hands.filter((h) => h.here), { flight, sink } = LEVELS[this.size]
    if (!here.length) return null
    const taken = this.balls.filter((b) => b.burst === null).map((b) => b.to), others = here.filter((h) => h.id !== from), free = others.filter((h) => !taken.includes(h.id))
    const pool = free.length ? free : others.length ? others : here, to = pool[Math.min(pool.length - 1, Math.floor(this.rnd() * pool.length))]
    let due = at + flight * Math.max(QUICKEST, 1 - this.hits * HURRY)
    for (const b of this.balls) if (b.to === to.id && b.burst === null && Math.abs(b.due - due) < APART_MS) due = b.due + APART_MS
    return { n: this.n++, from, to: to.id, start: at, due, end: due + sink * (to.kid ? KID_SINK : 1), burst: null }
  }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const { balls } = LEVELS[this.size]
    while (this.n < balls) {
      const b = this.send(null, this.n * 1100 + FIRST_MS - LEVELS[this.size].flight, hands)
      if (!b) return
      this.balls.push(b)
    }
    for (const h of this.swings.news(hands)) this.swing(h, ms, hands)
    this.balls = this.balls.map((b) => {
      if (b.burst !== null) return ms - b.burst > AGAIN_MS ? this.send(null, ms, hands) ?? b : b
      // Whoever has gone is not to blame.
      if (!hands.some((h) => h.id === b.to && h.here)) return this.send(b.from, ms, hands) ?? b
      if (ms < b.end + NEWS_MS) return b
      this.drops++
      this.row = 0
      return { ...b, burst: ms }
    })
    if (ms >= this.ms) this.over = true
  }

  private swing(h: Hand, ms: number, hands: readonly Hand[]) {
    const b = this.balls.filter((q) => q.to === h.id && q.burst === null).sort((p, q) => p.due - q.due)[0]
    if (!b) return
    const off = h.at - b.due, soon = -SOON_MS * (h.kid ? KID_SINK : 1)
    if (off > b.end - b.due + 160) return
    // Waving all the time only makes it worse.
    if (h.at < (this.tired.get(h.id) ?? 0)) { this.tired.set(h.id, h.at + TIRED_MS); return }
    if (off < soon) {
      if (off > -WILD_MS) { this.tired.set(h.id, h.at + TIRED_MS); this.last = { id: h.id, at: ms, fine: false, wild: true } }
      return
    }
    this.hits++
    this.row++
    this.longest = Math.max(this.longest, this.row)
    this.last = { id: h.id, at: ms, fine: Math.abs(off - 40) < FINE_MS, wild: false }
    this.balls = this.balls.map((q) => (q === b ? this.send(h.id, ms, hands) ?? q : q))
  }

  says(ms: number): CrewSays { return { mine: this.balls.filter((b) => b.burst === null && b.due - ms < 1000).map((b) => b.to), act: null, got: this.hits, bad: this.drops } }

  bot(id: string, skill: number, ms: number) {
    const b = this.balls.find((q) => q.to === id && q.burst === null)
    if (!b) return { x: 0, swing: false }
    const luck = dice(b.n * 91 + 17)
    // Now and then it dreams.
    const at = luck() < (1 - skill) * 0.16 ? Infinity : b.due + 40 + (luck() - 0.25) * (1 - skill) * 520
    const swing = ms >= at && this.bots.get(b.n) === undefined
    if (swing) this.bots.set(b.n, ms)
    return { x: 0, swing }
  }
}
