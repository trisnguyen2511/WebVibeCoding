// Stabilised gyroscope look-around ("khử rung lắc").
//
// Raw DeviceOrientation angles are noisy (hand tremor of 1–2° at 8–12 Hz,
// sensor quantisation, the odd glitch sample) and arrive at the sensor's own
// rate (often 60 Hz, sometimes 20–30 Hz), not the display's (60/90/120 Hz).
// Applying them straight to the camera makes the whole arena shiver and step,
// which is what makes look-around feel laggy and nauseating.
//
// This filter works in two stages, both first-order exponential smoothing
// (so it can never overshoot) with time constants in ms (frame-rate independent):
//
//   1. `push()` — in sensor time: slew-limits glitch samples, unwraps the
//      ±180° heading seam, freezes heading near straight up/down (where it is
//      undefined) and lightly pre-smooths the samples.
//   2. `step()` — once per rendered frame: follows stage 1 with an *adaptive*
//      time constant. Holding still (small error) → long time constant, the
//      view is rock steady; a deliberate turn (large error) → short time
//      constant, the view keeps up with almost no lag. Because it runs per
//      frame, the 60 Hz sensor staircase is smoothed into a glide on 120 Hz
//      screens too.
//
// The view offset relative to the anchor is then soft-clamped (no hard stop
// at the edge) and recentring glides instead of snapping. Roll is ignored by
// design, so the horizon never tilts. Pure maths, no DOM — unit-tested.

import { angleDiff, CameraAngles } from './ar-view'

export interface LookFilterParams {
  /** Stage 1 pre-smoothing time constant (ms, sensor time). */
  sensorTauMs: number
  /** Stage 2 time constant while holding still (ms) — kills hand tremor. */
  steadyTauMs: number
  /** Stage 2 time constant during a deliberate turn (ms) — low latency. */
  turnTauMs: number
  /** Error (deg) below which the view counts as "held still". */
  deadzoneDeg: number
  /** Error (deg) at which the turn time constant fully applies. */
  turnDeg: number
  /** Fastest believable phone rotation (deg/s); faster samples are glitches and get slew-limited. */
  maxRateDegPerS: number
  /** Above this |pitch| the heading is undefined (looking straight up/down) — hold it. */
  yawFreezePitchDeg: number
  /** How quickly "Nhìn thẳng lại" glides back to centre (ms). */
  recentreTauMs: number
  /** Max look offset left/right of the anchor (deg). */
  yawLimitDeg: number
  /** Max look offset up/down from the anchor (deg). */
  pitchLimitDeg: number
  /** Width of the soft edge before each limit (deg). */
  softKneeDeg: number
}

/** Default tuning: steady hold, ~100 ms to settle after a brisk turn. */
export const GYRO_LOOK: LookFilterParams = {
  sensorTauMs: 22,
  steadyTauMs: 300,
  turnTauMs: 26,
  deadzoneDeg: 0.8,
  turnDeg: 4,
  maxRateDegPerS: 900,
  yawFreezePitchDeg: 75,
  recentreTauMs: 220,
  yawLimitDeg: 50,
  pitchLimitDeg: 30,
  softKneeDeg: 12,
}

/** prefers-reduced-motion: heavier smoothing, gentler catch-up and edges. */
export const GYRO_LOOK_REDUCED_MOTION: LookFilterParams = {
  ...GYRO_LOOK,
  sensorTauMs: 35,
  steadyTauMs: 480,
  turnTauMs: 55,
  deadzoneDeg: 1.4,
  turnDeg: 7,
  recentreTauMs: 380,
  softKneeDeg: 18,
}

/**
 * Party (players standing in a circle): you turn the phone to face whoever you attack —
 * up to ±60° for a neighbour in a 6-player circle, and a bit beyond to look past them —
 * so the look range is much wider. Steadiness is the same as GYRO_LOOK.
 */
export const GYRO_LOOK_PARTY: LookFilterParams = { ...GYRO_LOOK, yawLimitDeg: 110, softKneeDeg: 16 }

interface Angles2 {
  /** Unwrapped heading (deg) — continuous across the ±180° seam. */
  yaw: number
  pitch: number
}

/** 1 - e^(-dt/tau): the exact blend factor of a first-order filter over dt. */
export function blend(dtMs: number, tauMs: number): number {
  if (dtMs <= 0) return 0
  if (tauMs <= 0) return 1
  return 1 - Math.exp(-dtMs / tauMs)
}

