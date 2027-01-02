// Real Action, Câu Cá — wait for the bite, strike, wind the line in. The phone runs its own line; the fish and the
// waiting come from the seed, so everybody gets the same ones.
import { dice } from './birds'
import type { Size } from './games'

/** So many fish to win. */
export const FISH_GOAL: readonly [number, number, number] = [3, 4, 5]
export const FISH_LIMIT_MS = 100000
/** The fish flies out of the water; somebody struck too early; it has got away. Then the line goes out again. */
export const LAND_MS = 1300
export const LOST_MS = 1400
/** A hand that has just been winding needs a moment until it is still. */
const SETTLE_MS = 600
export const NIBBLE_MS = 380

/** What a line is doing. The phone tells the TV its place in this list. */
export const LINES = ['wait', 'nibble', 'bite', 'reel', 'land', 'early', 'gone'] as const
export type Line = (typeof LINES)[number]

const LEVELS: readonly { wait: [number, number]; window: number; nibbles: number; turns: [number, number] }[] = [
  { wait: [1600, 3800], window: 1700, nibbles: 0, turns: [3, 4] },
  { wait: [1500, 4500], window: 1300, nibbles: 1, turns: [3, 6] },
  { wait: [1300, 5200], window: 1000, nibbles: 3, turns: [4, 8] },
]
export const windowOf = (size: Size) => LEVELS[size].window

/** Which fish comes as number `n`, and how many turns it takes to wind it in. */
export function fishOf(seed: number, size: Size, n: number): { kind: number; turns: number } {
  const rnd = dice(seed * 389 + n * 4241 + size * 13 + 1)
  const [a, b] = LEVELS[size].turns, turns = a + Math.floor(rnd() * (b - a + 1))
  return { turns, kind: Math.floor(rnd() * 4) }
}
/** When it bites, in ms after the line went out, and when it only nibbles. `tries`: how often it was lost before. */
export function castOf(seed: number, size: Size, n: number, tries: number): { bite: number; nibbles: number[] } {
  const rnd = dice(seed * 733 + n * 3571 + tries * 9473 + size * 29 + 2)
  const { wait: [a, b], nibbles: most } = LEVELS[size]
  const bite = Math.round(a + rnd() * (b - a)), nibbles: number[] = []
  for (let i = Math.floor(rnd() * (most + 1)), at = SETTLE_MS + 200; i > 0; i--) {
    at += rnd() * 700
    if (at > bite - NIBBLE_MS - 350) break
    nibbles.push(Math.round(at))
    at += NIBBLE_MS + 350
  }
  return { bite, nibbles }
}
/** The float, `t` ms after the line went out. */
export const floatAt = ({ bite, nibbles }: ReturnType<typeof castOf>, t: number): 'wait' | 'nibble' | 'bite' => (t >= bite ? 'bite' : nibbles.some((n) => t >= n && t < n + NIBBLE_MS) ? 'nibble' : 'wait')

export class Angler {
  line: Line = 'wait'
  caught = 0
  /** Finished, ms after the start. */
  ms: number | null = null
  private since = 0
  private tries = 0
  private seen = 0
  private from = 0
  private part = 0

  /** `caught`: fish from before the phone was reloaded, at `since`. `patience`: how much longer a fish hangs on. */
  constructor(private seed: number, private size: Size, caught = 0, since = 0, private patience = 1) { this.caught = caught; this.since = since }

  get goal() { return FISH_GOAL[this.size] }
  /** Fish in the bucket, and how much of the next one. */
  get done() { return this.caught + this.part }

  /** `swings` and `turns` only ever grow. */
  tick(ms: number, swings: number, turns: number) {
    if (this.ms !== null) return
    const struck = swings > this.seen, t = ms - this.since
    this.seen = swings
    const go = (line: Line) => { this.line = line; this.since = ms }
    if (this.line === 'reel') {
      const need = fishOf(this.seed, this.size, this.caught).turns
      this.part = Math.min(0.99, Math.max(this.part, (turns - this.from) / need))
      if (turns - this.from < need) return
      this.caught++
      this.part = 0
      this.tries = 0
      go('land')
      if (this.caught >= this.goal) this.ms = ms
    } else if (this.line === 'land' || this.line === 'early' || this.line === 'gone') {
      if (t >= (this.line === 'land' ? LAND_MS : LOST_MS)) go('wait')
    } else {
      const cast = castOf(this.seed, this.size, this.caught, this.tries), float = floatAt(cast, t)
      if (struck && t > SETTLE_MS) {
        if (float === 'bite') this.from = turns
        else this.tries++
        return go(float === 'bite' ? 'reel' : 'early')
      }
      if (t > cast.bite + windowOf(this.size) * this.patience) { this.tries++; return go('gone') }
      this.line = float
    }
  }
}
