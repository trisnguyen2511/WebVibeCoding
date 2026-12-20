// Synthetic "real player" drawings for the Doodle Duel recognizer evaluation.
//
// Every drawing is played through the same StrokeCollector the game uses, at a
// realistic sample rate (phone touch 60–120 Hz, camera fingertip ~30 fps), with
// a hand-like speed profile (slow into corners, fast on straights), tracking
// jitter, low-frequency wobble, scale 0.5–1.5×, rotation, stretch, overshoot,
// a random start point on closed shapes, either direction, sometimes a lifted
// finger mid-shape — and scribbles that are not any glyph at all.

import { GLYPHS, GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { StrokePoint } from '@/lib/games/doodle-duel/recognizer'
import { StrokeCollector } from '@/lib/games/doodle-duel/stroke'

export type Rng = () => number

export function makeRng(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gauss(rnd: Rng): number {
  const u = Math.max(1e-9, rnd())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd())
}

const range = (rnd: Rng, a: number, b: number) => a + (b - a) * rnd()

/** Shapes whose stroke ends where it starts — a player may start them anywhere. */
export const CLOSED_GLYPHS = new Set<GlyphId>(['circle', 'triangle', 'heart', 'infinity', 'star'])

interface P {
  x: number
  y: number
}

/** The template densified to evenly spaced points along its path. */
function densify(src: P[], n: number): P[] {
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < src.length; i++) {
    const d = Math.hypot(src[i].x - src[i - 1].x, src[i].y - src[i - 1].y)
    seg.push(d)
    total += d
  }
  const out: P[] = []
  let k = 0
  let acc = 0
  for (let i = 0; i < n; i++) {
    const want = (total * i) / (n - 1)
    while (k < seg.length - 1 && acc + seg[k] < want) acc += seg[k++]
    const t = seg[k] > 0 ? Math.min(1, (want - acc) / seg[k]) : 0
    out.push({ x: src[k].x + (src[k + 1].x - src[k].x) * t, y: src[k].y + (src[k + 1].y - src[k].y) * t })
  }
  return out
}

export type DrawStyle = 'clean' | 'sloppy'
export type Device = 'touch' | 'air'

export interface DrawOptions {
  style: DrawStyle
  device?: Device
  /** Draw the mirror image (e.g. a spiral wound the other way). */
  mirror?: boolean
}

interface StyleSpec {
  rot: number
  stretch: number
  jitter: number
  wobble: number
  overshoot: number
  closeGap: number
  corner: number
  liftChance: number
}

const STYLES: Record<DrawStyle, StyleSpec> = {
  // A careful player: ±20° slant, 0.85–1.15 stretch, a few % overshoot.
  clean: { rot: 20, stretch: 0.15, jitter: 0.012, wobble: 0.025, overshoot: 0.06, closeGap: 0.06, corner: 0.04, liftChance: 0.1 },
  // In a hurry: slanted more, rounded corners, wobblier, bigger overshoot.
  sloppy: { rot: 30, stretch: 0.3, jitter: 0.03, wobble: 0.07, overshoot: 0.14, closeGap: 0.14, corner: 0.1, liftChance: 0.2 },
}

/** Feed timed points through the game's collector, exactly as the battle screen would. */
function collect(strokes: { x: number; y: number; t: number }[][], device: Device): StrokePoint[] {
  const c = new StrokeCollector()
  for (const s of strokes) {
    if (!s.length) continue
    c.penDown(s[0].x, s[0].y, s[0].t)
    for (let i = 1; i < s.length; i++) c.penMove(s[i].x, s[i].y, s[i].t)
    c.penUp(s[s.length - 1].t, device === 'air' ? 170 : 0)
  }
  return c.points.map((p) => ({ ...p }))
}

/** Rounds corners: a moving average along the path (players don't draw sharp vertices). */
function smooth(pts: P[], k: number): P[] {
  if (k <= 0) return pts
  return pts.map((_, i) => {
    let sx = 0, sy = 0, n = 0
    for (let j = Math.max(0, i - k); j <= Math.min(pts.length - 1, i + k); j++) {
      sx += pts[j].x
      sy += pts[j].y
      n++
    }
    return { x: sx / n, y: sy / n }
  })
}

