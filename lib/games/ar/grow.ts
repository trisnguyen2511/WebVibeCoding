// Xây Nhà Quanh Mình — the house builds itself again, to be looked at or filmed: layer by layer, each one going round the
// middle, every block dropping into its place.
import { cellOf, type World } from './world'

export interface Growth {
  /** Seconds after which each block starts to fall, by key. */
  at: Map<number, number>
  /** Until the last one lies. */
  total: number
}
/** Seconds a block falls, and from how many blocks up. */
export const FALL = { takes: 0.4, from: 2.2 }
/** Seconds a block, and for all of them: a hut should not be over at once, nor a castle take forever. */
const EACH = 0.05
const SHORTEST = 3
const LONGEST = 14

export function growth(world: World): Growth {
  const cells = Array.from(world.keys(), (key) => ({ key, cell: cellOf(key) }))
  const mid = [0, 2].map((i) => cells.reduce((n, c) => n + c.cell[i], 0) / Math.max(1, cells.length))
  const round = ([x, , z]: readonly number[]) => Math.atan2(z - mid[1], x - mid[0])
  const order = cells.map((c) => ({ key: c.key, y: c.cell[1], a: round(c.cell) })).sort((a, b) => a.y - b.y || a.a - b.a || a.key - b.key)
  const long = Math.max(SHORTEST, Math.min(LONGEST, order.length * EACH))
  return { at: new Map(order.map(({ key }, i) => [key, (i / order.length) * long])), total: long + FALL.takes }
}

/** How a block that starts at `at` stands at `time`: nothing yet (size 0), above its place, or in it. */
export function falling(time: number, at: number): { size: number; up: number } {
  const k = Math.max(0, Math.min(1, (time - at) / FALL.takes))
  return { size: Math.min(1, k * 4), up: (1 - k * k) * FALL.from }
}
