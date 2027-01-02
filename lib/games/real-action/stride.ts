// Real Action, Đèn Xanh Đèn Đỏ — is the hand with the phone running or still? From the accelerometer alone.
import type { Vec } from './spin'

/** Seconds. */
const STEADY = 0.6
const CALM = 0.13
const WATCH = 0.5
/** m/s²: a step is a push this hard the other way than the last one. */
const PUSH = 3.4
/** Whoever carries something walks softly. */
export const SOFT_PUSH = 1.7
/** A hand that is held still trembles far less than this. */
const STILL = 1.7
/** Nobody steps more often than this, and whoever shakes faster still gets as much: what comes a little early is not
 * thrown away but waits its turn, or the quickest arm would count for half. */
const MIN_STEP_MS = 165
const EARLY_MS = 80

export class Stride {
  steps = 0
  private at: number | null = null
  private steady: Vec = { x: 0, y: 0, z: 0 }
  private force = 0
  /** Of each axis: how strongly it swings, and which way it went last. */
  private swing = [0, 0, 0]
  private way = [0, 0, 0]
  private main = 0
  /** From when on the next step may count. */
  private free = -Infinity
  constructor(private hard = PUSH) {}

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
      if (Math.abs(v) < this.hard || Math.sign(v) === this.way[i]) return
      this.way[i] = Math.sign(v)
      if (i !== this.main || t < this.free) return
      this.free = Math.max(this.free, t - EARLY_MS) + MIN_STEP_MS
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

/** One hard swing of the arm: before anybody has shown theirs, while they show it, and what may come of that. */
export const SWING = 13
const LEARNING = 8
const SWINGS: readonly [number, number] = [9, 20]
/** Of the swing that was shown, so much is enough. */
const ENOUGH = 0.6
const CALMED = 5
const SWING_GAP_MS = 380
export class Flick {
  private at: number | null = null
  private steady: Vec = { x: 0, y: 0, z: 0 }
  private armed = true
  private last = -Infinity
  private level = SWING
  /** How hard the swings were while learning; the one that is still going on comes last. */
  private shown: number[] | null = null

  get needs() { return this.level }
  set needs(hard: number) { this.level = Math.min(SWINGS[1], Math.max(SWINGS[0], hard)); this.shown = null }
  /** On: watch how hard this arm swings. Off: from now on ask for a little less than that. */
  learn(on: boolean) {
    if (on) { this.shown = []; this.level = LEARNING; return }
    // The second hardest, so that neither a twitch nor one wild blow decides.
    const second = this.shown?.sort((a, b) => b - a)[1]
    if (this.shown) this.level = second === undefined ? SWING : Math.min(SWINGS[1], Math.max(SWINGS[0], second * ENOUGH))
    this.shown = null
  }

  /** `t` in milliseconds, gravity included. True at the moment the swing begins. */
  push(a: Vec, t: number): boolean {
    const dt = this.at === null ? 0 : (t - this.at) / 1000
    if (this.at !== null && dt <= 0) return false
    this.at = t
    if (dt === 0 || dt > 0.25) { this.steady = a; this.armed = true; return false }
    const k = 1 - Math.exp(-dt / STEADY), s = this.steady
    this.steady = { x: s.x + (a.x - s.x) * k, y: s.y + (a.y - s.y) * k, z: s.z + (a.z - s.z) * k }
    const f = Math.hypot(a.x - this.steady.x, a.y - this.steady.y, a.z - this.steady.z)
    if (f < CALMED) this.armed = true
    if (!this.armed && this.shown?.length) this.shown.push(Math.max(f, this.shown.pop() ?? 0))
    if (f < this.level || !this.armed || t - this.last < SWING_GAP_MS) return false
    this.armed = false
    this.shown?.push(f)
    this.last = t
    return true
  }
}
