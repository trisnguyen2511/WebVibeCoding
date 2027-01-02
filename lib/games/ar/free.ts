// Playing without the printed sheet: the player aims at the table and says "here".
//
// The engine sees little spots on whatever the camera looks at, and knows where they are in its own world. The table is as
// high as most of those around the crosshair. What it cannot know is how big that world is, so that is taken from how far
// people usually hold their phone; the player makes the board bigger or smaller if it came out wrong. Friends in the same
// room still need the sheet: nothing else tells two phones that they look at the same spot.
import { level, type Anchor, type Eye, type Vec3 } from './anchor'

/** Metres: how far the phone is from the spot on the table it looks at; how high it is held over the floor. */
const USUAL = { table: 0.65, floor: 1.3 }
/** Fewer spots than this and it is a guess. */
export const SPOTS = 6
/** Spots this much higher or lower than most, as a share of the distance, are on something else. */
const SAME = 0.06
/** The phone has to look down at least this much: about 15 degrees. */
const DOWN = 0.26

/** Where to ask for spots, as shares of the screen. */
export const PROBES: readonly (readonly [number, number])[] = [-2, -1, 0, 1, 2].flatMap((y) => [-2, -1, 0, 1, 2].map((x) => [0.5 + x * 0.13, 0.5 + y * 0.08] as const))

/** `way`: where the crosshair points, in the engine's world. Null while there is nothing to stand on. */
export function placeAt({ p, R }: Eye, way: Vec3, spots: readonly Vec3[], where: 'sàn' | 'bàn'): Anchor | null {
  if (way[1] > -DOWN) return null
  const below = spots.filter((s) => s[1] < p[1]).sort((a, b) => a[1] - b[1])
  if (below.length < SPOTS) return null
  const middle = below[Math.floor(below.length / 2)][1]
  const far = (p[1] - middle) / -way[1]
  const on = below.filter((s) => Math.abs(s[1] - middle) < SAME * far)
  if (on.length < SPOTS) return null
  const high = on.reduce((n, s) => n + s[1], 0) / on.length
  const reach = (high - p[1]) / way[1]
  if (!(reach > 0)) return null
  // The sheet's lower edge faces the player, also for a phone that looks straight down.
  const [ux, uz] = [R[2] - R[1], R[8] - R[7]]
  return {
    R: level(Math.atan2(ux, uz)),
    scale: where === 'bàn' ? reach / USUAL.table : (p[1] - high) / USUAL.floor,
    t: [p[0] + way[0] * reach, high, p[2] + way[2] * reach],
  }
}

export interface Tweak { /** Times as big. */ size?: number; /** Metres up. */ up?: number; /** Radians, to the left. */ turn?: number }
export function tweak(a: Anchor, { size = 1, up = 0, turn = 0 }: Tweak): Anchor {
  const scale = a.scale * size
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const { R } = a
  return {
    R: [0, 1, 2].flatMap((r) => [R[r * 3] * c - R[r * 3 + 2] * s, R[r * 3 + 1], R[r * 3] * s + R[r * 3 + 2] * c]),
    scale,
    t: [a.t[0], a.t[1] + up * scale, a.t[2]],
  }
}
