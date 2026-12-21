// How the first-person glove HOLDS what you drew (presentation only — the
// engine's hand point, where shields block and throws launch, never moves).
//
// Pure math on the 21 hand joints (MediaPipe order), no three.js:
//  • handFrame(): the palm's own axes (across the knuckles, up the fingers, out
//    of the palm), so a held item can turn with the wrist;
//  • curlJoints(): bends every finger joint around its hinge so the glove's
//    fingers close round the item (bone lengths are kept);
//  • presentJoints(): turns the drawn hand a little so the grip reads well
//    (thumb up round a handle, palm turned in round a ball) — fully for the
//    touch template, partly for a camera-tracked hand;
//  • HOLDS / holdFor(): per item, which grip, where it sits in the hand and how
//    the model is turned so its handle is in the fist.
//
// Everything writes into reused buffers: safe to run every frame.

import type { Vec3 } from './vec'
import type { UseMode, Weapon } from './weapons'

export type GripKind =
  | 'power' // fist round a handle (hammer, candy cane, rocket, bow, cup)
  | 'ball' // cupped hand, fingers wrapped round a ball (fireball, coconut…)
  | 'pinch' // thumb + index pinch a thin item (dart, kite, envelope)
  | 'gun' // fist round a pistol grip, index on the trigger
  | 'handle' // fist round a shield's handle / shaft
  | 'string' // pulling a bow string: thumb + index pinch, the rest tucked
  | 'tray' // open hand, palm up, a bowl sitting on it
  // ── Siêu Anh Hùng: gauntlets are WORN (the glove itself wears them), so these are hand shapes ──
  | 'worn' // relaxed, fingers a little curled (a gauntlet on the wrist, nothing in the hand)
  | 'fist' // a tight fist (Nắm Đấm Cuồng Nộ)
  | 'spider' // index + little finger out, middle + ring folded, thumb out (web shooter sign)
  | 'palm' // open palm, fingers up and together (repulsor)
  | 'snap' // thumb pressed on the middle finger, ready to snap

/** Target flexion (radians) at the knuckle, middle and end joint of one finger. */
export type Hinge = readonly [number, number, number]

export interface FingerCurl {
  /** The thumb bends into the palm and towards [across (little finger), up (fingertips)] by these weights. */
  thumbBend: readonly [number, number]
  thumb: Hinge
  index: Hinge
  middle: Hinge
  ring: Hinge
  pinky: Hinge
}

/** Joint chains [base, 1, 2, tip] per finger; the thumb's base hangs off the wrist. */
const CHAINS: readonly (readonly [number, number, number, number])[] = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]

// Tuned against the touch template hand (a grid search keeping each finger's joints on the
// item's surface — a ball in the palm, a handle running slightly diagonally across it — then adjusted by eye).
const POWER: FingerCurl = {
  thumbBend: [0.5, 1],
  thumb: [1.25, 0.15, 0.1],
  index: [0.6, 1.5, 0.75],
  middle: [1.0, 1.7, 0.95],
  ring: [1.1, 1.5, 0.8],
  pinky: [0.65, 1.25, 0.8],
}

export const GRIP_CURL: Record<GripKind, FingerCurl> = {
  power: POWER,
  handle: POWER,
  gun: { ...POWER, index: [0.35, 0.55, 0.3] },
  // Fingers curled up round the lower third of the ball (not a flat "stop" hand).
  ball: { thumbBend: [0.5, 0.3], thumb: [1.1, 0.3, 0.7], index: [0.8, 0.85, 0.6], middle: [0.75, 0.9, 0.6], ring: [0.8, 0.9, 0.6], pinky: [0.9, 0.85, 0.5] },
  pinch: { thumbBend: [1.5, 0], thumb: [1.2, 0.05, 0.05], index: [0.2, 1.55, 0.85], middle: [1.25, 1.8, 1.2], ring: [1.25, 1.8, 1.2], pinky: [0.8, 1.3, 0.85] },
  string: { thumbBend: [1.5, 0], thumb: [1.15, 0.05, 0.05], index: [0.25, 1.45, 0.8], middle: [1.1, 1.6, 1.0], ring: [1.15, 1.65, 1.05], pinky: [0.8, 1.3, 0.85] },
  // Nearly flat, fingers a little cupped so the bowl doesn't slide off.
  tray: { thumbBend: [0.3, 0.2], thumb: [0.5, 0.1, 0.1], index: [0.2, 0.25, 0.15], middle: [0.2, 0.25, 0.15], ring: [0.22, 0.25, 0.15], pinky: [0.3, 0.25, 0.15] },
  ...HERO_CURL(),
}

