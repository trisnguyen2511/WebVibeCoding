// Real Action, Chuyền Bom — the bomb sticks to the hand: shake it off quickly and it flies to somebody else. Whoever has it
// when it goes off loses a point. The only game in which the TV decides: one bomb, and everybody has to agree on where it is.
import { dice } from './birds'
import { KID } from './kid'
import type { Size } from './games'

/** How many bombs in a game, and how often one has to shake to be rid of one. */
export const BOMBS: readonly [number, number, number] = [4, 5, 6]
export const SHAKES: readonly [number, number, number] = [6, 9, 12]
/** From lit to gone. */
const FUSE: readonly [number, number] = [8000, 15000]
/** Through the air, and the first one of each bomb down from above. */
export const FLY_MS = 520
export const DROP_MS = 1100
/** Smoke, and time to laugh, before the next one. */
export const BOOM_MS = 2300
/** Nobody shakes more often in a second. */
const MOST = 9

export interface Hand { id: string; here: boolean; kid: boolean }

export class Bomb {
  /** Grows with every throw, so that old shakes do not count for a new bomb. */
  n = 0
  /** Whose it is, or to whom it flies; '' while there is none. */
  who = ''
  /** Who threw it; '' when it came from above. */
  from = ''
  /** When it lands or has landed, ms after the start. */
  at = 0
  shakes = 0
  /** How many have gone off, and the last: in whose hand, and when. */
  booms = 0
  last: { who: string; at: number } | null = null
  private lit = 0
  private end = 0
  private rnd: () => number
  constructor(seed: number, private size: Size) { this.rnd = dice(seed * 271 + size * 17 + 9) }
  get total() { return BOMBS[this.size] }
  get over() { return this.booms >= this.total }
  needs(kid: boolean) { return Math.ceil(SHAKES[this.size] / (kid ? KID.arm : 1)) }
  /** 0 just lit … 1 gone. */
  heat(ms: number) { return this.who ? Math.min(1, Math.max(0, (ms - this.lit) / Math.max(1, this.end - this.lit))) : 0 }
  landed(ms: number) { return !!this.who && ms >= this.at }
  private give(to: Hand, from: string, ms: number, fly: number) { this.who = to.id; this.from = from; this.n++; this.shakes = 0; this.at = ms + fly }
  /** Anybody else who is there; with enough people not straight back. */
  private next(hands: readonly Hand[]): Hand | undefined {
    const others = hands.filter((h) => h.here && h.id !== this.who), fresh = others.filter((h) => h.id !== this.from), pool = fresh.length ? fresh : others
    return pool[Math.floor(this.rnd() * pool.length)]
  }
  /** The phone of `id` has shaken `shakes` times since bomb `n` came. */
  shake(id: string, n: number, shakes: number, ms: number, hands: readonly Hand[]) {
    if (id !== this.who || n !== this.n || !this.landed(ms)) return
    this.shakes = Math.max(this.shakes, Math.min(shakes, ((ms - this.at) / 1000) * MOST + 1))
    if (this.shakes < this.needs(!!hands.find((h) => h.id === id)?.kid)) return
    const to = this.next(hands)
    // Alone with it: shake as you like.
    if (to) this.give(to, id, ms, FLY_MS)
  }
  /** Who was blown up just now, or null. */
  tick(ms: number, hands: readonly Hand[]): string | null {
    if (this.over || ms < 0) return null
    if (!this.who) {
      if (this.last && ms < this.last.at + BOOM_MS) return null
      // By lot.
      const there = hands.filter((h) => h.here), to = there[Math.floor(this.rnd() * there.length)]
      if (!to) return null
      this.give(to, '', ms, DROP_MS)
      this.lit = ms
      this.end = ms + DROP_MS + FUSE[0] + this.rnd() * (FUSE[1] - FUSE[0])
      return null
    }
    // Whoever has gone cannot hold it.
    if (!hands.some((h) => h.id === this.who && h.here)) { const to = this.next(hands); if (to) this.give(to, this.who, ms, FLY_MS) }
    // Never in the air.
    if (ms < this.end || !this.landed(ms)) return null
    const { who } = this
    this.last = { who, at: ms }
    this.booms++
    this.who = this.from = ''
    return who
  }
}
/** Which bomb, and how often shaken, in one whole number. */
export const packShakes = (n: number, shakes: number) => n * 100 + Math.min(99, Math.floor(shakes))
export const readShakes = (count: number) => ({ n: Math.floor(count / 100), shakes: count % 100 })
