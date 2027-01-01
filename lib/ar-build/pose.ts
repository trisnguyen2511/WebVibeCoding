// Bàn Xây AR — from marker corners to "where is the camera". Pure maths, no DOM.
//
// Mat space: cells, x right, y down the page, z into the table. Camera space: x right, y down, z forward.
// A pose turns the first into the second: camera = R · mat + t.

import { markerCorners } from './mat'
import type { Point, Seen } from './detect'

export interface Pose {
  /** Row-major 3×3. */
  R: number[]
  t: [number, number, number]
}

/** One mat corner (mat x, mat y) and where it was seen, in pixels from the picture's centre. */
export interface Match { x: number; y: number; u: number; v: number }

export const toMatches = (seen: Seen[], w: number, h: number): Match[] =>
  seen.flatMap((s) => markerCorners(s.id).map(([x, y], i) => ({ x, y, u: s.corners[i][0] - w / 2, v: s.corners[i][1] - h / 2 })))

/** Solve A·x = b in place (Gauss with pivoting). Null when there is no single answer. */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length
  for (let i = 0; i < n; i++) {
    let pivot = i
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[pivot][i])) pivot = r
    if (Math.abs(A[pivot][i]) < 1e-12) return null
    ;[A[i], A[pivot]] = [A[pivot], A[i]]
    ;[b[i], b[pivot]] = [b[pivot], b[i]]
    for (let r = i + 1; r < n; r++) {
      const k = A[r][i] / A[i][i]
      if (!k) continue
      for (let c = i; c < n; c++) A[r][c] -= k * A[i][c]
      b[r] -= k * b[i]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]
    x[i] = s / A[i][i]
  }
  return x
}

/** Least-squares mat → picture homography (row-major, last entry 1), in units of `scale` pixels. */
export function homography(matches: Match[], scale: number): number[] | null {
  const A = Array.from({ length: 8 }, () => new Array<number>(8).fill(0))
  const b = new Array<number>(8).fill(0)
  const add = (row: number[], rhs: number) => {
    for (let i = 0; i < 8; i++) {
      if (!row[i]) continue
      for (let j = 0; j < 8; j++) A[i][j] += row[i] * row[j]
      b[i] += row[i] * rhs
    }
  }
  for (const { x, y, u, v } of matches) {
    const U = u / scale
    const V = v / scale
    add([x, y, 1, 0, 0, 0, -U * x, -U * y], U)
    add([0, 0, 0, x, y, 1, -V * x, -V * y], V)
  }
  const h = solve(A, b)
  return h && [...h, 1]
}

/** First guess of the pose straight from the homography; `f` in pixels. */
export function poseFromMatches(matches: Match[], f: number): Pose | null {
  const H = homography(matches, f)
  if (!H) return null
  const a = [H[0], H[3], H[6]]
  const b = [H[1], H[4], H[7]]
  const la = Math.hypot(a[0], a[1], a[2])
  const lb = Math.hypot(b[0], b[1], b[2])
  if (!(la > 1e-9) || !(lb > 1e-9)) return null
  const k = 2 / (la + lb)
  // Share the error between the two axes, so neither is favoured.
  const ua = a.map((v) => v / la)
  const ub = b.map((v) => v / lb)
  const sum = unit([ua[0] + ub[0], ua[1] + ub[1], ua[2] + ub[2]])
  const c = unit(crossOf(ua, ub))
  const side = crossOf(c, sum)
  const s = Math.SQRT1_2
  const r1 = sum.map((v, i) => (v - side[i]) * s)
  const r2 = sum.map((v, i) => (v + side[i]) * s)
  const r3 = crossOf(r1, r2)
  return { R: [r1[0], r2[0], r3[0], r1[1], r2[1], r3[1], r1[2], r2[2], r3[2]], t: [H[2] * k, H[5] * k, k] }
}

const crossOf = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: number[]) => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1
  return a.map((v) => v / n)
}

/** Rotation matrix of a turn of |w| radians about w. */
export function rotation(w: number[]): number[] {
  const a = Math.hypot(w[0], w[1], w[2])
  if (a < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1]
  const [x, y, z] = [w[0] / a, w[1] / a, w[2] / a]
  const c = Math.cos(a)
  const s = Math.sin(a)
  const k = 1 - c
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k]
}

