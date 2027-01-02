// Real Action — counts how many circles a hand holding a phone has made, from the accelerometer alone.
//
// Whatever way the phone is held, going round in a circle makes the measured acceleration go round too, once per turn
// (the pull towards the middle, or gravity seen from a phone that tumbles). So: take away the steady part, watch the
// plane the rest moves in, and add up the angle. Only the angle counts, never the strength, so a sensitive phone or a
// strong arm gains nothing. Shaking goes back and forth on a line, encloses no area, and is not counted.

import { MAX_SPEED } from './pace'

export interface Vec { x: number; y: number; z: number }

const cross = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
const mix = (a: Vec, b: Vec, k: number): Vec => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k })
const ZERO: Vec = { x: 0, y: 0, z: 0 }

/** Seconds over which each thing is averaged. */
const STEADY = 0.7
const SOFTEN = 0.06
const WATCH = 0.3
/** m/s²: less than this is a hand at rest. */
const QUIET = 1.6
/** How round the path has to be: 1 is a circle, 0 a line. An ellipse 6 times longer than wide still passes. */
const ROUND = 0.32
/** Nobody's arm goes faster; more than this is noise. */
const MAX_PER_SECOND = MAX_SPEED

export class Spin {
  turns = 0
  /** Turns per second, smoothed. */
  rate = 0
  /** Moving hard, but back and forth. */
  shaky = false
  private at: number | null = null
  private steady = ZERO
  private soft = ZERO
  private last: Vec | null = null
  private normal = ZERO
  private size = 0
  private step = 0
  private shakySince: number | null = null

  /** `t` in milliseconds. Gravity may be included; its sign does not matter. */
  push(a: Vec, t: number) {
    const dt = this.at === null ? 0 : (t - this.at) / 1000
    if (this.at !== null && dt <= 0) return
    this.at = t
    if (dt === 0 || dt > 0.25) {
      // First reading, or the phone slept: start watching afresh, keep the count.
      this.steady = this.soft = a
      this.last = null
      this.normal = ZERO
      this.size = this.step = this.rate = 0
      return
    }
    const k = (tau: number) => 1 - Math.exp(-dt / tau)
    this.steady = mix(this.steady, a, k(STEADY))
    this.soft = mix(this.soft, a, k(SOFTEN))
    const v = { x: this.soft.x - this.steady.x, y: this.soft.y - this.steady.y, z: this.soft.z - this.steady.z }
    const before = this.last
    this.last = v
    if (!before) return

    const moved = { x: v.x - before.x, y: v.y - before.y, z: v.z - before.z }
    const w = k(WATCH)
    this.normal = mix(this.normal, cross(before, v), w)
    this.size += (dot(v, v) - this.size) * w
    this.step += (dot(moved, moved) - this.step) * w

    const area = Math.sqrt(dot(this.normal, this.normal))
    const round = area / (Math.sqrt(this.size * this.step) || 1)
    const moving = this.size > QUIET * QUIET
    let turned = 0
    if (moving && round > ROUND) {
      const n = { x: this.normal.x / area, y: this.normal.y / area, z: this.normal.z / area }
      const flat = (p: Vec): Vec => { const d = dot(p, n); return { x: p.x - n.x * d, y: p.y - n.y * d, z: p.z - n.z * d } }
      const p = flat(before), q = flat(v)
      turned = Math.atan2(dot(n, cross(p, q)), dot(p, q)) / (2 * Math.PI)
      turned = Math.min(turned, MAX_PER_SECOND * dt)
    }
    this.turns = Math.max(0, this.turns + turned)
    this.rate += (turned / dt - this.rate) * w

    if (this.size > 16 && round < ROUND) this.shakySince ??= t
    else this.shakySince = null
    this.shaky = this.shakySince !== null && t - this.shakySince > 700
  }

  /** Back to zero without forgetting how the hand moves. */
  reset() {
    this.turns = 0
  }
}

/** The same count for a finger going round on the screen, for phones without a motion sensor. */
export class FingerSpin {
  turns = 0
  private angle: number | null = null

  /** Position relative to the middle of the pad, in pixels. */
  move(x: number, y: number) {
    if (Math.hypot(x, y) < 24) { this.angle = null; return }
    const a = Math.atan2(y, x)
    if (this.angle !== null) {
      let d = a - this.angle
      if (d > Math.PI) d -= 2 * Math.PI
      if (d < -Math.PI) d += 2 * Math.PI
      // Either way round is fine; going back and forth cancels itself out.
      this.signed += d / (2 * Math.PI)
      this.turns = Math.max(this.turns, Math.abs(this.signed))
    }
    this.angle = a
  }

  private signed = 0
  lift() { this.angle = null }
  reset() { this.turns = this.signed = 0; this.angle = null }
}
