// $P point-cloud gesture recognizer (Vatavu, Anthony & Wobbrock, 2012).
//
// Why $P and not $1: a point cloud ignores stroke direction, starting point
// and stroke count — a player can draw the circle clockwise or not, start
// the square at any corner, or lift their finger mid-star — but, unlike $1,
// it is NOT rotation-invariant, so "V" and "^" stay different shapes.
//
// The recognizer is always asked to pick among a small candidate set (the
// 4 cards currently in the player's hand), which keeps it accurate even
// for shaky air-drawn strokes.

import { GLYPHS, GlyphId, GlyphPoint } from './glyphs'

export interface StrokePoint {
  x: number
  y: number
  /** Stroke index — points with different ids are not connected. */
  stroke: number
  /** When the point was drawn (ms) — optional, not used for recognition. */
  t?: number
}

const N = 32

function pathLength(pts: StrokePoint[]): number {
  let d = 0
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].stroke === pts[i - 1].stroke) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  }
  return d
}

function resample(input: StrokePoint[], n: number): StrokePoint[] {
  const pts = input.map((p) => ({ ...p }))
  const interval = pathLength(pts) / (n - 1)
  if (interval === 0) return Array.from({ length: n }, () => ({ ...pts[0] }))
  let acc = 0
  const out: StrokePoint[] = [{ ...pts[0] }]
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].stroke !== pts[i - 1].stroke) continue
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (acc + d >= interval && d > 0) {
      const t = (interval - acc) / d
      const q: StrokePoint = {
        x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x),
        y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y),
        stroke: pts[i].stroke,
      }
      out.push(q)
      pts.splice(i, 0, q)
      acc = 0
    } else {
      acc += d
    }
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] })
  return out.slice(0, n)
}

function normalize(pts: StrokePoint[]): StrokePoint[] {
  const r = resample(pts, N)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of r) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  const size = Math.max(maxX - minX, maxY - minY) || 1
  const scaled = r.map((p) => ({ x: (p.x - minX) / size, y: (p.y - minY) / size, stroke: p.stroke }))
  const cx = scaled.reduce((s, p) => s + p.x, 0) / N
  const cy = scaled.reduce((s, p) => s + p.y, 0) / N
  return scaled.map((p) => ({ x: p.x - cx, y: p.y - cy, stroke: p.stroke }))
}

function cloudDistance(a: StrokePoint[], b: StrokePoint[], start: number): number {
  const matched = new Array<boolean>(N).fill(false)
  let sum = 0
  let i = start
  do {
    let min = Infinity
    let index = 0
    for (let j = 0; j < N; j++) {
      if (matched[j]) continue
      const d = Math.hypot(a[i].x - b[j].x, a[i].y - b[j].y)
      if (d < min) { min = d; index = j }
    }
    matched[index] = true
    const weight = 1 - ((i - start + N) % N) / N
    sum += weight * min
    i = (i + 1) % N
  } while (i !== start)
  return sum
}

function greedyCloudMatch(a: StrokePoint[], b: StrokePoint[]): number {
  const step = Math.floor(Math.pow(N, 0.5))
  let min = Infinity
  for (let i = 0; i < N; i += step) {
    min = Math.min(min, cloudDistance(a, b, i), cloudDistance(b, a, i))
  }
  return min
}

const templateCache = new Map<GlyphId, StrokePoint[]>()

function template(id: GlyphId): StrokePoint[] {
  let t = templateCache.get(id)
  if (!t) {
    t = normalize(GLYPHS[id].points.map((p: GlyphPoint) => ({ x: p.x, y: p.y, stroke: 0 })))
    templateCache.set(id, t)
  }
  return t
}

/** Raw $P distance between a drawing and a glyph — lower is better (0 = identical). */
export function glyphDistance(points: StrokePoint[], id: GlyphId): number {
  return greedyCloudMatch(normalize(points), template(id))
}

export interface RecognitionResult {
  /** Best-matching candidate, or null when nothing was close enough. */
  glyph: GlyphId | null
  /** 0..1 — how cleanly it was drawn; drives the weapon's power. */
  quality: number
  distance: number
  /** Every candidate with its distance, best first (for debugging / UI). */
  ranking: { glyph: GlyphId; distance: number }[]
}

// Thresholds tuned on synthetic shaky drawings (see the recognizer tests):
// a genuine drawing is both close to its template AND clearly closer to it
// than to the runner-up; a random scribble is "kind of close" to everything,
// so its best/second ratio sits near 1.
/** Distance at or above which a drawing is rejected outright. */
export const REJECT_DISTANCE = 3.6
/** best/second distance ratio above which the drawing is too ambiguous to accept. */
export const REJECT_RATIO = 0.92
const PERFECT_DISTANCE = 0.8
const PERFECT_RATIO = 0.35

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** Smallest bounding-box diagonal (in input units, i.e. screen px) worth recognising. */
export const MIN_DRAWING_SIZE = 50

export function drawingSize(points: StrokePoint[]): number {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  return points.length ? Math.hypot(maxX - minX, maxY - minY) : 0
}

export function recognize(points: StrokePoint[], candidates: GlyphId[]): RecognitionResult {
  if (points.length < 2 || candidates.length === 0) {
    return { glyph: null, quality: 0, distance: Infinity, ranking: [] }
  }
  const norm = normalize(points)
  const ranking = candidates
    .map((glyph) => ({ glyph, distance: greedyCloudMatch(norm, template(glyph)) }))
    .sort((a, b) => a.distance - b.distance)
  const best = ranking[0]
  const ratio = ranking.length > 1 ? best.distance / Math.max(ranking[1].distance, 1e-6) : 0
  if (best.distance >= REJECT_DISTANCE || ratio > REJECT_RATIO) {
    return { glyph: null, quality: 0, distance: best.distance, ranking }
  }
  const distScore = clamp01((REJECT_DISTANCE - best.distance) / (REJECT_DISTANCE - PERFECT_DISTANCE))
  const marginScore = clamp01((REJECT_RATIO - ratio) / (REJECT_RATIO - PERFECT_RATIO))
  const quality = 0.5 * distScore + 0.5 * marginScore
  return { glyph: best.glyph, quality, distance: best.distance, ranking }
}
