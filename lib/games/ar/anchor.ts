// Xây Khối AR — tying two worlds together.
//
// The phone's own motion tracking (SLAM) knows where the camera is, but in a world of its own: unknown origin,
// unknown direction, unknown scale, and slowly drifting. The sheet knows exactly where the camera is, but only while it
// is in the picture. Whenever both speak about the same picture, that is a `Sighting`; a handful of them, taken from
// different places, pins one world onto the other. After that the sheet may leave the picture — and each time it comes
// back, the drift collected meanwhile is measured and taken out.
//
// One picture of a small sheet says precisely where the sheet is *on the screen*, but only roughly how far away it is and
// how it is tilted. So the pin is not worked out from camera positions alone: the last step moves the sheet about in the
// SLAM world until its printed corners land where they were seen, in all the pictures at once (`polish`).
//
// World space: metres, origin in the middle of the sheet, X right and Z down the page, Y up (three.js axes).

import { METRES } from './mat'
import { cameraAt, multiply, rotation, solve, transpose, type Pose } from './pose'

export type Vec3 = [number, number, number]

/** A camera: where it is and how it is turned (row-major camera → world, three.js camera axes). */
export interface Eye { p: Vec3; R: number[] }

/** slam = scale · R · world + t. Gravity points down in both worlds, but tables are not level and sensors not perfect. */
export interface Anchor { R: number[]; scale: number; t: Vec3 }

/** A printed corner (centimetres on the sheet) and where it was seen, from the picture's centre, in long sides of the picture. */
export interface Corner { x: number; y: number; u: number; v: number }
export interface Sighting { sheet: Eye; slam: Eye; at: number; corners?: readonly Corner[] }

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

/** A turn about the vertical, and nothing else. */
export const level = (yaw: number): number[] => [Math.cos(yaw), 0, Math.sin(yaw), 0, 1, 0, -Math.sin(yaw), 0, Math.cos(yaw)]
/** Which way an anchor is turned about the vertical. */
export const headingOf = ({ R }: Pick<Anchor, 'R'>) => Math.atan2(R[2] - R[6], R[0] + R[8])

const apply = (R: readonly number[], [x, y, z]: readonly number[]): Vec3 => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z]
const DEG = 180 / Math.PI

/** Where a camera of the SLAM world stands in ours. */
export function toWorld(a: Anchor, eye: Eye): Eye {
  const shifted: Vec3 = [(eye.p[0] - a.t[0]) / a.scale, (eye.p[1] - a.t[1]) / a.scale, (eye.p[2] - a.t[2]) / a.scale]
  const back = transpose(a.R)
  return { p: apply(back, shifted), R: multiply(back, eye.R) }
}

/** Turn about the vertical that best takes sheet directions to SLAM directions, and how level the sheet looks (degrees). */
function yawOf(s: Sighting): { yaw: number; tilt: number } {
  const A = s.slam.R
  const B = s.sheet.R
  const at = (r: number, c: number) => A[r * 3] * B[c * 3] + A[r * 3 + 1] * B[c * 3 + 1] + A[r * 3 + 2] * B[c * 3 + 2]
  return { yaw: Math.atan2(at(0, 2) - at(2, 0), at(0, 0) + at(2, 2)), tilt: Math.acos(Math.min(1, Math.max(-1, at(1, 1)))) * DEG }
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
  const R = level(Math.atan2(sin, cos))
  const mean = (pick: (s: Sighting) => Vec3): Vec3 => {
    const sum: Vec3 = [0, 0, 0]
    for (const s of sightings) pick(s).forEach((v, i) => { sum[i] += v / n })
    return sum
  }
  const a = sightings.map((s) => apply(R, s.sheet.p))
  const ma = apply(R, mean((s) => s.sheet.p))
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
  return { anchor: { R, scale: k, t }, tilt, error }
}

