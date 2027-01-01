// Xây Khối AR — finding the sheet's markers in one grey camera frame. Pure functions, no DOM.
//
// dark pixels (against their surroundings) → connected blobs → outline → four corners → sharpened to a fraction of a
// pixel → the 5×5 code inside. Anything that does not read as one of the sheet's codes is dropped.

import { CODE_DISTANCE, CODES, MARKER_BITS, MARKER_MODULES } from './mat'

export type Point = [number, number]

export interface Seen {
  id: number
  /** In image pixels, in the order of `markerCorners(id)`. Pixel centres are at .5. */
  corners: Point[]
}

/** Bits that may be misread. The codes would allow four; two keeps patterns that are not markers out. */
const MAX_WRONG = Math.min(2, Math.floor((CODE_DISTANCE - 1) / 2))
const MIN_SIDE = 11
/** Darker than the neighbourhood by this much counts as ink. */
const INK = 9
const MIN_CONTRAST = 28

/** Working memory, kept between frames so a phone is not asked for megabytes thirty times a second. */
export class Detector {
  private w = 0
  private h = 0
  private sums = new Uint32Array(0)
  /** 0 paper, 1 ink not visited yet, 2+ blob number. */
  private label = new Uint32Array(0)
  private stack = new Int32Array(0)

  detect(grey: Uint8Array | Uint8ClampedArray, w: number, h: number): Seen[] {
    this.resize(w, h)
    this.threshold(grey)
    const best = new Map<number, { seen: Seen; size: number }>()
    for (const outline of this.outlines()) {
      const quad = fitQuad(outline)
      if (!quad) continue
      const sharp = sharpen(grey, w, h, quad)
      const seen = sharp && readCode(grey, w, h, sharp)
      if (!seen) continue
      // The same code twice means one of them is a reflection or a second sheet: trust the bigger.
      const size = area(seen.corners)
      if (size > (best.get(seen.id)?.size ?? 0)) best.set(seen.id, { seen, size })
    }
    return Array.from(best.values(), (b) => b.seen)
  }

  private resize(w: number, h: number) {
    if (w === this.w && h === this.h) return
    this.w = w
    this.h = h
    this.sums = new Uint32Array((w + 1) * (h + 1))
    this.label = new Uint32Array(w * h)
    this.stack = new Int32Array(w * h)
  }

  private threshold(grey: Uint8Array | Uint8ClampedArray) {
    const { w, h, sums, label } = this
    const row = w + 1
    for (let y = 0; y < h; y++) {
      let run = 0
      for (let x = 0; x < w; x++) {
        run += grey[y * w + x]
        sums[(y + 1) * row + x + 1] = sums[y * row + x + 1] + run
      }
    }
    const r = Math.max(6, Math.round(Math.max(w, h) / 24))
    for (let y = 0; y < h; y++) {
      const top = Math.max(0, y - r) * row
      const y1 = Math.min(h, y + r + 1)
      const bottom = y1 * row
      const tall = y1 - Math.max(0, y - r)
      for (let x = 0; x < w; x++) {
        const x0 = x > r ? x - r : 0
        const x1 = x + r + 1 < w ? x + r + 1 : w
        const sum = sums[bottom + x1] - sums[bottom + x0] - sums[top + x1] + sums[top + x0]
        label[y * w + x] = (grey[y * w + x] + INK) * (x1 - x0) * tall < sum ? 1 : 0
      }
    }
  }

  /** Outer borders of every blob that could be a marker. */
  private outlines(): Point[][] {
    const { w, h, label, stack } = this
    const found: Point[][] = []
    let next = 2
    for (let start = 0; start < label.length; start++) {
      if (label[start] !== 1) continue
      const id = next++
      let top = 0
      let count = 0
      let minX = w
      let maxX = 0
      let maxY = 0
      stack[top++] = start
      label[start] = id
      while (top) {
        const p = stack[--top]
        const x = p % w
        const y = (p - x) / w
        count++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
        if (x > 0 && label[p - 1] === 1) { label[p - 1] = id; stack[top++] = p - 1 }
        if (x < w - 1 && label[p + 1] === 1) { label[p + 1] = id; stack[top++] = p + 1 }
        if (y > 0 && label[p - w] === 1) { label[p - w] = id; stack[top++] = p - w }
        if (y < h - 1 && label[p + w] === 1) { label[p + w] = id; stack[top++] = p + w }
      }
      const minY = Math.floor(start / w)
      // Too small to read, or cut off by the edge of the picture.
      if (maxX - minX < MIN_SIDE || maxY - minY < MIN_SIDE || minX < 2 || minY < 2 || maxX > w - 3 || maxY > h - 3) continue
      if (count < MIN_SIDE * MIN_SIDE * 0.25) continue
      found.push(this.trace(start, id))
    }
    return found
  }

