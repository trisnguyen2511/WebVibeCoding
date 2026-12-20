// First-person "viewmodel" for the held item (presentation only — the engine's
// hand point, gesture detection and swing speed never read any of this).
//
// What FPS games do with a weapon, mapped onto a tracked hand:
//  • The glove + item have ONE authored rest pose per grip, fixed relative to
//    the CAMERA (restPose: the template hand turned by the hold's `present`,
//    fingers closed round the item). The world never rolls it.
//  • The tracked wrist only NUDGES that pose: the change since the grip
//    started (neutral, slowly re-centred), measured robustly (a 9-joint rigid
//    fit for roll, a perspective-free hand for pitch/yaw), then per axis
//    gain → soft limit → dead band → adaptive critically-damped spring.
//  • Small lagging sway from hand speed, breathing only while still, a short
//    equip raise. Reduced motion: no sway / breathing / raise (filtering stays).
//  • Glove and item share the same rotation (rigid — the item never slips in
//    the fist); the position is always the tracked palm centre.
//
// Pure maths, no three.js, plain-data state, no allocation per frame.

import { GRIP_CURL, HoldSpec, TRIGGER_PULL, anchorPoint, createBasis, createHandFrame, curlJoints, handFrame, itemBasis, presentJoints } from './grip'
import { templateHand } from './hand-model'
import type { Vec3 } from './vec'

const DEG = Math.PI / 180

// ── tuning ───────────────────────────────────────────────────

export interface AxisTuning {
  /** Fraction of the real wrist turn the item shows. */
  gain: number
  /** Dead band (rad) on the CHANGE of the shaped input: smaller wobbles never move the item. */
  deadband: number
  /** Soft limit (rad, tanh) of the turn away from the rest pose. */
  limit: number
  /** Spring half-life (ms) while the hand is still… */
  slowHalfLifeMs: number
  /** …and during a deliberate turn at `fastSpeed` or more. */
  fastHalfLifeMs: number
  /** Real wrist speed (rad/s) at which the spring is fully fast. */
  fastSpeed: number
}

export interface AxesTuning {
  roll: AxisTuning
  pitch: AxisTuning
  yaw: AxisTuning
}

/** default = most items; upright = would spill (cups, bowls, food, envelope); shield = face must stay square. */
export type ViewmodelClass = 'default' | 'upright' | 'shield'

const axis = (gain: number, deadbandDeg: number, limitDeg: number, slow: number, fast: number): AxisTuning => ({
  gain,
  deadband: deadbandDeg * DEG,
  limit: limitDeg * DEG,
  slowHalfLifeMs: slow,
  fastHalfLifeMs: fast,
  fastSpeed: 90 * DEG,
})

export const VIEWMODEL = {
  axes: {
    // The tracked wrist only nudges the item: 40 % of a roll, 35 % of pitch / yaw, softly capped.
    default: { roll: axis(0.4, 3, 12, 180, 25), pitch: axis(0.35, 4, 15, 200, 60), yaw: axis(0.35, 4, 15, 200, 60) },
    // Anything that would spill never rolls or pitches with the wrist.
    upright: { roll: axis(0, 3, 12, 180, 25), pitch: axis(0, 4, 15, 200, 60), yaw: axis(0.3, 4, 15, 200, 60) },
    // Shields: a little roll (face and grip bar together), nothing else.
    shield: { roll: axis(0.2, 3, 6, 180, 25), pitch: axis(0, 4, 15, 200, 60), yaw: axis(0, 4, 15, 200, 60) },
  } satisfies Record<ViewmodelClass, AxesTuning>,
  /** The neutral wrist pose drifts towards the current one with this half-life (ms). */
  recenterHalfLifeMs: 6000,
  /** Drawn palm length follows the tracked one with this half-life (ms). */
  lengthHalfLifeMs: 150,
  sway: {
    /** Roll / pitch / yaw (rad) per m/s of hand speed (lags and tilts into a move). */
    rollPerMps: 3 * DEG,
    pitchPerMps: 2.5 * DEG,
    yawPerMps: 3 * DEG,
    /** Soft limit (rad) of the pitch / yaw sway, and of the roll sway (the user hates tilt). */
    limit: 5 * DEG,
    rollLimit: 3 * DEG,
    /** Upright items: no roll sway, pitch sway at most this. */
    uprightPitchLimit: 2 * DEG,
    /** Half-life (ms) of the sway spring and of the hand speed estimate. */
    halfLifeMs: 70,
  },
  breath: {
    /** Pitch (rad) and lift (palm lengths) amplitude, period (ms). */
    pitch: 0.8 * DEG,
    lift: 0.02,
    periodMs: 3400,
    /** Only while the hand is slower than this (m/s); fades in / out over fadeMs. */
    stillSpeed: 0.2,
    fadeMs: 300,
  },
  equip: {
    /** A new item rises into the fist over this long (ms), from this scale, from this far below (palm lengths). */
    ms: 180,
    scaleFrom: 0.7,
    drop: 0.3,
  },
  aim: {
    /** Guns / darts turn (glove and item together) towards the target by this fraction of the error, clamped. */
    weight: 0.5,
    limit: 25 * DEG,
    halfLifeMs: 90,
  },
  /** Hard cap (rad) on the total roll of the viewmodel (tracked delta + sway). */
  maxRoll: 12 * DEG,
  /** Item blends between the hand and its floating fallback over this long when tracking is lost / found (ms). */
  lostBlendMs: 150,
  /**
   * Camera hand: which hand it is (left / right) is decided when the grip starts and kept for the
   * whole hold. During the first `latchMs` a different reading that lasts `switchMs` still wins
   * (the fist was still forming); after that it is locked.
   */
  side: { latchMs: 350, switchMs: 120 },
  /**
   * Bow / slingshot while pulling: drawn at a fixed spot on the screen (x, y as fractions of the
   * width / height; x mirrored for a left hand) instead of where the press landed, so it never
   * hides behind the panels. Glides there (and back) over `blendMs`; drawn at `scale` (the same size
   * as in the fist) so both limb tips stay on screen.
   */
  bowSlot: { x: 0.6, y: 0.54, blendMs: 150, scale: 0.5 },
} as const

// ── quaternions ──────────────────────────────────────────────

export interface Quat {
  x: number
  y: number
  z: number
  w: number
}

export const quat = (x = 0, y = 0, z = 0, w = 1): Quat => ({ x, y, z, w })

export function quatCopy(a: Quat, o: Quat): Quat {
  o.x = a.x
  o.y = a.y
  o.z = a.z
  o.w = a.w
  return o
}