/** How sure the parts of a fit are before looking at any picture. */
export interface Trust {
  /** Degrees the sheet may lie off level ground: a table a good deal, a floor hardly. */
  tilt: number
  /** Part by which the scale may differ from the one it starts with. */
  scale: number
}
/** A corner is found to about this part of the picture's long side; further off than `HUBER` of these it counts less and less. */
const SHARP = 0.0008
const HUBER = 2.5
/** Pictures taken one after the other share their mistakes: however many there are, they count as this many. */
const WITNESSES = 8
/** Pictures looked at per fit, spread over the visit, and rounds of improvement: this runs between two frames. */
const PICTURES = 20
const ROUNDS = 5

const U = new Float64Array(7)
const V = new Float64Array(7)

/** Turns and moves the sheet in the SLAM world until its corners land where they were seen (Gauss–Newton). */
export function polish(start: Anchor, sightings: readonly Sighting[], focal: number, trust: Trust, weigh: (s: Sighting) => number = () => 1): Anchor {
  const all = sightings.filter((s) => s.corners?.length)
  const every = Math.max(1, all.length / PICTURES)
  // Counted from the newest one, which must not be missing.
  const seen = Array.from({ length: Math.min(PICTURES, all.length) }, (_, i) => all[all.length - 1 - Math.floor(i * every)]).map((s) => ({ s, w: weigh(s), back: transpose(s.slam.R) }))
  const total = seen.reduce((n, x) => n + x.w, 0)
  if (!(total > 0)) return start
  const many = Math.min(1, WITNESSES / total) / (SHARP * SHARP)
  const firm = 1 / (trust.tilt / DEG) ** 2
  const k0 = start.scale
  let a = start
  for (let round = 0; round < ROUNDS; round++) {
    // Turn about x, y, z; scale; shift in metres along x, y, z. Only the upper half is filled in, then mirrored.
    const A = Array.from({ length: 7 }, () => new Array<number>(7).fill(0))
    const b = new Array<number>(7).fill(0)
    const { R, scale: k, t } = a
    for (const { s, w, back: B } of seen) {
      const corners = s.corners ?? []
      const [ox, oy, oz] = apply(B, [t[0] - s.slam.p[0], t[1] - s.slam.p[1], t[2] - s.slam.p[2]])
      for (const c of corners) {
        // The corner in the SLAM world from the sheet's middle, then as seen by the camera (which looks along -Z).
        const x = c.x * METRES
        const z = c.y * METRES
        const qx = R[0] * x + R[2] * z
        const qy = R[3] * x + R[5] * z
        const qz = R[6] * x + R[8] * z
        const sx = B[0] * qx + B[1] * qy + B[2] * qz
        const sy = B[3] * qx + B[4] * qy + B[5] * qz
        const sz = B[6] * qx + B[7] * qy + B[8] * qz
        const cx = sx * k + ox
        const cy = sy * k + oy
        const far = -sz * k - oz
        if (far < 0.01 * k) continue
        const eu = c.u - (focal * cx) / far
        const ev = c.v + (focal * cy) / far
        const off = Math.sqrt(eu * eu + ev * ev) / SHARP
        const weight = (w * many * (off > HUBER ? HUBER / off : 1)) / corners.length
        const g = (focal * k) / (far * far)
        // How the corner moves in the picture for each of the seven, `d` being how it moves before the camera.
        const put = (i: number, dx: number, dy: number, dz: number) => {
          U[i] = g * (dx * far + cx * dz)
          V[i] = -g * (dy * far + cy * dz)
        }
        put(0, B[2] * qy - B[1] * qz, B[5] * qy - B[4] * qz, B[8] * qy - B[7] * qz)
        put(1, B[0] * qz - B[2] * qx, B[3] * qz - B[5] * qx, B[6] * qz - B[8] * qx)
        put(2, B[1] * qx - B[0] * qy, B[4] * qx - B[3] * qy, B[7] * qx - B[6] * qy)
        put(3, sx, sy, sz)
        put(4, B[0], B[3], B[6])
        put(5, B[1], B[4], B[7])
        put(6, B[2], B[5], B[8])
        for (let i = 0; i < 7; i++) {
          b[i] += weight * (U[i] * eu + V[i] * ev)
          for (let j = i; j < 7; j++) A[i][j] += weight * (U[i] * U[j] + V[i] * V[j])
        }
      }
    }
    for (let i = 0; i < 7; i++) for (let j = 0; j < i; j++) A[i][j] = A[j][i]
    // Unless the pictures say otherwise, the sheet lies level and the scale is what it was. (1, 4, 7: where "up" points.)
    A[0][0] += firm
    A[2][2] += firm
    b[0] += firm * -R[7]
    b[2] += firm * R[1]
    A[3][3] += 1 / trust.scale ** 2
    b[3] += Math.log(k0 / k) / trust.scale ** 2
    for (let i = 4; i < 7; i++) A[i][i] += 1
    const d = solve(A, b)
    if (!d || d.some((v) => !Number.isFinite(v))) return a
    a = { R: multiply(rotation(d.slice(0, 3)), R), scale: k * Math.exp(Math.max(-0.2, Math.min(0.2, d[3]))), t: [t[0] + d[4] * k, t[1] + d[5] * k, t[2] + d[6] * k] }
    if (Math.hypot(...d) < 2e-5) break
  }
  return a
}

