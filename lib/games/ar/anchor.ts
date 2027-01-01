// Xây Khối AR — tying two worlds together.
//
// The phone's own motion tracking (SLAM) knows where the camera is, but in a world of its own: unknown origin,
// unknown direction, unknown scale, and slowly drifting. The sheet knows exactly where the camera is, but only while it
// is in the picture. Whenever both speak about the same picture, that is a `Sighting`; a handful of them, taken from
// different places, pins one world onto the other. After that the sheet may leave the picture — and each time it comes
// back, the drift collected meanwhile is measured and taken out.
//
// World space: metres, origin in the middle of the sheet, X right and Z down the page, Y up (three.js axes).

import { METRES } from './mat'
import { cameraAt, type Pose } from './pose'

export type Vec3 = [number, number, number]

/** A camera: where it is and how it is turned (row-major camera → world, three.js camera axes). */
export interface Eye { p: Vec3; R: number[] }

/** slam = scale · turn(yaw) · world + t. Both worlds have gravity pointing down, so one angle is enough. */
export interface Anchor { yaw: number; scale: number; t: Vec3 }

export interface Sighting { sheet: Eye; slam: Eye; at: number }

/** From the sheet's pose (camera = R · sheet + t, z into the floor) to a camera in world space. */
export function eyeFromSheet(pose: Pose): Eye {
  const [x, y, z] = cameraAt(pose)
  const { R } = pose
  // World axes written in sheet axes: X = x, Y = -z, Z = y. Camera axes: three.js looks along -Z with Y up.
  return {
    p: [x * METRES, -z * METRES, y * METRES],
    R: [R[0], -R[3], -R[6], -R[2], R[5], R[8], R[1], -R[4], -R[7]],
  }
}

export function eyeFromQuaternion(p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number; w: number }): Eye {
  const { x, y, z, w } = q
  return {
    p: [p.x, p.y, p.z],
    R: [
      1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
      2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
      2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
    ],
  }
}

const turned = (yaw: number, [x, y, z]: Vec3): Vec3 => {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [c * x + s * z, y, -s * x + c * z]
}

/** Where a camera of the SLAM world stands in ours. */
export function toWorld(a: Anchor, eye: Eye): Eye {
  const shifted: Vec3 = [(eye.p[0] - a.t[0]) / a.scale, (eye.p[1] - a.t[1]) / a.scale, (eye.p[2] - a.t[2]) / a.scale]
  const { R } = eye
  const columns = [0, 1, 2].map((c) => turned(-a.yaw, [R[c], R[3 + c], R[6 + c]]))
  return { p: turned(-a.yaw, shifted), R: [0, 1, 2].flatMap((r) => columns.map((col) => col[r])) }
}

/** Turn about the vertical that best takes sheet directions to SLAM directions, and how level the sheet looks (degrees). */
function yawOf(s: Sighting): { yaw: number; tilt: number } {
  const A = s.slam.R
  const B = s.sheet.R
  const at = (r: number, c: number) => A[r * 3] * B[c * 3] + A[r * 3 + 1] * B[c * 3 + 1] + A[r * 3 + 2] * B[c * 3 + 2]
  return { yaw: Math.atan2(at(0, 2) - at(2, 0), at(0, 0) + at(2, 2)), tilt: (Math.acos(Math.min(1, Math.max(-1, at(1, 1)))) * 180) / Math.PI }
}

/** How far apart the camera positions are, in metres: the longest side of their bounding box. */
export function spread(sightings: Sighting[]): number {
  return Math.max(0, ...[0, 1, 2].map((i) => {
    const all = sightings.map((s) => s.sheet.p[i])
    return Math.max(...all) - Math.min(...all)
  }))
}