export function quatMul(a: Quat, b: Quat, o: Quat): Quat {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z
  o.x = x
  o.y = y
  o.z = z
  o.w = w
  return o
}

export function quatConj(a: Quat, o: Quat): Quat {
  o.x = -a.x
  o.y = -a.y
  o.z = -a.z
  o.w = a.w
  return o
}

function quatNormalize(o: Quat): Quat {
  const l = Math.hypot(o.x, o.y, o.z, o.w) || 1
  o.x /= l
  o.y /= l
  o.z /= l
  o.w /= l
  return o
}

/** Angle (rad) between two unit quaternions. */
export function quatAngle(a: Quat, b: Quat): number {
  const d = Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)
  return 2 * Math.acos(Math.min(1, d))
}

/** Rotation whose matrix has these columns (orthonormal, right-handed). */
export function quatFromBasis(X: Vec3, Y: Vec3, Z: Vec3, o: Quat): Quat {
  const m00 = X.x
  const m01 = Y.x
  const m02 = Z.x
  const m10 = X.y
  const m11 = Y.y
  const m12 = Z.y
  const m20 = X.z
  const m21 = Y.z
  const m22 = Z.z
  const tr = m00 + m11 + m22
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1)
    o.w = 0.25 / s
    o.x = (m21 - m12) * s
    o.y = (m02 - m20) * s
    o.z = (m10 - m01) * s
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    o.w = (m21 - m12) / s
    o.x = 0.25 * s
    o.y = (m01 + m10) / s
    o.z = (m02 + m20) / s
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    o.w = (m02 - m20) / s
    o.x = (m01 + m10) / s
    o.y = 0.25 * s
    o.z = (m12 + m21) / s
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
    o.w = (m10 - m01) / s
    o.x = (m02 + m20) / s
    o.y = (m12 + m21) / s
    o.z = 0.25 * s
  }
  return quatNormalize(o)
}

/** Rotation from a rotation vector (axis × angle). */
export function quatFromRotVec(x: number, y: number, z: number, o: Quat): Quat {
  const a = Math.hypot(x, y, z)
  if (a < 1e-12) {
    o.x = x / 2
    o.y = y / 2
    o.z = z / 2
    o.w = 1
    return quatNormalize(o)
  }
  const s = Math.sin(a / 2) / a
  o.x = x * s
  o.y = y * s
  o.z = z * s
  o.w = Math.cos(a / 2)
  return o
}

/** Rotation vector (shortest arc) of a unit quaternion. */
export function rotVecOf(q: Quat, o: Vec3): Vec3 {
  const sgn = q.w < 0 ? -1 : 1
  const w = Math.min(1, q.w * sgn)
  const s = Math.sqrt(Math.max(0, 1 - w * w))
  const a = 2 * Math.atan2(s, w)
  const k = s < 1e-9 ? 2 * sgn : (a / s) * sgn
  o.x = q.x * k
  o.y = q.y * k
  o.z = q.z * k
  return o
}

/** Shortest-arc slerp from a towards b by t (o may be a). */
export function quatSlerp(a: Quat, b: Quat, t: number, o: Quat): Quat {
  let bx = b.x
  let by = b.y
  let bz = b.z
  let bw = b.w
  let c = a.x * bx + a.y * by + a.z * bz + a.w * bw
  if (c < 0) {
    c = -c
    bx = -bx
    by = -by
    bz = -bz
    bw = -bw
  }
  let k0 = 1 - t
  let k1 = t
  if (c < 0.9995) {
    const th = Math.acos(c)
    const s = Math.sin(th)
    k0 = Math.sin((1 - t) * th) / s
    k1 = Math.sin(t * th) / s
  }
  o.x = a.x * k0 + bx * k1
  o.y = a.y * k0 + by * k1
  o.z = a.z * k0 + bz * k1
  o.w = a.w * k0 + bw * k1
  return quatNormalize(o)
}

/** Rotate v by q, into o (o may be v). */
export function rotateVec(q: Quat, v: Vec3, o: Vec3): Vec3 {
  // t = 2 q.xyz × v ; v' = v + w t + q.xyz × t
  const tx = 2 * (q.y * v.z - q.z * v.y)
  const ty = 2 * (q.z * v.x - q.x * v.z)
  const tz = 2 * (q.x * v.y - q.y * v.x)
  const x = v.x + q.w * tx + (q.y * tz - q.z * ty)
  const y = v.y + q.w * ty + (q.z * tx - q.x * tz)
  const z = v.z + q.w * tz + (q.x * ty - q.y * tx)
  o.x = x
  o.y = y
  o.z = z
  return o
}

/** A right-hand rotation mirrored left ↔ right (across the camera's YZ plane). */
export function mirrorQuat(a: Quat, o: Quat): Quat {
  o.x = a.x
  o.y = -a.y
  o.z = -a.z
  o.w = a.w
  return o
}

// ── springs and the per-axis filter ──────────────────────────

export interface Spring {
  x: number
  v: number
}

const LN2 = Math.LN2
const ease = (dtMs: number, hl: number) => (hl <= 0 ? 1 : 1 - Math.pow(0.5, Math.max(0, dtMs) / hl))
const wrapPi = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const softLimit = (v: number, limit: number) => (limit <= 0 ? 0 : limit * Math.tanh(v / limit))

/** Critically damped spring, exact step (frame-rate independent, never overshoots a step). */
export function springStep(s: Spring, target: number, halfLifeMs: number, dtMs: number): number {
  if (halfLifeMs <= 0) {
    s.x = target
    s.v = 0
    return s.x
  }
  const dt = dtMs / 1000
  if (dt <= 0) return s.x
  const w = (2 * LN2) / (halfLifeMs / 1000)
  const j0 = s.x - target
  const j1 = s.v + j0 * w
  const e = Math.exp(-w * dt)
  s.x = e * (j0 + j1 * dt) + target
  s.v = e * (s.v - j1 * w * dt)
  return s.x
}

export interface AxisState {
  /** Dead-banded target and the spring that follows it. */
  target: number
  spring: Spring
  /** Last raw input (rad), its smoothed speed (rad/s), and ms since the input last changed. */
  lastIn: number
  speed: number
  sinceMs: number
}

export const createAxisState = (): AxisState => ({ target: 0, spring: { x: 0, v: 0 }, lastIn: 0, speed: 0, sinceMs: 0 })

export function resetAxis(s: AxisState): void {
  s.target = 0
  s.spring.x = 0
  s.spring.v = 0
  s.lastIn = 0
  s.speed = 0
  s.sinceMs = 0
}

