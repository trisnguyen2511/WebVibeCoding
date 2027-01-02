// Real Action, Mochi Bảo — Mochi gives orders and everybody does them, quickly. An order without "Mochi bảo" is a trap:
// whoever moves has been fooled. All get the same orders; the phone times its own hand.
import { dice } from './birds'
import type { Size } from './games'
import { KID } from './kid'

export const MOVES = ['trai', 'phai', 'dap', 'phang'] as const
export type Move = (typeof MOVES)[number]
export const SPOKEN: Record<Move, string> = { trai: 'Nghiêng trái', phai: 'Nghiêng phải', dap: 'Vung tay', phang: 'Nằm phẳng' }
/** `at`: when it is given, ms after the start. `time`: how long one may take. */
export interface Order { at: number; move: Move; trap: boolean; time: number }

const ORDERS_MS = 36000
const HONEST = 4
const FIRST_MS = 1300
const LEVELS: readonly { gap: number; traps: number }[] = [{ gap: 2900, traps: 0.18 }, { gap: 2400, traps: 0.28 }, { gap: 1950, traps: 0.36 }]
/** Between the end of one and the next: to hold the phone upright again. */
const REST_MS = 550
/** Too slow, or fooled: counts as so much. */
export const MISS_MS = 3000
/** Nobody reads that fast: what was still going on does not count. */
const HUMAN_MS = 130

export function orders(seed: number, size: Size): Order[] {
  const rnd = dice(seed * 1129 + size * 71 + 3), { gap, traps } = LEVELS[size], all: Order[] = []
  for (let at = FIRST_MS; at < ORDERS_MS; at += gap) {
    const last = all[all.length - 1], others = MOVES.filter((m) => m !== last?.move)
    // The first two are honest, never three traps in a row, and never so many honest ones that nobody listens any more.
    const trap = all.length > 1 && !(last.trap && all[all.length - 2].trap) && (rnd() < traps || (all.length >= HONEST && !all.slice(-HONEST).some((o) => o.trap)))
    all.push({ at: Math.round(at), move: others[Math.floor(rnd() * others.length)], trap, time: gap - REST_MS })
  }
  return all
}
export const ordersEnd = (all: readonly Order[]) => (all.length ? all[all.length - 1].at + all[all.length - 1].time : 0) + 400
/** The order that is being given. */
export const orderAt = (all: readonly Order[], ms: number) => { let n = -1; while (n + 1 < all.length && all[n + 1].at <= ms) n++; return n }

/** What the phone is doing right now. `swings` only grows. `sure`: a button, not a sensor. */
export interface Held { lean: number; slope: number; swings: number; sure?: boolean }
const LEAN = 0.62
const FLAT = 24
/** Standing a flat phone up quickly feels like a swing to it: one only counts from a phone that did not lie flat just before (`slope`). Sideways it may go as far as it likes. */
export const swung = (held: Held, seen: number, slope: number) => held.swings > seen && (held.sure === true || slope > 30)
/** And it has to come back so far before the same counts again. */
const doing = (m: Move, { lean, slope }: Held, was: boolean) => (m === 'trai' ? lean < (was ? -0.35 : -LEAN) : m === 'phai' ? lean > (was ? 0.35 : LEAN) : m === 'phang' && slope < (was ? 38 : FLAT))

/** `held`: a trap one did not fall for. */
export const ANSWERS = ['held', 'done', 'late', 'fooled'] as const
export type Answer = (typeof ANSWERS)[number]

/** Tells which moves have just begun; each counts again only after the phone has come back. */
export class Hands {
  private now: Record<Move, boolean> = { trai: false, phai: false, dap: false, phang: false }
  private seen = 0
  private slope = 90
  began(held: Held): Move[] {
    const fresh = MOVES.filter((m) => {
      const was = this.now[m], is = m === 'dap' ? swung(held, this.seen, this.slope) : doing(m, held, was)
      this.now[m] = m === 'dap' ? false : is
      return is && !was
    })
    this.seen = held.swings
    this.slope = held.slope
    return fresh
  }
}

/** One person's ear and hand. */
export class Listener {
  /** Ms all in all, penalties included. */
  total = 0
  /** Orders that are over. */
  n = 0
  last: Answer | null = null
  /** Ms of the latest one that was done. */
  took = 0
  ms: number | null = null
  private hands = new Hands()
  constructor(private all: readonly Order[], private kid = false, was?: { total: number; n: number }) {
    if (was) { this.total = was.total; this.n = was.n }
  }
  tick(ms: number, held: Held): Answer | null {
    const began = this.hands.began(held)
    if (this.ms !== null) return null
    if (ms >= ordersEnd(this.all)) this.ms = ms
    const i = orderAt(this.all, ms), order = this.all[this.n]
    if (!order || i < this.n) return null
    const t = ms - order.at, answer = this.judge(order, t, began)
    if (!answer) return null
    this.n++
    this.last = answer
    this.took = answer === 'done' ? t * (this.kid ? KID.time : 1) : 0
    this.total = Math.round(this.total + (answer === 'done' ? this.took : answer === 'held' ? 0 : MISS_MS))
    return answer
  }
  private judge(order: Order, t: number, began: readonly Move[]): Answer | null {
    if (t > order.time) return order.trap ? 'held' : 'late'
    if (t < HUMAN_MS || !began.length) return null
    return order.trap ? 'fooled' : began.includes(order.move) ? 'done' : null
  }
}
/** For the TV, in one whole number: how many are over, and how the latest went. */
export const packOrder = (l: Pick<Listener, 'n' | 'last'>) => l.n * 4 + (l.last ? ANSWERS.indexOf(l.last) : 0)
export const readOrder = (n: number): { n: number; last: Answer | null } => ({ n: Math.floor(n / 4), last: n >= 4 ? ANSWERS[n % 4] : null })

/** With a finger: the button that was pressed last, held for a moment. */
export class Buttons {
  private move: Move | null = null
  private until = 0
  swings = 0
  press(move: Move, t: number) { if (move === 'dap') { this.swings++; this.move = null } else { this.move = move; this.until = t + 350 } }
  held(t: number): Held { const m = t < this.until ? this.move : null; return { lean: m === 'trai' ? -1 : m === 'phai' ? 1 : 0, slope: m === 'phang' ? 0 : 80, swings: this.swings, sure: true } }
}
