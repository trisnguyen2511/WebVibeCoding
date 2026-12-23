// Where the four stone tablets stand in the world (PlayCanvas renderer). Pure.
//
// The slabs are real objects on the ground in front of each fighter, carved
// face towards their owner. Your own set is placed once per screen size so
// that, at the resting camera, it fills the HUD's card strip (bottom of the
// view): the strip's lower edge is where the slabs meet the ground, its upper
// edge caps their height. Then they stay put in the world — your hand, held
// items and everything nearer simply draw in front of them.

export interface StripRect {
  x: number
  y: number
  w: number
  h: number
}

export interface TabletFit {
  /** Metres ahead of the eye (along the fighter's facing) where the slabs stand. */
  depth: number
  /** Slab height (m, above the ground). */
  height: number
  /** Lateral offsets (m, + = the owner's right) of the four slabs. */
  xs: [number, number, number, number]
}

/** Your slabs stay within this band of distances (m) whatever the screen. */
export const FIT_DEPTH: readonly [number, number] = [1.2, 3.4]
/** Height (m) of everyone else's slabs. */
export const OTHER_HEIGHT = 0.5
/** Metres in front of another fighter's body where their slabs stand. */
export const OTHER_DEPTH = 1.3

/**
 * Fit the four slabs into `rect` (CSS px on a `width`×`height` view) for an eye
 * `eyeY` metres above flat ground, pitched `pitch` rad (negative = down), with a
 * vertical FOV of `fovV` degrees. `aspect` = slab width / height. `labelPx` is
 * kept free at the bottom of the strip for the name labels.
 */
export function fitTablets(rect: StripRect, width: number, height: number, fovV: number, pitch: number, eyeY: number, aspect: number, labelPx = 0): TabletFit {
  const tanV = Math.tan((fovV * Math.PI) / 360)
  const ar = width / Math.max(1, height)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  // Camera-space ray through pixel row sy (x = 0): (0, ry, -1) → world (y', z').
  const ray = (sy: number) => {
    const ry = -((2 * sy) / Math.max(1, height) - 1) * tanV
    return { y: ry * cp + sp, z: ry * sp - cp }
  }
  const bottom = ray(rect.y + rect.h - labelPx)
  // Ground hit of the strip's lower edge (t: ray length per camera-z unit).
  let depth = bottom.y < -1e-4 ? (eyeY / -bottom.y) * -bottom.z : FIT_DEPTH[1]
  depth = Math.min(FIT_DEPTH[1], Math.max(FIT_DEPTH[0], depth))
  const t = depth / -bottom.z
  // Height cap: the strip's upper edge, met on the vertical plane at `depth`.
  const top = ray(rect.y + rect.h * 0.04)
  const capH = Math.max(0.12, eyeY + top.y * (depth / -top.z))
  const colPx = rect.w / 4
  const pxToM = (2 * tanV * ar * t) / Math.max(1, width)
  const fromWidth = (colPx * 0.86 * pxToM) / aspect
  const h = Math.max(0.12, Math.min(capH, fromWidth))
  const xs = [0, 1, 2, 3].map((i) => (rect.x + colPx * (i + 0.5) - width / 2) * pxToM) as [number, number, number, number]
  return { depth, height: h, xs }
}

/** Default fit when the HUD strip isn't measured yet: a row across the bottom of a portrait phone. */
export function fallbackFit(width: number, height: number, fovV: number, pitch: number, eyeY: number, aspect: number): TabletFit {
  const h = Math.min(170, height * 0.19)
  return fitTablets({ x: 8, y: height - h - 28, w: width - 16, h }, width, height, fovV, pitch, eyeY, aspect, 24)
}

/**
 * Who can see a slab's carved face: a viewer strictly on the face side of its
 * plane. `face` is the face normal (towards the owner, horizontal unit).
 */
export function seesFace(viewer: { x: number; z: number }, slab: { x: number; z: number }, face: { x: number; z: number }): boolean {
  return (viewer.x - slab.x) * face.x + (viewer.z - slab.z) * face.z > 0
}

/** Your set starts swinging round you only once you look more than this far away from it (rad). */
export const FOLLOW_DEAD = 0.2

export interface YawFollow {
  /** Yaw (rad) your slabs stand at. */
  yaw: number
  /** Gliding back in front of you (until centred again). */
  moving: boolean
}

/**
 * Your own slabs follow where you look: they hold still while your view stays
 * within `dead` of them (world-anchored, AR jitter ignored); once you turn
 * further they glide round you until they're centred in front of you again —
 * so turning to aim at a side seat in a party never leaves your hand of cards
 * behind. `k` ∈ [0, 1] is this frame's smoothing (1 = snap). Mutates `s`.
 */
export function followYaw(s: YawFollow, target: number, dead = FOLLOW_DEAD, k = 1): void {
  const d = wrapAngle(target - s.yaw)
  if (!s.moving && Math.abs(d) <= dead) return
  s.yaw = wrapAngle(s.yaw + d * Math.min(1, Math.max(0, k)))
  s.moving = Math.abs(wrapAngle(target - s.yaw)) > 0.01
}

export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

/** The horizontal yaw of a facing vector, in the camera model's convention (0 = looking down −z). */
export function yawOf(f: { x: number; z: number }): number {
  return Math.atan2(-f.x, -f.z)
}

/** Gap (CSS px) between a slab's foot and the top of its name label. */
export const LABEL_GAP = 2

export interface LabelBand {
  /** Highest a label's top may go (px from the top of the view). */
  top: number
  /** Lowest a label's bottom may go. */
  bottom: number
}

/**
 * Where the card name labels may sit: inside the HUD's card strip (`rowTop`,
 * `rowH`), so they never climb over your HP bar / prompts above it or run into
 * the hint line below it, and never into the upper half of the view (the
 * opponent) or off its bottom edge.
 */
export function labelBand(rowTop: number, rowH: number, viewH: number): LabelBand {
  return { top: Math.max(viewH * 0.55, rowTop), bottom: Math.min(viewH - 2, rowTop + rowH) }
}

/** Bottom (px) of a `labelH`-tall label that hangs just under a slab whose foot is at `footY`, kept in `band`. */
export function labelBottom(footY: number, labelH: number, band: LabelBand): number {
  const want = footY + LABEL_GAP + labelH
  return Math.max(Math.min(band.top + labelH, band.bottom), Math.min(band.bottom, want))
}

/** Centre x (px) for a `labelW`-wide label under a slab centred at `slabX`, kept `margin` px inside a `viewW`-wide view. */
export function labelCentreX(slabX: number, labelW: number, viewW: number, margin = 4): number {
  const half = labelW / 2 + margin
  if (viewW <= half * 2) return viewW / 2
  return Math.min(viewW - half, Math.max(half, slabX))
}