/** The inverse of `rotation`. */
export function rotationVector(R: number[]): number[] {
  const a = Math.acos(Math.min(1, Math.max(-1, (R[0] + R[4] + R[8] - 1) / 2)))
  if (a < 1e-9) return [0, 0, 0]
  const k = a / (2 * Math.sin(a))
  return [(R[7] - R[5]) * k, (R[2] - R[6]) * k, (R[3] - R[1]) * k]
}

export const multiply = (A: number[], B: number[]) => {
  const out = new Array<number>(9)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]
  return out
}
export const transpose = (A: number[]) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]]

export function project(pose: Pose, f: number, x: number, y: number, z = 0): { u: number; v: number; depth: number } {
  const { R, t } = pose
  const X = R[0] * x + R[1] * y + R[2] * z + t[0]
  const Y = R[3] * x + R[4] * y + R[5] * z + t[1]
  const Z = R[6] * x + R[7] * y + R[8] * z + t[2]
  return { u: (f * X) / Z, v: (f * Y) / Z, depth: Z }
}

/** Distance in pixels beyond which a corner counts less and less. */
const HUBER = 1.5

const robust = (e2: number) => (e2 <= HUBER * HUBER ? e2 : 2 * HUBER * Math.sqrt(e2) - HUBER * HUBER)

/** Mean robust squared error in pixels². */
export function cost(pose: Pose, f: number, matches: Match[]): number {
  let sum = 0
  for (const m of matches) {
    const p = project(pose, f, m.x, m.y)
    if (p.depth <= 0.01) return Infinity
    sum += robust((p.u - m.u) ** 2 + (p.v - m.v) ** 2)
  }
  return sum / matches.length
}

/** Nudge a pose until the corners land where they were seen (Levenberg–Marquardt). */
export function refine(start: Pose, f: number, matches: Match[], steps = 8): { pose: Pose; cost: number } {
  let pose = start
  let now = cost(pose, f, matches)
  let damp = 1e-4
  for (let step = 0; step < steps; step++) {
    if (!Number.isFinite(now)) break
    const A = Array.from({ length: 6 }, () => new Array<number>(6).fill(0))
    const b = new Array<number>(6).fill(0)
    const { R, t } = pose
    for (const m of matches) {
      const px = R[0] * m.x + R[1] * m.y
      const py = R[3] * m.x + R[4] * m.y
      const pz = R[6] * m.x + R[7] * m.y
      const X = px + t[0]
      const Y = py + t[1]
      const iz = 1 / (pz + t[2])
      const eu = m.u - f * X * iz
      const ev = m.v - f * Y * iz
      const e = Math.hypot(eu, ev)
      const k = e <= HUBER ? 1 : HUBER / e
      const fz = f * iz
      const ax = -fz * X * iz
      const ay = -fz * Y * iz
      // Rows of d(u,v)/d(turn, shift), the turn being about the mat's own centre.
      const ju = [ax * py, fz * pz - ax * px, -fz * py, fz, 0, ax]
      const jv = [-fz * pz + ay * py, -ay * px, fz * px, 0, fz, ay]
      for (let i = 0; i < 6; i++) {
        b[i] += k * (ju[i] * eu + jv[i] * ev)
        for (let j = i; j < 6; j++) A[i][j] += k * (ju[i] * ju[j] + jv[i] * jv[j])
      }
    }
    for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) A[i][j] = A[j][i]
    let better = false
    let gain = 0
    for (let tries = 0; tries < 5 && !better; tries++) {
      const d = solve(A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + damp) + 1e-9 : v))), b.slice())
      if (!d) break
      const next: Pose = { R: multiply(rotation(d), pose.R), t: [t[0] + d[3], t[1] + d[4], t[2] + d[5]] }
      const c = cost(next, f, matches)
      if (c < now) {
        gain = now - c
        pose = next
        now = c
        damp = Math.max(1e-7, damp / 5)
        better = true
      } else damp *= 8
    }
    if (!better || gain < 1e-6) break
  }
  return { pose, cost: now }
}

/** Camera position in mat space. Above the table means z < 0. */
export function cameraAt({ R, t }: Pose): [number, number, number] {
  return [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])]
}

/** Part of the way from one pose to another (k = 1 is all the way). */
export function blend(from: Pose, to: Pose, k: number): Pose {
  if (k >= 1) return to
  const turn = rotationVector(multiply(to.R, transpose(from.R)))
  return {
    R: multiply(rotation(turn.map((v) => v * k)), from.R),
    t: [from.t[0] + (to.t[0] - from.t[0]) * k, from.t[1] + (to.t[1] - from.t[1]) * k, from.t[2] + (to.t[2] - from.t[2]) * k],
  }
}

export type { Point }
