// Real Action, Nhảy Dây — two Mochi turn one long rope and everybody jumps over it for real. All see the same rope; the
// phone feels its own jump: whoever is in the air falls freely, and so does the phone.
import { dice } from './birds'
import type { Vec } from './spin'
import type { Size } from './games'
import { KID } from './kid'

/** m/s². What the phone weighs at rest, and the noise around it. */
const REST = 9.81
const QUIET = 1
/** The feet push off: together at least so many m/s, and once so hard (m/s²). */
const PUSH = 0.55
const PEAK = 13.5
/** Then the phone grows light, soon after. A springy arm never falls quite freely, so this is far from 0. */
const LIGHT = 6
const SOON_MS = 190

/** Finds jumps in the readings: a push, and right after it the phone weighs next to nothing. */
export class Hop {
  private at: number | null = null
  private power = 0
  private peak = 0
  /** When the last push was over, while nobody knows yet what it was. */
  private left: number | null = null
  /** Ms since the feet left the floor, at the moment that is certain; else null. */
  push(a: Vec, t: number): number | null {
    const more = Math.hypot(a.x, a.y, a.z) - REST, dt = this.at === null ? 0 : t - this.at
    this.at = t
    if (dt <= 0 || dt > 250) { this.power = this.peak = 0; this.left = null; return null }
    if (more > QUIET) {
      this.power += (more * dt) / 1000
      this.peak = Math.max(this.peak, more + REST)
      this.left = null
      return null
    }
    if (this.power) {
      if (this.power >= PUSH && this.peak >= PEAK) this.left = t - dt / 2
      this.power = this.peak = 0
    }
    if (this.left === null) return null
    const ago = t - this.left
    if (more + REST < LIGHT) { this.left = null; return ago }
    if (ago > SOON_MS) this.left = null
    return null
  }
}

const LEVELS: readonly { from: number; to: number; turns: number; odd: number }[] = [
  { from: 1150, to: 900, turns: 24, odd: 0 }, { from: 1050, to: 760, turns: 30, odd: 0.14 }, { from: 980, to: 680, turns: 36, odd: 0.22 },
]
const FIRST_MS = 2600
/** A slow one in between, for those who no longer look. */
const ODD = 1.45

/** When the rope is on the floor, ms after the start. */
export function ropeTurns(seed: number, size: Size): number[] {
  const rnd = dice(seed * 877 + size * 53 + 11), { from, to, turns, odd } = LEVELS[size], all = [FIRST_MS]
  let slow = false
  for (let i = 1; i < turns; i++) {
    // Never at once, never two running.
    slow = i > 5 && !slow && rnd() < odd
    all.push(Math.round(all[i - 1] + (from + ((to - from) * i) / turns) * (slow ? ODD : 1)))
  }
  return all
}
/** Where the rope is: 0 on the floor, 0.5 overhead, 1 on the floor again. */
export function ropeAt(all: readonly number[], ms: number): number {
  const i = all.findIndex((at) => at > ms)
  if (i < 0) return 0
  const to = all[i], from = i ? all[i - 1] : to - LEVELS[0].from
  return Math.max(0, (ms - from) / (to - from))
}

/** Feet off the floor for so long after they left it. */
const AIR_MS = 360
/** The picture on a TV and the jump are both a little late. */
const LATE_MS = 150
/** A finger is quicker than feet. */
const TAP_LATE_MS = 110
/** From one tap to the next: more than the two above, so that hammering the button blindly does not do. */
const TAP_MS = 570
/** Two jumps of real feet are at least so far apart. Anything sooner is one and the same jump: the knees, or the landing. */
const HOP_MS = 500
/** So many in one second are no feet but a hand that shakes the phone. */
const SHAKEN = 5
/** The sensor knows of a jump so much later, and the phone asks it only now and then. */
const KNOWN_MS = 140
export const skipEnd = (all: readonly number[]) => (all[all.length - 1] ?? 0) + 700

/** One person's feet. */
export class Jumper {
  trips = 0
  /** Turns that are over. */
  n = 0
  jumps = 0
  /** Ms of the latest trip. */
  tripped = -Infinity
  ms: number | null = null
  private last: number[] = []
  private seen = 0
  private lately: number[] = []
  constructor(private all: readonly number[], private ease = 1, was?: { trips: number; n: number; from: number }) {
    if (!was) return
    this.trips = was.trips
    this.n = was.n
    // What turned while the phone was being reloaded, nobody jumped over.
    while (this.n < all.length && all[this.n] <= was.from) { this.n++; this.trips++ }
  }
  /** `hops` only grows; the latest left the floor at `at`. `finger`: with the button.
   *  True: tripped just now. */
  tick(ms: number, hops: number, at: number, finger = false): boolean {
    const air = AIR_MS * this.ease, late = (finger ? TAP_LATE_MS : LATE_MS) * this.ease, over = (t: number, turn: number) => t >= turn - air && t <= turn + late
    if (hops > this.seen) {
      const [first = -Infinity, before = -Infinity] = this.last
      this.lately = [...this.lately, at].filter((t) => t > at - 1000)
      if (!finger && this.lately.length >= SHAKEN) { /* not a jump */ }
      else if (at >= before + (finger ? Math.max(TAP_MS, air + late + 40) : HOP_MS)) { this.last = [before, at]; this.jumps++ }
      // The later one of the two counts, unless the rope has gone by under the first already.
      else if (!finger && !this.all.some((turn) => turn <= at && over(before, turn))) this.last = [first, at]
    }
    this.seen = hops
    let trip = false
    while (this.n < this.all.length && ms > this.all[this.n] + late + KNOWN_MS) {
      const turn = this.all[this.n++]
      if (this.last.some((t) => over(t, turn))) continue
      this.trips++
      this.tripped = ms
      trip = true
    }
    if (this.ms === null && ms >= skipEnd(this.all)) this.ms = ms
    return trip
  }
}
export const jumperOf = (all: readonly number[], kid: boolean, was?: { trips: number; n: number; from: number }) => new Jumper(all, kid ? KID.air : 1, was)
/** For the TV, in one whole number that only grows: turns that are over, and jumps. */
export const packSkip = ({ n, jumps }: { n: number; jumps: number }) => n * 100 + Math.min(99, jumps)
export const readSkip = (count: number) => ({ n: Math.floor(count / 100), jumps: count % 100 })