/** Input angle (rad, relative to neutral) → gain → soft limit. */
export function shapeAxis(t: AxisTuning, angle: number): number {
  return softLimit(t.gain * angle, t.limit)
}

/** Half-life (ms) of the wrist-speed estimate that picks the spring's speed. */
const SPEED_HALF_LIFE_MS = 80
/** No input change for this long (ms) counts as a still wrist. */
const STILL_AFTER_MS = 70

/** One step of an axis: shape → dead band on the change → adaptive spring. Returns the filtered angle. */
export function stepAxis(s: AxisState, t: AxisTuning, angle: number, dtMs: number): number {
  const x = shapeAxis(t, angle)
  // Speed per input change (the tracker updates at its own rate, the display at another), so the
  // estimate — and with it the spring — doesn't depend on the frame rate.
  s.sinceMs += Math.max(0, dtMs)
  if (angle !== s.lastIn && s.sinceMs > 0) {
    const raw = Math.abs(angle - s.lastIn) / (s.sinceMs / 1000)
    s.speed += (raw - s.speed) * ease(s.sinceMs, SPEED_HALF_LIFE_MS)
    s.sinceMs = 0
  } else if (s.sinceMs > STILL_AFTER_MS) s.speed *= Math.pow(0.5, Math.max(0, dtMs) / SPEED_HALF_LIFE_MS)
  s.lastIn = angle
  const e = x - s.target
  const d = t.deadband
  if (e > d) s.target = x - d
  else if (e < -d) s.target = x + d
  // A zero-gain axis has nothing to follow but must still settle back to 0.
  const k = Math.min(1, s.speed / Math.max(1e-6, t.fastSpeed))
  const hl = t.slowHalfLifeMs + (t.fastHalfLifeMs - t.slowHalfLifeMs) * k
  return springStep(s.spring, s.target, hl, dtMs)
}

// ── robust measurements of the tracked hand ──────────────────

/** Camera axes in world space, and the eye. */
export interface ViewAxes {
  right: Vec3
  up: Vec3
  back: Vec3
  eye: Vec3
}

export const createViewAxes = (): ViewAxes => ({ right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, back: { x: 0, y: 0, z: 1 }, eye: { x: 0, y: 0, z: 0 } })

/** Camera axes from the camera's orientation quaternion and position. */
export function viewAxesFrom(q: Quat, eye: Vec3, out: ViewAxes): ViewAxes {
  out.right.x = 1
  out.right.y = 0
  out.right.z = 0
  rotateVec(q, out.right, out.right)
  out.up.x = 0
  out.up.y = 1
  out.up.z = 0
  rotateVec(q, out.up, out.up)
  out.back.x = 0
  out.back.y = 0
  out.back.z = 1
  rotateVec(q, out.back, out.back)
  out.eye.x = eye.x
  out.eye.y = eye.y
  out.eye.z = eye.z
  return out
}

/** Joints that stay rigid with the back of the hand while gripping (wrist, knuckles, middle finger joints). */
export const RIGID_JOINTS: readonly number[] = [0, 5, 9, 13, 17, 6, 10, 14, 18]

export interface RollRef {
  x: number[]
  y: number[]
  ok: boolean
}

export const createRollRef = (): RollRef => ({ x: [], y: [], ok: false })

const curX: number[] = []
const curY: number[] = []

function projectRigid(joints: readonly Vec3[], cam: ViewAxes, xs: number[], ys: number[]): void {
  const n = RIGID_JOINTS.length
  let cx = 0
  let cy = 0
  for (let i = 0; i < n; i++) {
    const p = joints[RIGID_JOINTS[i]]
    xs[i] = p.x * cam.right.x + p.y * cam.right.y + p.z * cam.right.z
    ys[i] = p.x * cam.up.x + p.y * cam.up.y + p.z * cam.up.z
    cx += xs[i] / n
    cy += ys[i] / n
  }
  for (let i = 0; i < n; i++) {
    xs[i] -= cx
    ys[i] -= cy
  }
}

/** Remember the current hand as zero roll (the snapshot for the rigid fit). */
export function captureRoll(ref: RollRef, joints: readonly Vec3[], cam: ViewAxes): boolean {
  if (joints.length < 21) return false
  projectRigid(joints, cam, ref.x, ref.y)
  ref.ok = true
  return true
}

/**
 * On-screen roll (rad, counter-clockwise as seen) since the snapshot, from a 2-D
 * least-squares rigid fit of the 9 rigid joints — about half the noise of the
 * wrist → middle-knuckle line, and it never re-decides the hand's side.
 */
export function measureRoll(ref: RollRef, joints: readonly Vec3[], cam: ViewAxes): number {
  if (!ref.ok || joints.length < 21) return 0
  projectRigid(joints, cam, curX, curY)
  let sxx = 0
  let sxy = 0
  for (let i = 0; i < RIGID_JOINTS.length; i++) {
    sxx += ref.x[i] * curX[i] + ref.y[i] * curY[i]
    sxy += ref.x[i] * curY[i] - ref.y[i] * curX[i]
  }
  return Math.atan2(sxy, sxx)
}

/**
 * Tracked joints sit on their own camera rays, so a hand near the screen edge
 * comes out turned towards the eye. This rebuilds it "orthographically" around
 * its palm (in-plane offsets at the palm's distance, depth from each joint's
 * own distance) — for measuring orientation only.
 */
export function orthoJoints(joints: readonly Vec3[], cam: ViewAxes, out: Vec3[]): Vec3[] {
  const n = joints.length
  if (n < 21) return out
  const eye = cam.eye
  let px = 0
  let py = 0
  let pz = 0
  for (const j of PALM) {
    px += joints[j].x / 5
    py += joints[j].y / 5
    pz += joints[j].z / 5
  }
  const D = Math.hypot(px - eye.x, py - eye.y, pz - eye.z)
  for (let i = 0; i < n; i++) {
    const p = joints[i]
    const rx = p.x - eye.x
    const ry = p.y - eye.y
    const rz = p.z - eye.z
    const dist = Math.hypot(rx, ry, rz)
    const fwd = -(rx * cam.back.x + ry * cam.back.y + rz * cam.back.z)
    const k = D / Math.max(1e-6, fwd)
    const x = (rx * cam.right.x + ry * cam.right.y + rz * cam.right.z) * k
    const y = (rx * cam.up.x + ry * cam.up.y + rz * cam.up.z) * k
    const z = -(dist - D) - D
    const o = out[i] ?? (out[i] = { x: 0, y: 0, z: 0 })
    o.x = eye.x + cam.right.x * x + cam.up.x * y + cam.back.x * z
    o.y = eye.y + cam.right.y * x + cam.up.y * y + cam.back.y * z
    o.z = eye.z + cam.right.z * x + cam.up.z * y + cam.back.z * z
  }
  out.length = n
  return out
}

