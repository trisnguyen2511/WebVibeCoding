// Collects pen-down / move / pen-up input (from a fingertip tracked in the
// air OR a finger on the touchscreen) into one "drawing". A drawing may have
// several strokes — it is finished once the pen has stayed up for a short gap
// (touch), or explicitly with a gesture (air drawing, see air-pen.ts).

import type { StrokePoint } from './recognizer'

/** Pen-up time after which a touch drawing is considered finished. */
export const DRAWING_GAP_MS = 420
/** A drawing that goes on this long without a pause is force-finished. */
export const MAX_DRAWING_MS = 4500
/** Air drawing: finished by a ✊, so the pause is only a backstop (e.g. the hand left the camera). */
export const AIR_DRAWING_GAP_MS = 2500
export const AIR_MAX_DRAWING_MS = 9000
/** Drop points closer than this to the previous one (screen px). */
const MIN_POINT_DIST = 2.5

export interface CollectorOptions {
  gapMs?: number
  maxMs?: number
}

export class StrokeCollector {
  points: StrokePoint[] = []
  gapMs: number
  maxMs: number
  private stroke = -1
  private down = false
  private lastUpAt = 0
  private startedAt = 0
  private lastT = 0

  constructor(opts: CollectorOptions = {}) {
    this.gapMs = opts.gapMs ?? DRAWING_GAP_MS
    this.maxMs = opts.maxMs ?? MAX_DRAWING_MS
  }

  get isDown(): boolean {
    return this.down
  }

  get hasInk(): boolean {
    return this.points.length > 0
  }

  penDown(x: number, y: number, t: number) {
    if (!this.hasInk) this.startedAt = t
    this.down = true
    this.stroke++
    this.lastT = t
    this.points.push({ x, y, stroke: this.stroke, t })
  }

  penMove(x: number, y: number, t = this.lastT) {
    if (!this.down) return
    this.lastT = t
    const last = this.points[this.points.length - 1]
    if (last && Math.hypot(x - last.x, y - last.y) < MIN_POINT_DIST) return
    this.points.push({ x, y, stroke: this.stroke, t })
  }

  /**
   * Lift the pen. `trimMs` drops the stroke's last few ms — in the air the
   * fingertip swings as the finger curls into the next pose, which would
   * otherwise leave a hook at the end of every stroke.
   */
  penUp(t: number, trimMs = 0) {
    if (!this.down) return
    this.down = false
    this.lastUpAt = t
    if (trimMs > 0) {
      const cut = this.lastT - trimMs
      const others = this.points.filter((p) => p.stroke !== this.stroke)
      const mine = this.points.filter((p) => p.stroke === this.stroke)
      const duration = this.lastT - (mine[0]?.t ?? this.lastT)
      // Only trim strokes long enough that the tail really is just the hook.
      if (duration >= trimMs * 2) {
        const kept = mine.filter((p, i) => i < 2 || (p.t ?? 0) <= cut)
        this.points = others.concat(kept)
      }
    }
  }

  /** Returns the finished drawing (and resets) when it is complete, else null. */
  tick(t: number): StrokePoint[] | null {
    if (!this.hasInk) return null
    const timedOut = t - this.startedAt > this.maxMs
    const paused = !this.down && t - this.lastUpAt >= this.gapMs
    if (!timedOut && !paused) return null
    return this.finish()
  }

  /** Finish the drawing now (✊). Returns its points, or null when there is no ink. */
  finish(): StrokePoint[] | null {
    if (!this.hasInk) return null
    const done = this.points
    this.reset()
    return done
  }

  reset() {
    this.points = []
    this.stroke = -1
    this.down = false
  }
}
