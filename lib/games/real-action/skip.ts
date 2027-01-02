// Real Action, Nhảy Dây — two Mochi turn one long rope and everybody jumps over it for real. All see the same rope; the
// phone feels its own jump: whoever is in the air falls freely, and so does the phone.
import { dice } from './birds'
import type { Vec } from './spin'
import type { Size } from './games'
import { KID } from './kid'

/** m/s². In the air the sensor shows next to nothing. */
const FALLING = 5
const LANDED = 7.5
/** So long, or it was only a wave of the hand. */
const FALL_MS = 65
/** Knees that bend quickly feel like a fall too, but a shorter one than any jump. */
const KNEES_MS = 150

/** Finds jumps in the readings. */
export class Hop {
  private since: number | null = null
  private told = false
  private long = 0
  /** The fall before the one that was told last was only a bend of the knees. */
  knees = false
  private short = false
  /** Ms since the feet left the floor, at the moment that is certain; else null. */
  push(a: Vec, t: number): number | null {
    const g = Math.hypot(a.x, a.y, a.z)
    if (g > FALLING && this.told && !this.long) { this.long = t - (this.since ?? t); this.short = this.long < KNEES_MS }
    if (g > LANDED) { this.since = null; this.told = false; return null }
    if (g > FALLING) { if (!this.told) this.since = null; return null }
    this.since ??= t
    if (this.told || t - this.since < FALL_MS) return null
    this.told = true
    this.long = 0
    this.knees = this.short
    return t - this.since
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
/** The picture and the jump are both a little late. */
const LATE_MS = 110
/** From one tap to the next: more than the two above, so that hammering the button blindly does not do. */
const TAP_MS = 570
/** The same for feet. They cannot go faster, and a small hop after the landing must not spoil the next jump. */
const HOP_MS = 550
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
  constructor(private all: readonly number[], private ease = 1, was?: { trips: number; n: number; from: number }) {
    if (!was) return
    this.trips = was.trips
    this.n = was.n
    // What turned while the phone was being reloaded, nobody jumped over.
    while (this.n < all.length && all[this.n] <= was.from) { this.n++; this.trips++ }
  }
  /** `hops` only grows; the latest left the floor at `at`. `by`: with the button, or after a mere bend of the knees.
   *  True: tripped just now. */
  tick(ms: number, hops: number, at: number, by: 'finger' | 'knees' | null = null): boolean {
    const air = AIR_MS * this.ease, late = LATE_MS * this.ease, over = (t: number, turn: number) => t >= turn - air && t <= turn + late
    if (hops > this.seen) {
      const [first = -Infinity, before = -Infinity] = this.last
      if (at >= before + (by === 'finger' ? Math.max(TAP_MS, air + late + 40) : HOP_MS)) { this.last = [before, at]; this.jumps++ }
      // The knees were taken for a jump: now comes the real one, unless the rope has gone by already.
      else if (by === 'knees' && !this.all.some((turn) => turn <= at && over(before, turn))) this.last = [first, at]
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
