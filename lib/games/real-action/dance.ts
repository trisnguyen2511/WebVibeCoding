// Real Action, Nhớ Điệu — Mochi dances a few moves, and then everybody does the same ones from memory, in order. Each
// round has one more. The phone judges its own dance from the same seed.
import { dice } from './birds'
import type { Size } from './games'
import { Hands, MOVES, type Held, type Move } from './orders'

/** Moves in each round. */
export const DANCES: readonly (readonly number[])[] = [[3, 4, 5], [3, 4, 5, 6], [4, 5, 6, 7]]
/** How long Mochi takes for a move. */
const SHOWN_MS: readonly [number, number, number] = [1050, 900, 720]
const FIRST_MS = 900
/** Between the last move and everybody's turn. */
const BREATH_MS = 450
/** For a wrong move, and for each one that is missing at the end. */
export const SLIP_MS = 2500
const MISSING_MS = 1500
/** A wrong move is only one when the right one does not follow at once: an arm on its way passes through others. */
const DOUBT_MS = 420
/** So long after a swing the arm is still coming back, and leans as it likes. */
const SETTLE_MS = 350

export interface Dance { moves: Move[]; /** When each is shown, ms after the start. */ at: number[]; shown: number; /** From when on it is everybody's turn, and until when. */ from: number; till: number }
export function danceOf(seed: number, size: Size, round: number): Dance {
  const rnd = dice(seed * 389 + size * 41 + round * 1013 + 7), many = DANCES[size][Math.min(round, DANCES[size].length - 1)], moves: Move[] = [], shown = SHOWN_MS[size]
  while (moves.length < many) { const others = MOVES.filter((m) => m !== moves[moves.length - 1]); moves.push(others[Math.floor(rnd() * others.length)]) }
  const from = FIRST_MS + many * shown + BREATH_MS
  return { moves, at: moves.map((_, i) => FIRST_MS + i * shown), shown, from, till: from + 3500 + many * 1700 }
}
/** Which move Mochi is showing; −1: none. */
export const shownAt = (d: Dance, ms: number) => { const i = Math.floor((ms - FIRST_MS) / d.shown); return i >= 0 && i < d.moves.length ? i : -1 }

/** Somebody who tries to remember. */
export class Dancer {
  /** Right ones so far, and wrong ones. */
  n = 0
  slips = 0
  ms: number | null = null
  last: 'right' | 'wrong' | null = null
  private hands = new Hands()
  private doubt: number | null = null
  private right = -Infinity
  private swings = 0
  private swungAt = -Infinity
  constructor(private dance: Dance, n = 0, slips = 0) { this.n = n; this.slips = slips }
  /** True: there is something to feel. */
  tick(ms: number, held: Held): boolean {
    if (held.swings > this.swings) this.swungAt = ms
    this.swings = held.swings
    const began = this.hands.began(!held.sure && ms > this.swungAt && ms - this.swungAt < SETTLE_MS ? { ...held, lean: 0, slope: 80 } : held), { moves, from, till } = this.dance
    if (this.ms !== null || ms < from || ms > till) return false
    if (began.includes(moves[this.n])) {
      this.n++
      this.doubt = null
      this.right = ms
      this.last = 'right'
      if (this.n === moves.length) this.ms = ms
      return true
    }
    // On the way back from a move the arm may do anything.
    if (began.length && ms - this.right > DOUBT_MS) this.doubt ??= ms
    if (this.doubt === null || ms - this.doubt < DOUBT_MS) return false
    this.doubt = null
    this.slips++
    this.last = 'wrong'
    return true
  }
}
/** What a dance has cost, in ms. However much went wrong, it is never more than for somebody who did not even try. */
export function danceTime(d: Dance, p: { ms: number | null; n: number; slips: number }): number {
  const room = d.till - d.from, missing = Math.max(0, d.moves.length - p.n) * MISSING_MS
  const asleep = room + d.moves.length * MISSING_MS - p.n * 100
  return Math.round(Math.min(asleep, (p.ms !== null ? Math.max(0, p.ms - d.from) : room + missing) + p.slips * SLIP_MS))
}