const PALM = [0, 5, 9, 13, 17] as const
const hX: Vec3 = { x: 0, y: 0, z: 0 }
const hY: Vec3 = { x: 0, y: 0, z: 0 }
const hZ: Vec3 = { x: 0, y: 0, z: 0 }

/**
 * Hand orientation from its joints with a FIXED side (the player's handedness
 * setting, never re-decided per frame): columns X = index→pinky × side,
 * Y = wrist→middle knuckle, Z = X × Y (out of the back of the hand for the
 * right side). Same convention as the template hand's local frame. False if degenerate.
 */
export function handQuat(joints: readonly Vec3[], side: 1 | -1, out: Quat): boolean {
  if (joints.length < 21) return false
  const w = joints[0]
  const m = joints[9]
  hY.x = m.x - w.x
  hY.y = m.y - w.y
  hY.z = m.z - w.z
  const ly = Math.hypot(hY.x, hY.y, hY.z)
  if (ly < 1e-9) return false
  hY.x /= ly
  hY.y /= ly
  hY.z /= ly
  const i = joints[5]
  const p = joints[17]
  hX.x = (p.x - i.x) * side
  hX.y = (p.y - i.y) * side
  hX.z = (p.z - i.z) * side
  const k = hX.x * hY.x + hX.y * hY.y + hX.z * hY.z
  hX.x -= hY.x * k
  hX.y -= hY.y * k
  hX.z -= hY.z * k
  const lx = Math.hypot(hX.x, hX.y, hX.z)
  if (lx < 1e-9) return false
  hX.x /= lx
  hX.y /= lx
  hX.z /= lx
  hZ.x = hX.y * hY.z - hX.z * hY.y
  hZ.y = hX.z * hY.x - hX.x * hY.z
  hZ.z = hX.x * hY.y - hX.y * hY.x
  quatFromBasis(hX, hY, hZ, out)
  return true
}

/** Palm centre (mean of the wrist and the four knuckles) and wrist → middle-knuckle length. */
export function palmOf(joints: readonly Vec3[], out: Vec3): number {
  let x = 0
  let y = 0
  let z = 0
  for (const j of PALM) {
    x += joints[j].x / 5
    y += joints[j].y / 5
    z += joints[j].z / 5
  }
  out.x = x
  out.y = y
  out.z = z
  const w = joints[0]
  const m = joints[9]
  return Math.hypot(m.x - w.x, m.y - w.y, m.z - w.z)
}

// ── rest pose per hold (authored, camera space) ──────────────

export interface RestPose {
  /** Glove joints in camera-local axes, palm lengths, palm centre at the origin. */
  joints: Vec3[]
  /** The same joints in the authored hand's own frame, and that frame's rotation (camera-local). */
  frameLocal: Vec3[]
  frame: Quat
  /** Item frame (handle / fingers axis, before the hold's own rotation) and the full model rotation, camera-local. */
  basis: Quat
  item: Quat
  /** Where the item's pivot sits (camera-local, palm lengths from the palm centre). */
  anchor: Vec3
  /** Model pivot for this hand (mirrored for a left hand). */
  pivot: Vec3
  /** The item's forward (model −z) at rest, camera-local. */
  forward: Vec3
}

/** Viewer for building the rest hand in camera-local space (far along +z). */
const LOCAL_VIEWER: Vec3 = { x: 0, y: 0, z: 100 }

function eulerXYZ(x: number, y: number, z: number, o: Quat): Quat {
  // three.js Euler order 'XYZ': q = qx · qy · qz
  const cx = Math.cos(x / 2)
  const sx = Math.sin(x / 2)
  const cy = Math.cos(y / 2)
  const sy = Math.sin(y / 2)
  const cz = Math.cos(z / 2)
  const sz = Math.sin(z / 2)
  o.x = sx * cy * cz + cx * sy * sz
  o.y = cx * sy * cz - sx * cy * sz
  o.z = cx * cy * sz + sx * sy * cz
  o.w = cx * cy * cz - sx * sy * sz
  return o
}

/** Camera-local orientation from [yaw (about up), pitch (about right, top towards you), roll (about the view axis)]. */
export function faceQuat(face: readonly [number, number, number], o: Quat): Quat {
  const [yaw, pitch, roll] = face
  const qy = quatFromRotVec(0, yaw, 0, quat())
  const qx = quatFromRotVec(pitch, 0, 0, quat())
  const qz = quatFromRotVec(0, 0, roll, quat())
  return quatMul(quatMul(qy, qx, o), qz, o)
}

function buildRest(hold: HoldSpec, trigger: boolean): RestPose {
  // Right hand: the template, turned by the hold's presentation, fingers closed round the item.
  const open = templateHand('open')
  const f = createHandFrame()
  handFrame(open, LOCAL_VIEWER, f)
  const turned = presentJoints(open, f, LOCAL_VIEWER, hold.present, 1, [])
  const f1 = createHandFrame()
  handFrame(turned, LOCAL_VIEWER, f1)
  if (f1.side !== 1) {
    // It is a right hand whichever way it faces: a palm turned up / to you must not read as a left
    // hand seen from the back (that would curl the fingers and put the item on the wrong side).
    f1.normal.x = -f1.normal.x
    f1.normal.y = -f1.normal.y
    f1.normal.z = -f1.normal.z
    f1.side = 1
  }
  const curled = curlJoints(turned, f1, GRIP_CURL[hold.grip], 1, [], hold.grip === 'gun' && trigger ? TRIGGER_PULL : undefined)
  const L = f1.length
  const o = f1.origin
  const joints = curled.map((j) => ({ x: (j.x - o.x) / L, y: (j.y - o.y) / L, z: (j.z - o.z) / L }))
  const frame = quat()
  handQuat(curled, 1, frame)
  const inv = quatConj(frame, quat())
  const frameLocal = joints.map((j) => rotateVec(inv, j, { x: 0, y: 0, z: 0 }))
  const b = itemBasis(f1, hold.axis, createBasis())
  const basis = quatFromBasis(b.x, b.y, b.z, quat())
  if (hold.axis === 'thumb') {
    // Turn the item about its handle so its front (+z) faces the viewer, whatever way the fist
    // is turned: models are authored front-to-camera, the hand pose only decides the handle line.
    const turn = Math.atan2(b.x.z, b.z.z)
    quatMul(basis, quatFromRotVec(0, turn, 0, quat()), basis)
  }
  const item = hold.face ? faceQuat(hold.face, quat()) : quatMul(basis, eulerXYZ(hold.rot[0], hold.rot[1], hold.rot[2], quat()), quat())
  const a = anchorPoint(f1, hold.anchor, { x: 0, y: 0, z: 0 })
  const anchor = { x: (a.x - o.x) / L, y: (a.y - o.y) / L, z: (a.z - o.z) / L }
  const forward = rotateVec(item, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 })
  return { joints, frameLocal, frame, basis, item, anchor, pivot: { x: hold.pivot[0], y: hold.pivot[1], z: hold.pivot[2] }, forward }
}

