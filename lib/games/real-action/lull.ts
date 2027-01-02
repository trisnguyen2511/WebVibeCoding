// Real Action, Ru Ngủ — rock the cradle with the phone, neither too gently nor too hard, until the baby sleeps. The one
// game that is won by being soft. What the baby likes changes all the time, the same for everybody; the phone judges
// its own rocking.
import { dice } from './birds'
import type { Size } from './games'

/** How fast the hand goes to and fro, in full leans a second, when it is right: softly, steadily, strongly. */
export const PACES = [0.9, 1.6, 2.4] as const
export const PACE_NAMES = ['ru nhẹ', 'ru đều', 'ru mạnh'] as const
/** All there is on the gauge. */
export const GAUGE = 3.6
/** Of each size: seconds of good rocking that it takes, how far off is still right, how long the baby likes one thing, and how many things. */
const LEVELS: readonly { need: number; room: number; leg: number; ways: 2 | 3 }[] = [
  { need: 15, room: 0.52, leg: 8000, ways: 2 },
  { need: 20, room: 0.44, leg: 6500, ways: 3 },
  { need: 24, room: 0.36, leg: 5200, ways: 3 },
]
export const LULL_GOAL = 100
export const LULL_LIMIT_MS = 75000
export const TRY_LULL = 2
/** So much beyond what is right, and the baby cries; asleep by so much less every second. */
const ROUGH = 0.55
const WAKES = 7
/** From one to the next the gauge glides. */
const GLIDE_MS = 1200

/** Which of `PACES` the baby wants, one after the other. */
export function wishes(seed: number, size: Size): number[] {
  const rnd = dice(seed * 733 + size * 41 + 3), { leg, ways } = LEVELS[size], all = [1]
  while (all.length * leg < LULL_LIMIT_MS + leg) {
    const others = [0, 1, 2].filter((w) => w < ways && w !== all[all.length - 1])
    all.push(others[Math.floor(rnd() * others.length)])
  }
  return all
}
export interface Want { /** Number in `PACES`. */ pace: number; /** The middle of what is right now, and how far off still is. */ mid: number; room: number }
export function wantAt(all: readonly number[], size: Size, ms: number): Want {
  const { leg, room } = LEVELS[size], n = Math.min(all.length - 1, Math.max(0, Math.floor(ms / leg))), q = Math.min(1, (Math.max(0, ms) - n * leg) / GLIDE_MS), from = PACES[all[Math.max(0, n - 1)]], to = PACES[all[n]]
  return { pace: all[n], mid: from + (to - from) * q * q * (3 - 2 * q), room }
}
/** While trying the baby is easy to please. */
export const TRY_WANT: Want = { pace: 1, mid: PACES[1], room: 0.7 }
export type Feel = 'soft' | 'good' | 'hard' | 'cry'
export const feelOf = (pace: number, { mid, room }: Want): Feel => (pace < mid - room ? 'soft' : pace <= mid + room ? 'good' : pace <= mid + room + ROUGH ? 'hard' : 'cry')

/** How fast a hand goes to and fro. A hand that only trembles does not count. */
export class Rocking {
  pace = 0
  private soft: number | null = null
  private at = 0
  tick(ms: number, lean: number) {
    const dt = (ms - this.at) / 1000
    if (this.soft === null || dt > 0.5) { this.soft = lean; this.at = ms; return }
    if (dt < 0.008) return
    this.at = ms
    const was = this.soft
    this.soft += (lean - was) * (1 - Math.exp(-dt / 0.07))
    const speed = Math.max(0, Math.abs(this.soft - was) / dt - 0.12)
    this.pace += (speed - this.pace) * (1 - Math.exp(-dt / 0.55))
  }
}

export class Cradle {
  /** 0 … 100: how deep the baby sleeps. */
  sleep: number
  cries: number
  feel: Feel = 'soft'
  private rock = new Rocking()
  private all: number[]
  private crying = false
  /** `ease`: over 1 for a child. */
  constructor(seed: number, private size: Size, private ease = 1, sleep = 0, cries = 0, private at = 0) { this.all = wishes(seed, size); this.sleep = sleep; this.cries = cries }
  get pace() { return this.rock.pace }
  want(ms: number): Want { const w = wantAt(this.all, this.size, ms); return { ...w, room: w.room * this.ease } }
  /** True: the baby just began to cry. */
  tick(ms: number, lean: number): boolean {
    const dt = Math.min(0.1, Math.max(0, (ms - this.at) / 1000))
    this.at = Math.max(this.at, ms)
    this.rock.tick(ms, lean)
    this.feel = feelOf(this.pace, this.want(ms))
    if (this.feel === 'good') this.sleep = Math.min(LULL_GOAL, this.sleep + (LULL_GOAL / LEVELS[this.size].need) * dt)
    if (this.feel === 'cry') this.sleep = Math.max(0, this.sleep - WAKES * dt)
    const starts = this.feel === 'cry' && !this.crying
    if (this.feel === 'cry') this.crying = true
    // It has to be right again before the next cry counts.
    else if (this.feel !== 'hard') this.crying = false
    if (starts) this.cries++
    return starts
  }
}

/** How fast it is rocked and where the cradle is, in one whole number for the wire. */
export const packLull = (pace: number, lean: number) => Math.round(Math.min(1, Math.max(0, pace / GAUGE)) * 99) + Math.round((Math.min(1, Math.max(-1, lean)) + 1) * 49) * 100
export const readLull = (n: number) => ({ pace: ((n % 100) / 99) * GAUGE, lean: Math.min(1, Math.floor(n / 100) / 49 - 1) })
/** Nobody gets there faster. */
export const lullMost = (size: Size, ms: number) => Math.min(LULL_GOAL, (ms / 1000 / LEVELS[size].need) * LULL_GOAL + 2)

/** How a player without a phone rocks: how deep the baby sleeps after `passed` ms, and what the gauge shows. */
export function botLull(seed: number, size: Size, skill: number, luck: number, passed: number) {
  const rnd = dice(luck * 389 + 17), all = wishes(seed, size), { leg, need } = LEVELS[size]
  let sleep = 0, done: number | null = null, pace = 0
  for (let from = 0, i = 0; from < passed && done === null; from += leg, i++) {
    // Takes a moment to find the right pace, and may lose it once.
    const lag = 900 + (1 - skill) * 2300 * (0.6 + rnd() * 0.8), slip = rnd() < (1 - skill) * 0.7 ? 700 + rnd() * 1100 : 0, good = Math.max(0, Math.min(passed - from, leg - slip) - lag), rate = LULL_GOAL / need / 1000
    if (sleep + good * rate >= LULL_GOAL) done = from + lag + (LULL_GOAL - sleep) / rate
    sleep = Math.min(LULL_GOAL, sleep + good * rate)
    const q = Math.min(1, (passed - from) / lag), mid = PACES[all[i]], before = i ? PACES[all[i - 1]] : 0
    pace = before + (mid - before) * q + (passed - from > leg - slip ? 0.6 : 0)
  }
  return { sleep, ms: done, pace: pace + Math.sin(passed / 430 + luck) * 0.12, lean: Math.sin((passed / 1000) * Math.max(0.6, pace) * 2.6 + luck) * 0.6 }
}
