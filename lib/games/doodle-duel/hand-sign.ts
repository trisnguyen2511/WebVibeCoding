// Hand SIGNS for the Siêu Anh Hùng items (camera), on top of the basic poses in
// hand-pose.ts — which this file never changes, so drawing in the air keeps
// working exactly as before:
//
//   spider 🤟 → index + little finger out, middle + ring folded (thumb either way): Tơ Nhện Bắn Tay
//   palm   ✋ → open palm towards the camera, fingers up and spread a little:     Găng Phản Lực
//   snap   🫰 → thumb pressed on the middle (or index) fingertip, then flicked apart fast: Găng Lục Ngọc
//   fist   ✊ → the existing 'grab' pose (Nắm Đấm Cuồng Nộ)
//
// A sign only counts after it has been held for a moment (SIGN_ENTER_MS) and is
// only dropped after it has been gone for a moment (SIGN_EXIT_MS), so a single
// misread camera frame neither fires nor cancels anything. Touch players use
// taps instead (DoubleTap for the snap). Pure geometry + small state machines —
// unit-tested with synthetic landmark sets.

import type { PoseOrNone } from './air-pen'
import { HandPose, Landmark, palmSize } from './hand-pose'
import type { HandSign } from './weapons'

/** Signs that can be read from a single camera frame (the snap is a movement, see SnapDetector). */
export type StaticSign = 'spider' | 'palm'

const WRIST = 0
const THUMB_TIP = 4
const INDEX_MCP = 5
const PINKY_MCP = 17
const F = {
  index: { pip: 6, tip: 8 },
  middle: { pip: 10, tip: 12 },
  ring: { pip: 14, tip: 16 },
  pinky: { pip: 18, tip: 20 },
} as const

const d2 = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y)

/** How straight a finger is: wrist→tip over wrist→middle joint (~1.3+ straight, below 1 folded). */
function reach(lm: Landmark[], f: { pip: number; tip: number }): number {
  return d2(lm[WRIST], lm[f.tip]) / Math.max(1e-9, d2(lm[WRIST], lm[f.pip]))
}

/** Thresholds (tuned on synthetic hands; same "extended" line as hand-pose.ts). */
export const SIGN_GEOMETRY = {
  /** A finger counts as clearly out above this reach… */
  out: 1.12,
  /** …and clearly folded below this one (the gap between keeps half-bent fingers out of both). */
  folded: 1.04,
  /** Palm: the hand points up within this angle of straight up (degrees). */
  palmUpDeg: 35,
  /** Palm: knuckle width ÷ palm length at least this (a hand seen edge-on is narrow). */
  palmWidth: 0.55,
  /** Palm: index and little fingertips at least this far apart (palm lengths) — fingers not bunched. */
  palmSpread: 0.6,
} as const

/** Which static sign (if any) one frame of 21 landmarks shows. */
export function classifySign(lm: Landmark[]): StaticSign | null {
  if (lm.length < 21) return null
  const G = SIGN_GEOMETRY
  const palm = palmSize(lm) || 1
  const index = reach(lm, F.index)
  const middle = reach(lm, F.middle)
  const ring = reach(lm, F.ring)
  const pinky = reach(lm, F.pinky)
  // 🤟 / 🤘: index and little finger out, the two in between folded. (✌️ has the middle out; ☝️ the little finger folded.)
  if (index > G.out && pinky > G.out && middle < G.folded && ring < G.folded) return 'spider'
  if (index > G.out && middle > G.out && ring > G.out && pinky > G.out) {
    // ✋ facing the camera: fingers point up (image y grows downwards), the palm is seen wide, fingers spread.
    const tip = lm[F.middle.tip]
    const up = lm[WRIST].y - tip.y
    const side = Math.abs(tip.x - lm[WRIST].x)
    const upright = up > 0 && Math.atan2(side, up) <= (G.palmUpDeg * Math.PI) / 180
    const wide = d2(lm[INDEX_MCP], lm[PINKY_MCP]) >= palm * G.palmWidth
    const spread = d2(lm[F.index.tip], lm[F.pinky.tip]) >= palm * G.palmSpread
    if (upright && wide && spread) return 'palm'
  }
  return null
}

/** Ms a sign must be seen (continuously) before it counts, and gone before it is dropped. */
export const SIGN_ENTER_MS: Record<StaticSign, number> = { spider: 90, palm: 120 }
export const SIGN_EXIT_MS = 130

export interface SignFrame {
  /** The debounced sign. */
  sign: StaticSign | null
  /** True on the one update where a sign starts counting (web shooter: one shot per entry). */
  entered: StaticSign | null
}

/** Debounces classifySign over time (hysteresis on both ends). */
export class SignTracker {
  private active: StaticSign | null = null
  private cand: StaticSign | null = null
  private candSince = 0
  private lostSince: number | null = null

  get sign(): StaticSign | null {
    return this.active
  }

  reset() {
    this.active = null
    this.cand = null
    this.lostSince = null
  }

  update(t: number, raw: StaticSign | null): SignFrame {
    let entered: StaticSign | null = null
    if (this.active && raw === this.active) this.lostSince = null
    else if (this.active) {
      if (this.lostSince === null) this.lostSince = t
      if (t - this.lostSince >= SIGN_EXIT_MS) {
        this.active = null
        this.lostSince = null
      }
    }
    if (raw && raw !== this.active) {
      if (this.cand !== raw) {
        this.cand = raw
        this.candSince = t
      }
      if (!this.active && t - this.candSince >= SIGN_ENTER_MS[raw]) {
        this.active = raw
        this.lostSince = null
        entered = raw
      }
    } else if (!raw) this.cand = null
    return { sign: this.active, entered }
  }
}

