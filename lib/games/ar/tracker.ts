// Xây Khối AR — one camera picture in, "the camera is here, as seen from the sheet" out.
// Also learns the camera's zoom (focal length), which browsers do not tell.

import type { Corner } from './anchor'
import { Detector, type Seen } from './detect'
import { PAGE_MM, SHEETS, sheetOf } from './mat'
import { cameraAt, cost, poseFromMatches, project, refine, toMatches, type Match, type Pose } from './pose'

export interface Tracked {
  pose: Pose
  /** Focal length divided by the longer side of the picture. */
  focal: number
  markers: number
  /** Typical distance between where corners should be and where they were seen, in pixels. */
  error: number
  /** Every corner that was believed. */
  corners: Corner[]
  /** Where the corners of the page are in the picture, as parts of its longer side from the middle. */
  page: [number, number][]
}

/** What keeps the sheet from being read. */
export type Snag = 'dark' | 'far' | 'part'
/** Mean grey under which it is too dark, and the side of a marker (pixels) under which the sheet is too far off. */
const DARK = 42
const FAR = 20
export function snagOf(grey: ArrayLike<number>, seen: readonly Seen[], found: boolean): Snag | null {
  if (found) return null
  let sum = 0
  let n = 0
  for (let i = 0; i < grey.length; i += 37) { sum += grey[i]; n++ }
  if (n && sum / n < DARK) return 'dark'
  if (!seen.length) return null
  const side = Math.max(...seen.map(({ corners: [a, b] }) => Math.hypot(a[0] - b[0], a[1] - b[1])))
  return side < FAR ? 'far' : 'part'
}

/** A phone's main camera in video mode, before anything is known. */
export const FOCAL_GUESS = 0.8
const FOCAL_MIN = 0.55
const FOCAL_MAX = 1.5
/** Views kept for learning the focal length, and how different (radians of viewing direction) two of them must be. */
const VIEWS = 12
const VIEW_APART = 0.13
/** Mean squared pixel error above which a pose is not believed. */
const BAD = 9

interface View { matches: Match[]; long: number; look: [number, number, number] }

export class Tracker {
  private detector = new Detector()
  private views: View[] = []
  private focal: number
  /** Markers in the last picture, whether or not they were enough. */
  seen: Seen[] = []

  constructor(focal?: number | null) {
    this.focal = focal && focal >= FOCAL_MIN && focal <= FOCAL_MAX ? focal : FOCAL_GUESS
  }

  /** What it believes stays the best guess, but the views it came from no longer count. */
  relearn() { this.views = [] }

  /** Null when the sheet is not (well enough) in the picture. */
  track(grey: Uint8Array | Uint8ClampedArray, w: number, h: number): Tracked | null {
    const long = Math.max(w, h)
    const seen = oneSheet(this.detector.detect(grey, w, h))
    this.seen = seen
    // One marker alone can be read as tilted either way.
    if (seen.length < 2) return null
    let matches = toMatches(seen, w, h)
    let f = this.focal * long
    let found = locate(matches, f)
    if (found && seen.length > 3) {
      // Drop markers that disagree with the rest (misread, or on a part of the sheet that curls up).
      const { pose, cost: all } = found
      const good = seen.filter((_, i) => cost(pose, f, matches.slice(i * 4, i * 4 + 4)) < Math.max(4, all * 6))
      if (good.length >= 3 && good.length < seen.length) {
        matches = toMatches(good, w, h)
        found = locate(matches, f)
      }
    }
    if (!found || found.cost > BAD) return null
    if (this.learn(matches, long, found.pose)) {
      f = this.focal * long
      found = refine(found.pose, f, matches)
    }
    const size = SHEETS[sheetOf(seen[0].id)].size / 20
    const { pose } = found
    const page = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): [number, number] => { const p = project(pose, this.focal, x * PAGE_MM.w * size, y * PAGE_MM.h * size); return [p.u, p.v] })
    return { page, pose, focal: this.focal, markers: matches.length / 4, error: Math.sqrt(found.cost), corners: matches.map(({ x, y, u, v }) => ({ x, y, u: u / long, v: v / long })) }
  }

  /** Collect views from different sides; the focal length that explains all of them together is the camera's. */
  private learn(matches: Match[], long: number, pose: Pose): boolean {
    if (matches.length < 16) return false
    const [x, y, z] = cameraAt(pose)
    const n = Math.hypot(x, y, z)
    const look: [number, number, number] = [x / n, y / n, z / n]
    // Seen from straight above, every focal length fits equally well: such a view teaches nothing.
    if (-look[2] > 0.95) return false
    const apart = (v: View) => Math.acos(Math.min(1, v.look[0] * look[0] + v.look[1] * look[1] + v.look[2] * look[2]))
    if (this.views.some((v) => apart(v) < VIEW_APART)) return false
    this.views = [...this.views.slice(-(VIEWS - 1)), { matches, long, look }]
    if (this.views.length < 3) return false
    const before = this.focal
    // Early estimates rest on a few views: move towards them, not all the way.
    this.focal += (fitFocal(this.views, before) - before) * Math.min(1, this.views.length / 6)
    return Math.abs(this.focal - before) > 1e-4
  }
}

/** A printed sheet and one on a screen can both be in the picture: the one that shows more markers is the one in use. */
function oneSheet(seen: Seen[]): Seen[] {
  const count = (sheet: number) => seen.filter((s) => sheetOf(s.id) === sheet).length
  const best = SHEETS.reduce((b, _, i) => (count(i) > count(b) ? i : b), 0)
  return seen.filter((s) => sheetOf(s.id) === best)
}

function locate(matches: Match[], f: number): { pose: Pose; cost: number } | null {
  const start = poseFromMatches(matches, f)
  const found = start && refine(start, f, matches)
  return found && Number.isFinite(found.cost) && cameraAt(found.pose)[2] < 0 ? found : null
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
