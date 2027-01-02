// Xây Nhà Quanh Mình — the house as a model on the table. The house itself stays as it is: the phone is moved further out
// and its steps count for more, which looks exactly the same.
import type { Eye } from './anchor'

/** Metres: how large a block looks in the model. */
export const TOY = 0.028
/** How far one can point while building the model, in blocks. */
export const FAR = 130
/** How quickly it grows and shrinks: about a second and a half all the way. */
const PACE = 3.2

export class Shrink {
  /** Times smaller than in life. */
  times = 1
  /** `quick`: no growing, just there. */
  step(mini: boolean, size: number, dtMs: number, quick = false): number {
    const want = mini ? Math.max(1, size / TOY) : 1
    // Evenly to the eye: by the same share every moment.
    const k = quick ? 1 : 1 - Math.exp((-PACE * dtMs) / 1000)
    this.times *= (want / this.times) ** k
    if (Math.abs(this.times / want - 1) < 0.004) this.times = want
    return this.times
  }
  look(eye: Eye): Eye {
    const { times: n } = this
    return n === 1 ? eye : { p: [eye.p[0] * n, eye.p[1] * n, eye.p[2] * n], R: eye.R }
  }
}
