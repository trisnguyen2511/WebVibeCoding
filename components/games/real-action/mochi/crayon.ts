// Real Action — a box of crayons for a plain canvas. Shapes are coloured in with strokes of their own; whatever moves is
// drawn once per pose and then only pasted (`baked`, `spot`), so a crayon picture costs a slow TV no more than a flat one.
export type Ctx = CanvasRenderingContext2D
export type Pt = readonly [number, number]
/** left, top, right, bottom */
type Edges = readonly [number, number, number, number]

export const INK = '#1F1A20'
export const PAPER_WHITE = '#FFFFFF'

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
const isWhite = (fill: string) => rgb(fill).every((v) => v > 236)
/** The line around something: the same crayon, pressed harder. White paper gets a blue one. */
export const edgeOf = (fill: string) => (rgb(fill).every((v) => v > 222) ? '#4A62B0' : deep(vivid(fill)))
const toned = (sat: (s: number) => number, light: (l: number, yellow: boolean) => number) => remember((colour) => {
  const [r, g, b] = rgb(colour).map((v) => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  const L = light(l, h > 0.66 && h < 1.1), c = (1 - Math.abs(2 * L - 1)) * (d ? Math.min(1, sat(d / (1 - Math.abs(2 * l - 1)))) : 0), x = c * (1 - Math.abs((h % 2) - 1)), m = L - c / 2
  return hex([[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6].map((v) => (v + m) * 255))
})
/** As it comes out of a box of crayons: clear and strong. */
export const vivid = toned((s) => Math.min(Math.max(s, 0.9), s * 1.16 + 0.05), (l, yellow) => l - (yellow ? 0.09 : 0.2) * Math.max(0, 1 - Math.abs(l - 0.8) / 0.24))
/** The same colour pressed harder: stronger, not greyer. */
export const deep = toned((s) => s * 0.86, (l, yellow) => Math.max(0, l - (yellow ? 0.15 : 0.17)))

// ── Wax ───────────────────────────────────────────────────────
const TILE = 420
function sheetOf(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const e = document.createElement('canvas')
  e.width = Math.max(1, Math.ceil(w)); e.height = Math.max(1, Math.ceil(h))
  const g = e.getContext('2d')
  if (!g) throw new Error('no canvas')
  g.lineCap = g.lineJoin = 'round'
  return [e, g]
}
type Field = (x: number, y: number) => number
/** Smooth noise, `cols` by `rows` bumps on a tile, without a seam. Only for whole x; those are worked out beforehand. */
function noise(cols: number, rows: number, seed: number): Field {
  const v = Float32Array.from({ length: cols * rows }, (_, i) => hash(i * 1.37 + seed)), left = new Uint16Array(TILE), right = new Uint16Array(TILE), part = new Float32Array(TILE)
  for (let x = 0; x < TILE; x++) { const a = (x / TILE) * cols, i = Math.floor(a), t = a - i; left[x] = i; right[x] = (i + 1) % cols; part[x] = t * t * (3 - 2 * t) }
  const k = rows / TILE, whole = rows * 8
  return (x, y) => {
    const b = y * k + whole, n = Math.floor(b), t = b - n, w = t * t * (3 - 2 * t), up = (n % rows) * cols, down = ((n + 1) % rows) * cols, l = left[x], r = right[x], u = part[x]
    const over = v[up + l] + (v[up + r] - v[up + l]) * u
    return over + (v[down + l] + (v[down + r] - v[down + l]) * u - over) * w
  }
}
const step = (from: number, to: number, x: number) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t) }
/** How thick the wax lies, 0 to 1, everywhere on a tile. */
const sheetFor = (thick: Field) => {
  const [e, g] = sheetOf(TILE, TILE), d = g.createImageData(TILE, TILE)
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) d.data[(y * TILE + x) * 4 + 3] = 255 * thick(x, y)
  g.putImageData(d, 0, 0)
  return e
}
const sheets: { line?: HTMLCanvasElement; tight?: HTMLCanvasElement; loose?: HTMLCanvasElement; over?: HTMLCanvasElement } = {}
/** How wax takes to paper under a line: solid, a little worn here and there. */
function grain(): HTMLCanvasElement {
  if (sheets.line) return sheets.line
  const tooth = noise(210, 210, 3), worn = noise(38, 38, 9)
  return (sheets.line = sheetFor((x, y) => 1 - 0.8 * step(0.52, 0.95, tooth(x, y) * 0.5 + worn(x, y) * 0.6)))
}
/** An area rubbed in by hand: long strokes, a little bent, pressed now more, now less, thin where they do not meet. */
function rubbed(loose: boolean): HTMLCanvasElement {
  const was = loose ? sheets.loose : sheets.tight
  if (was) return was
  const tooth = noise(190, 190, 5), crumb = noise(84, 84, 6), hair = noise(4, 76, 17), stroke = noise(2, loose ? 24 : 28, 23), press = noise(4, 5, 31), turn = (Math.PI * 2) / TILE
  const open = loose ? 0.1 : 0
  const e = sheetFor((x, y) => {
    const v = y + Math.sin(x * turn + 1) * 9 + Math.sin(x * turn * 2 + y * turn) * 4
    const lies = 0.92 - open + (stroke(x, v) - 0.5) * 0.72 + (hair(x, v) - 0.5) * 0.72 + (press(x, y) - 0.5) * 0.16 + (tooth(x, y) - 0.5) * 0.3 + (crumb(x, y) - 0.5) * 0.34
    return (0.1 + 0.9 * step(0.2, 0.96, lies)) * (1 - tooth(x, y) * 0.2)
  })
  if (loose) sheets.loose = e; else sheets.tight = e
  return e
}
/** Where the hand went over it a second time. */
function twice(): HTMLCanvasElement {
  if (sheets.over) return sheets.over
  const tooth = noise(150, 150, 41), hair = noise(4, 66, 43), stroke = noise(2, 15, 47), turn = (Math.PI * 2) / TILE
  return (sheets.over = sheetFor((x, y) => {
    const v = y + Math.sin(x * turn + 2.4) * 11 + Math.sin(x * turn * 2 - y * turn) * 4
    return 0.5 * step(0.46, 0.9, stroke(x, v) * 0.55 + hair(x, v) * 0.4 + tooth(x, y) * 0.24 - 0.08)
  }))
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
const coloured = remember((id) => {
  const [name, loose] = id.split(' '), colour = vivid(name), [e, g] = sheetOf(TILE, TILE)
  const lay = (sheet: HTMLCanvasElement, paint: string) => {
    const [f, o] = sheetOf(TILE, TILE)
    o.drawImage(sheet, 0, 0)
    o.globalCompositeOperation = 'source-in'
    o.fillStyle = paint
    o.fillRect(0, 0, TILE, TILE)
    g.drawImage(f, 0, 0)
  }
  // The paper between the strokes has a breath of the colour too.
  g.fillStyle = mix(colour, PAPER_WHITE, loose ? 0.8 : 0.6)
  g.fillRect(0, 0, TILE, TILE)
  lay(rubbed(!!loose), colour)
  lay(twice(), deep(colour))
  return repeat(g, e)
})
/** An area coloured in with this crayon; the strokes are in it already, so a moving shape costs one fill. */
export function patch(colour: string, seed = 1, size = 190, loose = false): CanvasPattern {
  const p = coloured(loose ? `${colour} loose` : colour)
  p.setTransform(new DOMMatrix().translateSelf(hash(seed) * TILE, hash(seed + 1) * TILE).rotateSelf(-62 + (hash(seed + 2) - 0.5) * 22).scaleSelf(clamp(size / 210, 0.3, loose ? 1.35 : 0.95)))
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
  /** Goes over the current path: one dry line, and a thinner second go that does not quite hit it. */
  rub(w: number, colour: string) {
    const { c } = this
    c.strokeStyle = wax(colour)
    c.lineWidth = w * 0.82; c.stroke()
    c.lineWidth = w * 0.4; c.translate(w * 0.3, -w * 0.22); c.stroke(); c.translate(-w * 0.3, w * 0.22)
  }
  line(pts: readonly Pt[], w = 6, colour = INK, by = 3) { this.stroke++; this.trace(this.shake(pts, by * 0.5), false); this.rub(w, colour) }

  /** A filled shape with its outline. `wide`: part of the scenery, coloured in with long strokes. */
  shape(pts: readonly Pt[], fill: string, line = 7, by = 4, wide = false) {
    const { c } = this
    this.stroke++
    const p = this.shake(pts, by * 0.55), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1])
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, big = Math.min(w, h), seed = this.stroke * 3.7
    const white = isWhite(fill)
    this.trace(p, true)
    c.fillStyle = white ? PAPER_WHITE : patch(fill, 40 + Math.round(seed), wide ? Math.max(big, 240) : big, wide); c.fill()
    if (line) { this.trace(p, true); this.rub(line, edgeOf(fill)) }
  }

  /** The whole background: a page with dots on it. `colour` was the time of day; paper is white. */
  sky(w: number, h: number, _colour?: string) {
    const { c } = this
    c.fillStyle = PAPER_WHITE
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#C2C0C8'
    c.beginPath()
    for (let y = 22; y < h; y += 46) for (let x = 22; x < w; x += 46) { c.moveTo(x + 2.6, y); c.arc(x, y, 2.6, 0, 7) }
    c.fill()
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
