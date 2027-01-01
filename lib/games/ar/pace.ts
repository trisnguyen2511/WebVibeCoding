// Xây Khối AR — trading sharpness for smoothness on phones that cannot keep up.

/** Canvas pixels per CSS pixel, sharpest first. */
export const SHARPNESS = [1.5, 1.2, 1, 0.75]
/** Slower than this on average (ms) is worth giving up sharpness for. */
const SLOW = 20
const WINDOW = 90
/** A step down has to win this much time, or the drawing was not what held things up. */
const WORTH = 0.93

export class Pace {
  private level = 0
  private sum = 0
  private frames = -WINDOW
  private before = 0
  private done = false

  get sharpness() { return SHARPNESS[this.level] }

  /** Once per frame; true when `sharpness` has changed. */
  add(dtMs: number): boolean {
    if (this.done) return false
    // The first moments (loading textures, compiling) say nothing about the rest.
    if (++this.frames <= 0) return false
    this.sum += dtMs
    if (this.frames < WINDOW) return false
    const mean = this.sum / this.frames
    this.sum = 0
    this.frames = -10
    // A phone saving battery is held at 30 pictures a second whatever one does: then at least keep it sharp.
    if (this.before && mean > this.before * WORTH) {
      this.level--
      this.done = true
      return true
    }
    if (mean <= SLOW || this.level === SHARPNESS.length - 1) {
      // Fine for now; heat may slow it down later.
      this.before = 0
      return false
    }
    this.before = mean
    this.level++
    return true
  }
}
