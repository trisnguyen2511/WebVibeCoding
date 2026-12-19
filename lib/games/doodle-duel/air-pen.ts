// Drawing in the air with hand poses:
//
//   ☝️ one finger up   → pen down (draw)
//   ✊ fist            → finish the drawing now (recognise → weapon in hand)
//   ✌️ two fingers up  → erase the drawing — or, with nothing drawn, drop the held weapon
//   ✋ anything else   → pen up (move to start another stroke); the drawing
//                        finishes by itself after a short pause
//
// A pose only counts once it has been held for a moment (POSE_HOLD_MS), so a
// single misread camera frame never breaks a stroke or wipes a drawing.
// Pure logic — unit-tested.

import { HandPose } from './hand-pose'

export type PoseOrNone = HandPose | 'none'

/** How long (ms) a pose must be held before it counts. */
export const POSE_HOLD_MS: Record<PoseOrNone, number> = {
  point: 60,
  grab: 110,
  pinch: 90,
  open: 90,
  peace: 260,
  other: 150,
  none: 220,
}

/** Pen up this long with ink on screen → the drawing finishes by itself. */
export const AIR_AUTO_FINISH_MS = 1300

export interface AirPenContext {
  hasInk: boolean
  holding: boolean
}

export interface AirPenFrame {
  /** The debounced pose. */
  pose: PoseOrNone
  penDown: boolean
  finish: boolean
  clear: boolean
  drop: boolean
  /** A ✊ / ✌️ that is being held but doesn't count yet (0..1), for on-screen feedback. */
  pending: { pose: 'grab' | 'peace'; progress: number } | null
  /** 0..1 progress of the auto-finish pause. */
  autoFinish: number
}

export class AirPen {
  private raw: PoseOrNone = 'none'
  private rawSince = 0
  private stable: PoseOrNone = 'none'
  private penUpAt: number | null = null

  get pose(): PoseOrNone {
    return this.stable
  }

  reset() {
    this.raw = 'none'
    this.stable = 'none'
    this.penUpAt = null
  }

  update(t: number, pose: PoseOrNone, ctx: AirPenContext): AirPenFrame {
    if (pose !== this.raw) {
      this.raw = pose
      this.rawSince = t
    }
    const prev = this.stable
    if (this.raw !== this.stable && t - this.rawSince >= POSE_HOLD_MS[this.raw]) this.stable = this.raw
    const entered = this.stable !== prev ? this.stable : null

    const frame: AirPenFrame = {
      pose: this.stable,
      penDown: this.stable === 'point',
      finish: false,
      clear: false,
      drop: false,
      pending: null,
      autoFinish: 0,
    }
    if (entered === 'grab' && ctx.hasInk) frame.finish = true
    if (entered === 'peace') {
      if (ctx.hasInk) frame.clear = true
      else if (ctx.holding) frame.drop = true
    }

    if (frame.penDown || !ctx.hasInk || frame.finish || frame.clear) {
      this.penUpAt = null
    } else {
      if (this.penUpAt === null) this.penUpAt = t
      frame.autoFinish = Math.min(1, (t - this.penUpAt) / AIR_AUTO_FINISH_MS)
      if (frame.autoFinish >= 1) {
        frame.finish = true
        this.penUpAt = null
      }
    }

    const waiting = this.raw !== this.stable
    if (waiting && this.raw === 'grab' && ctx.hasInk) {
      frame.pending = { pose: 'grab', progress: Math.min(1, (t - this.rawSince) / POSE_HOLD_MS.grab) }
    } else if (waiting && this.raw === 'peace' && (ctx.hasInk || ctx.holding)) {
      frame.pending = { pose: 'peace', progress: Math.min(1, (t - this.rawSince) / POSE_HOLD_MS.peace) }
    }
    return frame
  }
}
