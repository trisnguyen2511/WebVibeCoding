// The rune mat under each fighter (PlayCanvas renderer). Pure numbers.
//
// A woven mat lies on the ground under every fighter who has stone tablets.
// It is that fighter's side-step zone: as wide as the farthest they can step
// left or right (engine dodgeBound) plus their tablet row, so wherever they
// stand their four stones stay on it; from a little behind them to just past
// their stones in front. The mat is centred on the line they step along (the
// duel's centre line / their party seat), not on where they stand right now.

/** Room (m) left between the outermost stone at full step and the mat's edge. */
export const MAT_MARGIN = 0.25
/** How far (m) the mat reaches behind the fighter. */
export const MAT_BEHIND = 0.8
/** How far (m) past the stones the mat reaches in front. */
export const MAT_FRONT_PAD = 0.45
/** Width (m) of the woven border (constant whatever the mat's size). */
export const MAT_BORDER = 0.3

export interface MatSize {
  /** Half the width across the side-step axis (m). */
  halfW: number
  /** Reach in front of the step line (m). */
  front: number
  /** Reach behind it (m). */
  back: number
}

/**
 * The mat for a fighter who can step ±`bound` m, whose stones stand `depth` m in
 * front with their outer edges `setHalf` m either side of the body.
 */
export function matSize(bound: number, setHalf: number, depth: number): MatSize {
  return {
    halfW: Math.max(0, bound) + Math.max(0, setHalf) + MAT_MARGIN,
    front: Math.max(0, depth) + MAT_FRONT_PAD,
    back: MAT_BEHIND,
  }
}

/** Half-width (m) of a stone row: outermost slab centre + half a slab. */
export function setHalfWidth(xs: readonly number[], slabWidth: number): number {
  let m = 0
  for (const x of xs) m = Math.max(m, Math.abs(x))
  return m + slabWidth / 2
}

/**
 * The 9-slice texture coordinate along one side of the mat: `at` metres from
 * one edge of a `len` m side with a `border` m border → 0..1, the border taking
 * the outer `edge` share of the texture at each end.
 */
export function matSlice(at: number, len: number, border = MAT_BORDER, edge = 0.125): number {
  const b = Math.min(border, len / 2)
  if (at <= b) return (at / Math.max(1e-6, b)) * edge
  if (at >= len - b) return 1 - ((len - at) / Math.max(1e-6, b)) * edge
  return edge + ((at - b) / Math.max(1e-6, len - 2 * b)) * (1 - 2 * edge)
}
