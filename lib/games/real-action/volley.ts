// Real Action, Bóng Chuyền — two sides and a net. One digs the ball, a mate smashes it over; whoever is alone on a side
// does both. The better the two touches are timed, the quicker it comes down on the other side.
import { dice } from './birds'
import { NEWS_MS, Swings } from './crew'
import type { Rower } from './dragon'
import type { Size } from './games'

const LEVELS: readonly { goal: number; flight: number }[] = [{ goal: 4, flight: 2000 }, { goal: 5, flight: 1700 }, { goal: 6, flight: 1400 }]
export const VOLLEY_LIMIT_MS = 100000
/** From the dig up and down to the smash. */
const SET_MS = 1150
/** Every time over the net the ball is a little quicker. */
const HURRY = 0.05
const QUICKEST = 0.6
/** Both touches right on the ball, or one of them. */
const SMASH = 0.66
const NICE = 0.84
const SOON_MS = 260
const LATE_MS = 330
export const FINE_MS = 120
/** A long rally, and a smash, leave less room for a dig. */
const TIGHT = 0.055
const TIGHTEST = 0.38
const HARD = 0.72
const TIRED_MS = 450
const WILD_MS = 800
const KID = 1.5
/** After a point, until the next ball is in the air. */
const PAUSE_MS = 1500
const FIRST_MS = 1300
const STEP_TO_MS = 40

export interface Ball { n: number; side: 0 | 1; /** 1: dig, 2: smash. */ touch: 1 | 2; to: string; /** Null: thrown in. */ from: string | null; start: number; due: number; power: 'smash' | 'nice' | 'plain' }
export interface Touch { id: string; at: number; fine: boolean; touch: 1 | 2; power: Ball['power'] }
export interface Point { side: 0 | 1; at: number; /** Who missed. */ id: string; x: number }

/** A game of two sides with one thing between them. */
export interface Duel { tick(ms: number, crew: readonly Rower[]): void; readonly over: boolean; readonly lead: number; bot(r: Rower, crew: readonly Rower[], skill: number, ms: number): boolean }

export class Volley implements Duel {
  points: [number, number] = [0, 0]
  ball: Ball | null = null
  last: Touch | null = null
  point: Point | null = null
  /** Times over the net. */
  rally = 0
  longest = 0
  over = false
  private n = 0
  private next = FIRST_MS
  private serve: 0 | 1
  private dug = false
  private swings = new Swings()
  private tired = new Map<string, number>()
  private dug1 = new Map<string, number>()
  private rnd: () => number
  constructor(readonly seed: number, readonly size: Size) { this.rnd = dice(seed * 941 + size * 23 + 1); this.serve = this.rnd() < 0.5 ? 0 : 1 }
  get goal() { return LEVELS[this.size].goal }
  get lead() { return (this.points[1] - this.points[0]) / this.goal }

  /** Digs go round, so that everybody has something to do. */
  private digger(side: 0 | 1, crew: readonly Rower[]) {
    const mine = crew.filter((r) => r.here && r.side === side), r = mine.slice().sort((a, b) => (this.dug1.get(a.id) ?? 0) - (this.dug1.get(b.id) ?? 0) + (this.rnd() - 0.5) * 1.2)[0]
    if (r) this.dug1.set(r.id, (this.dug1.get(r.id) ?? 0) + 1)
    return r
  }
  private over_(side: 0 | 1, from: string | null, at: number, power: Ball['power'], crew: readonly Rower[]) {
    const to = this.digger(side, crew), pace = Math.max(QUICKEST, 1 - this.rally * HURRY) * (power === 'smash' ? SMASH : power === 'nice' ? NICE : 1)
    // Nobody there any more: the other side has it.
    if (!to) { this.score(side ? 0 : 1, at, ''); return }
    this.ball = { n: this.n++, side, touch: 1, to: to.id, from, start: at, due: at + LEVELS[this.size].flight * pace, power }
  }
  private score(side: 0 | 1, ms: number, id: string) {
    this.points = side ? [this.points[0], this.points[1] + 1] : [this.points[0] + 1, this.points[1]]
    this.longest = Math.max(this.longest, this.rally)
    this.point = { side, at: ms, id, x: this.rnd() }
    this.ball = null
    this.rally = 0
    // In turns, whoever has scored: nobody wins without ever getting the ball.
    this.serve = this.serve ? 0 : 1
    this.next = ms + PAUSE_MS
    if (this.points[side] >= this.goal) this.over = true
  }