/** A realistic drawing of `id` (screen px, y down). */
export function drawGlyph(id: GlyphId, rnd: Rng, opts: DrawOptions): StrokePoint[] {
  const st = STYLES[opts.style]
  const device: Device = opts.device ?? (rnd() < 0.6 ? 'touch' : 'air')
  const closed = CLOSED_GLYPHS.has(id)
  let path = densify(GLYPHS[id].points, 240)
  if (opts.mirror) path = path.map((p) => ({ x: 1 - p.x, y: p.y }))
  if (closed) {
    // Start anywhere; drop the duplicated closing point, then close it imperfectly.
    path = path.slice(0, -1)
    const k = Math.floor(rnd() * path.length)
    path = [...path.slice(k), ...path.slice(0, k)]
    const gap = Math.round(range(rnd, -st.closeGap, st.closeGap) * path.length)
    if (gap < 0) path = path.slice(0, path.length + gap) // stops short of the start
    else path = [...path, ...path.slice(0, gap)] // overlaps past the start
  }
  if (rnd() < 0.5) path.reverse()
  path = smooth(path, Math.round(st.corner * 240 * rnd()))
  // Overshoot at both ends, along the end tangent.
  const ext = (a: P, b: P, len: number): P[] => {
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1
    const n = Math.round(len * 240)
    return Array.from({ length: n }, (_, i) => ({ x: a.x + ((a.x - b.x) / d) * len * ((i + 1) / n), y: a.y + ((a.y - b.y) / d) * len * ((i + 1) / n) }))
  }
  if (!closed) {
    const head = ext(path[0], path[4], st.overshoot * rnd()).reverse()
    const tail = ext(path[path.length - 1], path[path.length - 5], st.overshoot * rnd())
    path = [...head, ...path, ...tail]
  }
  const rot = (range(rnd, -st.rot, st.rot) * Math.PI) / 180
  const sx = 1 + range(rnd, -st.stretch, st.stretch)
  const sy = 1 + range(rnd, -st.stretch, st.stretch)
  const size = 200 * range(rnd, 0.5, 1.5)
  const ox = range(rnd, 120, 270)
  const oy = range(rnd, 250, 550)
  const w1 = rnd() * 6, w2 = rnd() * 6, wf = range(rnd, 2, 6)
  const placed = path.map((p, i) => {
    const t = i / path.length
    const x = (p.x - 0.5) * sx + st.wobble * Math.sin(t * wf * Math.PI + w1)
    const y = (p.y - 0.5) * sy + st.wobble * Math.sin(t * wf * Math.PI * 1.3 + w2)
    return { x: (x * Math.cos(rot) - y * Math.sin(rot)) * size + ox, y: (x * Math.sin(rot) + y * Math.cos(rot)) * size + oy }
  })
  // Speed profile: slow into sharp turns, fast on straights; then sample at the device rate.
  const duration = device === 'touch' ? range(rnd, 350, 1100) : range(rnd, 700, 2000)
  const weights: number[] = [0]
  for (let i = 1; i < placed.length; i++) {
    const a = placed[Math.max(0, i - 3)], b = placed[i], c = placed[Math.min(placed.length - 1, i + 3)]
    const turn = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)) % (2 * Math.PI)
    const sharp = Math.min(Math.PI, turn > Math.PI ? 2 * Math.PI - turn : turn) / Math.PI
    const d = Math.hypot(b.x - a.x, b.y - a.y) / 6
    weights.push(weights[i - 1] + d / (0.3 + 0.7 * (1 - sharp)))
  }
  const totalW = weights[weights.length - 1] || 1
  const hz = device === 'touch' ? (rnd() < 0.5 ? 60 : 120) : rnd() < 0.7 ? 30 : 24
  const jitter = (device === 'air' ? st.jitter * 1.6 : st.jitter) * size
  const samples: { x: number; y: number; t: number }[] = []
  let j = 0
  for (let t = 0; t <= duration + 1e-6; t += 1000 / hz) {
    const want = (t / duration) * totalW
    while (j < weights.length - 2 && weights[j + 1] < want) j++
    const span = weights[j + 1] - weights[j] || 1
    const f = Math.max(0, Math.min(1, (want - weights[j]) / span))
    const a = placed[j], b = placed[Math.min(placed.length - 1, j + 1)]
    samples.push({ x: a.x + (b.x - a.x) * f + gauss(rnd) * jitter, y: a.y + (b.y - a.y) * f + gauss(rnd) * jitter, t })
  }
  // Sometimes the finger lifts mid-shape (and a few samples are lost in between).
  let strokes = [samples]
  if (samples.length > 12 && rnd() < st.liftChance) {
    const cut = Math.floor(range(rnd, 0.3, 0.7) * samples.length)
    strokes = [samples.slice(0, cut), samples.slice(cut + 2)]
  }
  // Camera: as the finger curls into the next pose the fingertip swings off for
  // ~150–200 ms after every stroke — the collector trims that tail (as in the battle screen).
  if (device === 'air') {
    let shift = 0
    strokes = strokes.map((s) => {
      const moved = s.map((p) => ({ ...p, t: p.t + shift }))
      const last = moved[moved.length - 1]
      const a = rnd() * 2 * Math.PI
      const hookMs = range(rnd, 140, 190)
      for (let t = 1000 / hz; t <= hookMs; t += 1000 / hz) {
        const k = t / hookMs
        moved.push({ x: last.x + Math.cos(a) * 0.15 * size * k, y: last.y + Math.sin(a) * 0.15 * size * k, t: last.t + t })
      }
      shift += hookMs
      return moved
    })
  }
  return collect(strokes, device)
}