  /** Walk the outside of a blob clockwise. `start` is its topmost-leftmost pixel, so it lies on the outer border. */
  private trace(start: number, id: number): Point[] {
    const { w, label } = this
    const points: Point[] = []
    const limit = 8 * (this.w + this.h)
    let p = start
    let from = 4
    do {
      points.push([(p % w) + 0.5, Math.floor(p / w) + 0.5])
      let moved = false
      for (let k = 1; k <= 8; k++) {
        const d = (from + k) % 8
        const q = p + DX[d] + DY[d] * w
        if (label[q] === id) {
          p = q
          from = (d + 4) % 8
          moved = true
          break
        }
      }
      if (!moved) break
    } while (p !== start && points.length < limit)
    return points
  }
}

// Clockwise on screen, from the right.
const DX = [1, 1, 0, -1, -1, -1, 0, 1]
const DY = [0, 1, 1, 1, 0, -1, -1, -1]

const cross = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

export function area(q: Point[]): number {
  let sum = 0
  for (let i = 0; i < q.length; i++) {
    const b = q[(i + 1) % q.length]
    sum += q[i][0] * b[1] - b[0] * q[i][1]
  }
  return Math.abs(sum) / 2
}

/** The four corners of an outline, clockwise on screen, or null when it is not a four-sided shape. */
export function fitQuad(outline: Point[]): Point[] | null {
  if (outline.length < 4 * MIN_SIDE * 0.7) return null
  let cx = 0
  let cy = 0
  for (const p of outline) { cx += p[0]; cy += p[1] }
  const middle: Point = [cx / outline.length, cy / outline.length]
  const farthest = (from: Point) => outline.reduce((best, p) => (dist(p, from) > dist(best, from) ? p : best), outline[0])
  const a = farthest(middle)
  const c = farthest(a)
  let b = a
  let d = a
  let left = 0
  let right = 0
  for (const p of outline) {
    const side = cross(a, c, p)
    if (side < left) { left = side; b = p }
    if (side > right) { right = side; d = p }
  }
  const quad = [a, b, c, d]
  const sides = quad.map((p, i) => dist(p, quad[(i + 1) % 4]))
  if (Math.min(...sides) < MIN_SIDE * 0.7) return null
  const slack = Math.max(1.6, 0.035 * Math.max(...sides))
  let off = 0
  for (const p of outline) {
    let near = Infinity
    for (let i = 0; i < 4; i++) near = Math.min(near, Math.abs(cross(quad[i], quad[(i + 1) % 4], p)) / sides[i])
    if (near > slack) off++
  }
  return off > outline.length * 0.06 ? null : quad
}

function sample(grey: Uint8Array | Uint8ClampedArray, w: number, h: number, x: number, y: number): number {
  const fx = Math.min(w - 1.001, Math.max(0, x - 0.5))
  const fy = Math.min(h - 1.001, Math.max(0, y - 0.5))
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const ax = fx - ix
  const ay = fy - iy
  const i = iy * w + ix
  return (grey[i] * (1 - ax) + grey[i + 1] * ax) * (1 - ay) + (grey[i + w] * (1 - ax) + grey[i + w + 1] * ax) * ay
}

/** Fit each side to the place where paper turns into ink, then cross the sides: corners good to ~0.1 pixel. */
export function sharpen(grey: Uint8Array | Uint8ClampedArray, w: number, h: number, quad: Point[]): Point[] | null {
  const lines: { px: number; py: number; dx: number; dy: number }[] = []
  for (let i = 0; i < 4; i++) {
    const a = quad[i]
    const b = quad[(i + 1) % 4]
    const len = dist(a, b)
    const dx = (b[0] - a[0]) / len
    const dy = (b[1] - a[1]) / len
    // Clockwise on screen: the outside is to the left of the direction of travel.
    const nx = dy
    const ny = -dx
    const count = Math.max(6, Math.min(24, Math.round(len / 2)))
    const reach = Math.max(2, Math.min(4, len * 0.08))
    const hits: [number, number, number][] = []
    for (let k = 0; k < count; k++) {
      const t = len * (0.12 + (0.76 * k) / (count - 1))
      const x = a[0] + dx * t
      const y = a[1] + dy * t
      // Centre of mass of the dark→light slope: steadier than its single steepest point.
      let mass = 0
      let moment = 0
      let before = sample(grey, w, h, x - nx * reach, y - ny * reach)
      for (let s = -reach + 0.5; s <= reach + 1e-6; s += 0.5) {
        const now = sample(grey, w, h, x + nx * s, y + ny * s)
        const rise = now - before
        before = now
        if (rise <= 0) continue
        mass += rise * rise
        moment += rise * rise * (s - 0.25)
      }
      if (mass < 30) continue
      const s = moment / mass
      hits.push([x + nx * s, y + ny * s, 1])
    }
    if (hits.length < count * 0.5) return null
    let line = fitLine(hits)
    // Once more without the samples that landed on something else.
    for (const hit of hits) hit[2] = Math.abs((hit[0] - line.px) * line.dy - (hit[1] - line.py) * line.dx) < 0.7 ? 1 : 0.05
    line = fitLine(hits)
    lines.push(line)
  }
  const corners: Point[] = []
  for (let i = 0; i < 4; i++) {
    const p = lines[(i + 3) % 4]
    const q = lines[i]
    const det = p.dx * q.dy - p.dy * q.dx
    if (Math.abs(det) < 0.05) return null
    const t = ((q.px - p.px) * q.dy - (q.py - p.py) * q.dx) / det
    const corner: Point = [p.px + p.dx * t, p.py + p.dy * t]
    if (dist(corner, quad[i]) > 6) return null
    corners.push(corner)
  }
  return corners
}

