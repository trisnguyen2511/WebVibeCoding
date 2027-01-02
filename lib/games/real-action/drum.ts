// Real Action, Gõ Trống — buns roll along to the tune: one blow of the arm for each, just as it reaches the ring, and
// shaking like mad while a long loaf goes by. The phone judges its own blows by the same song that the TV plays.
import { dice } from './birds'
import type { Size } from './games'

/** Half a beat. Two blows are never closer than two of these, nor can an arm do more. */
export const DRUM_STEP: readonly [number, number, number] = [360, 315, 280]
/** Bars of eight steps. */
const BARS: readonly [number, number, number] = [10, 13, 16]
/** Before the first bun gets there. */
export const DRUM_LEAD_MS = 2600
/** Where the blows are in a bar, never on its last step, which is too close to the next; every size knows those before it as well. */
const BEATS: readonly (readonly (readonly number[])[])[] = [
  [[0, 4], [0, 4], [0, 4, 6], [0, 2, 4]],
  [[0, 2, 4, 6], [0, 3, 6], [2, 4, 6]],
  [[0, 3, 5], [0, 2, 5], [1, 3, 5], [1, 4, 6]],
]
/** Steps a loaf takes; the rest of its bar is for breathing. */
const LOAF = 5
/** Shakes a second that fill a loaf. */
const ROLL_RATE = 2.6
/** Early and late, in ms. Sound and picture of a TV lag a little: late is forgiven more. */
const GREAT: readonly [number, number] = [105, 150]
const FAIR: readonly [number, number] = [205, 250]
/** So soon after a good blow the arm is on its way back up. */
const BACK_MS = 420
/** What a bun and a loaf are worth, and what a blow at nothing costs. */
const POINTS = { great: 2, fair: 1, loaf: 4, stray: 1 } as const

/** `till` is the end of a loaf; of a bun it is `at`. */
export interface Bun { at: number; till: number; /** Shakes that fill a loaf. */ need: number }
export function songOf(seed: number, size: Size): Bun[] {
  const rnd = dice(seed * 197 + size * 23 + 5), step = DRUM_STEP[size], known = BEATS.slice(0, size + 1).flat(), out: Bun[] = []
  for (let bar = 0; bar < BARS[size]; bar++) {
    const from = DRUM_LEAD_MS + bar * 8 * step, last = bar === BARS[size] - 1
    // Each phrase of four ends with a loaf, and so does the song.
    if (bar % 4 === 3 || last) { out.push({ at: from, till: from + LOAF * step, need: Math.round((LOAF * step * ROLL_RATE) / 1000) }); continue }
    const beats = bar < 2 ? known[0] : known[Math.floor(rnd() * known.length)]
    for (const b of beats) out.push({ at: from + b * step, till: from + b * step, need: 0 })
  }
  return out
}
export const isLoaf = (b: Bun) => b.need > 0
export const songEnd = (song: readonly Bun[]) => song[song.length - 1].till + 500
export const worth = (song: readonly Bun[]) => song.reduce((sum, b) => sum + (isLoaf(b) ? POINTS.loaf : POINTS.great), 0)
/** Thousandths that were missed: less is better, as everywhere. */
export const missedOf = (points: number, song: readonly Bun[]) => Math.round(1000 * (1 - Math.min(1, Math.max(0, points) / worth(song))))

export const BLOWS = ['none', 'miss', 'fair', 'great', 'roll'] as const
export type Blown = (typeof BLOWS)[number]

/** One pair of drumsticks. */
export class Drummer {
  points = 0
  last: Blown = 'none'
  /** Buns in a row. */
  streak = 0
  /** Everything there was to say so far. */
  private told = 0
  private next = 0
  private hit = new Set<number>()
  private seen = 0
  private before = 0
  private filled = 0
  private good = -Infinity
  constructor(private song: readonly Bun[], private wide = 1, points = 0, from = 0) {
    this.points = points
    while (this.next < song.length && song[this.next].till < from) this.next++
  }
  private say(what: Blown) { this.last = what; this.told++ }
  /** `blows` and `shakes` only grow; `struck`: when the latest blow was. True: there is something to feel. */
  tick(ms: number, blows: number, struck: number, shakes: number): boolean {
    const { song, wide } = this, told = this.told
    if (blows > this.seen) { this.seen = blows; this.strike(struck) }
    const more = Math.max(0, shakes - this.before)
    this.before = shakes
    for (let b = song[this.next]; b; b = song[++this.next]) {
      if (isLoaf(b)) {
        if (ms < b.at - 150) break
        const was = this.filled
        this.filled = Math.min(b.need, this.filled + more * (wide > 1 ? 1.35 : 1))
        this.points += ((this.filled - was) / b.need) * POINTS.loaf
        if (Math.floor(this.filled) > Math.floor(was)) this.say('roll')
        if (ms < b.till + 150) break
        this.filled = 0
      } else {
        if (ms <= b.at + FAIR[1] * wide) break
        if (!this.hit.has(this.next)) { this.streak = 0; this.say('miss') }
      }
    }
    return this.told > told
  }
  private strike(ms: number) {
    const { song, wide, hit } = this
    // While there is a loaf, or has just been, the arm may do as it likes.
    if (song.some((b) => isLoaf(b) && ms > b.at - 250 && ms < b.till + 300)) return
    let best = -1
    song.forEach((b, i) => { if (!isLoaf(b) && !hit.has(i) && i >= this.next && (best < 0 || Math.abs(b.at - ms) < Math.abs(song[best].at - ms))) best = i })
    const off = best < 0 ? Infinity : ms - song[best].at, within = ([early, late]: readonly [number, number]) => off >= -early * wide && off <= late * wide
    if (ms - this.good < BACK_MS && !within(GREAT)) return
    if (!within(FAIR)) { this.points = Math.max(0, this.points - POINTS.stray); this.streak = 0; return this.say('miss') }
    hit.add(best)
    this.good = ms
    const great = within(GREAT)
    this.points += great ? POINTS.great : POINTS.fair
    this.streak++
    this.say(great ? 'great' : 'fair')
  }
  /** For the TV: changes with every blow, and says how it was and how many in a row. */
  get code() { return packBlow(this.told, this.last, this.streak) }
}
export const packBlow = (told: number, last: Blown, streak: number) => Math.min(99, streak) * 100 + (told ? (told % 18) * 5 + BLOWS.indexOf(last) : 0)
export const readBlow = (count: number): { last: Blown; streak: number } => ({ last: BLOWS[(count % 100) % 5], streak: Math.floor(count / 100) })