function mirrorRest(r: RestPose): RestPose {
  const m = (v: Vec3) => ({ x: -v.x, y: v.y, z: v.z })
  const frame = mirrorQuat(r.frame, quat())
  // In its own (mirrored) frame a left hand's joints are the right hand's, mirrored.
  return {
    joints: r.joints.map(m),
    frameLocal: r.frameLocal.map(m),
    frame,
    basis: mirrorQuat(r.basis, quat()),
    item: mirrorQuat(r.item, quat()),
    anchor: m(r.anchor),
    pivot: m(r.pivot),
    forward: m(r.forward),
  }
}

const restCache = new WeakMap<HoldSpec, RestPose[]>()

/** The authored rest pose of a hold for this hand (cached — safe per frame). */
export function restPose(hold: HoldSpec, side: 1 | -1, trigger = false): RestPose {
  let list = restCache.get(hold)
  if (!list) {
    list = []
    restCache.set(hold, list)
  }
  const key = (side === 1 ? 0 : 1) + (trigger ? 2 : 0)
  let r = list[key]
  if (!r) {
    r = side === 1 ? buildRest(hold, trigger) : mirrorRest(restPose(hold, 1, trigger))
    list[key] = r
  }
  return r
}

/** Which dynamics a hold gets. */
export function viewmodelClass(hold: HoldSpec, shield: boolean): ViewmodelClass {
  if (shield) return 'shield'
  return hold.upright ? 'upright' : 'default'
}

// ── the viewmodel state machine ──────────────────────────────

export interface ViewmodelState {
  hasNeutral: boolean
  neutral: Quat
  rollRef: RollRef
  rollZero: number
  roll: AxisState
  pitch: AxisState
  yaw: AxisState
  hasPos: boolean
  prevPos: Vec3
  vel: Vec3
  swayRoll: Spring
  swayPitch: Spring
  swayYaw: Spring
  aimYaw: Spring
  aimPitch: Spring
  breathW: number
  timeMs: number
  /** Time since the item was equipped (ms). */
  equipMs: number
  /** Filtered palm length (0 = not yet known). */
  length: number
}

export function createViewmodelState(): ViewmodelState {
  return {
    hasNeutral: false,
    neutral: quat(),
    rollRef: createRollRef(),
    rollZero: 0,
    roll: createAxisState(),
    pitch: createAxisState(),
    yaw: createAxisState(),
    hasPos: false,
    prevPos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    swayRoll: { x: 0, v: 0 },
    swayPitch: { x: 0, v: 0 },
    swayYaw: { x: 0, v: 0 },
    aimYaw: { x: 0, v: 0 },
    aimPitch: { x: 0, v: 0 },
    breathW: 0,
    timeMs: 0,
    equipMs: 1e9,
    length: 0,
  }
}

/**
 * Re-calibrate (grip starts, hand found again): the next tracked frame becomes
 * the neutral wrist pose. `equip` also restarts the raise animation.
 */
export function resetViewmodel(s: ViewmodelState, equip: boolean): void {
  s.hasNeutral = false
  s.rollRef.ok = false
  s.rollZero = 0
  resetAxis(s.roll)
  resetAxis(s.pitch)
  resetAxis(s.yaw)
  s.hasPos = false
  s.vel.x = 0
  s.vel.y = 0
  s.vel.z = 0
  s.swayRoll.x = s.swayRoll.v = 0
  s.swayPitch.x = s.swayPitch.v = 0
  s.swayYaw.x = s.swayYaw.v = 0
  s.breathW = 0
  if (equip) {
    s.equipMs = 0
    s.aimYaw.x = s.aimYaw.v = 0
    s.aimPitch.x = s.aimPitch.v = 0
  }
}

export interface ViewmodelInput {
  dtMs: number
  cls: ViewmodelClass
  /** Raw tracked joints (world) — null for the touch template (no tracked delta). */
  tracked: readonly Vec3[] | null
  cam: ViewAxes
  /** The player's handedness (from settings). */
  side: 1 | -1
  /** Palm centre (world) and raw palm length (m). */
  palm: Vec3
  length: number
  /** Aimed items: the item's rest forward and the direction to the target, both camera-local; else null. */
  aim: { forward: Vec3; target: Vec3 } | null
  reduced: boolean
}

export interface ViewmodelOutput {
  /** Camera-local rotation applied to the rest pose about the palm centre (world = camera · q · rest). */
  q: Quat
  /** Its parts (rad): filtered tracked delta, sway, aim, breathing. */
  roll: number
  pitch: number
  yaw: number
  swayRoll: number
  swayPitch: number
  swayYaw: number
  aimYaw: number
  aimPitch: number
  breathPitch: number
  /** Breathing: camera-up offset (palm lengths) of the whole viewmodel (glove and item). */
  breathLift: number
  /** Equip raise: how far below its place the item still is (palm lengths, item only). */
  drop: number
  /** Item scale factor of the equip raise. */
  scale: number
  /** Filtered palm length (m). */
  length: number
}

export function createViewmodelOutput(): ViewmodelOutput {
  return { q: quat(), roll: 0, pitch: 0, yaw: 0, swayRoll: 0, swayPitch: 0, swayYaw: 0, aimYaw: 0, aimPitch: 0, breathPitch: 0, breathLift: 0, drop: 0, scale: 1, length: 0 }
}

const ortho: Vec3[] = []
const qPalm = quat()
const qCam = quat()
const qInv = quat()
const qDelta = quat()
const qTwist = quat()
const qSwing = quat()
const rv: Vec3 = { x: 0, y: 0, z: 0 }
const pc: Vec3 = { x: 0, y: 0, z: 0 }
const dotv = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z

/** Yaw (about camera up) and pitch (about camera right) that turn `from` towards `to` (camera-local unit vectors). */
export function aimAngles(from: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const yaw = wrapPi(Math.atan2(-to.x, -to.z) - Math.atan2(-from.x, -from.z))
  const pitch = Math.asin(clamp(to.y, -1, 1)) - Math.asin(clamp(from.y, -1, 1))
  return { yaw, pitch }
}