/** Best anchor for these sightings. With `scale` given it is kept; without, it is measured (needs distance between them). */
export function fitAnchor(sightings: Sighting[], scale?: number): { anchor: Anchor; tilt: number; error: number } | null {
  const n = sightings.length
  if (!n) return null
  let sin = 0
  let cos = 0
  let tilt = 0
  for (const s of sightings) {
    const y = yawOf(s)
    sin += Math.sin(y.yaw)
    cos += Math.cos(y.yaw)
    tilt += y.tilt / n
  }
  const yaw = Math.atan2(sin, cos)
  const mean = (pick: (s: Sighting) => Vec3): Vec3 => {
    const sum: Vec3 = [0, 0, 0]
    for (const s of sightings) pick(s).forEach((v, i) => { sum[i] += v / n })
    return sum
  }
  const a = sightings.map((s) => turned(yaw, s.sheet.p))
  const ma = turned(yaw, mean((s) => s.sheet.p))
  const mb = mean((s) => s.slam.p)
  let k = scale ?? 0
  if (scale === undefined) {
    let up = 0
    let down = 0
    sightings.forEach((s, j) => {
      for (let i = 0; i < 3; i++) {
        up += (a[j][i] - ma[i]) * (s.slam.p[i] - mb[i])
        down += (a[j][i] - ma[i]) ** 2
      }
    })
    k = up / down
    if (!(k > 0.01 && k < 1000)) return null
  }
  const t: Vec3 = [mb[0] - k * ma[0], mb[1] - k * ma[1], mb[2] - k * ma[2]]
  let error = 0
  sightings.forEach((s, j) => { error += Math.hypot(...[0, 1, 2].map((i) => (s.slam.p[i] - k * a[j][i] - t[i]) / k)) / n })
  return { anchor: { yaw, scale: k, t }, tilt, error }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** How far the sheet's place moved between two anchors: metres on the floor and up, degrees about the vertical. */
export function drift(from: Anchor, to: Anchor): { metres: number; degrees: number } {
  // The SLAM point where the sheet is now, looked up in the old world: it should have been the origin.
  const p = toWorld(from, { p: to.t, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }).p
  return { metres: Math.hypot(...p), degrees: Math.abs((wrap(to.yaw - from.yaw) * 180) / Math.PI) }
}

export function mix(from: Anchor, to: Anchor, k: number): Anchor {
  return {
    yaw: from.yaw + wrap(to.yaw - from.yaw) * k,
    scale: from.scale + (to.scale - from.scale) * k,
    t: [0, 1, 2].map((i) => from.t[i] + (to.t[i] - from.t[i]) * k) as Vec3,
  }
}

/** Nobody carries a phone faster than this (metres per second); the slack covers a jerk of the hand. */
const TOP_SPEED = 4
const SLACK = 0.35

/**
 * Now and then the engine puts the camera metres away from one picture to the next, and goes on as if nothing happened.
 * The house would fly off with it, so such a leap is taken out of everything the engine says from then on. Turning is
 * left alone: that comes from the gyroscope. Leaps while it says it is lost are kept: that is it finding its place again.
 */
export class Bridge {
  private last: { p: Vec3; at: number; steady: boolean } | null = null
  private off: Vec3 = [0, 0, 0]
  leaps = 0

  /** `scale`: units of the SLAM world per metre, unknown until the sheet has been scanned. */
  pass(eye: Eye, at: number, steady: boolean, scale: number | null): Eye {
    const { last } = this
    this.last = { p: eye.p, at, steady }
    if (last?.steady && steady && scale) {
      const step = eye.p.map((v, i) => v - last.p[i])
      if (Math.hypot(...step) / scale > SLACK + (TOP_SPEED * (at - last.at)) / 1000) {
        this.off = [this.off[0] + step[0], this.off[1] + step[1], this.off[2] + step[2]]
        this.leaps++
      }
    }
    return { p: [eye.p[0] - this.off[0], eye.p[1] - this.off[1], eye.p[2] - this.off[2]], R: eye.R }
  }
}

/** The camera has to travel this far around the sheet before the scale of the SLAM world can be trusted. */
export const SCAN_METRES = 0.25
const SCAN_COUNT = 14
/** Out of the picture for longer than this starts a new visit. */
const VISIT_GAP = 1000
/** Away for longer than this makes the next correction worth reporting. */
const AWAY = 3000
/** Sightings of a new visit before the drift is called measured: the first ones may catch the engine still finding its feet. */
const REPORT_AFTER = 6
const KEEP = 90
/** Faster than this (metres per second) the picture smears and the engine lags behind: what it says then is not evidence. */
const TOO_FAST = 0.6
/** The place is taken from the last moments only; the scale, which hardly changes, from the whole visit. */
const RECENT = 2500
/** A scale is believed when the sightings agree with it to this part of the distance walked. */
const AGREE = 0.05
/** Scanning and still no agreement after this many ms: better a rough start than none. */
const PATIENCE = 20000

export interface Return { awaySeconds: number; metres: number; degrees: number }

/** Keeps the anchor up to date from a stream of sightings. */
export class Anchoring {
  /** What to draw with: glides towards `target`, so a correction does not look like a jump. */
  current: Anchor | null = null
  private target: Anchor | null = null
  private visit: Sighting[] = []
  private count = 0
  private startedAt = 0
  private last: Sighting | null = null
  /** The anchor as it was when the sheet came back into view, until the drift has been reported. */
  private before: { anchor: Anchor; away: number } | null = null
  /** Degrees between the sheet and level ground, as of the last fit. */
  tilt = 0
  onReturn: (r: Return) => void = () => undefined

  /** 0..1 while scanning the sheet for the first time. */
  get progress(): number {
    return this.target ? 1 : Math.min(0.99, spread(this.visit) / SCAN_METRES, this.visit.length / SCAN_COUNT)
  }

  /** `settled` false: the camera's zoom just changed, older sightings were measured with a wrong ruler. */
  add(s: Sighting, settled = true) {
    const last = this.last
    const gap = last ? s.at - last.at : Infinity
    this.last = s
    if (!settled) this.visit = []
    if (gap > VISIT_GAP) {
      // While scanning, looking away for a moment costs nothing: the SLAM world has hardly drifted yet.
      if (this.target) {
        this.visit = []
        // A report still owed stays owed: the engine often stumbles just as the sheet comes back.
        if (gap > AWAY) this.before ??= { anchor: this.target, away: gap }
      }
      this.count = 0
    }
    if (last && gap < 500 && apart(last, s) > Math.max(0.03, (TOO_FAST * gap) / 1000)) return
    this.count++
    if (!this.visit.length) this.startedAt = s.at
    // Standing still, the newest picture replaces the last one: a hundred copies of one place would outvote the rest.
    const newest = this.visit[this.visit.length - 1]
    if (newest && this.visit.length > 3 && apart(newest, s) < 0.012) this.visit[this.visit.length - 1] = s
    else this.visit.push(s)
    if (this.visit.length > KEEP) this.visit.splice(1, 1)
    this.fit(s)
  }

  private fit(newest: Sighting) {
    const walked = spread(this.visit)
    const wide = walked >= SCAN_METRES && this.visit.length >= SCAN_COUNT
    const whole = wide ? fitAnchor(this.visit) : null
    const agrees = !!whole && (whole.error < walked * AGREE || (!this.target && newest.at - this.startedAt > PATIENCE))
    let found = agrees ? whole : null
    if (this.target) {
      const recent = this.visit.filter((s) => newest.at - s.at < RECENT)
      if (this.count < 4 || !recent.length) return
      found = fitAnchor(recent, found?.anchor.scale ?? this.target.scale)
    }
    if (!found) return
    this.tilt = found.tilt
    if (this.before && this.count >= REPORT_AFTER) {
      const { anchor, away } = this.before
      this.before = null
      this.onReturn({ awaySeconds: away / 1000, ...drift(anchor, found.anchor) })
    }
    if (this.target) {
      // From standing height the sheet is read to a few centimetres: do not pass that tremble on to the house. Every
      // reading gives a slightly different scale as well, which alone would keep the walls moving.
      const off = drift(this.target, found.anchor)
      if (off.metres < 0.008 + 0.012 * Math.hypot(...newest.sheet.p) && off.degrees < 0.6 && Math.abs(found.anchor.scale / this.target.scale - 1) < 0.02) return
    }
    this.target = found.anchor
    this.current ??= found.anchor
  }

  /** Once per drawn frame. */
  glide(dtMs: number): Anchor | null {
    if (this.current && this.target) {
      // A few centimetres are put right so slowly that nobody sees it happen; a house in the wrong place comes back at once.
      const far = drift(this.current, this.target).metres > 0.2
      this.current = mix(this.current, this.target, 1 - Math.exp(-dtMs / (far ? 180 : 700)))
    }
    return this.current
  }

  reset() {
    this.current = null
    this.target = null
    this.before = null
    this.last = null
    this.visit = []
    this.count = 0
  }
}

const apart = (a: Sighting, b: Sighting) => Math.hypot(...[0, 1, 2].map((i) => a.sheet.p[i] - b.sheet.p[i]))
