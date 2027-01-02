// Xây Khối AR — trading sharpness for smoothness on phones that cannot keep up.
import { finer } from './graphics'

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

  get sharpness() { return SHARPNESS[this.level] * finer() }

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

/** Filming at 60 is too much when a picture takes longer than this on average (ms): while scanning, and in the middle of a game. */
const TIRED = { scan: 24, game: 29 }
/** Milliseconds looked at in one go, and how many such stretches in a row have to be bad. */
const STRETCH = 2500
const BAD_LUCK = 2
const TIRED_KEY = 'wv-ar-tired'
/** A phone that could not keep up gets another chance after this many days: it may only have been hot. */
const REST_DAYS = 3

/** Decides whether this phone can film at 60 pictures a second and still have time for the game. */
export class Filming {
  tired: boolean
  private sum = 0
  private frames = 0
  /** The first stretch is spent starting up. */
  private bad = -1

  constructor(private now: () => number = Date.now) {
    let since = 0
    try { since = Number(localStorage.getItem(TIRED_KEY)) || 0 } catch { /* No storage: find out again. */ }
    this.tired = this.now() - since < REST_DAYS * 86400000
  }

  /** Once per frame; true when it is time to go back to 30. */
  add(dtMs: number, scanning: boolean): boolean {
    if (this.tired) return false
    this.sum += dtMs
    this.frames++
    if (this.sum < STRETCH) return false
    const mean = this.sum / this.frames
    this.sum = this.frames = 0
    if (this.bad < 0) this.bad = 0
    else this.bad = mean > (scanning ? TIRED.scan : TIRED.game) ? this.bad + 1 : 0
    if (this.bad < BAD_LUCK) return false
    this.tired = true
    try { localStorage.setItem(TIRED_KEY, String(this.now())) } catch { /* Then it is found out again next time. */ }
    return true
  }

  forgive() {
    this.tired = false
    this.bad = -1
    this.sum = this.frames = 0
    try { localStorage.removeItem(TIRED_KEY) } catch { /* Nothing kept. */ }
  }
}
