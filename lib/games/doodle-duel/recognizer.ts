// $P point-cloud gesture recognizer (Vatavu, Anthony & Wobbrock, 2012), tuned
// on synthetic player drawings (__tests__/lib/doodle-duel-glyph-eval.test.ts):
//
// - Rotation tolerance: each template is also matched slanted a little either
//   way (±DUEL_CONFIG.recognizer.maxRotationDeg). Plain $P is not rotation
//   invariant at all — a careful drawing at a 20° slant used to score like a
//   scribble — but V vs ^ (180°) and — vs | (90°) must stay different shapes.
// - Quality comes from the distance alone, on a fixed curve, so the same
//   drawing always gets the same % whatever else is in the hand; scribbles are
//   rejected by an absolute distance even when only one card is ready.
//
// Why a point cloud and not $1: it ignores stroke direction, starting point
// and stroke count — a player can draw the circle clockwise or not, start the
// square at any corner, or lift their finger mid-star.
//
// The recognizer is always asked to pick among a small candidate set (the
// cards currently ready in the player's hand).

import { DUEL_CONFIG } from './config'
import { GLYPHS, GlyphId, GlyphPoint } from './glyphs'

export interface StrokePoint {
  x: number
  y: number
  /** Stroke index — points with different ids are not connected. */
  stroke: number
  /** When the point was drawn (ms) — optional, not used for recognition. */
  t?: number
}

export interface RecognizerTuning {
  points: number
  maxRotationDeg: number
  rotationSteps: number
  maxStretch: number
  stretchPenalty: number
  bridgeGap: number
  perfectDistance: number
  goodDistance: number
  goodQuality: number
  rejectDistance: number
  edgeQuality: number
  rejectRatio: number
}

const DEFAULT_TUNING: RecognizerTuning = DUEL_CONFIG.recognizer

interface CloudPoint {
  x: number
  y: number
}

function pathLength(pts: StrokePoint[]): number {
  let d = 0
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].stroke === pts[i - 1].stroke) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  }
  return d
}

function resample(input: StrokePoint[], n: number): StrokePoint[] {
  const pts = input.map((p) => ({ x: p.x, y: p.y, stroke: p.stroke }))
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

/**
 * Every glyph is one continuous stroke, so a short pen-up gap (the finger
 * lifted for a moment, or the camera lost the fingertip) is bridged as if the
 * pen had stayed down — otherwise the missing bit of ink costs as much as a
 * badly drawn corner. Strokes that restart far away stay separate.
 */
export function bridgeGaps(pts: StrokePoint[], maxGapShare: number): StrokePoint[] {
  if (pts.length < 2 || maxGapShare <= 0) return pts
  const maxGap = drawingSize(pts) * maxGapShare
  let merged = 0
  return pts.map((p, i) => {
    if (i > 0 && p.stroke !== pts[i - 1].stroke && Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) <= maxGap) merged++
    return { x: p.x, y: p.y, stroke: p.stroke - merged }
  })
}

/** Resample, rotate by `rot` (radians) about the centre, scale to a unit box, centre on the centroid. */
function normalize(pts: StrokePoint[], n: number, rot = 0): CloudPoint[] {
  const r = resample(pts, n)
  const cos = Math.cos(rot), sin = Math.sin(rot)
  const rx = r.map((p) => p.x * cos - p.y * sin)
  const ry = r.map((p) => p.x * sin + p.y * cos)
  const minX = Math.min(...rx), maxX = Math.max(...rx)
  const minY = Math.min(...ry), maxY = Math.max(...ry)
  const size = Math.max(maxX - minX, maxY - minY) || 1
  const cx = rx.reduce((s, v) => s + v, 0) / n
  const cy = ry.reduce((s, v) => s + v, 0) / n
  return r.map((_, i) => ({ x: (rx[i] - cx) / size, y: (ry[i] - cy) / size }))
}

/**
 * Greedy one-to-one matching cost of cloud `a` onto `b`, starting at point
 * `start`. Stops early once it can no longer beat `bound` (the best match
 * found so far) — the sum only ever grows.
 */
function cloudDistance(a: CloudPoint[], b: CloudPoint[], start: number, bound: number): number {
  const n = a.length
  const scaleTo32 = 32 / n // distances stay comparable when `points` changes
  const matched = new Array<boolean>(n).fill(false)
  let sum = 0
  let i = start
  do {
    let min = Infinity
    let index = 0
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue
      const dx = a[i].x - b[j].x, dy = a[i].y - b[j].y
      const d = dx * dx + dy * dy
      if (d < min) { min = d; index = j }
    }
    matched[index] = true
    const weight = 1 - ((i - start + n) % n) / n
    sum += weight * Math.sqrt(min) * scaleTo32
    if (sum >= bound) return sum
    i = (i + 1) % n
  } while (i !== start)
  return sum
}

