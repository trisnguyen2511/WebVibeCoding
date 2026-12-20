// Cỡ bàn tay: how big the on-screen 3D glove is drawn. Pure helpers; the
// lobby saves the value, the ⏸ menu changes it live and the scene applies it
// by scaling the hand's joints (and the held weapon) around a fixed pivot.

import { Vec3 } from './vec'

/** Smallest / largest hand (1 = the hand as it used to be drawn). */
export const HAND_SCALE_MIN = 0.6
export const HAND_SCALE_MAX = 1.2
/** Slider step. */
export const HAND_SCALE_STEP = 0.05
/** Default: a lighter hand that leaves more of the arena open but keeps glyph / weapon readable. */
export const HAND_SCALE_DEFAULT = 0.8

/** Joints that make up the palm: wrist + the four finger knuckles (MediaPipe order). */
export const PALM_JOINTS = [0, 5, 9, 13, 17] as const
/** The drawing fingertip (index tip). */
export const DRAW_TIP = 8

/** Saved hand scale → a valid one (snapped to the slider step); anything missing or broken → default. */
export function parseHandScale(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return HAND_SCALE_DEFAULT
  const clamped = Math.max(HAND_SCALE_MIN, Math.min(HAND_SCALE_MAX, v))
  const snapped = Math.round(clamped / HAND_SCALE_STEP) * HAND_SCALE_STEP
  return Math.round(snapped * 100) / 100
}

/** 0.8 → "80%" for the slider label. */
export function handScaleLabel(v: unknown): string {
  return `${Math.round(parseHandScale(v) * 100)}%`
}

/** Mean of the wrist + knuckle joints, written into `out`. */
export function palmCentre(joints: readonly Vec3[], out: Vec3): Vec3 {
  let x = 0
  let y = 0
  let z = 0
  for (const i of PALM_JOINTS) {
    const j = joints[i]
    x += j.x
    y += j.y
    z += j.z
  }
  out.x = x / PALM_JOINTS.length
  out.y = y / PALM_JOINTS.length
  out.z = z / PALM_JOINTS.length
  return out
}

/**
 * Scale pivot: the palm centre while just holding / moving (so the weapon and
 * hand stay put), sliding to the index tip while drawing (so the fingertip
 * stays exactly on the stroke). `tipWeight` 0 = palm, 1 = fingertip.
 */
export function handScalePivot(joints: readonly Vec3[], tipWeight: number, out: Vec3): Vec3 {
  palmCentre(joints, out)
  const w = Math.max(0, Math.min(1, tipWeight))
  if (w > 0) {
    const tip = joints[DRAW_TIP]
    out.x += (tip.x - out.x) * w
    out.y += (tip.y - out.y) * w
    out.z += (tip.z - out.z) * w
  }
  return out
}

/**
 * Write `joints` scaled by `scale` about `pivot` into `out` (reused between
 * frames: it grows to the joint count once and its Vec3s are overwritten).
 */
export function scaleJointsAbout(joints: readonly Vec3[], pivot: Vec3, scale: number, out: Vec3[]): Vec3[] {
  const px = pivot.x
  const py = pivot.y
  const pz = pivot.z
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i]
    let o = out[i]
    if (!o) {
      o = { x: 0, y: 0, z: 0 }
      out[i] = o
    }
    o.x = px + (j.x - px) * scale
    o.y = py + (j.y - py) * scale
    o.z = pz + (j.z - pz) * scale
  }
  out.length = joints.length
  return out
}

const scratchPivot: Vec3 = { x: 0, y: 0, z: 0 }

/** Write `joints` scaled by `scale` about the palm centre into the reused `out` buffer. */
export function scaleJointsAround(joints: readonly Vec3[], scale: number, out: Vec3[]): Vec3[] {
  if (joints.length < 18) return scaleJointsAbout(joints, joints[0] ?? scratchPivot, scale, out)
  return scaleJointsAbout(joints, palmCentre(joints, scratchPivot), scale, out)
}

/** Ease the palm → fingertip pivot weight towards its target (half-life in ms), frame-rate independent. */
export function easePivotWeight(cur: number, drawing: boolean, dtMs: number, halfLifeMs = 35): number {
  const target = drawing ? 1 : 0
  if (halfLifeMs <= 0 || dtMs <= 0) return dtMs > 0 ? target : cur
  const k = 1 - Math.pow(0.5, dtMs / halfLifeMs)
  const next = cur + (target - cur) * k
  return Math.abs(next - target) < 1e-3 ? target : next
}

/**
 * Camera mode: the screen point the drawn hand is shrunk around — the palm centre normally,
 * the index tip while drawing (weight 1), so the drawn fingertip stays on the stroke.
 */
export function displayPivot(palm: { x: number; y: number }, tip: { x: number; y: number }, tipWeight: number): { x: number; y: number } {
  const w = Math.max(0, Math.min(1, tipWeight))
  return { x: palm.x + (tip.x - palm.x) * w, y: palm.y + (tip.y - palm.y) * w }
}
