// Tơ Nhện Bắn Tay — presentation helpers (pure, no three.js): the little kick of the
// hand when it fires, and the strand of web from the wrist to the flying blob.

import { Vec3 } from './vec'

/** The hand's kick when it fires (palm lengths / radians; times in ms). */
export const RECOIL = {
  /** Time to the top of the kick, then the spring back. */
  attackMs: 35,
  totalMs: 200,
  /** Fingers flick up (rotation about the camera's right axis, at the wrist). */
  pitch: 0.3,
  /** The hand jumps back towards you and up a little. */
  back: 0.32,
  lift: 0.12,
  /** prefers-reduced-motion: the same kick, smaller. */
  reducedScale: 0.4,
} as const

export interface Kick {
  pitch: number
  back: number
  lift: number
}

/** Kick size 0…1 at `ms` after the shot: a fast rise, then a damped return with a tiny overshoot. */
export function recoilAmount(ms: number): number {
  if (!(ms >= 0) || ms >= RECOIL.totalMs) return 0
  if (ms < RECOIL.attackMs) {
    const t = ms / RECOIL.attackMs
    return t * (2 - t)
  }
  const t = (ms - RECOIL.attackMs) / (RECOIL.totalMs - RECOIL.attackMs)
  // Settle: cosine back to zero with a small dip below it (the hand overshoots, then rests).
  return Math.cos(t * Math.PI * 1.15) * (1 - t) * (1 - t)
}

/** The kick at `ms` after the shot (all zero when none is running), into out. */
export function recoilKick(ms: number, reduced: boolean, out: Kick): Kick {
  const a = recoilAmount(ms) * (reduced ? RECOIL.reducedScale : 1)
  out.pitch = RECOIL.pitch * a
  out.back = RECOIL.back * a
  out.lift = RECOIL.lift * a
  return out
}

/** The strand of web from the shooter's wrist to the blob in flight. */
export const WEB_STRAND = {
  /** Points along the strand (segments = points − 1). */
  points: 12,
  /** Fully visible for this long after the shot, then fades out. */
  holdMs: 140,
  fadeMs: 260,
  /** Sag at the middle (share of its length) — it droops a little as it pays out. */
  sag: 0.05,
  /** Ripple across the strand (m) right after the shot, dying away. */
  wobble: 0.018,
  wobbleHz: 9,
  /** Thickness (m) at the wrist and at the blob. */
  radiusNear: 0.0045,
  radiusFar: 0.0022,
} as const

/** 0…1 opacity of a strand `ms` after its shot. */
export function strandOpacity(ms: number): number {
  if (!(ms >= 0)) return 0
  if (ms <= WEB_STRAND.holdMs) return 1
  const t = (ms - WEB_STRAND.holdMs) / WEB_STRAND.fadeMs
  return t >= 1 ? 0 : 1 - t * t
}

/**
 * Points of the strand from `from` (the wrist) to `to` (the blob), `ms` after the shot: a gentle
 * downward sag plus a sideways ripple that dies away. Writes WEB_STRAND.points points into out.
 */
export function strandPoints(from: Vec3, to: Vec3, ms: number, out: Vec3[]): Vec3[] {
  const n = WEB_STRAND.points
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dz = to.z - from.z
  const len = Math.hypot(dx, dy, dz)
  // A sideways direction across the strand (horizontal, perpendicular to it).
  let sx = -dz
  let sz = dx
  const sl = Math.hypot(sx, sz)
  if (sl > 1e-9) {
    sx /= sl
    sz /= sl
  } else {
    sx = 1
    sz = 0
  }
  const age = Math.max(0, ms) / 1000
  const ripple = WEB_STRAND.wobble * Math.exp(-age * 7)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const o = out[i] ?? (out[i] = { x: 0, y: 0, z: 0 })
    const bell = Math.sin(Math.PI * t)
    const sag = WEB_STRAND.sag * len * bell
    const w = ripple * bell * Math.sin(t * Math.PI * 3 - age * Math.PI * 2 * WEB_STRAND.wobbleHz)
    o.x = from.x + dx * t + sx * w
    o.y = from.y + dy * t - sag
    o.z = from.z + dz * t + sz * w
  }
  out.length = n
  return out
}
