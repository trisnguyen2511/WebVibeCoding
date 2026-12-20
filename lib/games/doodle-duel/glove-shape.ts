// Shape of the gloved hand's palm: a closed, padded "pillow" built every frame
// from the 21 hand joints. Pure math, no three.js — glove-hand.tsx copies the
// result into a BufferGeometry.
//
// The palm outline (wrist → pinky edge → knuckle line → index → thumb web →
// thenar → wrist) is traced around the joints in the palm's own frame, smoothed,
// then inflated like a superellipsoid: a domed back (towards the viewer), a
// flatter palm side, thick at the knuckles and thinner at the wrist. Top and
// bottom share the rim, so the surface has no hole from any side, and the
// triangle winding is always outward whichever hand (left/right) is shown.

import type { Vec3 } from './vec'

/** Joint radii (m) for a hand whose wrist → middle-knuckle length is REF_PALM. */
export const JOINT_R = [
  0.017, // wrist
  0.0125, 0.0118, 0.0108, 0.0098, // thumb
  0.0104, 0.0096, 0.0089, 0.0083, // index
  0.0107, 0.0098, 0.009, 0.0084, // middle
  0.0102, 0.0093, 0.0086, 0.008, // ring
  0.0094, 0.0084, 0.0077, 0.0071, // pinky
]
export const REF_PALM = 0.0774

/** Control points around the palm outline (see anchors()). */
const ANCHORS = 16
/** Each anchor span is split in this many pieces (Catmull-Rom). */
const SUB = 3
/** Points around the outline. */
export const PALM_SEGMENTS = ANCHORS * SUB
/**
 * Rings between the two poles, from the back pole round the rim to the palm
 * pole: +f = back side, −f = palm side, f = how far out (0 pole … 1 rim).
 * Denser near the rim, where the surface bends most.
 */
const RING_F = [0.2, 0.4, 0.58, 0.73, 0.85, 0.93, 0.98, 1, -0.97, -0.88, -0.7, -0.42]
export const PALM_ROWS = RING_F.length
/** Vertices: rings × segments + back pole + palm pole. */
export const PALM_VERTS = PALM_SEGMENTS * PALM_ROWS + 2
/** Ring (0-based from the back pole) used for the stitched seam on the back. */
export const SEAM_ROW = 4

/** Outline spans the back seam runs along: the sides and wrist, not across the knuckles (anchors 4–9). */
export function seamSpans(): number[] {
  const spans: number[] = []
  for (let i = 0; i < PALM_SEGMENTS; i++) {
    const anchor = Math.floor(i / SUB)
    if (anchor < 4 || anchor > 9) spans.push(i)
  }
  return spans
}

/** Superellipse exponents: < 1 makes the shape boxier (a fuller back, rounder rim). */
const E_BACK = 0.58
const E_FRONT = 0.5

/** Index buffer for the palm shell (static: only positions change per frame). */
export function palmShellIndex(): number[] {
  const n = PALM_SEGMENTS
  const R = PALM_ROWS
  const top = n * R
  const bottom = n * R + 1
  const at = (row: number, i: number) => row * n + (i % n)
  const idx: number[] = []
  for (let i = 0; i < n; i++) {
    idx.push(top, at(0, i), at(0, i + 1))
    for (let r = 0; r < R - 1; r++) {
      const a = at(r, i)
      const b = at(r, i + 1)
      const c = at(r + 1, i + 1)
      const d = at(r + 1, i)
      idx.push(a, d, b, b, d, c)
    }
    idx.push(bottom, at(R - 1, i + 1), at(R - 1, i))
  }
  return idx
}

/** Reusable working memory + the frame of the last shell (no per-frame allocation). */
export interface PalmScratch {
  /** Anchors: x, y (palm plane), z (mid-plane height), back and palm half-thickness. */
  anchors: Float32Array
  /** Smoothed outline, same 5 channels. */
  outline: Float32Array
  /** Per outline point: distance from the centre, and a heavily blurred copy of it. */
  reach: Float32Array
  soft: Float32Array
  /** Palm frame, world space: origin (wrist), x (across), y (to the fingers), n (back of the hand). */
  origin: Float32Array
  x: Float32Array
  y: Float32Array
  n: Float32Array
  /** World position of the top of the back of the hand (where an emblem sits). */
  back: Float32Array
  /** Back half-thickness at the centre. */
  backHeight: number
  /** False when the shell walks the outline backwards (a mirrored hand). */
  ccw: boolean
}