/** Snap: a real pinch (fingertip out from the palm, not a fist), then the fingers fly apart quickly. */
export const SNAP = {
  /** Thumb tip within this many palm lengths of the middle / index tip = pressed together. */
  pinch: 0.32,
  /** The pressed fingertip must be at least this far from the wrist (palm lengths) — a fist doesn't count. */
  fingerOut: 1.05,
  /** The press must last this long first (ms)… */
  holdMs: 60,
  /** …and the thumb must then be this far away (palm lengths)… */
  spread: 0.55,
  /** …within this long after the press ends (a slow opening is not a snap). */
  windowMs: 450,
  /** No second snap for this long. */
  cooldownMs: 700,
} as const

export class SnapDetector {
  private pressSince: number | null = null
  private releasedAt: number | null = null
  private lastSnap = -1e9

  reset() {
    this.pressSince = null
    this.releasedAt = null
  }

  /** Feed one camera frame (null = no hand). True on the frame the snap completes. */
  update(t: number, lm: Landmark[] | null): boolean {
    if (!lm || lm.length < 21) {
      this.reset()
      return false
    }
    const palm = palmSize(lm) || 1
    const thumb = lm[THUMB_TIP]
    const gapMiddle = d2(thumb, lm[F.middle.tip])
    const gapIndex = d2(thumb, lm[F.index.tip])
    const gap = Math.min(gapMiddle, gapIndex) / palm
    const pressedTip = gapMiddle <= gapIndex ? lm[F.middle.tip] : lm[F.index.tip]
    const pressed = gap < SNAP.pinch && d2(lm[WRIST], pressedTip) > palm * SNAP.fingerOut
    if (pressed) {
      if (this.pressSince === null) this.pressSince = t
      this.releasedAt = null
      return false
    }
    if (this.pressSince !== null) {
      // The press just ended: it only arms the snap if it was held long enough.
      if (t - this.pressSince >= SNAP.holdMs) this.releasedAt = t
      this.pressSince = null
    }
    if (this.releasedAt !== null && t - this.releasedAt > SNAP.windowMs) this.releasedAt = null
    if (this.releasedAt !== null && gap >= SNAP.spread && t - this.lastSnap >= SNAP.cooldownMs) {
      this.releasedAt = null
      this.lastSnap = t
      return true
    }
    return false
  }
}

/** Touch: two taps close together in time and place = a snap. */
export const DOUBLE_TAP = { maxGapMs: 350, maxMovePx: 48 } as const

export class DoubleTap {
  private last: { t: number; x: number; y: number } | null = null

  reset() {
    this.last = null
  }

  /** Call on every new press. True when it completes a double tap. */
  press(t: number, x: number, y: number): boolean {
    const l = this.last
    if (l && t - l.t <= DOUBLE_TAP.maxGapMs && Math.hypot(x - l.x, y - l.y) <= DOUBLE_TAP.maxMovePx) {
      this.last = null
      return true
    }
    this.last = { t, x, y }
    return false
  }
}

/**
 * While a spider-sign item is in hand, 🤟 must not start a drawing: classifyPose reads it as
 * ☝️ (index up, middle + ring down). The air pen gets 'other' (pen up) for the sign itself, and a
 * plain ☝️ only after it has been held SIGN_POINT_GRACE_MS (the little finger may lag behind while
 * forming the sign). With any other item, poses pass through untouched.
 */
export const SIGN_POINT_GRACE_MS = 220

export class SignPenGate {
  private pointSince: number | null = null

  reset() {
    this.pointSince = null
  }

  filter(t: number, pose: PoseOrNone, raw: StaticSign | null, heldSign: HandSign | null): PoseOrNone {
    if (heldSign !== 'spider') {
      this.pointSince = null
      return pose
    }
    if (raw === 'spider') {
      this.pointSince = null
      return 'other'
    }
    if (pose === 'point') {
      if (this.pointSince === null) this.pointSince = t
      return t - this.pointSince >= SIGN_POINT_GRACE_MS ? 'point' : 'other'
    }
    this.pointSince = null
    return pose
  }
}

/**
 * Camera: is the hand "engaged" for the held item? Sign items engage only on their sign
 * (spider / palm: the debounced sign; fist: a fist); the snap fires from SnapDetector instead.
 * Anything else keeps the normal rule (fist / pinch).
 */
export function signEngaged(heldSign: HandSign | null | undefined, sign: StaticSign | null, pose: HandPose | 'none', normal: boolean): boolean {
  if (!heldSign) return normal
  if (heldSign === 'fist') return pose === 'grab'
  if (heldSign === 'snap') return false
  return sign === heldSign
}

/** Camera: show "make the sign" after holding a sign item this long without making it. */
export const SIGN_HINT_AFTER_MS = 2500

/** Should the HUD gently remind a camera player how to make the sign? */
export function signHintDue(heldSign: HandSign | null | undefined, now: number, heldSince: number, lastSignAt: number): boolean {
  if (!heldSign) return false
  return now - Math.max(heldSince, lastSignAt) >= SIGN_HINT_AFTER_MS
}