function fitLine(points: [number, number, number][]) {
  let sw = 0
  let px = 0
  let py = 0
  for (const [x, y, k] of points) { sw += k; px += x * k; py += y * k }
  px /= sw
  py /= sw
  let xx = 0
  let yy = 0
  let xy = 0
  for (const [x, y, k] of points) {
    xx += k * (x - px) * (x - px)
    yy += k * (y - py) * (y - py)
    xy += k * (x - px) * (y - py)
  }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy)
  return { px, py, dx: Math.cos(angle), dy: Math.sin(angle) }
}

/** Maps the unit square (0,0)(1,0)(1,1)(0,1) onto four points. */
export function squareTo(q: Point[]): (u: number, v: number) => Point {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q
  const sx = x0 - x1 + x2 - x3
  const sy = y0 - y1 + y2 - y3
  const dx1 = x1 - x2
  const dx2 = x3 - x2
  const dy1 = y1 - y2
  const dy2 = y3 - y2
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det
  const k = (dx1 * sy - sx * dy1) / det
  const a = x1 - x0 + g * x1
  const b = x3 - x0 + k * x3
  const d = y1 - y0 + g * y1
  const e = y3 - y0 + k * y3
  return (u, v) => {
    const z = g * u + k * v + 1
    return [(a * u + b * v + x0) / z, (d * u + e * v + y0) / z]
  }
}

const ones = (n: number) => {
  let c = 0
  for (let v = n; v; v &= v - 1) c++
  return c
}

/** Quarter turn clockwise of a 5×5 code. */
export function turn(code: number): number {
  let out = 0
  for (let y = 0; y < MARKER_BITS; y++)
    for (let x = 0; x < MARKER_BITS; x++)
      if ((code >> (y * MARKER_BITS + x)) & 1) out |= 1 << (x * MARKER_BITS + (MARKER_BITS - 1 - y))
  return out
}

const TURNED = CODES.map((code) => {
  const all = [code]
  for (let i = 0; i < 3; i++) all.push(turn(all[i]))
  return all
})

function readCode(grey: Uint8Array | Uint8ClampedArray, w: number, h: number, quad: Point[]): Seen | null {
  const at = squareTo(quad)
  const n = MARKER_MODULES
  const cells = new Float32Array(n * n)
  let low = 255
  let high = 0
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      let sum = 0
      for (const [ox, oy] of PROBES) {
        const [x, y] = at((col + ox) / n, (row + oy) / n)
        sum += sample(grey, w, h, x, y)
      }
      const v = sum / PROBES.length
      cells[row * n + col] = v
      if (v < low) low = v
      if (v > high) high = v
    }
  }
  if (high - low < MIN_CONTRAST) return null
  const middle = (low + high) / 2
  let code = 0
  let brokenFrame = 0
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const white = cells[row * n + col] > middle
      if (row === 0 || col === 0 || row === n - 1 || col === n - 1) brokenFrame += white ? 1 : 0
      else if (white) code |= 1 << ((row - 1) * MARKER_BITS + (col - 1))
    }
  }
  if (brokenFrame > 2) return null
  for (let id = 0; id < TURNED.length; id++) {
    for (let t = 0; t < 4; t++) {
      if (ones(code ^ TURNED[id][t]) > MAX_WRONG) continue
      // Printed top left, after t clockwise quarter turns, sits t corners further round.
      return { id, corners: [0, 1, 2, 3].map((i) => quad[(i + t) % 4]) }
    }
  }
  return null
}

const PROBES: readonly Point[] = [[0.5, 0.5], [0.32, 0.32], [0.68, 0.32], [0.32, 0.68], [0.68, 0.68]]