/** Hand shapes for the worn hero gauntlets and their signs (see HandSign in weapons.ts). */
function HERO_CURL(): Record<'worn' | 'fist' | 'spider' | 'palm' | 'snap', FingerCurl> {
  return {
    worn: { thumbBend: [0.35, 0.25], thumb: [0.35, 0.15, 0.15], index: [0.2, 0.3, 0.2], middle: [0.25, 0.35, 0.25], ring: [0.3, 0.4, 0.3], pinky: [0.35, 0.4, 0.3] },
    fist: { thumbBend: [0.7, 0.55], thumb: [1.05, 0.45, 0.35], index: [1.45, 1.6, 0.9], middle: [1.5, 1.65, 0.9], ring: [1.5, 1.6, 0.9], pinky: [1.4, 1.5, 0.85] },
    spider: { thumbBend: [-0.4, 0.1], thumb: [0.15, 0.05, 0.05], index: [0.02, 0.04, 0.02], middle: [1.5, 1.75, 0.95], ring: [1.5, 1.75, 0.95], pinky: [0.02, 0.06, 0.04] },
    palm: { thumbBend: [-0.1, 0.1], thumb: [0.1, 0.05, 0.05], index: [0, 0.02, 0], middle: [0, 0.02, 0], ring: [0, 0.02, 0], pinky: [0.02, 0.02, 0] },
    snap: { thumbBend: [0.9, 0.7], thumb: [1.1, 0.25, 0.2], index: [0.35, 0.45, 0.25], middle: [0.75, 1.05, 0.55], ring: [1.3, 1.55, 0.9], pinky: [1.3, 1.45, 0.85] },
  }
}

/** Gun: how much further the index bends while the trigger is pulled. */
export const TRIGGER_PULL: Hinge = [0.3, 0.6, 0.35]

// ── hand frame ───────────────────────────────────────────────

export interface HandFrame {
  /** Palm centre (mean of the wrist and the four knuckles). */
  origin: Vec3
  /** Index knuckle → pinky knuckle, made perpendicular to `up`. */
  across: Vec3
  /** Wrist → middle knuckle. */
  up: Vec3
  /** Out of the palm. The game always shows you the back of your hand, so this points away from the viewer. */
  normal: Vec3
  /** Wrist → middle knuckle length (m): every offset in a grip is measured in these. */
  length: number
  /** +1 for a right hand, −1 for a left (mirrored) one. */
  side: 1 | -1
}

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 })

export function createHandFrame(): HandFrame {
  return { origin: vec(), across: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: -1 }, length: 0, side: 1 }
}

