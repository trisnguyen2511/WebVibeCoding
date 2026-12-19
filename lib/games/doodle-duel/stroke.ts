// Collects pen-down / move / pen-up input (from a fingertip tracked in the
// air OR a finger on the touchscreen) into one "drawing". A drawing may have
// several strokes — it is finished once the pen has stayed up for a short gap.

import type { StrokePoint } from './recognizer'

/** Pen-up time after which the drawing is considered finished. */
export const DRAWING_GAP_MS = 420
/** A drawing that goes on this long without a pause is force-finished. */
export const MAX_DRAWING_MS = 4500
/** Drop points closer than this to the previous one (screen px). */
const MIN_POINT_DIST = 2.5

export class StrokeCollector {
  points: StrokePoint[] = []
  private stroke = -1
  private down = false
  private lastUpAt = 0
  private startedAt = 0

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
    this.points.push({ x, y, stroke: this.stroke })
  }

  penMove(x: number, y: number) {
    if (!this.down) return
    const last = this.points[this.points.length - 1]
    if (last && Math.hypot(x - last.x, y - last.y) < MIN_POINT_DIST) return
    this.points.push({ x, y, stroke: this.stroke })
  }

  penUp(t: number) {
    if (!this.down) return
    this.down = false
    this.lastUpAt = t
  }

  /** Returns the finished drawing (and resets) when it is complete, else null. */
  tick(t: number): StrokePoint[] | null {
    if (!this.hasInk) return null
    const timedOut = t - this.startedAt > MAX_DRAWING_MS
    const paused = !this.down && t - this.lastUpAt >= DRAWING_GAP_MS
    if (!timedOut && !paused) return null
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