/** Camera-space wrist delta since the neutral pose: roll (view axis), pitch (camera right), yaw (camera up). */
function trackedDelta(s: ViewmodelState, joints: readonly Vec3[], cam: ViewAxes, side: 1 | -1, dtMs: number, out: Vec3): boolean {
  orthoJoints(joints, cam, ortho)
  if (!handQuat(ortho, side, qPalm)) return false
  // Into camera space: q_cam⁻¹ · q_palm.
  quatFromBasis(cam.right, cam.up, cam.back, qCam)
  quatMul(quatConj(qCam, qInv), qPalm, qPalm)
  const T = VIEWMODEL
  if (!s.hasNeutral) {
    quatCopy(qPalm, s.neutral)
    s.hasNeutral = true
    captureRoll(s.rollRef, joints, cam)
    s.rollZero = 0
  } else if (T.recenterHalfLifeMs > 0) {
    const k = ease(dtMs, T.recenterHalfLifeMs)
    quatSlerp(s.neutral, qPalm, k, s.neutral)
    s.rollZero += wrapPi(measureRoll(s.rollRef, joints, cam) - s.rollZero) * k
  }
  quatMul(qPalm, quatConj(s.neutral, qInv), qDelta)
  if (qDelta.w < 0) {
    qDelta.x = -qDelta.x
    qDelta.y = -qDelta.y
    qDelta.z = -qDelta.z
    qDelta.w = -qDelta.w
  }
  const tl = Math.hypot(qDelta.z, qDelta.w) || 1
  qTwist.x = 0
  qTwist.y = 0
  qTwist.z = qDelta.z / tl
  qTwist.w = qDelta.w / tl
  quatMul(qDelta, quatConj(qTwist, qSwing), qSwing)
  rotVecOf(qSwing, rv)
  out.x = rv.x
  out.y = rv.y
  out.z = wrapPi(measureRoll(s.rollRef, joints, cam) - s.rollZero)
  return true
}

const delta: Vec3 = { x: 0, y: 0, z: 0 }
const qa = quat()
const qb = quat()

/** One display frame of the viewmodel. Writes into `out` and returns it. */
export function stepViewmodel(s: ViewmodelState, input: ViewmodelInput, out: ViewmodelOutput): ViewmodelOutput {
  const dt = clamp(input.dtMs, 0, 100)
  const T = VIEWMODEL
  const axes = T.axes[input.cls]
  s.timeMs += dt
  s.equipMs += dt

  // Palm length (drawn size) — filtered so the glove and item don't pump with depth noise.
  if (input.length > 0) s.length = s.length <= 0 ? input.length : s.length + (input.length - s.length) * ease(dt, T.lengthHalfLifeMs)
  out.length = s.length

  // 1. Tracked delta (camera only). Touch: none — the rest pose is the pose.
  let rollIn = 0
  let pitchIn = 0
  let yawIn = 0
  if (input.tracked && trackedDelta(s, input.tracked, input.cam, input.side, dt, delta)) {
    pitchIn = delta.x
    yawIn = delta.y
    rollIn = delta.z
  }
  out.roll = stepAxis(s.roll, axes.roll, rollIn, dt)
  out.pitch = stepAxis(s.pitch, axes.pitch, pitchIn, dt)
  out.yaw = stepAxis(s.yaw, axes.yaw, yawIn, dt)

  // 2. Hand velocity (camera space) → sway and the breathing gate.
  if (!s.hasPos) {
    s.prevPos.x = input.palm.x
    s.prevPos.y = input.palm.y
    s.prevPos.z = input.palm.z
    s.hasPos = true
  } else if (dt > 0) {
    const kv = ease(dt, T.sway.halfLifeMs)
    const inv = 1000 / dt
    s.vel.x += ((input.palm.x - s.prevPos.x) * inv - s.vel.x) * kv
    s.vel.y += ((input.palm.y - s.prevPos.y) * inv - s.vel.y) * kv
    s.vel.z += ((input.palm.z - s.prevPos.z) * inv - s.vel.z) * kv
    s.prevPos.x = input.palm.x
    s.prevPos.y = input.palm.y
    s.prevPos.z = input.palm.z
  }
  const speed = Math.hypot(s.vel.x, s.vel.y, s.vel.z)
  const swayOn = !input.reduced && input.cls !== 'shield'
  if (swayOn) {
    const vr = dotv(s.vel, input.cam.right)
    const vu = dotv(s.vel, input.cam.up)
    const upright = input.cls === 'upright'
    const L = T.sway.limit
    const tr = upright ? 0 : softLimit(-T.sway.rollPerMps * vr, T.sway.rollLimit)
    const tp = softLimit(T.sway.pitchPerMps * vu, upright ? T.sway.uprightPitchLimit : L)
    const ty = softLimit(-T.sway.yawPerMps * vr, L)
    out.swayRoll = springStep(s.swayRoll, tr, T.sway.halfLifeMs, dt)
    out.swayPitch = springStep(s.swayPitch, tp, T.sway.halfLifeMs, dt)
    out.swayYaw = springStep(s.swayYaw, ty, T.sway.halfLifeMs, dt)
  } else {
    s.swayRoll.x = s.swayRoll.v = 0
    s.swayPitch.x = s.swayPitch.v = 0
    s.swayYaw.x = s.swayYaw.v = 0
    out.swayRoll = out.swayPitch = out.swayYaw = 0
  }

  // 3. Breathing, only while still.
  let breathLift = 0
  out.breathPitch = 0
  if (!input.reduced && input.cls !== 'shield') {
    const still = speed < T.breath.stillSpeed
    const step = dt / T.breath.fadeMs
    s.breathW = still ? Math.min(1, s.breathW + step) : Math.max(0, s.breathW - step)
    const ph = Math.sin((2 * Math.PI * s.timeMs) / T.breath.periodMs)
    out.breathPitch = T.breath.pitch * ph * s.breathW
    breathLift = T.breath.lift * ph * s.breathW
  } else s.breathW = 0

  // 4. Aim convergence (guns / darts): the whole viewmodel turns a little towards the target.
  if (input.aim) {
    const e = aimAngles(input.aim.forward, input.aim.target)
    const ty = clamp(e.yaw * T.aim.weight, -T.aim.limit, T.aim.limit)
    const tp = clamp(e.pitch * T.aim.weight, -T.aim.limit, T.aim.limit)
    out.aimYaw = springStep(s.aimYaw, ty, input.reduced ? 0 : T.aim.halfLifeMs, dt)
    out.aimPitch = springStep(s.aimPitch, tp, input.reduced ? 0 : T.aim.halfLifeMs, dt)
  } else {
    out.aimYaw = springStep(s.aimYaw, 0, input.reduced ? 0 : T.aim.halfLifeMs, dt)
    out.aimPitch = springStep(s.aimPitch, 0, input.reduced ? 0 : T.aim.halfLifeMs, dt)
  }

  // 5. Equip raise.
  out.breathLift = breathLift
  if (input.reduced || s.equipMs >= T.equip.ms) {
    out.scale = 1
    out.drop = 0
  } else {
    const t = s.equipMs / T.equip.ms
    const e = 1 - Math.pow(1 - t, 3)
    out.scale = T.equip.scaleFrom + (1 - T.equip.scaleFrom) * e
    out.drop = T.equip.drop * (1 - e)
  }

  // Compose (camera-local): roll about the view axis · swing (pitch about right, yaw about up).
  const roll = clamp(out.roll + out.swayRoll, -T.maxRoll, T.maxRoll)
  const pitch = out.pitch + out.swayPitch + out.aimPitch + out.breathPitch
  const yaw = out.yaw + out.swayYaw + out.aimYaw
  quatFromRotVec(0, yaw, 0, qa)
  quatFromRotVec(pitch, 0, 0, qb)
  quatMul(qa, qb, qSwing)
  quatFromRotVec(0, 0, roll, qTwist)
  quatMul(qTwist, qSwing, out.q)
  return out
}

