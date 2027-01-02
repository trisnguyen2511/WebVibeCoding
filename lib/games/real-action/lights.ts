// Real Action, Đèn Xanh Đèn Đỏ — when the light changes. TV and phones work it out from the same seed, so each phone can
// judge by its own clock and nobody is caught because of a slow connection.
import { dice } from './birds'
import type { Size } from './games'

export type Light = 'xanh' | 'vang' | 'do'
/** From `at` (ms after the start) until the next one. */
export interface Change { at: number; light: Light }

/** Steps to the finish. */
export const RUN_STEPS: readonly [number, number, number] = [30, 60, 100]
export const RUN_LIMIT_MS = 90000
/** Steps lost when caught. */
export const FALL_STEPS = 8
/** The warning before red: long enough to stop a running body. */
export const AMBER_MS = 650
/** And this much of the red itself is forgiven. */
export const GRACE_MS = 450
/** More than this no legs can do. */
export const MAX_STEPS = 6

/** Shortest and longest, in ms. */
const LEVELS: readonly { green: [number, number]; red: [number, number] }[] = [
  { green: [2600, 4800], red: [1700, 2400] },
  { green: [1900, 4400], red: [1600, 2900] },
  { green: [1300, 4200], red: [1500, 3400] },
]

export function lights(seed: number, size: Size): Change[] {
  const rnd = dice(seed * 977 + size * 31 + 5)
  const { green, red } = LEVELS[size]
  const between = ([a, b]: [number, number]) => Math.round(a + rnd() * (b - a))
  const list: Change[] = []
  for (let at = 0; at < RUN_LIMIT_MS;) {
    list.push({ at, light: 'xanh' })
    at += between(green)
    list.push({ at, light: 'vang' })
    at += AMBER_MS
    list.push({ at, light: 'do' })
    at += between(red)
  }
  return list
}

/** The change that is in force at `ms`. */
export function lightAt(list: readonly Change[], ms: number): Change {
  let now = list[0]
  for (const c of list) { if (c.at > ms) break; now = c }
  return now
}

/** How far somebody is who took so many steps and was caught so many times. */
export const distance = (steps: number, falls: number) => Math.max(0, steps - falls * FALL_STEPS)
