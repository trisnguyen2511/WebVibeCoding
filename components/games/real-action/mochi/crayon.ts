// Real Action — a box of crayons for a plain canvas. Shapes are coloured in with strokes of their own; whatever moves is
// drawn once per pose and then only pasted (`baked`, `spot`), so a crayon picture costs a slow TV no more than a flat one.
export type Ctx = CanvasRenderingContext2D
export type Pt = readonly [number, number]
/** left, top, right, bottom */
type Edges = readonly [number, number, number, number]

export const INK = '#4A3B47'
export const PAPER_WHITE = '#FFFDF6'

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

// ── Colours ───────────────────────────────────────────────────
type Rgb = [number, number, number]
const rgb = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
function remember<T>(make: (id: string) => T): (id: string) => T {
  const all = new Map<string, T>()
  return (id) => { let x = all.get(id); if (x === undefined) all.set(id, x = make(id)); return x }
}
const mixed = remember((id) => { const [a, b, k] = id.split(' '), x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * Number(k))) })
/** Six-digit colours only. */
export const mix = (a: string, b: string, k: number) => mixed(`${a} ${b} ${k}`)
/** The line around something of this colour. */
export const edgeOf = (fill: string) => mix(fill, '#4B2440', rgb(fill).every((v) => v > 225) ? 0.72 : 0.6)
/** The same colour pressed harder: stronger, not greyer. */
export const deep = remember((colour) => {
  const [r, g, b] = rgb(colour).map((v) => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0, L = Math.max(0, l - 0.1)
  const c = (1 - Math.abs(2 * L - 1)) * Math.min(1, sat), x = c * (1 - Math.abs((h % 2) - 1)), m = L - c / 2
  return hex([[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6].map((v) => (v + m) * 255))
})

// ── Wax ───────────────────────────────────────────────────────
const TILE = 300
function sheetOf(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const e = document.createElement('canvas')
  e.width = Math.max(1, Math.ceil(w)); e.height = Math.max(1, Math.ceil(h))
  const g = e.getContext('2d')
  if (!g) throw new Error('no canvas')
  g.lineCap = g.lineJoin = 'round'
  return [e, g]
}
let grainy: HTMLCanvasElement | null = null
/** How wax takes to paper: mostly covered, a little of the paper left. Repeats without a seam. */
function grain(): HTMLCanvasElement {
  if (grainy) return grainy
  const n = TILE, at = (v: Float32Array, x: number, y: number) => v[((y + n) % n) * n + ((x + n) % n)]
  const soft = (v: Float32Array) => v.map((_, i) => { const x = i % n, y = Math.floor(i / n); return (at(v, x, y) * 2 + at(v, x + 1, y) + at(v, x - 1, y) + at(v, x, y + 1) + at(v, x, y - 1)) / 6 })
  const fine = soft(Float32Array.from({ length: n * n }, (_, i) => hash(i * 1.37)))
  let wide = Float32Array.from({ length: n * n }, (_, i) => hash(i * 2.11 + 5))
  for (let i = 0; i < 5; i++) wide = soft(wide)
  const [e, g] = sheetOf(n, n), d = g.createImageData(n, n)
  for (let i = 0; i < n * n; i++) d.data[i * 4 + 3] = 255 * clamp(0.97 - Math.max(0, (fine[i] - 0.5) * 0.7 + (wide[i] - 0.5) * 4.5) * 0.95, 0.42, 1)
  g.putImageData(d, 0, 0)
  return (grainy = e)
}
const repeat = (g: Ctx, e: HTMLCanvasElement): CanvasPattern => { const p = g.createPattern(e, 'repeat'); if (!p) throw new Error('no pattern'); return p }
/** A crayon of this colour. */
export const wax = remember((colour) => {
  const [e, g] = sheetOf(TILE, TILE)
  g.drawImage(grain(), 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = colour
  g.fillRect(0, 0, TILE, TILE)
  return repeat(g, e)
})
const coloured = remember((colour) => {
  const [e, g] = sheetOf(TILE, TILE)
  g.fillStyle = mix(colour, '#FFFFFF', 0.13)
  g.fillRect(0, 0, TILE, TILE)
  g.strokeStyle = wax(colour)
  g.globalAlpha = 0.95
  for (let i = 0; i < 15; i++) for (const dy of [0, -TILE, TILE]) {
    const y = i * 20 + (hash(i * 3.3) - 0.5) * 5 + dy
    g.lineWidth = 17 + hash(i * 9.1) * 4
    g.beginPath()
    for (let x = -30; x <= TILE + 30; x += 15) g.lineTo(x, y + Math.sin((x / TILE) * Math.PI * 2 + i) * 3)
    g.stroke()
  }
  return repeat(g, e)
})
/** An area coloured in with this crayon; the strokes are in it already, so a moving shape costs one fill. */
export function patch(colour: string, seed = 1, size = 190): CanvasPattern {
  const p = coloured(colour)
  p.setTransform(new DOMMatrix().translateSelf(hash(seed) * TILE, hash(seed + 1) * TILE).rotateSelf(-38 + (hash(seed + 2) - 0.5) * 34).scaleSelf(clamp(size / 190, 0.35, 1.1)))
  return p
}

// ── Outlines ──────────────────────────────────────────────────
export const oval = (x: number, y: number, rx: number, ry: number, turn = 0, n = 14): Pt[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, u = Math.cos(a) * rx * 1.06, v = Math.sin(a) * ry * 1.06
  return [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)]
})
export const box = (x: number, y: number, w: number, h: number, r = 16): Pt[] => [[x + r, y], [x + w / 2, y], [x + w - r, y], [x + w, y], [x + w, y + r], [x + w, y + h / 2], [x + w, y + h - r], [x + w, y + h], [x + w - r, y + h], [x + w / 2, y + h], [x + r, y + h], [x, y + h], [x, y + h - r], [x, y + h / 2], [x, y + r], [x, y]]

const MOST = 26e6
/** Few sizes: a camera that glides must not ask for a new picture every frame. */
const sizeOf = (k: number) => clamp(k < 0.5 ? Math.ceil(k * 20 - 0.01) / 20 : Math.ceil(k * 4 - 0.01) / 4, 0.1, 2.5)

export class Crayon {
  /** Which of a few shaky versions of the same line. */
  boil = 0
  private stroke = 0
  private poses = new Map<string, HTMLCanvasElement>()
  private lastOf = new Map<string, string>()
  private kept = new Map<string, HTMLCanvasElement>()
  private stored = 0
  private fresh = 0

  constructor(public c: Ctx) { c.lineCap = c.lineJoin = 'round' }

  /** Before every frame. */
  next() { this.fresh = 0; this.stroke = 0 }
  forget() { this.poses.clear(); this.lastOf.clear(); this.kept.clear(); this.stored = 0 }
  /** Shapes drawn from here on shake the same way every time. */
  seed(n: number) { this.stroke = n }

  trace(pts: readonly Pt[], closed: boolean) {
    const { c } = this, n = pts.length
    const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const bend = (p: Pt, to: Pt) => c.quadraticCurveTo(p[0], p[1], to[0], to[1])
    c.beginPath()
    const from = closed ? mid(pts[n - 1], pts[0]) : pts[0]
    c.moveTo(from[0], from[1])
    if (closed) {
      for (let i = 0; i < n; i++) bend(pts[i], mid(pts[i], pts[(i + 1) % n]))
      c.closePath()
    } else {
      for (let i = 1; i < n - 1; i++) bend(pts[i], mid(pts[i], pts[i + 1]))
      c.lineTo(pts[n - 1][0], pts[n - 1][1])
    }
  }
  private shake(pts: readonly Pt[], by: number): Pt[] {
    const { stroke: s, boil: b } = this
    return pts.map(([x, y], i) => [x + (hash(s * 31 + i * 7 + b * 53) - 0.5) * by, y + (hash(s * 17 + i * 13 + b * 71) - 0.5) * by])
  }
  /** Goes over the current path: pressed once, and a lighter second go. */
  rub(w: number, colour: string) {
    const { c } = this, a = c.globalAlpha
    c.strokeStyle = wax(colour)
    c.lineWidth = w; c.stroke()
    c.globalAlpha = a * 0.65
    c.lineWidth = w * 0.62; c.translate(w * 0.14, w * 0.1); c.stroke(); c.translate(-w * 0.14, -w * 0.1)
    c.globalAlpha = a
  }
  line(pts: readonly Pt[], w = 6, colour = INK, by = 3) { this.stroke++; this.trace(this.shake(pts, by * 0.5), false); this.rub(w, colour) }

  /** A filled shape with its outline. `wide`: part of the scenery, coloured in with long strokes. */
  shape(pts: readonly Pt[], fill: string, line = 7, by = 4, wide = false) {
    const { c } = this
    this.stroke++
    const p = this.shake(pts, by * 0.55), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1])
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, big = Math.min(w, h), seed = this.stroke * 3.7
    const white = rgb(fill).every((v) => v > 236), was = c.globalAlpha
    this.trace(p, true)
    if (wide) {
      c.fillStyle = white ? '#FFFFFF' : mix(fill, '#FFFFFF', 0.2); c.fill()
      if (!white) { c.save(); c.clip(); this.hatch(x, y, w, h, -0.3, 34, fill, seed); c.restore() }
    } else {
      c.fillStyle = white ? '#FFFFFF' : patch(fill, 40 + Math.round(seed), big); c.fill()
      // Pressed harder along the edge, and a light spot where the sun falls.
      if (big > 60 && line) {
        c.save(); c.clip()
        c.translate(big * 0.03, big * 0.05)
        c.strokeStyle = wax(white ? '#D9D3EA' : deep(fill))
        for (const [m, a] of [[0.3, 0.28], [0.17, 0.4]]) { c.globalAlpha = was * a; c.lineWidth = big * m; this.trace(p, true); c.stroke() }
        c.restore()
        c.globalAlpha = was * 0.6; c.strokeStyle = '#FFFFFF'; c.lineWidth = big * 0.05
        c.beginPath(); c.moveTo(x + w * 0.13, y + h * 0.36); c.quadraticCurveTo(x + w * 0.16, y + h * 0.2, x + w * 0.29, y + h * 0.12); c.stroke()
        c.globalAlpha = was
      }
    }
    if (line) { this.trace(p, true); this.rub(line, edgeOf(fill)) }
  }

  /** Colours a box in, back and forth, a little bent, as a hand does it. Goes over its edges: clip. */
  hatch(x: number, y: number, w: number, h: number, angle: number, thick: number, colour: string, seed: number, strength = 1) {
    const { c } = this
    const R = Math.hypot(w, h) / 2 + thick, cs = Math.cos(angle), sn = Math.sin(angle)
    const at = (u: number, v: number): Pt => [x + w / 2 + u * cs - v * sn, y + h / 2 + u * sn + v * cs]
    c.save()
    c.strokeStyle = wax(colour); c.lineWidth = thick
    for (const [pass, alpha] of [[0, 0.95], [1, 0.6]]) {
      c.globalAlpha = alpha * strength
      c.beginPath()
      for (let v = -R, i = 0; v < R + thick; v += thick * 0.86, i++) {
        const s = i % 2 ? 1 : -1, q = v + (hash(seed + i * 3.1 + pass * 40) - 0.5) * thick * 0.5 + pass * thick * 0.4
        const a = at(-s * R, q), m = at(0, q + R * 0.12), b = at(s * R, q + (hash(seed + i * 7.7 + pass * 11) - 0.5) * thick * 0.4)
        if (!i) c.moveTo(a[0], a[1])
        c.quadraticCurveTo(m[0], m[1], b[0], b[1])
      }
      c.stroke()
    }
    c.restore()
  }
  /** The whole background. */
  sky(w: number, h: number, colour: string) {
    this.c.fillStyle = mix(colour, '#FFFFFF', 0.45)
    this.c.fillRect(0, 0, w, h)
    this.hatch(0, 0, w, h, -0.1, 46, mix(colour, '#FFFFFF', 0.12), 7, 0.8)
  }
  /** A stripe of wax, upright or level. */
  band(a: Pt, b: Pt, w: number, colour: string, alpha: number) {
    const { c } = this, up = a[0] === b[0]
    c.save()
    c.globalAlpha = alpha; c.lineCap = 'butt'; c.strokeStyle = wax(colour); c.lineWidth = w * 0.54
    for (const q of [-0.25, 0.25]) { const dx = up ? q * w : 0, dy = up ? 0 : q * w; c.beginPath(); c.moveTo(a[0] + dx, a[1] + dy); c.lineTo(b[0] + dx, b[1] + dy); c.stroke() }
    c.restore()
  }

  // ── Drawn once ──────────────────────────────────────────────
  private on(g: Ctx, seed: number, draw: () => void) {
    const { c, stroke } = this
    this.c = g
    this.stroke = seed
    try { draw() } finally { this.c = c; this.stroke = stroke }
  }
  private get scale() { const m = this.c.getTransform(); return Math.hypot(m.a, m.b) }

  /** Scenery: as large as the canvas, drawn when `key` is new. `show` false only prepares it. */
  still(key: string, draw: () => void, show = true) {
    const { c } = this, { width, height } = c.canvas, id = `${key}|${width}x${height}`
    let e = this.kept.get(id)
    if (!e) {
      if (this.kept.size > 6) this.kept.clear()
      const [made, g] = sheetOf(width, height)
      g.setTransform(c.getTransform())
      const { boil } = this
      this.boil = 0
      this.on(g, 500, draw)
      this.boil = boil
      this.kept.set(id, e = made)
    }
    if (!show) return
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(e, 0, 0); c.restore()
  }
  has(key: string) { return this.kept.has(`${key}|${this.c.canvas.width}x${this.c.canvas.height}`) }

  private store(id: string, e: HTMLCanvasElement) {
    this.poses.set(id, e)
    this.stored += e.width * e.height
    for (const [k, v] of Array.from(this.poses)) { if (this.stored < MOST) break; this.poses.delete(k); this.stored -= v.width * v.height }
  }
  /** `slot` is the thing, `pose` how it looks now. Few new poses a frame: a late one shows the last pose for that moment. */
  baked(slot: string, pose: string, [x0, y0, x1, y1]: Edges, draw: () => void, seed = 900) {
    const ratio = sizeOf(this.scale), id = `${slot}|${pose}|${ratio}`, same = `${slot}|${ratio}`
    let e = this.poses.get(id)
    const last = this.lastOf.get(same)
    if (e) { this.poses.delete(id); this.poses.set(id, e) }
    else if (this.fresh >= 2 && last && this.poses.has(last)) e = this.poses.get(last)
    else {
      this.fresh++
      const [made, g] = sheetOf((x1 - x0) * ratio, (y1 - y0) * ratio)
      g.setTransform(ratio, 0, 0, ratio, -x0 * ratio, -y0 * ratio)
      this.on(g, seed, draw)
      this.store(id, e = made)
      this.lastOf.set(same, id)
    }
    if (e) this.c.drawImage(e, x0, y0, e.width / ratio, e.height / ratio)
  }
  /** For small things that grow, shrink or turn: one picture, pasted `k` times as large. */
  spot(slot: string, k: number, [x0, y0, x1, y1]: Edges, draw: () => void) {
    const big = sizeOf(this.scale), id = `${slot}|${big}`
    let e = this.poses.get(id)
    if (!e) {
      const [made, g] = sheetOf((x1 - x0) * big, (y1 - y0) * big)
      g.setTransform(big, 0, 0, big, -x0 * big, -y0 * big)
      this.on(g, 900, draw)
      this.store(id, e = made)
    }
    this.c.drawImage(e, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k)
  }
}