  tick(ms: number, crew: readonly Rower[]) {
    if (this.over) return
    for (const r of this.swings.news(crew)) this.swing(r, ms, crew)
    const b = this.ball
    if (!b) { if (ms >= this.next && !this.over) this.over_(this.serve ? 0 : 1, null, ms, 'plain', crew) }
    else if (!crew.some((r) => r.id === b.to && r.here)) {
      // Whoever it came to has gone: a mate takes it, or nobody.
      const mate = crew.find((r) => r.here && r.side === b.side)
      if (mate) this.ball = { ...b, to: mate.id, due: Math.max(b.due, ms + 900) }
      else this.score(b.side ? 0 : 1, ms, b.to)
    } else if (ms >= b.due + STEP_TO_MS + LATE_MS * this.room(b, this.kid(b.to, crew)) + NEWS_MS * 0.6) this.score(b.side ? 0 : 1, ms, b.to)
    if (ms >= VOLLEY_LIMIT_MS) this.over = true
  }
  /** How much of the time around the right moment still counts. */
  private room(b: Ball, kid: boolean) { return Math.max(TIGHTEST, (1 - this.rally * TIGHT) * (b.power === 'smash' ? HARD : 1)) * (kid ? KID : 1) }
  private kid(id: string, crew: readonly Rower[]) { return !!crew.find((r) => r.id === id)?.kid }

  private swing(r: Rower, ms: number, crew: readonly Rower[]) {
    const b = this.ball
    if (!b || b.to !== r.id) return
    const easy = this.room(b, r.kid), off = r.at - b.due - STEP_TO_MS
    if (r.at < (this.tired.get(r.id) ?? 0)) { this.tired.set(r.id, r.at + TIRED_MS); return }
    if (off < -SOON_MS * easy) { if (off > -WILD_MS) this.tired.set(r.id, r.at + TIRED_MS); return }
    if (off > LATE_MS * easy) return
    const fine = Math.abs(off) <= FINE_MS * (r.kid ? KID : 1)
    if (b.touch === 1) {
      this.dug = fine
      const mates = crew.filter((q) => q.here && q.side === b.side && q.id !== r.id), to = mates[Math.floor(this.rnd() * mates.length)] ?? r
      this.last = { id: r.id, at: ms, fine, touch: 1, power: 'plain' }
      this.ball = { n: this.n++, side: b.side, touch: 2, to: to.id, from: r.id, start: r.at, due: r.at + SET_MS, power: 'plain' }
      return
    }
    const power = fine && this.dug ? 'smash' : fine || this.dug ? 'nice' : 'plain'
    this.rally++
    this.last = { id: r.id, at: ms, fine, touch: 2, power }
    this.over_(b.side ? 0 : 1, r.id, r.at, power, crew)
  }

  /** Whose turn it is, a moment ahead. */
  turnOf(ms: number) { const b = this.ball; return b && b.due - ms < 900 ? b.to : null }

  bot(r: Rower, _crew: readonly Rower[], skill: number, ms: number): boolean {
    const b = this.ball
    if (!b || b.to !== r.id) return false
    const luck = dice(this.seed + b.n * 131 + Number(r.id.slice(4)) * 17), quick = Math.max(0, 1 - (b.due - b.start) / 1500), misses = luck() < (1 - skill) * 0.16 + quick * 0.3 * (1.2 - skill)
    return !misses && ms >= b.due + STEP_TO_MS + (luck() - 0.5) * (1 - skill * 0.8) * 460
  }
}
