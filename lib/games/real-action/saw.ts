// Real Action, Kéo Cưa — a long saw with somebody at either end. Left pulls, right pulls, in turn, and always quicker:
// whoever pulls out of turn jams it. Alone, a Mochi sits at the other end.
import { NEWS_MS, Swings, type Crew, type CrewSays, type Hand, type Stars } from './crew'
import type { Size } from './games'

const LEVELS: readonly { ms: number; gap: number; least: number; three: number; two: number }[] = [
  { ms: 42000, gap: 1150, least: 850, three: 6, two: 3.5 },
  { ms: 46000, gap: 980, least: 690, three: 8.2, two: 5 },
  { ms: 50000, gap: 840, least: 570, three: 10.8, two: 6.5 },
]
const FIRST_MS = 2200
const HURRY = 0.985
/** A jammed saw begins anew, slower. */
const JAM = 1.12
const NEAR_MS = 280
export const TIGHT_MS = 130
const KID = 1.35
/** Pulls for one log, when all are good; and how much more a row of them is worth. */
const LOG = 12
const ROW = 0.05

export interface Pull { side: 0 | 1; at: number; gap: number }
export interface Pulled extends Pull { /** Seen by the TV. */ seen: number; /** 0 … 1: how many of that side. */ share: number; tight: boolean }

export class Saw implements Crew {
  /** The latest pull of people, good or not: a lent Mochi is as good as the other end. */
  private like = { share: 1, tight: false }
  /** Logs done, with the part of the one on the block. */
  logs = 0
  row = 0
  longest = 0
  jams = 0
  now: Pull
  last: Pulled | null = null
  /** When the last log fell. */
  fell = -Infinity
  over = false
  private swings = new Swings()
  private pulled = new Map<string, number>()
  private sides = new Map<string, 0 | 1>()
  /** Pulls since the beginning: the song goes on by itself. */
  n = 0
  constructor(readonly size: Size) { this.now = { side: 0, at: FIRST_MS, gap: LEVELS[size].gap } }

  get ms() { return LEVELS[this.size].ms }
  get cost() { return -Math.round(this.logs * 10) }
  get stars(): Stars { const { three, two } = LEVELS[this.size]; return this.logs >= three ? 3 : this.logs >= two ? 2 : 1 }
  sideOf(id: string): 0 | 1 { return this.sides.get(id) ?? 0 }
  /** Nobody there: a Mochi does it. */
  lent(side: 0 | 1, hands: readonly Hand[]) { return !hands.some((h) => h.here && this.sideOf(h.id) === side) }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    for (const h of hands) if (!this.sides.has(h.id)) this.sides.set(h.id, Array.from(this.sides.values()).filter((s) => s === 0).length <= Array.from(this.sides.values()).filter((s) => s === 1).length ? 0 : 1)
    // From the moment the other side has pulled, the first try counts.
    const t = this.now
    for (const h of this.swings.news(hands)) if (this.sideOf(h.id) === t.side && !this.pulled.has(h.id) && h.at > t.at - t.gap * 0.8) this.pulled.set(h.id, h.at - t.at)
    const crew = hands.filter((h) => h.here && this.sideOf(h.id) === t.side), easy = (h: Hand) => (h.kid ? KID : 1)
    // As soon as all have pulled there is nothing to wait for, but the beat.
    if (ms >= t.at + (crew.every((h) => this.pulled.has(h.id)) ? 0 : Math.min(NEWS_MS, t.gap * 0.62))) {
      const good = crew.filter((h) => Math.abs((this.pulled.get(h.id) ?? Infinity) - 40) < NEAR_MS * easy(h)), share = crew.length ? good.length / crew.length : this.like.share
      const tight = !crew.length ? this.like.tight : share === 1 && good.every((h) => Math.abs((this.pulled.get(h.id) ?? 0) - 40) < TIGHT_MS * easy(h)), before = Math.floor(this.logs)
      if (crew.length) this.like = { share, tight }
      if (share > 0) { this.row++; this.longest = Math.max(this.longest, this.row) } else { this.row = 0; if (crew.length) this.jams++ }
      this.logs += (share * (tight ? 1.3 : 1) * (1 + Math.min(10, this.row) * ROW)) / LOG
      if (Math.floor(this.logs) > before) this.fell = ms
      this.last = { ...t, seen: ms, share, tight }
      this.n++
      const gap = share > 0 ? Math.max(LEVELS[this.size].least, t.gap * HURRY) : Math.min(LEVELS[this.size].gap, t.gap * JAM)
      this.now = { side: t.side ? 0 : 1, at: t.at + gap, gap }
      this.pulled.clear()
    }
    if (ms >= this.ms) this.over = true
  }

  says(ms: number): CrewSays { return { mine: ms > this.now.at - Math.min(520, this.now.gap * 0.6) ? Array.from(this.sides).filter(([, s]) => s === this.now.side).map(([id]) => id) : [], act: null, got: Math.floor(this.logs), bad: this.jams } }

  bot(id: string, skill: number, ms: number) {
    const wrong = Math.sin((this.n + 1) * 91.7 + id.charCodeAt(id.length - 1) * 13.1), sleeps = Math.abs(wrong) > 0.9999 - (1 - skill) * 0.012
    return { x: 0, swing: !sleeps && this.sideOf(id) === this.now.side && !this.pulled.has(id) && ms >= this.now.at + 20 + wrong * (1 - skill) * 260 }
  }
}