/** Stage 2 integration step (ms) — keeps the adaptive filter frame-rate independent. */
const MAX_SUBSTEP_MS = 4

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** Linear up to `limit - knee`, then eases asymptotically into ±limit (smooth, no hard stop). */
export function softClamp(x: number, limit: number, knee: number): number {
  const k = Math.max(1e-6, Math.min(knee, limit))
  const lin = limit - k
  const a = Math.abs(x)
  if (a <= lin) return x
  return Math.sign(x) * (lin + k * Math.tanh((a - lin) / k))
}

/** Adaptive time constant: steady when the error is tiny, fast on a deliberate turn. */
export function adaptiveTau(errDeg: number, p: LookFilterParams): number {
  const t = clamp((errDeg - p.deadzoneDeg) / Math.max(1e-6, p.turnDeg - p.deadzoneDeg), 0, 1)
  const s = t * t * (3 - 2 * t)
  // Geometric blend so the speed-up feels even across the range.
  return p.steadyTauMs * Math.pow(p.turnTauMs / p.steadyTauMs, s)
}

export class LookFilter {
  private raw: Angles2 | null = null
  private rawT = 0
  private pre: Angles2 = { yaw: 0, pitch: 0 }
  private out: Angles2 = { yaw: 0, pitch: 0 }
  private anchor: Angles2 = { yaw: 0, pitch: 0 }
  private anchorTarget: Angles2 = { yaw: 0, pitch: 0 }

  constructor(private p: LookFilterParams = GYRO_LOOK) {}

  setParams(p: LookFilterParams) {
    this.p = p
  }

  /** True once at least one sensor sample has arrived. */
  get ready(): boolean {
    return this.raw !== null
  }

  reset() {
    this.raw = null
  }

  /** Feed one DeviceOrientation reading (camera yaw/pitch in deg) taken at `tMs`. */
  push(sample: CameraAngles, tMs: number) {
    if (!Number.isFinite(sample.yaw) || !Number.isFinite(sample.pitch)) return
    if (!this.raw) {
      const a = { yaw: sample.yaw, pitch: sample.pitch }
      this.raw = { ...a }
      this.pre = { ...a }
      this.out = { ...a }
      this.anchor = { ...a }
      this.anchorTarget = { ...a }
      this.rawT = tMs
      return
    }
    const dt = clamp(tMs - this.rawT, 1, 250)
    this.rawT = tMs
    const maxStep = (this.p.maxRateDegPerS * dt) / 1000
    // Heading is meaningless when the camera looks straight up/down: hold it.
    const dYaw = Math.abs(sample.pitch) > this.p.yawFreezePitchDeg ? 0 : angleDiff(sample.yaw, this.raw.yaw)
    this.raw.yaw += clamp(dYaw, -maxStep, maxStep)
    this.raw.pitch += clamp(sample.pitch - this.raw.pitch, -maxStep, maxStep)
    const a = blend(dt, this.p.sensorTauMs)
    this.pre.yaw += a * (this.raw.yaw - this.pre.yaw)
    this.pre.pitch += a * (this.raw.pitch - this.pre.pitch)
  }

  /**
   * Advance one rendered frame and return the stabilised look offset from the
   * anchor in degrees (yaw + = turned right, pitch + = looking up), soft-clamped.
   */
  step(dtMs: number): CameraAngles | null {
    if (!this.raw) return null
    const dt = clamp(dtMs, 0, 100)
    // Integrate in small fixed sub-steps so the adaptive gain behaves the
    // same at 30, 60 or 120 fps (a long frame would otherwise see a bigger
    // error, pick a shorter time constant and race ahead).
    const n = Math.max(1, Math.ceil(dt / MAX_SUBSTEP_MS))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      const ey = this.pre.yaw - this.out.yaw
      const ep = this.pre.pitch - this.out.pitch
      const a = blend(h, adaptiveTau(Math.hypot(ey, ep), this.p))
      this.out.yaw += a * ey
      this.out.pitch += a * ep
    }
    const r = blend(dt, this.p.recentreTauMs)
    this.anchor.yaw += r * (this.anchorTarget.yaw - this.anchor.yaw)
    this.anchor.pitch += r * (this.anchorTarget.pitch - this.anchor.pitch)
    return {
      yaw: softClamp(angleDiff(this.out.yaw, this.anchor.yaw), this.p.yawLimitDeg, this.p.softKneeDeg),
      pitch: softClamp(this.out.pitch - this.anchor.pitch, this.p.pitchLimitDeg, this.p.softKneeDeg),
    }
  }

  /** "Nhìn thẳng lại": make the current direction the new centre (glides, no snap). */
  recentre() {
    if (!this.raw) return
    // Take the shortest way round so the glide never spins the long way.
    this.anchorTarget = { yaw: this.anchor.yaw + angleDiff(this.out.yaw, this.anchor.yaw), pitch: this.out.pitch }
  }
}