function greedyCloudMatch(a: CloudPoint[], b: CloudPoint[], bound: number): number {
  const step = Math.floor(Math.sqrt(a.length))
  let min = bound
  for (let i = 0; i < a.length; i += step) {
    min = Math.min(min, cloudDistance(a, b, i, min))
    min = Math.min(min, cloudDistance(b, a, i, min))
  }
  return min
}

interface Template {
  cloud: CloudPoint[]
  /** Added to the distance: a stretched match counts, but as a slightly less clean drawing. */
  penalty: number
}

const templateCache = new Map<string, Template[]>()

function glyphStroke(pts: GlyphPoint[]): StrokePoint[] {
  return pts.map((p) => ({ x: p.x, y: p.y, stroke: 0 }))
}

/** Every allowed way to draw `id` (upright and its alternates), at every tolerated slant and stretch. */
function templates(id: GlyphId, tune: RecognizerTuning): Template[] {
  const key = `${id}|${tune.points}|${tune.maxRotationDeg}|${tune.rotationSteps}|${tune.maxStretch}|${tune.stretchPenalty}`
  let t = templateCache.get(key)
  if (!t) {
    const g = GLYPHS[id]
    const k = tune.maxStretch
    const shapes: { pts: GlyphPoint[]; penalty: number }[] = []
    for (const pts of [g.points, ...(g.alternates ?? [])]) {
      shapes.push({ pts, penalty: 0 })
      // Drawn a bit wide or a bit tall (an oval circle, a squat heart) still counts.
      if (k > 1) {
        shapes.push({ pts: pts.map((p) => ({ x: p.x * k, y: p.y })), penalty: tune.stretchPenalty })
        shapes.push({ pts: pts.map((p) => ({ x: p.x, y: p.y * k })), penalty: tune.stretchPenalty })
      }
    }
    const steps = Math.max(0, Math.round(tune.rotationSteps))
    const angles: number[] = [0]
    for (let i = 1; i <= steps; i++) {
      const a = ((tune.maxRotationDeg * i) / steps) * (Math.PI / 180)
      angles.push(a, -a)
    }
    t = shapes.flatMap((sh) => angles.map((a) => ({ cloud: normalize(glyphStroke(sh.pts), tune.points, a), penalty: sh.penalty })))
    templateCache.set(key, t)
  }
  return t
}

function matchDistance(norm: CloudPoint[], id: GlyphId, tune: RecognizerTuning): number {
  let best = Infinity
  for (const t of templates(id, tune)) best = Math.min(best, t.penalty + greedyCloudMatch(norm, t.cloud, best - t.penalty))
  return best
}

/** Distance between a drawing and a glyph — lower is better (0 = identical). */
export function glyphDistance(points: StrokePoint[], id: GlyphId, tune: RecognizerTuning = DEFAULT_TUNING): number {
  return matchDistance(normalize(bridgeGaps(points, tune.bridgeGap), tune.points), id, tune)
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

/**
 * How clean a drawing at `distance` from its glyph is (0..1), on a fixed
 * piecewise-linear curve: 100% up to `perfectDistance`, `goodQuality` at
 * `goodDistance`, `edgeQuality` just inside `rejectDistance`. Depends only on
 * the drawing and its glyph — never on which other cards happen to be in the
 * hand — so the same drawing always scores the same.
 */
export function qualityFromDistance(distance: number, tune: RecognizerTuning = DEFAULT_TUNING): number {
  const { perfectDistance: p, goodDistance: g, rejectDistance: r, goodQuality: gq, edgeQuality: eq } = tune
  if (!(distance < r)) return 0
  if (distance <= p) return 1
  if (distance <= g) return 1 - ((1 - gq) * (distance - p)) / (g - p)
  return clamp01(gq - ((gq - eq) * (distance - g)) / (r - g))
}

export function recognize(points: StrokePoint[], candidates: GlyphId[], tune: RecognizerTuning = DEFAULT_TUNING): RecognitionResult {
  if (points.length < 2 || candidates.length === 0) {
    return { glyph: null, quality: 0, distance: Infinity, ranking: [] }
  }
  const norm = normalize(bridgeGaps(points, tune.bridgeGap), tune.points)
  const ranking = candidates
    .map((glyph) => ({ glyph, distance: matchDistance(norm, glyph, tune) }))
    // Equal distances: keep the hand's order, so a tie never flips between frames.
    .sort((a, b) => a.distance - b.distance || candidates.indexOf(a.glyph) - candidates.indexOf(b.glyph))
  const best = ranking[0]
  const ratio = ranking.length > 1 ? best.distance / Math.max(ranking[1].distance, 1e-6) : 0
  // Absolute gate first: a scribble is rejected even when only one card is ready.
  if (best.distance >= tune.rejectDistance || ratio > tune.rejectRatio) {
    return { glyph: null, quality: 0, distance: best.distance, ranking }
  }
  return { glyph: best.glyph, quality: qualityFromDistance(best.distance, tune), distance: best.distance, ranking }
}