function setV(o: Vec3, x: number, y: number, z: number): Vec3 {
  o.x = x
  o.y = y
  o.z = z
  return o
}
function normalize(o: Vec3): number {
  const l = Math.hypot(o.x, o.y, o.z)
  if (l > 1e-12) setV(o, o.x / l, o.y / l, o.z / l)
  return l
}
function crossInto(a: Vec3, b: Vec3, o: Vec3): Vec3 {
  return setV(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
}
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z

const fc = vec()
const PALM = [0, 5, 9, 13, 17] as const

/**
 * The palm's frame from 21 joints; `viewer` (the camera) decides which side is
 * the back of the hand. False (frame untouched) when the joints are degenerate.
 */
export function handFrame(joints: readonly Vec3[], viewer: Vec3, out: HandFrame): boolean {
  if (joints.length < 21) return false
  const w = joints[0]
  const m = joints[9]
  const up = setV(fc, m.x - w.x, m.y - w.y, m.z - w.z)
  const length = normalize(up)
  if (length < 1e-6) return false
  const i = joints[5]
  const p = joints[17]
  let ax = p.x - i.x
  let ay = p.y - i.y
  let az = p.z - i.z
  const k = ax * up.x + ay * up.y + az * up.z
  ax -= up.x * k
  ay -= up.y * k
  az -= up.z * k
  const al = Math.hypot(ax, ay, az)
  if (al < 1e-6) return false
  let ox = 0
  let oy = 0
  let oz = 0
  for (const j of PALM) {
    ox += joints[j].x
    oy += joints[j].y
    oz += joints[j].z
  }
  setV(out.origin, ox / 5, oy / 5, oz / 5)
  setV(out.up, up.x, up.y, up.z)
  setV(out.across, ax / al, ay / al, az / al)
  const n = crossInto(out.across, out.up, out.normal)
  // across × up points out of the back of a right hand; flip it to point away from the viewer.
  const away = (out.origin.x - viewer.x) * n.x + (out.origin.y - viewer.y) * n.y + (out.origin.z - viewer.z) * n.z
  if (away < 0) {
    setV(n, -n.x, -n.y, -n.z)
    out.side = 1
  } else {
    out.side = -1
  }
  out.length = length
  return true
}

/** Copy a hand frame. */
export function copyHandFrame(a: HandFrame, out: HandFrame): HandFrame {
  setV(out.origin, a.origin.x, a.origin.y, a.origin.z)
  setV(out.across, a.across.x, a.across.y, a.across.z)
  setV(out.up, a.up.x, a.up.y, a.up.z)
  setV(out.normal, a.normal.x, a.normal.y, a.normal.z)
  out.length = a.length
  out.side = a.side
  return out
}

// ── rotations ────────────────────────────────────────────────

/** Rotate point p about the axis (unit) through c by angle a, into o (o may be p). */
function rotateAbout(p: Vec3, c: Vec3, axis: Vec3, cos: number, sin: number, o: Vec3): Vec3 {
  const vx = p.x - c.x
  const vy = p.y - c.y
  const vz = p.z - c.z
  const d = vx * axis.x + vy * axis.y + vz * axis.z
  // Rodrigues: v cos + (k × v) sin + k (k·v)(1 − cos)
  const cx = axis.y * vz - axis.z * vy
  const cy = axis.z * vx - axis.x * vz
  const cz = axis.x * vy - axis.y * vx
  return setV(
    o,
    c.x + vx * cos + cx * sin + axis.x * d * (1 - cos),
    c.y + vy * cos + cy * sin + axis.y * d * (1 - cos),
    c.z + vz * cos + cz * sin + axis.z * d * (1 - cos)
  )
}

/** Copy joints into out (growing it once), so out can be edited in place. */
function copyJoints(joints: readonly Vec3[], out: Vec3[]): Vec3[] {
  for (let i = 0; i < joints.length; i++) {
    const o = out[i] ?? (out[i] = vec())
    setV(o, joints[i].x, joints[i].y, joints[i].z)
  }
  out.length = joints.length
  return out
}

const pAxis = vec()
const pUp = vec()
const pAcross = vec()
const pZero = vec()

/** Rotate every point about the axis through c (and, if given, the direction `dir` with them). */
function rotateAll(out: Vec3[], c: Vec3, axis: Vec3, angle: number, dir?: Vec3) {
  if (Math.abs(angle) < 1e-6) return
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  for (let i = 0; i < out.length; i++) rotateAbout(out[i], c, axis, cos, sin, out[i])
  if (dir) rotateAbout(dir, pZero, axis, cos, sin, dir)
}

/**
 * Turn the drawn hand about its palm centre, scaled by `amount`
 * (0…1): `yaw` about its own up axis (positive = the palm turns in towards the
 * middle of the screen, so a curled finger or a ball in the palm shows from the
 * side), then `pitch` about the knuckle line (positive = palm tilts up), then
 * `roll` about the line to the viewer (negative = thumb up). Yaw and roll are
 * mirrored for a left hand. `frame` must be the frame of `joints`.
 */
export function presentJoints(joints: readonly Vec3[], frame: HandFrame, viewer: Vec3, present: readonly [number, number, number], amount: number, out: Vec3[]): Vec3[] {
  copyJoints(joints, out)
  const [roll, pitch, yaw] = present
  if (amount <= 0 || (roll === 0 && pitch === 0 && yaw === 0)) return out
  const c = frame.origin
  setV(pUp, frame.up.x, frame.up.y, frame.up.z)
  setV(pAcross, frame.across.x * frame.side, frame.across.y * frame.side, frame.across.z * frame.side)
  rotateAll(out, c, pUp, yaw * frame.side * amount, pAcross)
  rotateAll(out, c, pAcross, pitch * amount)
  setV(pAxis, viewer.x - c.x, viewer.y - c.y, viewer.z - c.z)
  normalize(pAxis)
  rotateAll(out, c, pAxis, roll * frame.side * amount)
  return out
}

// ── finger curl ──────────────────────────────────────────────

const cRef = vec()
const cBone = vec()
const cAxis = vec()
const cBend = vec()
const cU = vec()
const cV = vec()
const cX = vec()

/** Signed angle from u to v about the unit axis (both projected onto the hinge plane). */
function hingeAngle(u: Vec3, v: Vec3, axis: Vec3): number {
  const du = dot(u, axis)
  const dv = dot(v, axis)
  setV(cU, u.x - axis.x * du, u.y - axis.y * du, u.z - axis.z * du)
  setV(cV, v.x - axis.x * dv, v.y - axis.y * dv, v.z - axis.z * dv)
  crossInto(cU, cV, cX)
  return Math.atan2(dot(cX, axis), dot(cU, cV))
}

/**
 * Bend the fingers of `joints` towards the grip's target flexion, written into
 * `out` (reused; may not be `joints`). `amount` 0 = untouched … 1 = exactly the
 * target. Each finger turns about one hinge axis (knuckle direction × palm
 * normal), so bones keep their length; the thumb bends towards the palm and
 * across it, towards the little finger.
 */
export function curlJoints(joints: readonly Vec3[], frame: HandFrame, curl: FingerCurl, amount: number, out: Vec3[], extraIndex?: Hinge): Vec3[] {
  copyJoints(joints, out)
  const a = Math.max(0, Math.min(1, amount))
  if (a <= 0 || out.length < 21) return out
  const wrist = out[0]
  const n = frame.normal
  for (let f = 0; f < 5; f++) {
    const chain = CHAINS[f]
    const target = f === 0 ? curl.thumb : f === 1 ? curl.index : f === 2 ? curl.middle : f === 3 ? curl.ring : curl.pinky
    const base = out[chain[0]]
    // Bend direction: into the palm (thumb: into the palm and across it).
    if (f === 0) {
      const [ta, tu] = curl.thumbBend
      setV(cBend, n.x + frame.across.x * ta + frame.up.x * tu, n.y + frame.across.y * ta + frame.up.y * tu, n.z + frame.across.z * ta + frame.up.z * tu)
    } else setV(cBend, n.x, n.y, n.z)
    normalize(cBend)
    // Reference bone before the first hinge: wrist → base (the metacarpal).
    setV(cRef, base.x - wrist.x, base.y - wrist.y, base.z - wrist.z)
    // Hinge axis from the first finger bone (the thumb) or the metacarpal (fingers): it stays put while bending.
    if (f === 0) {
      const j1 = out[chain[1]]
      setV(cBone, j1.x - base.x, j1.y - base.y, j1.z - base.z)
      crossInto(cBone, cBend, cAxis)
    } else crossInto(cRef, cBend, cAxis)
    if (normalize(cAxis) < 1e-9) continue
    for (let h = 0; h < 3; h++) {
      const pivot = out[chain[h]]
      const next = out[chain[h + 1]]
      const prev = h === 0 ? wrist : out[chain[h - 1]]
      setV(cRef, pivot.x - prev.x, pivot.y - prev.y, pivot.z - prev.z)
      setV(cBone, next.x - pivot.x, next.y - pivot.y, next.z - pivot.z)
      const now = hingeAngle(cRef, cBone, cAxis)
      const want = target[h] + (f === 1 && extraIndex ? extraIndex[h] : 0)
      const delta = (want - now) * a
      if (Math.abs(delta) < 1e-6) continue
      const cos = Math.cos(delta)
      const sin = Math.sin(delta)
      for (let k = h + 1; k < 4; k++) rotateAbout(out[chain[k]], pivot, cAxis, cos, sin, out[chain[k]])
    }
  }
  return out
}

// ── what each item looks like in the hand ────────────────────

export interface HoldSpec {
  grip: GripKind
  /** Which hand direction is the item's +y: up the fingers, or out past the thumb (a handle through the fist). */
  /** 'barrel': +y out past the thumb like 'thumb', but the model's −z runs along the fingers (a pistol's barrel over the index). */
  axis: 'fingers' | 'thumb' | 'barrel'
  /** Where the item's pivot sits: across (towards the little finger), up (towards the fingers), out of the palm — in palm lengths from the palm centre. */
  anchor: readonly [number, number, number]
  /** Model-space point that sits at the anchor (e.g. the middle of the hammer's handle). */
  pivot: readonly [number, number, number]
  /** Extra Euler rotation of the model in the item frame (mirrored for a left hand). */
  rot: readonly [number, number, number]
  /** Model scale for a hand whose palm is REF_PALM_M long. */
  scale: number
  /**
   * [roll, pitch, yaw] (radians) that turn the template hand (back of the hand to you, fingers up)
   * into this item's authored rest pose — fixed relative to the camera, like an FPS viewmodel
   * (see presentJoints and viewmodel.ts restPose). The tracked wrist only nudges it.
   */
  present: readonly [number, number, number]
  /**
   * Optional camera-fixed model orientation [yaw, pitch, roll] (radians, right hand; yaw about the
   * camera's up axis (+z turns towards +x), pitch about its right axis (top tips towards you), roll
   * about the view axis): replaces the hand-derived frame + `rot` for things that must read square
   * to the viewer (balls, bowls, figures, darts). Mirrored for a left hand.
   */
  face?: readonly [number, number, number]
  /** Would spill (cups, bowls, food): never rolls or pitches with the wrist. */
  upright: boolean
  /** Points at the target (guns, darts): the viewmodel turns a little towards the aim point. */
  aim: boolean
  /**
   * Nothing in the fist (a device on the wrist): a camera hand is drawn as tracked — fingers and
   * wrist free — and the device rides on the tracked wrist instead of an authored pose.
   */
  free?: boolean
}

/** Palm length (m) of the touch template hand at Cỡ bàn tay 100% — item scales are relative to it. */
export const REF_PALM_M = 0.0776

type HoldBase = Omit<HoldSpec, 'pivot' | 'rot' | 'scale' | 'upright' | 'aim' | 'face'>

/** [roll, pitch, yaw] in degrees → radians (rest poses are authored in degrees). */
const deg = (roll: number, pitch: number, yaw: number): readonly [number, number, number] => [(roll * Math.PI) / 180, (pitch * Math.PI) / 180, (yaw * Math.PI) / 180]

/**
 * The FPS fist: fingers reach into the screen so the forearm comes in from the lower corner, the
 * knuckles face out, and a handle through the fist stands up leaning ~15° towards the middle.
 */
const FIST = deg(-70, -65, 25)

/** Palm up, fingers forward and a little up and in (the web shooter's aim pose). */
export const WEB_PALM_UP = deg(10, 50, -170)
/** The same hand at rest: palm up, a touch lower and more relaxed. */
const WEB_PALM_REST = deg(15, 38, -165)

/**
 * Defaults per grip — each one an authored, camera-fixed rest pose (FPS viewmodel):
 * handles stand head-up leaning a little towards the middle of the screen, a ball
 * sits on the curled fingers with the palm turned up and in, a pinched item faces you.
 */
export const GRIP_BASE: Record<GripKind, HoldBase> = {
  power: { grip: 'power', axis: 'thumb', anchor: [0, 0.3, 0.3], present: FIST },
  handle: { grip: 'handle', axis: 'thumb', anchor: [0, 0.3, 0.3], present: deg(-80, -65, 20) },
  gun: { grip: 'gun', axis: 'barrel', anchor: [0, 0.3, 0.3], present: deg(-80, -95, 25) },
  ball: { grip: 'ball', axis: 'fingers', anchor: [0, 0.4, 0.6], present: deg(70, -15, -110) },
  pinch: { grip: 'pinch', axis: 'fingers', anchor: [-0.2, 0.5, 0.45], present: deg(-35, 15, 30) },
  string: { grip: 'string', axis: 'fingers', anchor: [-0.2, 0.5, 0.45], present: deg(-12, 9, 23) },
  tray: { grip: 'tray', axis: 'fingers', anchor: [0, 0.2, 0.5], present: deg(80, 10, -108) },
  // Worn gauntlets: the back of the hand to you, fingers up, turned a little in — the device sits on the wrist.
  worn: { grip: 'worn', axis: 'fingers', anchor: [0, -0.75, -0.05], present: deg(-15, -20, 15) },
  fist: { grip: 'fist', axis: 'fingers', anchor: [0, 0.35, 0.05], present: deg(-25, -35, 20) },
  // Web shooter sign: the hand lies palm UP, fingers reaching forward into the screen, so you see the
  // palm, the 🤟 fingers and the shooter on the inside of the wrist.
  spider: { grip: 'spider', axis: 'fingers', anchor: [0, -0.75, -0.05], present: WEB_PALM_UP },
  palm: { grip: 'palm', axis: 'fingers', anchor: [0, -0.75, -0.05], present: deg(0, -5, 5) },
  snap: { grip: 'snap', axis: 'fingers', anchor: [0, -0.75, -0.05], present: deg(-30, -15, 25) },
}

const DEFAULT_BY_USE: Record<UseMode, GripKind> = {
  throw: 'ball',
  gun: 'gun',
  bow: 'power',
  slam: 'power',
  slash: 'power',
  beam: 'pinch',
  eat: 'ball',
  summon: 'ball',
  shield: 'handle',
  blast: 'worn',
  snap: 'worn',
}

type Pose = {
  grip?: GripKind
  axis?: HoldSpec['axis']
  anchor?: HoldSpec['anchor']
  pivot?: HoldSpec['pivot']
  rot?: HoldSpec['rot']
  scale?: number
  present?: HoldSpec['present']
  face?: HoldSpec['face']
  upright?: boolean
  aim?: boolean
  free?: boolean
}

const HALF_PI = Math.PI / 2
/** Camera-fixed model orientation from degrees [yaw, pitch, roll] (see HoldSpec.face). */
const face = (yaw: number, pitch: number, roll = 0): readonly [number, number, number] => deg(yaw, pitch, roll)
/** Balls and figures sit on the curled fingers, front to you, turned a little towards the middle. */
const BALL_FACE = face(-20, 12)
const FIGURE_FACE = face(-20, 8)
/** Bow / slingshot: limb upright, turned so the curve shows. */
const BOW_PRESENT = deg(-82, -65, 25)
/** Bow / slingshot size and lift in the fist: both limb tips clear the weapon panel. */
const BOW_SCALE = 0.48
const BOW_PIVOT: readonly [number, number, number] = [0, -0.12, 0]
/** Cups: held in the fist like a handle (thumb on top), the cup itself stands upright, rim a little towards you. */
const CUP_PRESENT = FIST
/** Bowls: level on an open palm-up hand, opening a little towards you. */
const BOWL_FACE = face(-15, 20)
/** Pan handle / fan stem runs from the rim into the fist. */
const PAN_PRESENT = deg(-72, -65, 20)

/**
 * Per-item poses (anything missing comes from the use mode's default grip).
 * Ball items are scaled so the ball is about 0.55 palm lengths in radius.
 */
export const HOLDS: Record<string, Pose> = {
  // ── thrown: balls in a cupped hand ──
  fireball: { scale: 0.4, face: BALL_FACE },
  durian: { scale: 0.42, pivot: [0, 0.01, 0], face: BALL_FACE },
  coconut: { scale: 0.5, face: BALL_FACE },
  snowball: { scale: 0.47, face: BALL_FACE },
  'water-balloon': { scale: 0.55, pivot: [0, -0.01, 0], face: BALL_FACE },
  'mam-tom': { scale: 0.57, pivot: [0, 0.01, 0], face: BALL_FACE },
  chicken: { scale: 0.5, face: face(-35, 10) },
  'steam-bomb': { scale: 0.36, face: BALL_FACE },
  // ── thrown: thin things pinched ──
  dart: { grip: 'pinch', pivot: [0, 0, 0], scale: 0.75, face: face(45, 8), aim: true },
  'flip-flop': { grip: 'pinch', pivot: [0, 0, 0.1], scale: 0.7, face: face(-25, 65), aim: true },
  'non-la': { grip: 'pinch', pivot: [0, -0.13, 0], scale: 0.42, aim: true },
  kite: { grip: 'pinch', pivot: [0, -0.11, 0], scale: 0.62, aim: true },
  // ── thrown: rockets and lanterns on a stick, in a fist ──
  fireworks: { grip: 'power', pivot: [0, 0, 0.04], rot: [HALF_PI, 0, 0], scale: 0.72 },
  firecracker: { grip: 'power', pivot: [0, 0, 0.04], rot: [HALF_PI, 0, 0], scale: 0.72 },
  'den-ong-sao': { grip: 'power', pivot: [0, -0.17, 0.05], rot: [-0.5, 0, 0], scale: 0.58 },
  'ruoc-den': { grip: 'power', pivot: [0, -0.22, 0.07], rot: [-0.5, 0, 0], scale: 0.52 },
  // ── bow & slingshot: the grip in the fist (while pulling, the visible hand pinches the string) ──
  bow: { grip: 'power', pivot: BOW_PIVOT, rot: [0, 0.5, 0], scale: BOW_SCALE, present: BOW_PRESENT },
  'fire-arrow': { grip: 'power', pivot: BOW_PIVOT, rot: [0, 0.5, 0], scale: BOW_SCALE, present: BOW_PRESENT },
  'ice-arrow': { grip: 'power', pivot: BOW_PIVOT, rot: [0, 0.5, 0], scale: BOW_SCALE, present: BOW_PRESENT },
  slingshot: { grip: 'power', pivot: [0, -0.1, 0], scale: BOW_SCALE, present: BOW_PRESENT },
  // ── guns: the grip in the fist, barrel towards the opponent, turned a little to show its side ──
  'water-gun': { pivot: [0, -0.06, 0.04], anchor: [0, 0.22, 0.25], rot: [0, 0.4, 0], scale: 0.7 },
  'ice-gun': { pivot: [0, -0.06, 0.04], anchor: [0, 0.22, 0.25], rot: [0, 0.4, 0], scale: 0.7 },
  // ── hammers: handle in the fist, head up ──
  'thunder-hammer': { pivot: [0, -0.07, 0], scale: 0.56 },
  'storm-hammer': { pivot: [0, -0.07, 0], scale: 0.56 },
  // ── slash ──
  claws: { grip: 'power', axis: 'fingers', anchor: [-0.1, 0.3, -0.1], pivot: [0, 0, 0], scale: 0.7, face: face(-20, 25) },
  'keo-gay': { pivot: [0, 0, -0.03], rot: [-HALF_PI, 0, 0], scale: 0.72 },
  // ── beam: glasses pinched by the bridge, lenses towards you ──
  'laser-glasses': { grip: 'pinch', pivot: [0, -0.012, 0], scale: 0.62, face: face(-55, 20) },
  // ── food ──
  // bread across the fist, two thirds of it towards the middle of the screen
  'banh-mi': { grip: 'power', pivot: [-0.06, 0, 0], scale: 0.62, face: face(160, 0, 20) },
  'milk-tea': { grip: 'power', anchor: [0, 0.3, 0.55], pivot: [0, -0.01, 0], scale: 0.72, present: CUP_PRESENT, face: face(0, 12), upright: true },
  cocoa: { grip: 'power', anchor: [0, 0.3, 0.55], pivot: [0, 0, 0], scale: 0.72, present: CUP_PRESENT, face: face(34, 12), upright: true },
  'pho-bo': { grip: 'tray', scale: 0.6, pivot: [0, 0.03, 0], face: BOWL_FACE, upright: true },
  'lau-thai': { grip: 'tray', scale: 0.55, pivot: [0, 0.02, 0], face: BOWL_FACE, upright: true },
  'hotpot-deluxe': { grip: 'tray', scale: 0.48, pivot: [0, 0.02, 0], face: BOWL_FACE, upright: true },
  'li-xi': { grip: 'pinch', pivot: [0, -0.07, 0], scale: 0.55, present: deg(-20, 10, 20), face: face(-15, 5), upright: true },
  // ── summons: held like a ball ──
  'paper-dragon': { scale: 0.6, pivot: [0, 0, 0.06], face: face(-35, 0) },
  hornets: { scale: 0.62, face: FIGURE_FACE },
  'ong-gia-noel': { scale: 0.62, face: FIGURE_FACE },
  'ong-gia-tuyet': { scale: 0.55, face: FIGURE_FACE },
  'tho-ngoc': { scale: 0.62, face: FIGURE_FACE },
  'lucky-cat': { scale: 0.62, face: FIGURE_FACE },
  'cat-fortune': { scale: 0.52, face: FIGURE_FACE },
  // ── shields: the grip behind the face (the face itself stays square to the camera) ──
  'frying-pan': { present: PAN_PRESENT },
  'magnet-pan': { present: PAN_PRESENT },
  'palm-fan': { present: PAN_PRESENT },
  umbrella: { present: deg(-80, -65, 15) },
  // ── Siêu Anh Hùng: gauntlets are worn on the wrist (authored at real size: scale 1) ──
  'web-shooter': { grip: 'worn', scale: 1, present: WEB_PALM_REST, free: true },
  'repulsor-glove': { grip: 'worn', scale: 1 },
  'six-gem-gauntlet': { grip: 'worn', scale: 1 },
  'rage-fist': { grip: 'fist', scale: 1 },
}

/**
 * While the player makes an item's hand sign (camera) or fires it (touch), the glove takes the
 * sign's shape; the worn device keeps its place on the wrist. Cached per item + sign.
 */
const signHoldCache = new Map<string, HoldSpec>()
export function signHoldFor(weapon: Pick<Weapon, 'id' | 'use'>, sign: 'spider' | 'palm' | 'snap' | 'fist'): HoldSpec {
  const key = `${weapon.id}|${sign}`
  const hit = signHoldCache.get(key)
  if (hit) return hit
  const own = holdFor(weapon)
  const base = GRIP_BASE[sign]
  const spec: HoldSpec = { ...own, grip: sign, present: base.present, anchor: own.grip === 'fist' ? own.anchor : base.anchor }
  signHoldCache.set(key, spec)
  return spec
}

const SHIELD_SCALE = 1

const holdCache = new Map<string, HoldSpec>()

/** Hold spec for a weapon: its own pose over the use mode's default grip (cached — safe per frame). */
export function holdFor(weapon: Pick<Weapon, 'id' | 'use'>): HoldSpec {
  const key = `${weapon.id}|${weapon.use}`
  const hit = holdCache.get(key)
  if (hit) return hit
  const spec = buildHold(weapon)
  holdCache.set(key, spec)
  return spec
}

function buildHold(weapon: Pick<Weapon, 'id' | 'use'>): HoldSpec {
  const own = HOLDS[weapon.id] ?? {}
  const grip = own.grip ?? DEFAULT_BY_USE[weapon.use]
  const base = GRIP_BASE[grip]
  return {
    grip,
    axis: own.axis ?? base.axis,
    anchor: own.anchor ?? base.anchor,
    pivot: own.pivot ?? [0, 0, 0],
    rot: own.rot ?? [0, 0, 0],
    scale: own.scale ?? (weapon.use === 'shield' ? SHIELD_SCALE : 0.6),
    present: own.present ?? base.present,
    face: own.face,
    upright: own.upright ?? false,
    aim: own.aim ?? weapon.use === 'gun',
    ...(own.free ? { free: true } : {}),
  }
}

/** Pulling a bow / slingshot: the visible hand pinches the string (the bow itself floats at the aim point). */
export const STRING_HOLD: HoldSpec = { ...GRIP_BASE.string, pivot: [0, 0, 0], rot: [0, 0, 0], scale: 1, upright: false, aim: false }

/** World point of a hold anchor (palm lengths in the hand frame), written into out. */
export function anchorPoint(frame: HandFrame, anchor: readonly [number, number, number], out: Vec3): Vec3 {
  const L = frame.length
  const [a, u, n] = anchor
  return setV(
    out,
    frame.origin.x + (frame.across.x * a + frame.up.x * u + frame.normal.x * n) * L,
    frame.origin.y + (frame.across.y * a + frame.up.y * u + frame.normal.y * n) * L,
    frame.origin.z + (frame.across.z * a + frame.up.z * u + frame.normal.z * n) * L
  )
}

/** How much a handle through the fist leans towards the fingers (tan of its angle to the knuckle line). */
export const HANDLE_TILT = 0.3

export interface Basis {
  x: Vec3
  y: Vec3
  z: Vec3
}

export function createBasis(): Basis {
  return { x: vec(), y: vec(), z: vec() }
}

/**
 * Item frame in the hand: +y up the fingers ('fingers') or out past the thumb
 * ('thumb', leaning HANDLE_TILT towards the fingers), +z out of the back of the hand (towards you — models point down
 * −z, away from whoever holds them), +x = y × z. Right-handed and orthonormal.
 */
export function itemBasis(frame: HandFrame, axis: HoldSpec['axis'], out: Basis): Basis {
  if (axis === 'fingers') setV(out.y, frame.up.x, frame.up.y, frame.up.z)
  else {
    // A handle runs slightly diagonally across the palm (higher at the index finger).
    setV(out.y, -frame.across.x + frame.up.x * HANDLE_TILT, -frame.across.y + frame.up.y * HANDLE_TILT, -frame.across.z + frame.up.z * HANDLE_TILT)
    normalize(out.y)
  }
  if (axis === 'barrel') {
    // −z along the fingers (made perpendicular to the grip axis).
    const k = dot(frame.up, out.y)
    setV(out.z, -(frame.up.x - out.y.x * k), -(frame.up.y - out.y.y * k), -(frame.up.z - out.y.z * k))
    normalize(out.z)
  } else setV(out.z, -frame.normal.x, -frame.normal.y, -frame.normal.z)
  crossInto(out.y, out.z, out.x)
  return out
}

/** A hold's model rotation for this hand (mirrored for a left hand). */
export function holdRotation(hold: HoldSpec, side: 1 | -1): [number, number, number] {
  const [x, y, z] = hold.rot
  return side === 1 ? [x, y, z] : [x, -y, -z]
}

/** A hold's pivot for this hand (mirrored for a left hand). */
export function holdPivot(hold: HoldSpec, side: 1 | -1): [number, number, number] {
  const [x, y, z] = hold.pivot
  return [x * side, y, z]
}

/**
 * Eases how closed the fingers are: towards 1 while holding (and not drawing),
 * towards 0 otherwise, over `ms` milliseconds.
 */
export function easeGrip(current: number, holding: boolean, dtMs: number, ms = GRIP_BLEND_MS): number {
  const step = Math.max(0, dtMs) / Math.max(1, ms)
  return holding ? Math.min(1, current + step) : Math.max(0, current - step)
}

/** Fingers close / open over this long when an item appears / leaves. */
export const GRIP_BLEND_MS = 150

/** Smoothstep, for a soft start and end of the blend. */
export function gripWeight(t: number): number {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

// ── shields: held out in front, gripped by a handle behind ───

/**
 * A shield blocks at the engine's hand point (arm's length). To show it in your
 * fist it is drawn closer, scaled down by the same factor, so it covers exactly
 * the same part of the screen: returns the scale factor that puts the model's
 * handle point (at `handleDepth` metres behind the face, model space) at the
 * fist's distance from the eye.
 */
export function shieldPresentScale(eyeToHand: number, eyeToFist: number, handleDepth: number): number {
  if (eyeToHand <= 1e-6) return 1
  const k = eyeToFist / Math.max(1e-6, eyeToHand - handleDepth)
  return Math.max(0.05, Math.min(1, k))
}

export type ShieldHandleKind =
  | 'bar' // a grip bar on a post behind the face (round shields)
  | 'pan' // the pan's own handle, from the rim back into the fist
  | 'stem' // the fan's stem, from the bottom of the leaf
  | 'shaft' // the umbrella's shaft, from the middle of the canopy

export interface ShieldHandle {
  kind: ShieldHandleKind
  /** How far behind the face the fist is (model metres, before the shield is scaled into the hand). */
  depth: number
  /** Where the handle leaves the shield, in shield radii (model space, +z towards you; x mirrored for a left hand). */
  attach: readonly [number, number, number]
  /**
   * The face is drawn shifted by this much (shield radii, model space; x mirrored for a left hand) so
   * the fist sits off-centre near the handle — kept well inside the face so it still covers the
   * point where it blocks.
   */
  offset: readonly [number, number, number]
}

/** Largest face shift (shield radii): the blocking point always stays inside the drawn face. */
export const SHIELD_MAX_OFFSET = 0.7

/** How each held shield is gripped (unlisted shields get a bar). */
export const SHIELD_HANDLES: Record<string, ShieldHandle> = {
  'star-shield': { kind: 'bar', depth: 0.06, attach: [0, 0, 0], offset: [0, 0, 0] },
  'magic-mirror': { kind: 'bar', depth: 0.06, attach: [0, 0, 0], offset: [0, 0, 0] },
  'ice-wall': { kind: 'bar', depth: 0.06, attach: [0, 0, 0], offset: [0, 0, 0] },
  'banh-chung': { kind: 'bar', depth: 0.06, attach: [0, 0, 0.3], offset: [0, 0, 0] },
  magnet: { kind: 'bar', depth: 0.05, attach: [0, -0.2, 0], offset: [0, 0, 0] },
  // Pans: the handle leaves the rim at the lower corner and runs into the fist, which sits off-centre.
  'frying-pan': { kind: 'pan', depth: 0.1, attach: [0.75, -0.75, 0.3], offset: [-0.42, 0.42, 0] },
  'magnet-pan': { kind: 'pan', depth: 0.1, attach: [0.75, -0.75, 0.3], offset: [-0.42, 0.42, 0] },
  // Fan: held low on its stem.
  'palm-fan': { kind: 'stem', depth: 0.1, attach: [0, -1.12, 0], offset: [0, 0.6, 0] },
  umbrella: { kind: 'shaft', depth: 0.22, attach: [0, 0, 0], offset: [0, 0, 0] },
  'boomerang-shield': { kind: 'bar', depth: 0.06, attach: [0, 0, 0], offset: [0, 0, 0] },
  'portal-ring': { kind: 'bar', depth: 0.06, attach: [0, -1, 0], offset: [0, 0, 0] },
}

export function shieldHandle(id: string): ShieldHandle {
  return SHIELD_HANDLES[id] ?? { kind: 'bar', depth: 0.06, attach: [0, 0, 0], offset: [0, 0, 0] }
}