/** Degrees between the sheet and level ground. */
export const tiltOf = (a: Anchor) => Math.acos(Math.min(1, Math.max(-1, a.R[4]))) * DEG

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** How far the sheet's place moved between two anchors: metres on the floor and up, degrees about the vertical. */
export function drift(from: Anchor, to: Anchor): { metres: number; degrees: number } {
  // The SLAM point where the sheet is now, looked up in the old world: it should have been the origin.
  const p = toWorld(from, { p: to.t, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }).p
  return { metres: Math.hypot(...p), degrees: Math.abs(wrap(headingOf(to) - headingOf(from)) * DEG) }
}

/** The furthest any point within a forearm's length of the sheet moved, in metres: what the eye notices. */
export function shift(from: Anchor, to: Anchor): number {
  const slam = (a: Anchor, x: number, z: number) => apply(a.R, [x, 0, z]).map((v, i) => (v * a.scale + a.t[i]) / from.scale)
  return Math.max(...[[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].map(([x, z]) => {
    const [a, b] = [slam(from, x, z), slam(to, x, z)]
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  }))
}

/** The turn that takes one rotation to the other, as an axis times an angle. */
function between(from: readonly number[], to: readonly number[]): number[] {
  const D = multiply([...to], transpose([...from]))
  const cos = Math.min(1, Math.max(-1, (D[0] + D[4] + D[8] - 1) / 2))
  const angle = Math.acos(cos)
  if (angle < 1e-9) return [0, 0, 0]
  const axis = [D[7] - D[5], D[2] - D[6], D[3] - D[1]]
  const n = Math.hypot(...axis)
  // Half a turn exactly: about the vertical, which is the only way sheets get turned that far.
  return n < 1e-9 ? [0, angle, 0] : axis.map((v) => (v / n) * angle)
}

export function mix(from: Anchor, to: Anchor, k: number): Anchor {
  return {
    R: multiply(rotation(between(from.R, to.R).map((v) => v * k)), from.R),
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
/** Older sightings of a visit fade (ms): the SLAM world may have slipped since. */
const FADE = 2500
/** A fit that leaves the newest picture this far off (metres), so many times in a row, holds on to a world that has slipped. */
const SLIP = { off: 0.008, times: 3 }
/** With nothing but one's own movement to go by, the scale of a first scan is this sure. */
const FIRST_SCALE = 0.05
const LATER_SCALE = 0.01
/**
 * Starting at once: held over the sheet for a moment is enough to put the board on it. How big the engine's world is can
 * only be guessed by then (`guess`), which nobody sees as long as the sheet is in the
 * picture, for the place is taken anew several times a second; it is put right while the player moves about and plays.
 */
const QUICK = { count: 6, ms: 450, /** The engine changes its mind about the size in its first moments: what was seen longer ago than this (ms) says nothing about it. */ fresh: 6000, /** As sure of the scale as the phone has moved little: between these. */ least: 0.02, most: 0.25, /** Enough to be sure of it. */ enough: 10 }
/** What the pins are used for: a board on a table, or a house on the floor. */
export const ON_TABLE: Ground = { tilt: 2.5, still: 0.0015, per: 0.002 }
export const ON_FLOOR: Ground = { tilt: 0.15, still: 0.004, per: 0.005 }
/** `tilt`: see `Trust`. Corrections smaller than `still` metres, and `per` more for each metre between camera and sheet, are left alone. */
export interface Ground { tilt: number; still: number; per: number }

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
  /** Since when the fits and the newest pictures disagree, and how often in a row. */
  private slip = { since: 0, times: 0 }
  /** The anchor as it was when the sheet came back into view, until the drift has been reported. */
  private before: { anchor: Anchor; away: number } | null = null
  pinned = false
  /** Where it is gliding to. */
  get goal(): Anchor | null { return this.target }
  /** Degrees between the sheet and level ground, as of the last fit. */
  tilt = 0
  /** Focal length over the picture's long side; the corners mean nothing without it. */
  focal: number | null = null
  /** Typical distance between where the sheet is drawn and where it is seen, in metres on the table. */
  miss = 0
  /** The scale has been measured, not guessed. */
  sure = false
  /** Units of the SLAM world per metre, if somebody has an idea. */
  guess: number | null = null
  /** And it was measured, before the board was taken up again. */
  known = false

  constructor(private ground: Ground = ON_FLOOR, /** Do not wait for the walk past the sheet. */ private quick = false) {}

  /** Enough pictures of this visit to believe what the pin says. */
  get settled() { return this.count > 30 }

  onReturn: (r: Return) => void = () => undefined

  /** 0..1 while scanning the sheet for the first time. */
  get progress(): number {
    if (this.target) return 1
    if (this.quick && this.guess) return this.visit.length ? Math.min(0.99, this.count / QUICK.count, ((this.last?.at ?? 0) - this.startedAt) / QUICK.ms) : 0
    return Math.min(0.99, spread(this.visit) / SCAN_METRES, this.visit.length / SCAN_COUNT)
  }

  /** `settled` false: the camera's zoom just changed, older sightings were measured with a wrong ruler. */
  add(s: Sighting, settled = true) {
    if (this.pinned) return
    const last = this.last
    const gap = last ? s.at - last.at : Infinity
    this.last = s
    if (!settled) this.visit = []
    if (gap > VISIT_GAP) {
      // While scanning, looking away for a moment costs nothing: the SLAM world has hardly drifted yet.
      if (this.target && this.sure) {
        this.visit = []
        // A report still owed stays owed: the engine often stumbles just as the sheet comes back.
        if (gap > AWAY) this.before ??= { anchor: this.target, away: gap }
      }
      this.count = 0
      if (!this.target) this.startedAt = s.at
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

  private fit(newest: Sighting): void {
    if (this.target && !this.sure) this.visit = this.visit.filter((s) => newest.at - s.at < QUICK.fresh)
    const walked = spread(this.visit)
    const wide = walked >= SCAN_METRES && this.visit.length >= (this.quick ? QUICK.enough : SCAN_COUNT)
    const whole = wide ? fitAnchor(this.visit) : null
    const agrees = !!whole && (whole.error < walked * AGREE || (!this.target && newest.at - this.startedAt > PATIENCE))
    let found = agrees ? whole : null
    const begun = !!this.target
    if (agrees) this.sure = true
    else if (!this.target && this.quick) found = this.begin(newest)
    if (this.target) {
      const recent = this.visit.filter((s) => newest.at - s.at < RECENT)
      if (this.count < 4 || !recent.length) return
      found = fitAnchor(recent, found?.anchor.scale ?? this.target.scale)
    }
    if (!found) return
    if (this.focal) {
      const old = this.target
      // Anything the old pin knew about the tilt is still true, unless the sheet was moved.
      const anchor = polish(found.anchor, this.visit, this.focal, { tilt: this.ground.tilt, scale: !this.sure ? Math.min(QUICK.most, Math.max(QUICK.least, walked)) : begun ? LATER_SCALE : FIRST_SCALE }, (s) => Math.exp((s.at - newest.at) / FADE))
      const off = newest.corners ? missed(anchor, newest, this.focal) : 0
      if (off < SLIP.off) this.slip.times = 0
      else if (!this.slip.times++) this.slip.since = newest.at
      if (old && this.slip.times >= SLIP.times) {
        // What was seen before the slip would only keep dragging the board back.
        this.slip.times = 0
        const since = this.visit.filter((s) => s.at >= this.slip.since)
        if (since.length < this.visit.length) {
          this.visit = since
          return this.fit(newest)
        }
      }
      found = { ...found, anchor, tilt: newest.corners ? tiltOf(anchor) : found.tilt }
      if (this.current) this.miss += (missed(this.current, newest, this.focal) - this.miss) * 0.4
    }
    this.tilt = found.tilt
    if (this.before && this.count >= REPORT_AFTER) {
      const { anchor, away } = this.before
      this.before = null
      this.onReturn({ awaySeconds: away / 1000, ...drift(anchor, found.anchor) })
    }
    if (this.target) {
      // A trembling reading must not make the board tremble, and every reading gives a slightly different scale as well,
      // which alone would keep the walls moving.
      if (shift(this.target, found.anchor) < this.ground.still + this.ground.per * Math.hypot(...newest.sheet.p)) return
    }
    this.target = found.anchor
    this.current ??= found.anchor
  }

  /** The first place for the board, before its scale is known for certain. */
  private begin(newest: Sighting) {
    if (!this.guess || this.count < QUICK.count || newest.at - this.startedAt < QUICK.ms) return null
    return fitAnchor(this.visit.filter((s) => newest.at - s.at < RECENT), this.guess)
  }

  /** Put there by hand: whatever is read from a sheet no longer counts. */
  pin(a: Anchor) {
    this.target = a
    this.current ??= a
    this.pinned = true
    this.sure = false
  }

  /** Once per drawn frame. */
  glide(dtMs: number): Anchor | null {
    if (this.current && this.target) {
      // A few millimetres are put right so slowly that nobody sees it happen; centimetres off the sheet, it hurries.
      const far = Math.min(1, Math.max(0, shift(this.current, this.target) - 0.01) / 0.05)
      this.current = mix(this.current, this.target, 1 - Math.exp(-dtMs / (700 - 450 * far)))
    }
    return this.current
  }

  reset() {
    const scale = this.target?.scale ?? null
    this.pinned = false
    this.current = null
    this.target = null
    this.before = null
    this.last = null
    this.visit = []
    this.count = 0
    this.slip = { since: 0, times: 0 }
    // Of the same world: how big it is does not change with the place of the board.
    if (this.sure && scale) {
      this.known = true
      this.guess = scale
    }
    this.sure = false
  }
}

/** How far from its corners the sheet is drawn with this pin, in metres. */
function missed(a: Anchor, s: Sighting, focal: number): number {
  const eye = toWorld(a, s.slam)
  const back = transpose(eye.R)
  let sum = 0
  for (const c of s.corners ?? []) {
    const cam = apply(back, [c.x * METRES - eye.p[0], -eye.p[1], c.y * METRES - eye.p[2]])
    sum += (Math.hypot(c.u + (focal * cam[0]) / cam[2], c.v - (focal * cam[1]) / cam[2]) * -cam[2]) / focal
  }
  return sum / (s.corners?.length || 1)
}

const apart = (a: Sighting, b: Sighting) => Math.hypot(...[0, 1, 2].map((i) => a.sheet.p[i] - b.sheet.p[i]))
