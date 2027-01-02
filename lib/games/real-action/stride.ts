// Real Action, Đèn Xanh Đèn Đỏ — is the hand with the phone running or still? From the accelerometer alone.
import type { Vec } from './spin'

/** Seconds. */
const STEADY = 0.6
const CALM = 0.13
const WATCH = 0.5
/** m/s²: a step is a push this hard the other way than the last one. */
const PUSH = 3.4
/** A hand that is held still trembles far less than this. */
const STILL = 1.7
const MIN_STEP_MS = 165

export class Stride {
  steps = 0
  private at: number | null = null
  private steady: Vec = { x: 0, y: 0, z: 0 }
  private force = 0
  /** Of each axis: how strongly it swings, and which way it went last. */
  private swing = [0, 0, 0]
  private way = [0, 0, 0]
  private main = 0
  private stepped = -Infinity

  /** `t` in milliseconds, gravity included. */
  push(a: Vec, t: number) {
    const dt = this.at === null ? 0 : (t - this.at) / 1000
    if (this.at !== null && dt <= 0) return
    this.at = t
    if (dt === 0 || dt > 0.25) { this.steady = a; this.force = 0; this.swing = [0, 0, 0]; this.way = [0, 0, 0]; return }
    const k = 1 - Math.exp(-dt / STEADY), s = this.steady
    this.steady = { x: s.x + (a.x - s.x) * k, y: s.y + (a.y - s.y) * k, z: s.z + (a.z - s.z) * k }
    const d = [a.x - this.steady.x, a.y - this.steady.y, a.z - this.steady.z]
    this.force += (Math.hypot(...d) - this.force) * (1 - Math.exp(-dt / CALM))
    const w = 1 - Math.exp(-dt / WATCH)
    d.forEach((v, i) => { this.swing[i] += (v * v - this.swing[i]) * w })
    // Only the axis that swings most counts, however the phone is held.
    const top = this.swing.indexOf(Math.max(...this.swing))
    if (this.swing[top] > this.swing[this.main] * 1.6) this.main = top
    d.forEach((v, i) => {
      if (Math.abs(v) < PUSH || Math.sign(v) === this.way[i]) return
      this.way[i] = Math.sign(v)
      if (i !== this.main || t - this.stepped < MIN_STEP_MS) return
      this.stepped = t
      this.steps++
    })
  }

  get moving() { return this.force > STILL }
  reset() { this.steps = 0 }
}

/** The same with two thumbs on the screen. */
export class Taps {
  steps = 0
  private last = -Infinity
  tap(t: number) {
    if (t - this.last < 90) return
    this.last = t
    this.steps++
  }
  /** Was there a tap just now? */
  moving(t: number) { return t - this.last < 120 }
  reset() { this.steps = 0 }
}
