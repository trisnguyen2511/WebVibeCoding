// Xây Khối AR — taking the tremble out of the camera position.
//
// Even with the phone lying on a table the engine's answer wanders a little from picture to picture, and the whole house
// trembles with it. Averaging would cure that, but a house that trails behind a turning phone is just as bad. So the
// averaging depends on speed (the "1 € filter"): long when almost still, none to speak of when moving.
import type { Eye, Vec3 } from './anchor'

type Quat = [number, number, number, number]

/** Hz, when still: lower is calmer. */
const CALM = 0.12
/** Hz per degree a second, and per metre a second: how quickly the averaging gives way to movement. */
const PER_DEGREE = 1.1
const PER_METRE = 45
/** Hz, for the speed itself. */
const SPEED = 2
/** Below this the engine is only trembling (degrees and metres a second). */
const REST_DEGREES = 1
const REST_METRES = 0.02
/** A movement too slow to tell from trembling still adds up: this far behind (degrees, metres) is enough, then Hz per unit. */
const BEHIND_DEGREES = 0.22
const BEHIND_METRES = 0.006
const CATCH_DEGREE = 8
const CATCH_METRE = 300
/** Further than this in one go is a correction or a new start, not a movement. */
const JUMP_METRES = 0.6

const weight = (hz: number, dt: number) => 1 - Math.exp(-2 * Math.PI * hz * dt)
const DEG = 180 / Math.PI

function toQuat(R: readonly number[]): Quat {
  const [a, b, c, d, e, f, g, h, i] = R
  const t = a + e + i
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(h - f) / s, (c - g) / s, (d - b) / s, s / 4] }
  if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; return [s / 4, (b + d) / s, (c + g) / s, (h - f) / s] }
  if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; return [(b + d) / s, s / 4, (f + h) / s, (c - g) / s] }
  const s = Math.sqrt(1 + i - a - e) * 2
  return [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]
}
const toMatrix = ([x, y, z, w]: Quat): number[] => [
  1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
  2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
  2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
]
/** The turn from a to b in degrees about x, y and z, good for the small turns between two pictures. */
function turnBetween(a: Quat, b: Quat): Vec3 {
  const sign = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -2 * DEG : 2 * DEG
  const [x, y, z, w] = [-a[0], -a[1], -a[2], a[3]]
  return [
    (b[3] * x + b[0] * w + b[1] * z - b[2] * y) * sign,
    (b[3] * y - b[0] * z + b[1] * w + b[2] * x) * sign,
    (b[3] * z + b[0] * y - b[1] * x + b[2] * w) * sign,
  ]
}

export class Steady {
  private p: Vec3 | null = null
  private q: Quat = [0, 0, 0, 1]
  private rawP: Vec3 = [0, 0, 0]
  private rawQ: Quat = [0, 0, 0, 1]
  /** Averaged velocity. As vectors: a tremble goes back and forth and cancels out, a movement does not. */
  private v: Vec3 = [0, 0, 0]
  private w: Vec3 = [0, 0, 0]
  /** Averaged distance between what is shown and what the engine says. */
  private offP: Vec3 = [0, 0, 0]
  private offQ: Vec3 = [0, 0, 0]

  reset() { this.p = null }

  /** Once per new camera position. */
  pass(eye: Eye, dtMs: number): Eye {
    const q = toQuat(eye.R)
    const { p } = this
    const dt = Math.max(0.001, dtMs / 1000)
    if (!p || Math.hypot(...eye.p.map((v, i) => v - p[i])) > JUMP_METRES) {
      this.p = [...eye.p]
      this.q = q
      this.v = [0, 0, 0]
      this.w = [0, 0, 0]
      this.offP = [0, 0, 0]
      this.offQ = [0, 0, 0]
    } else {
      const k = weight(SPEED, dt)
      const turn = turnBetween(this.rawQ, q)
      this.v = this.v.map((v, i) => v + ((eye.p[i] - this.rawP[i]) / dt - v) * k) as Vec3
      this.w = this.w.map((w, i) => w + (turn[i] / dt - w) * k) as Vec3
      const behind = turnBetween(this.q, q)
      this.offP = this.offP.map((o, i) => o + (eye.p[i] - p[i] - o) * k) as Vec3
      this.offQ = this.offQ.map((o, i) => o + (behind[i] - o) * k) as Vec3
      const late = Math.max(0, Math.hypot(...this.offQ) - BEHIND_DEGREES) * CATCH_DEGREE + Math.max(0, Math.hypot(...this.offP) - BEHIND_METRES) * CATCH_METRE
      const fast = Math.max(0, Math.hypot(...this.w) - REST_DEGREES) * PER_DEGREE
      const far = Math.max(0, Math.hypot(...this.v) - REST_METRES) * PER_METRE
      // One pace for both: the engine's errors in place and direction cancel out on screen, unless treated differently.
      const g = weight(CALM + Math.max(fast, far, late), dt)
      this.p = p.map((v, i) => v + (eye.p[i] - v) * g) as Vec3
      const sign = q[0] * this.q[0] + q[1] * this.q[1] + q[2] * this.q[2] + q[3] * this.q[3] < 0 ? -1 : 1
      const mixed = this.q.map((v, i) => v + (q[i] * sign - v) * g) as Quat
      const n = Math.hypot(...mixed)
      this.q = mixed.map((v) => v / n) as Quat
    }
    this.rawP = [...eye.p]
    this.rawQ = q
    return { p: [...(this.p ?? eye.p)], R: toMatrix(this.q) }
  }
}