// ── the glove while holding: authored grip blended with the tracked hand ──

const qt = quat()
const qw = quat()
const qm = quat()
const qmInv = quat()
/** Parent joint of each joint (MediaPipe hand; −1 = wrist). */
const PARENT: readonly number[] = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19]
const trackedLocal: Vec3[] = []
const blendLocal: Vec3[] = []
const la: Vec3 = { x: 0, y: 0, z: 0 }

/**
 * Drawn glove joints: k = 0 → exactly the tracked joints; k = 1 → the authored
 * grip at the palm centre, rotated by `qView` (camera · viewmodel), sized by
 * `length`. In between, each hand is expressed in its own frame, the frames are
 * slerped and the local joints lerped (bones keep their length).
 */
export function gloveJoints(tracked: readonly Vec3[], rest: RestPose, qView: Quat, origin: Vec3, length: number, k: number, side: 1 | -1, out: Vec3[]): Vec3[] {
  const n = tracked.length
  for (let i = 0; i < n; i++) {
    const o = out[i] ?? (out[i] = { x: 0, y: 0, z: 0 })
    o.x = tracked[i].x
    o.y = tracked[i].y
    o.z = tracked[i].z
  }
  out.length = n
  if (k <= 0 || n < 21) return out
  const kk = Math.min(1, k)
  quatMul(qView, rest.frame, qw)
  const tl = palmOf(tracked, pc)
  if (kk >= 1 || !handQuat(tracked, side, qt) || tl < 1e-9) {
    for (let i = 0; i < 21; i++) {
      rotateVec(qw, rest.frameLocal[i], la)
      out[i].x = origin.x + la.x * length
      out[i].y = origin.y + la.y * length
      out[i].z = origin.z + la.z * length
    }
    return out
  }
  quatSlerp(qt, qw, kk, qm)
  quatConj(qt, qmInv)
  const L = tl + (length - tl) * kk
  // Each hand in its own frame (palm lengths); bones blend by direction and length, so the
  // in-between hand keeps its proportions.
  for (let i = 0; i < 21; i++) {
    const o = blendLocal[i] ?? (blendLocal[i] = { x: 0, y: 0, z: 0 })
    const t = trackedLocal[i] ?? (trackedLocal[i] = { x: 0, y: 0, z: 0 })
    t.x = (tracked[i].x - pc.x) / tl
    t.y = (tracked[i].y - pc.y) / tl
    t.z = (tracked[i].z - pc.z) / tl
    rotateVec(qmInv, t, t)
    const a = rest.frameLocal[i]
    const p = PARENT[i]
    if (p < 0) {
      o.x = t.x + (a.x - t.x) * kk
      o.y = t.y + (a.y - t.y) * kk
      o.z = t.z + (a.z - t.z) * kk
      continue
    }
    const tp = trackedLocal[p]
    const ap2 = rest.frameLocal[p]
    const tx = t.x - tp.x
    const ty = t.y - tp.y
    const tz = t.z - tp.z
    const ax = a.x - ap2.x
    const ay = a.y - ap2.y
    const az = a.z - ap2.z
    const tlen = Math.hypot(tx, ty, tz)
    const alen = Math.hypot(ax, ay, az)
    let dx = (tlen > 1e-9 ? tx / tlen : 0) * (1 - kk) + (alen > 1e-9 ? ax / alen : 0) * kk
    let dy = (tlen > 1e-9 ? ty / tlen : 0) * (1 - kk) + (alen > 1e-9 ? ay / alen : 0) * kk
    let dz = (tlen > 1e-9 ? tz / tlen : 0) * (1 - kk) + (alen > 1e-9 ? az / alen : 0) * kk
    const dl = Math.hypot(dx, dy, dz) || 1
    const bl = tlen + (alen - tlen) * kk
    dx = (dx / dl) * bl
    dy = (dy / dl) * bl
    dz = (dz / dl) * bl
    const po = blendLocal[p]
    o.x = po.x + dx
    o.y = po.y + dy
    o.z = po.z + dz
  }
  for (let i = 0; i < 21; i++) {
    rotateVec(qm, blendLocal[i], la)
    out[i].x = pc.x + (origin.x - pc.x) * kk + la.x * L
    out[i].y = pc.y + (origin.y - pc.y) * kk + la.y * L
    out[i].z = pc.z + (origin.z - pc.z) * kk + la.z * L
  }
  return out
}

// ── item placement and the tracking-loss blend ───────────────

export interface ItemPose {
  pos: Vec3
  q: Quat
  scale: number
}

export const createItemPose = (): ItemPose => ({ pos: { x: 0, y: 0, z: 0 }, q: quat(), scale: 1 })

const ap: Vec3 = { x: 0, y: 0, z: 0 }

/** The palm centre moved along camera-up by `lift` palm lengths (breathing moves glove and item together). */
export function liftedOrigin(palm: Vec3, camUp: Vec3, lift: number, length: number, out: Vec3): Vec3 {
  out.x = palm.x + camUp.x * lift * length
  out.y = palm.y + camUp.y * lift * length
  out.z = palm.z + camUp.z * lift * length
  return out
}

