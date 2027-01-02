// Real Action, Hứng Quả — lean the phone left and right, the basket follows. Everybody gets the same fruit; the phone
// judges its own basket.
import { dice } from './birds'
import type { Size } from './games'
import type { Vec } from './spin'

/** `at`: when it reaches the baskets, ms after the start. `x`: −1 left … 1 right. */
export interface Drop { at: number; x: number; kind: number; worm: boolean }
export const KINDS = 4
const FRUIT_MS = 38000
const LEVELS: readonly { gap: number; fall: number; worms: number }[] = [
  { gap: 1150, fall: 2700, worms: 0 },
  { gap: 850, fall: 2300, worms: 0.14 },
  { gap: 640, fall: 1900, worms: 0.24 },
]
export const fallMs = (size: Size) => LEVELS[size].fall
/** So near is in the basket; a worm has to come nearer. */
export const CATCH = 0.27
const WORM = 0.18
/** A worm in the basket costs as much as so many lost fruit. */
export const WORM_COST = 3

export function drops(seed: number, size: Size): Drop[] {
  const rnd = dice(seed * 821 + size * 53 + 11), { gap, fall, worms } = LEVELS[size], all: Drop[] = []
  let x = 0
  for (let at = fall + 300; at < FRUIT_MS; at += gap * (0.85 + rnd() * 0.3)) {
    // The first ones are for getting used to it.
    const worm = all.length > 3 && !all[all.length - 1].worm && rnd() < worms
    // A worm comes down where one is just standing; fruit never further away than an arm can turn in that time.
    const far = Math.min(1.7, gap / 560), to = worm ? x + (rnd() - 0.5) * 0.2 : x + (rnd() * 2 - 1) * far
    const next = Math.min(0.94, Math.max(-0.94, Math.abs(to) > 0.94 ? 2 * x - to : to))
    all.push({ at: Math.round(at), x: next, kind: Math.floor(rnd() * KINDS), worm })
    if (!worm) x = next
  }
  return all
}
export const fruitEnd = (all: readonly Drop[]) => (all.length ? all[all.length - 1].at : 0) + 500
/** Nobody there: every fruit on the ground. */
export const allLost = (all: readonly Drop[]) => all.filter((d) => !d.worm).length

export type Landed = 'caught' | 'lost' | 'worm' | 'dodged'
export function land(d: Drop, x: number, reach = 1): Landed {
  const off = Math.abs(d.x - x)
  return d.worm ? (off < WORM ? 'worm' : 'dodged') : off < CATCH * reach ? 'caught' : 'lost'
}

/** One person's basket. */
export class Basket {
  /** Lost fruit, worms counted as several. */
  lost = 0
  got = 0
  ms: number | null = null
  private next = 0
  /** For a phone that comes in the middle, `from` ms after the start: `lost` among the first `down`; what fell since then is on the ground. */
  constructor(private all: readonly Drop[], private reach = 1, { lost, down, from } = { lost: 0, down: 0, from: -Infinity }) {
    this.next = down
    while (this.next < all.length && all[this.next].at <= from) this.next++
    this.lost = lost + allLost(all.slice(down, this.next))
  }
  /** So many have come down. */
  get down() { return this.next }
  /** What has just come down. */
  tick(ms: number, x: number): Landed[] {
    const out: Landed[] = []
    for (; this.next < this.all.length && this.all[this.next].at <= ms; this.next++) {
      const what = land(this.all[this.next], x, this.reach)
      if (what === 'lost') this.lost++
      if (what === 'worm') this.lost += WORM_COST
      if (what === 'caught') this.got++
      out.push(what)
    }
    if (this.ms === null && ms >= fruitEnd(this.all)) this.ms = ms
    return out
  }
}

/** So many degrees to the side are all the way. */
const FULL = 30
/** How far a phone held upright or flat leans to its right, −1…1. iPhones count the other way round. */
export class Roll {
  private soft: Vec | null = null
  private at: number | null = null
  constructor(public flipped = false) {}
  push(a: Vec, t: number) {
    const dt = this.at === null ? 1 : (t - this.at) / 1000
    if (dt <= 0) return
    this.at = t
    const k = this.soft ? 1 - Math.exp(-dt / 0.07) : 1, s = this.soft ?? a
    this.soft = { x: s.x + (a.x - s.x) * k, y: s.y + (a.y - s.y) * k, z: s.z + (a.z - s.z) * k }
  }
  get lean() {
    if (!this.soft) return 0
    const { x, y, z } = this.soft, degrees = (Math.atan2(-x, Math.hypot(y, z)) * 180) / Math.PI
    return Math.min(1, Math.max(-1, (this.flipped ? -degrees : degrees) / FULL))
  }
}
/** Every browser on an iPhone or iPad gives gravity the other sign. An iPad says it is a Mac, but no Mac has a touch screen. */
export const isApple = (agent: string, touches: number) => /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1)
/** Where the basket is and how many pieces this phone has judged, in the one whole number that travels to the TV. */
export const packX = (x: number, down = 0) => Math.round((Math.min(1, Math.max(-1, x)) + 1) * 49) + down * 100
export const readX = (n: number) => Math.min(1, Math.max(-1, (n % 100) / 49 - 1))
export const readDown = (n: number) => Math.floor(n / 100)
