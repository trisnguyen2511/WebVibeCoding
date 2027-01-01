// Bàn Xây AR — camera frames in, steady pose out. Also learns the camera's zoom (focal length), which browsers do not tell.

import { Detector } from './detect'
import { blend, cameraAt, cost, poseFromMatches, project, refine, toMatches, type Match, type Pose } from './pose'
import { MARKER_COLS, MARKER_PITCH, MARKER_ROWS } from './mat'

export interface Tracked {
  pose: Pose
  /** Focal length divided by the longer side of the picture. */
  focal: number
  markers: number
  /** Typical distance between where corners should be and where they were seen, in pixels. */
  error: number
}

/** A phone's main camera in video mode, before anything is learned. */
export const FOCAL_GUESS = 0.8
const FOCAL_MIN = 0.55
const FOCAL_MAX = 1.5
/** Views kept for learning the focal length, and how different (radians of viewing direction) two of them must be. */
const VIEWS = 12
const VIEW_APART = 0.13
/** Mean squared pixel error above which a pose is not believed. */
const BAD = 9

interface View { matches: Match[]; long: number; look: [number, number, number] }

const EDGE: [number, number][] = [-1, 1].flatMap((sx) => [-1, 1].map((sy): [number, number] => [(sx * MARKER_COLS * MARKER_PITCH) / 2, (sy * MARKER_ROWS * MARKER_PITCH) / 2]))

export class Tracker {
  private detector = new Detector()
  private last: { pose: Pose; at: number; w: number; h: number } | null = null
  private views: View[] = []
  private focal: number
  private learned = 0

  constructor(focal?: number | null) {
    this.focal = focal && focal >= FOCAL_MIN && focal <= FOCAL_MAX ? focal : FOCAL_GUESS
  }

  /** True once the focal length comes from enough different views to be worth remembering. */
  get focalIsLearned() {
    return this.learned >= 6
  }

  /** One frame. Null when the mat is not (well enough) in the picture. `now` in ms. */
  track(grey: Uint8Array | Uint8ClampedArray, w: number, h: number, now: number): Tracked | null {
    const long = Math.max(w, h)
    const seen = this.detector.detect(grey, w, h)
    const last = this.last && now - this.last.at < 400 && this.last.w === w && this.last.h === h ? this.last : null
    // One marker alone can be read as tilted either way; it is only enough to carry on from a pose we already trust.
    if (seen.length < (last ? 1 : 2)) return null
    let matches = toMatches(seen, w, h)
    let f = this.focal * long
    let found = this.locate(matches, f, last?.pose ?? null)
    if (found && seen.length > 3) {
      // Drop markers that disagree with the rest (misread, or on a part of the sheet that curls up).
      const pose = found.pose
      const limit = Math.max(4, found.cost * 6)
      const good = seen.filter((_, i) => cost(pose, f, matches.slice(i * 4, i * 4 + 4)) < limit)
      if (good.length >= 3 && good.length < seen.length) {
        matches = toMatches(good, w, h)
        found = this.locate(matches, f, pose)
      }
    }
    if (!found || found.cost > BAD) return null
    if (this.learn(matches, long, found.pose)) {
      f = this.focal * long
      found = refine(found.pose, f, matches)
    }
    const pose = last ? blend(last.pose, found.pose, this.trust(last.pose, found.pose, f)) : found.pose
    this.last = { pose, at: now, w, h }
    return { pose, focal: this.focal, markers: matches.length / 4, error: Math.sqrt(found.cost) }
  }

  private locate(matches: Match[], f: number, near: Pose | null) {
    const above = (p: Pose) => cameraAt(p)[2] < 0
    const options = [matches.length >= 8 || !near ? poseFromMatches(matches, f) : null, near]
      .filter((p): p is Pose => !!p)
      .map((p) => refine(p, f, matches))
      .filter((r) => Number.isFinite(r.cost) && above(r.pose))
    return options.sort((a, b) => a.cost - b.cost)[0] ?? null
  }

  /** Still hand: average the tremble of the measurements away. Moving hand: follow at once. */
  private trust(from: Pose, to: Pose, f: number): number {
    let moved = 0
    for (const [x, y] of EDGE) {
      const a = project(from, f, x, y)
      const b = project(to, f, x, y)
      // A corner behind the camera says nothing.
      if (a.depth > 0.1 && b.depth > 0.1) moved = Math.max(moved, Math.min(50, Math.hypot(a.u - b.u, a.v - b.v)))
    }
    return Math.min(1, 0.18 + moved * 0.28)
  }

  /** Collect views from different sides; the focal length that explains all of them together is the camera's. */
  private learn(matches: Match[], long: number, pose: Pose): boolean {
    if (matches.length < 24) return false
    const [x, y, z] = cameraAt(pose)
    const n = Math.hypot(x, y, z)
    const look: [number, number, number] = [x / n, y / n, z / n]
    // Seen from straight above, every focal length fits equally well: such a view teaches nothing.
    if (-look[2] > 0.95) return false
    const apart = (v: View) => Math.acos(Math.min(1, v.look[0] * look[0] + v.look[1] * look[1] + v.look[2] * look[2]))
    if (this.views.some((v) => apart(v) < VIEW_APART)) return false
    this.views = [...this.views.slice(-(VIEWS - 1)), { matches, long, look }]
    this.learned = Math.min(VIEWS, this.learned + 1)
    if (this.views.length < 3) return false
    const next = fitFocal(this.views, this.focal)
    const before = this.focal
    // Early estimates rest on a few views: move towards them, not all the way.
    this.focal += (next - this.focal) * Math.min(1, this.views.length / 6)
    return Math.abs(this.focal - before) > 1e-4
  }
}

function fitFocal(views: View[], from: number): number {
  const error = (focal: number) => {
    let sum = 0
    for (const v of views) {
      const start = poseFromMatches(v.matches, focal * v.long)
      if (!start) return Infinity
      sum += refine(start, focal * v.long, v.matches, 5).cost
    }
    return sum / views.length
  }
  // Narrow in on the minimum (golden section, in log scale because zoom is a ratio).
  const g = (Math.sqrt(5) - 1) / 2
  let lo = Math.log(Math.max(FOCAL_MIN, from * 0.7))
  let hi = Math.log(Math.min(FOCAL_MAX, from * 1.4))
  let a = hi - g * (hi - lo)
  let b = lo + g * (hi - lo)
  let ea = error(Math.exp(a))
  let eb = error(Math.exp(b))
  for (let i = 0; i < 11; i++) {
    if (ea < eb) {
      hi = b; b = a; eb = ea
      a = hi - g * (hi - lo); ea = error(Math.exp(a))
    } else {
      lo = a; a = b; ea = eb
      b = lo + g * (hi - lo); eb = error(Math.exp(b))
    }
  }
  return Math.exp((lo + hi) / 2)
}