export type ScribbleKind = 'random-walk' | 'polyline' | 'scrub' | 'loops' | 'blob'
export const SCRIBBLE_KINDS: ScribbleKind[] = ['random-walk', 'polyline', 'scrub', 'loops', 'blob']

/** Something that is not meant to be any glyph: a random walk, random polyline, scrubbing, loopy doodle or a messy blob. */
export function scribble(kind: ScribbleKind, rnd: Rng): StrokePoint[] {
  const size = 200 * range(rnd, 0.6, 1.4)
  const pts: P[] = []
  if (kind === 'random-walk') {
    let x = 0, y = 0, a = rnd() * 2 * Math.PI
    for (let i = 0; i < 160; i++) {
      a += gauss(rnd) * 0.6
      x += Math.cos(a) * 0.02
      y += Math.sin(a) * 0.02
      pts.push({ x, y })
    }
  } else if (kind === 'polyline') {
    const n = 4 + Math.floor(rnd() * 6)
    const v: P[] = Array.from({ length: n }, () => ({ x: rnd(), y: rnd() }))
    for (let i = 1; i < v.length; i++) for (let k = 0; k < 20; k++) pts.push({ x: v[i - 1].x + ((v[i].x - v[i - 1].x) * k) / 20, y: v[i - 1].y + ((v[i].y - v[i - 1].y) * k) / 20 })
  } else if (kind === 'scrub') {
    // Coloring-in: fast back-and-forth hatching drifting across the box.
    const a = rnd() * Math.PI
    const n = 5 + Math.floor(rnd() * 6)
    for (let i = 0; i < n * 20; i++) {
      const s = Math.sin((i / 20) * Math.PI) * 0.5
      const d = i / (n * 20) - 0.5
      pts.push({ x: s * Math.cos(a) - d * Math.sin(a) * 0.8, y: s * Math.sin(a) + d * Math.cos(a) * 0.8 })
    }
  } else if (kind === 'loops') {
    // A loopy doodle drifting sideways (like a telephone cord).
    const loops = 3 + Math.floor(rnd() * 4)
    const r = range(rnd, 0.12, 0.25)
    for (let i = 0; i <= loops * 30; i++) {
      const t = (i / 30) * 2 * Math.PI
      pts.push({ x: i / (loops * 30) + r * Math.cos(t), y: r * Math.sin(t) * range(rnd, 0.95, 1.05) })
    }
  } else {
    // A small messy ball: many overlapping random circles.
    let a = 0
    for (let i = 0; i < 200; i++) {
      a += range(rnd, 0.1, 0.6)
      const r = range(rnd, 0.1, 0.5)
      pts.push({ x: r * Math.cos(a), y: r * Math.sin(a) })
    }
  }
  const t0 = range(rnd, 0, 50)
  const dur = range(rnd, 500, 1500)
  const timed = pts.map((p, i) => ({ x: 200 + p.x * size + gauss(rnd) * 2, y: 400 + p.y * size + gauss(rnd) * 2, t: t0 + (dur * i) / pts.length }))
  return collect([timed], 'touch')
}