export function createPalmScratch(): PalmScratch {
  return {
    anchors: new Float32Array(ANCHORS * 5),
    outline: new Float32Array(PALM_SEGMENTS * 5),
    reach: new Float32Array(PALM_SEGMENTS),
    soft: new Float32Array(PALM_SEGMENTS),
    origin: new Float32Array(3),
    x: new Float32Array(3),
    y: new Float32Array(3),
    n: new Float32Array(3),
    back: new Float32Array(3),
    backHeight: 0,
    ccw: true,
  }
}

function setA(a: Float32Array, i: number, x: number, y: number, z: number, tb: number, tf: number) {
  a[i * 5] = x
  a[i * 5 + 1] = y
  a[i * 5 + 2] = z
  a[i * 5 + 3] = tb
  a[i * 5 + 4] = tf
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * Write the palm shell for these joints into `out` (PALM_VERTS × 3 floats).
 * `k` is the hand scale (1 = REF_PALM hand) times the glove's thickness.
 * `viewer` (camera position) decides which side is the domed back; null keeps
 * the right-hand convention. Returns false (and leaves `out` alone) for a
 * degenerate hand.
 */
export function writePalmShell(J: Vec3[], k: number, viewer: Vec3 | null, s: PalmScratch, out: Float32Array): boolean {
  if (J.length < 21 || out.length < PALM_VERTS * 3) return false
  const w = J[0]
  // y: wrist → middle knuckle.
  let yx = J[9].x - w.x
  let yy = J[9].y - w.y
  let yz = J[9].z - w.z
  const yl = Math.hypot(yx, yy, yz)
  if (!(yl > 1e-6)) return false
  yx /= yl
  yy /= yl
  yz /= yl
  // n: palm normal from (index − wrist) × (pinky − wrist).
  const ax = J[5].x - w.x
  const ay = J[5].y - w.y
  const az = J[5].z - w.z
  const bx = J[17].x - w.x
  const by = J[17].y - w.y
  const bz = J[17].z - w.z
  let nx = ay * bz - az * by
  let ny = az * bx - ax * bz
  let nz = ax * by - ay * bx
  // The side facing the viewer is the back of the hand (that's what you see).
  if (viewer && nx * (viewer.x - w.x) + ny * (viewer.y - w.y) + nz * (viewer.z - w.z) < 0) {
    nx = -nx
    ny = -ny
    nz = -nz
  }
  const ndy = nx * yx + ny * yy + nz * yz
  nx -= yx * ndy
  ny -= yy * ndy
  nz -= yz * ndy
  const nl = Math.hypot(nx, ny, nz)
  if (!(nl > 1e-9)) return false
  nx /= nl
  ny /= nl
  nz /= nl
  // x = y × n, so (x, y, n) is right-handed and the winding below is always outward.
  const xx = yy * nz - yz * ny
  const xy = yz * nx - yx * nz
  const xz = yx * ny - yy * nx

  const lx = (i: number) => (J[i].x - w.x) * xx + (J[i].y - w.y) * xy + (J[i].z - w.z) * xz
  const ly = (i: number) => (J[i].x - w.x) * yx + (J[i].y - w.y) * yy + (J[i].z - w.z) * yz
  const lz = (i: number) => clamp((J[i].x - w.x) * nx + (J[i].y - w.y) * ny + (J[i].z - w.z) * nz, -0.02 * k, 0.02 * k)
  const r = (i: number) => JOINT_R[i] * k
  // +1 when the index finger is on +x.
  const sx = lx(5) >= lx(17) ? 1 : -1
  const wristHalf = 0.021 * k
  const x0 = lx(0)
  const y0 = ly(0)
  const z0 = lz(0)
  // Thumb base, kept close to the palm even if a tracked thumb flies out.
  let tx = lx(2) - lx(1)
  let ty = ly(2) - ly(1)
  const tl = Math.hypot(tx, ty)
  const tMax = 0.032 * k
  if (tl > tMax) {
    tx *= tMax / tl
    ty *= tMax / tl
  }
  const t1x = lx(1)
  const t1y = ly(1)
  const a = s.anchors
  const tbW = 0.0105 * k
  const tfW = 0.0095 * k
  // Wrist (slightly past the joint, into the cuff), pinky edge.
  setA(a, 0, x0, y0 - 0.008 * k, z0, tbW, tfW)
  setA(a, 1, x0 - sx * wristHalf, y0 - 0.004 * k, z0, tbW, tfW)
  setA(a, 2, lx(0) * 0.45 + lx(17) * 0.55 - sx * (r(17) + 0.002 * k), ly(0) * 0.45 + ly(17) * 0.55, (z0 + lz(17)) / 2, 0.011 * k, 0.0115 * k)
  setA(a, 3, lx(17) - sx * r(17), ly(17) - r(17) * 0.2, lz(17), r(17) * 0.95, r(17))
  // Knuckle line, with shallow valleys between the knuckles.
  setA(a, 4, lx(17) - sx * 0.3 * r(17), ly(17) + r(17) * 0.75, lz(17), r(17) * 0.95, r(17))
  setA(a, 5, (lx(17) + lx(13)) / 2, (ly(17) + ly(13)) / 2 + r(13) * 0.5, (lz(17) + lz(13)) / 2, r(13) * 0.9, r(13) * 0.95)
  setA(a, 6, lx(13), ly(13) + r(13) * 0.8, lz(13), r(13) * 0.95, r(13))
  setA(a, 7, (lx(13) + lx(9)) / 2, (ly(13) + ly(9)) / 2 + r(9) * 0.5, (lz(13) + lz(9)) / 2, r(9) * 0.9, r(9) * 0.95)
  setA(a, 8, lx(9), ly(9) + r(9) * 0.8, lz(9), r(9) * 0.95, r(9))
  setA(a, 9, (lx(9) + lx(5)) / 2, (ly(9) + ly(5)) / 2 + r(5) * 0.5, (lz(9) + lz(5)) / 2, r(5) * 0.9, r(5) * 0.95)
  setA(a, 10, lx(5) + sx * 0.3 * r(5), ly(5) + r(5) * 0.75, lz(5), r(5) * 0.95, r(5))
  // Index edge, thumb web, thenar pad, thumb base.
  setA(a, 11, lx(5) + sx * r(5) * 1.05, ly(5) - r(5) * 0.3, lz(5), r(5) * 0.95, r(5))
  setA(a, 12, lx(5) * 0.5 + (t1x + tx) * 0.5, ly(5) * 0.5 + (t1y + ty) * 0.5, (lz(5) + lz(1)) / 2, 0.0075 * k, 0.0085 * k)
  setA(a, 13, t1x + tx * 0.35 + sx * r(1) * 0.8, t1y + ty * 0.35, lz(1), 0.0105 * k, 0.0135 * k)
  setA(a, 14, t1x + sx * r(1) * 0.5, t1y - r(1) * 0.6, (lz(1) + z0) / 2, 0.0105 * k, 0.012 * k)
  setA(a, 15, x0 + sx * wristHalf, y0 - 0.004 * k, z0, tbW, tfW)

  // Smooth closed outline (Catmull-Rom through the anchors).
  const o = s.outline
  for (let i = 0; i < ANCHORS; i++) {
    const p0 = ((i + ANCHORS - 1) % ANCHORS) * 5
    const p1 = i * 5
    const p2 = ((i + 1) % ANCHORS) * 5
    const p3 = ((i + 2) % ANCHORS) * 5
    for (let q = 0; q < SUB; q++) {
      const t = q / SUB
      const t2 = t * t
      const t3 = t2 * t
      const oi = (i * SUB + q) * 5
      for (let c = 0; c < 5; c++) {
        o[oi + c] =
          0.5 *
          (2 * a[p1 + c] +
            (-a[p0 + c] + a[p2 + c]) * t +
            (2 * a[p0 + c] - 5 * a[p1 + c] + 4 * a[p2 + c] - a[p3 + c]) * t2 +
            (-a[p0 + c] + 3 * a[p1 + c] - 3 * a[p2 + c] + a[p3 + c]) * t3)
      }
    }
  }
  // Soften the thickness and height changes around the outline (two neighbour
  // passes), so the back has no radial ridges catching the light.
  for (let pass = 0; pass < 2; pass++) {
    for (let c = 2; c < 5; c++) {
      let prev = o[(PALM_SEGMENTS - 1) * 5 + c]
      const first = o[c]
      for (let i = 0; i < PALM_SEGMENTS; i++) {
        const cur = o[i * 5 + c]
        const next = i === PALM_SEGMENTS - 1 ? first : o[(i + 1) * 5 + c]
        o[i * 5 + c] = 0.25 * prev + 0.5 * cur + 0.25 * next
        prev = cur
      }
    }
  }
  // Centre of the palm (anchor average) and the outline's turning direction.
  let cx = 0
  let cy = 0
  let cz = 0
  for (let i = 0; i < ANCHORS; i++) {
    cx += a[i * 5]
    cy += a[i * 5 + 1]
    cz += a[i * 5 + 2]
  }
  cx /= ANCHORS
  cy /= ANCHORS
  cz /= ANCHORS
  let area = 0
  for (let i = 0; i < PALM_SEGMENTS; i++) {
    const j = (i + 1) % PALM_SEGMENTS
    area += (o[i * 5] - cx) * (o[j * 5 + 1] - cy) - (o[j * 5] - cx) * (o[i * 5 + 1] - cy)
  }
  // Walk the outline counter-clockwise (seen from the back) so triangles face out.
  const ccw = area >= 0
  // Inner rings follow a rounder outline (blurred reach), so the scalloped
  // knuckle line doesn't leave ridges running into the middle of the back.
  const reach = s.reach
  const soft = s.soft
  for (let i = 0; i < PALM_SEGMENTS; i++) {
    reach[i] = Math.hypot(o[i * 5] - cx, o[i * 5 + 1] - cy)
    soft[i] = reach[i]
  }
  for (let pass = 0; pass < 6; pass++) {
    let prev = soft[PALM_SEGMENTS - 1]
    const first = soft[0]
    for (let i = 0; i < PALM_SEGMENTS; i++) {
      const cur = soft[i]
      const next = i === PALM_SEGMENTS - 1 ? first : soft[i + 1]
      soft[i] = 0.25 * prev + 0.5 * cur + 0.25 * next
      prev = cur
    }
  }
  const tbC = 0.0128 * k
  const tfC = 0.0108 * k

  const put = (vi: number, px: number, py: number, pz: number) => {
    out[vi * 3] = w.x + xx * px + yx * py + nx * pz
    out[vi * 3 + 1] = w.y + xy * px + yy * py + ny * pz
    out[vi * 3 + 2] = w.z + xz * px + yz * py + nz * pz
  }
  for (let row = 0; row < PALM_ROWS; row++) {
    const backSide = RING_F[row] > 0
    const f = Math.abs(RING_F[row])
    // Superellipse |x|^(2/E) + |z|^(2/E) = 1: height g for radial reach f.
    const e = backSide ? E_BACK : E_FRONT
    const g = Math.pow(Math.max(0, 1 - Math.pow(f, 2 / e)), e / 2)
    const f4 = f * f * f * f
    for (let i = 0; i < PALM_SEGMENTS; i++) {
      const pi = ccw ? i : PALM_SEGMENTS - 1 - i
      const oi = pi * 5
      const rr = reach[pi] > 1e-9 ? (f * (soft[pi] + (reach[pi] - soft[pi]) * f4)) / reach[pi] : f
      const px = cx + (o[oi] - cx) * rr
      const py = cy + (o[oi + 1] - cy) * rr
      // Height and thickness ease in from the centre (f²), keeping the middle of the back smooth.
      const f2 = f * f
      const mid = cz + (o[oi + 2] - cz) * f2
      const h = backSide ? (tbC + (o[oi + 3] - tbC) * f2) * g : -(tfC + (o[oi + 4] - tfC) * f2) * g
      put(row * PALM_SEGMENTS + i, px, py, mid + h)
    }
  }
  put(PALM_SEGMENTS * PALM_ROWS, cx, cy, cz + tbC)
  put(PALM_SEGMENTS * PALM_ROWS + 1, cx, cy, cz - tfC)

  s.origin[0] = w.x
  s.origin[1] = w.y
  s.origin[2] = w.z
  s.x[0] = xx
  s.x[1] = xy
  s.x[2] = xz
  s.y[0] = yx
  s.y[1] = yy
  s.y[2] = yz
  s.n[0] = nx
  s.n[1] = ny
  s.n[2] = nz
  const top = PALM_SEGMENTS * PALM_ROWS * 3
  s.back[0] = out[top]
  s.back[1] = out[top + 1]
  s.back[2] = out[top + 2]
  s.backHeight = tbC
  s.ccw = ccw
  return true
}