/**
 * Where the held item goes: its pivot at the rest anchor rotated by `qView`
 * (so it is rigid with the glove), moved along camera-up by `lift` palm lengths
 * (the equip raise passes −drop).
 */
export function placeItem(rest: RestPose, qView: Quat, origin: Vec3, length: number, camUp: Vec3, lift: number, scale: number, out: ItemPose): ItemPose {
  rotateVec(qView, rest.anchor, ap)
  out.pos.x = origin.x + (ap.x + camUp.x * lift) * length
  out.pos.y = origin.y + (ap.y + camUp.y * lift) * length
  out.pos.z = origin.z + (ap.z + camUp.z * lift) * length
  quatMul(qView, rest.item, out.q)
  out.scale = scale
  return out
}

/** Blend two item poses (t = 0 → a, 1 → b), into out (out may be a). */
export function blendItemPose(a: ItemPose, b: ItemPose, t: number, out: ItemPose): ItemPose {
  const k = clamp(t, 0, 1)
  out.pos.x = a.pos.x + (b.pos.x - a.pos.x) * k
  out.pos.y = a.pos.y + (b.pos.y - a.pos.y) * k
  out.pos.z = a.pos.z + (b.pos.z - a.pos.z) * k
  quatSlerp(a.q, b.q, k, out.q)
  out.scale = a.scale + (b.scale - a.scale) * k
  return out
}

export function copyItemPose(a: ItemPose, out: ItemPose): ItemPose {
  out.pos.x = a.pos.x
  out.pos.y = a.pos.y
  out.pos.z = a.pos.z
  quatCopy(a.q, out.q)
  out.scale = a.scale
  return out
}

/** Moves the hand ↔ floating blend (0 = in the hand, 1 = floating) one frame; smoothstepped by the caller. */
export function stepLostBlend(current: number, lost: boolean, dtMs: number): number {
  const step = Math.max(0, dtMs) / VIEWMODEL.lostBlendMs
  return lost ? Math.min(1, current + step) : Math.max(0, current - step)
}

// ── perspective: seen from the same angle anywhere on screen ──

/**
 * Yaw (about the camera's up) then pitch (about its right) that turns the camera's forward (−z)
 * onto `dir` (camera-local, unit). No roll — the item never tilts towards the corners.
 */
export function rayQuat(dir: Vec3, o: Quat): Quat {
  const yaw = Math.atan2(-dir.x, -dir.z)
  const pitch = Math.asin(clamp(dir.y, -1, 1))
  const cy = Math.cos(yaw / 2)
  const sy = Math.sin(yaw / 2)
  const cp = Math.cos(pitch / 2)
  const sp = Math.sin(pitch / 2)
  // Ry(yaw) · Rx(pitch)
  o.x = cy * sp
  o.y = sy * cp
  o.z = -sy * sp
  o.w = cy * cp
  return o
}

const rq1 = quat()
const rq2 = quat()
/**
 * Rest poses are authored as seen at the touch resting spot (`ref`, camera-local ray). Wherever
 * the hand is (`dir`), this turns the whole viewmodel so the eye sees it from that same angle —
 * a hammer keeps its lean instead of fanning out towards the edges under perspective.
 */
export function rayDelta(dir: Vec3, ref: Vec3, o: Quat): Quat {
  rayQuat(dir, rq1)
  rayQuat(ref, rq2)
  return quatMul(rq1, quatConj(rq2, rq2), o)
}

/** Camera-local unit ray through screen point (fx, fy) (fractions of width / height, y down). */
export function screenRayLocal(fx: number, fy: number, fovVDeg: number, aspect: number, o: Vec3): Vec3 {
  const ty = Math.tan((fovVDeg * DEG) / 2)
  const x = (2 * fx - 1) * ty * aspect
  const y = (1 - 2 * fy) * ty
  const l = Math.hypot(x, y, 1)
  o.x = x / l
  o.y = y / l
  o.z = -1 / l
  return o
}

/** Camera-local unit ray from the eye to a world point. */
export function eyeRayLocal(cam: ViewAxes, p: Vec3, o: Vec3): Vec3 {
  const dx = p.x - cam.eye.x
  const dy = p.y - cam.eye.y
  const dz = p.z - cam.eye.z
  const x = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z
  const y = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z
  const z = dx * cam.back.x + dy * cam.back.y + dz * cam.back.z
  const l = Math.hypot(x, y, z)
  if (l < 1e-9) {
    o.x = 0
    o.y = 0
    o.z = -1
    return o
  }
  o.x = x / l
  o.y = y / l
  o.z = z / l
  return o
}

// ── handedness of a tracked hand, latched per grip ───────────

export interface SideLatch {
  side: 1 | -1
  /** Time since the grip started (ms). */
  sinceMs: number
  /** How long the other side has been read in a row (ms). */
  otherMs: number
}

export const createSideLatch = (side: 1 | -1 = 1): SideLatch => ({ side, sinceMs: 0, otherMs: 0 })

/**
 * One frame of the per-grip handedness latch. `reset` = a grip starts (take the reading, or
 * `fallback` if there is none); then only an early, steady disagreement can change it.
 */
export function stepSideLatch(l: SideLatch, measured: 1 | -1 | 0, reset: boolean, dtMs: number, fallback: 1 | -1): 1 | -1 {
  const { latchMs, switchMs } = VIEWMODEL.side
  if (reset) {
    l.side = measured === 0 ? fallback : measured
    l.sinceMs = 0
    l.otherMs = 0
    return l.side
  }
  const dt = Math.max(0, dtMs)
  if (l.sinceMs < latchMs && measured !== 0 && measured !== l.side) {
    l.otherMs += dt
    if (l.otherMs >= switchMs) {
      l.side = measured
      l.otherMs = 0
    }
  } else l.otherMs = 0
  l.sinceMs += dt
  return l.side
}

const sideFrame = createHandFrame()
/** Which hand the tracked joints are (1 right, −1 left, 0 unknown) — the back of the hand faces the camera. */
export function measureSide(joints: readonly Vec3[], eye: Vec3): 1 | -1 | 0 {
  if (!handFrame(joints, eye, sideFrame)) return 0
  return sideFrame.side
}

/** Glide factor (0…1) of the bow towards its screen slot while pulling, one frame. */
export function stepBowSlot(current: number, pulling: boolean, dtMs: number): number {
  const step = Math.max(0, dtMs) / VIEWMODEL.bowSlot.blendMs
  return pulling ? Math.min(1, current + step) : Math.max(0, current - step)
}
