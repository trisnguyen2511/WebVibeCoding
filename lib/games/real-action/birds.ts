// Real Action, Đếm Chim — what is in the sky in each round. The same seed always gives the same sky.
import type { Size } from './games'

export type Thing = 'bird' | 'apple' | 'butterfly' | 'plane'

export interface Flyer {
  kind: Thing
  /** Middle, in a sky 16 wide and 7 high. */
  x: number
  y: number
  /** Wing tip to wing tip, same unit. */
  size: number
  /** 1 looks right, −1 looks left. */
  side: 1 | -1
  /** 0 dark, 1 brown, 2 red. */
  tint: 0 | 1 | 2
  /** Shifts its bobbing against the others. */
  phase: number
  /** How far it wanders, same unit as x. */
  roam: number
}

export const SKY_W = 16
export const SKY_H = 7

interface Level { birds: readonly [number, number]; size: number; other?: number; colours?: boolean; roam?: number }

const LEVELS: readonly [readonly Level[], readonly Level[], readonly Level[]] = [
  [
    { birds: [2, 3], size: 1.7 },
    { birds: [3, 5], size: 1.5 },
    { birds: [4, 6], size: 1.4, other: 1 },
    { birds: [5, 8], size: 1.3, other: 2, colours: true },
    { birds: [8, 10], size: 1.15, other: 2, colours: true },
  ],
  [
    { birds: [2, 4], size: 1.6 },
    { birds: [4, 5], size: 1.4, other: 1 },
    { birds: [4, 6], size: 1.4, other: 2, colours: true },
    { birds: [5, 8], size: 1.25, other: 5, colours: true },
    { birds: [6, 9], size: 1.15, other: 3, colours: true, roam: 0.5 },
    { birds: [9, 12], size: 1, other: 5, colours: true },
    { birds: [16, 20], size: 0.72, roam: 0.35 },
  ],
  [
    { birds: [4, 6], size: 1.35, other: 3, colours: true },
    { birds: [6, 8], size: 1.2, other: 5, colours: true, roam: 0.5 },
    { birds: [8, 10], size: 1.1, other: 6, colours: true },
    { birds: [10, 12], size: 0.95, other: 5, colours: true, roam: 0.5 },
    { birds: [12, 15], size: 0.85, other: 7, colours: true },
    { birds: [14, 18], size: 0.75, other: 4, colours: true, roam: 0.45 },
    { birds: [22, 28], size: 0.62, other: 5, colours: true, roam: 0.3 },
  ],
]

export const roundsOf = (size: Size) => LEVELS[size].length

/** Small, fast, repeatable. */
export function dice(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sky(seed: number, size: Size, round: number): Flyer[] {
  const level = LEVELS[size][Math.min(round, LEVELS[size].length - 1)]
  const rnd = dice(seed * 131 + round * 7919 + size * 17)
  const birds = level.birds[0] + Math.floor(rnd() * (level.birds[1] - level.birds[0] + 1))
  const others: Thing[] = ['apple', 'butterfly', 'plane']
  const first = Math.floor(rnd() * 3)
  const list: Flyer[] = []
  const total = birds + (level.other ?? 0)
  const edge = level.size * 0.6 + (level.roam ?? 0)
  for (let i = 0; i < total; i++) {
    // Of some random places the one with the most room: nothing ever hides behind something else.
    let best = { x: 0, y: 0, room: -1 }
    for (let j = 0; j < 40; j++) {
      const x = edge + rnd() * (SKY_W - 2 * edge), y = edge + rnd() * (SKY_H - 2 * edge)
      let room = Infinity
      for (const f of list) room = Math.min(room, Math.hypot(f.x - x, (f.y - y) * 1.25))
      // Roomy enough is enough, or the sky would look like a grid.
      room = Math.min(room, level.size * (1.5 + rnd() * 0.7))
      if (room > best.room) best = { x, y, room }
    }
    const kind = i < birds ? 'bird' : others[(first + Math.floor((i - birds) / 2)) % 3]
    list.push({
      kind, x: best.x, y: best.y, size: level.size * (kind === 'bird' ? 1 : 0.85), side: rnd() < 0.5 ? 1 : -1,
      tint: level.colours ? (Math.floor(rnd() * 3) as 0 | 1 | 2) : 0, phase: rnd() * Math.PI * 2, roam: level.roam ?? 0,
    })
  }
  return list
}

/** Where it is now: everything breathes a little, some wander. */
export function place(f: Flyer, seconds: number): { x: number; y: number } {
  return {
    x: f.x + f.roam * Math.sin(seconds * 0.9 + f.phase),
    y: f.y + (0.05 + f.roam * 0.4) * Math.sin(seconds * 1.7 + f.phase * 2),
  }
}

export const countBirds = (list: readonly Flyer[]) => list.filter((f) => f.kind === 'bird').length

/** Birds from left to right, the order in which the TV counts them out loud. */
export const roll = (list: readonly Flyer[]) => list.filter((f) => f.kind === 'bird').sort((a, b) => a.x - b.x)

/** What somebody needs who counts honestly and not fast. */
export const countingMs = (birds: number) => 700 + birds * 450

/** Long enough to count twice. */
export const roundLimit = (birds: number) => 15000 + birds * 1200
