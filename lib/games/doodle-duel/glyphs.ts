// Glyph templates the player has to draw (in the air with a fingertip, or
// on the touchscreen) to summon a weapon. Every template lives in a unit box
// in *screen* coordinates (x right, y DOWN) so it can be compared directly
// with what the player draws and rendered as-is on the card previews.

export type GlyphId =
  | 'circle'
  | 'triangle'
  | 'zigzag'
  | 'bolt'
  | 'v'
  | 'caret'
  | 'w'
  | 's'
  | 'spiral'
  | 'star'
  | 'heart'
  | 'infinity'
  | 'arc'
  | 'line-h'
  | 'line-v'

export interface GlyphPoint {
  x: number
  y: number
}

export interface Glyph {
  id: GlyphId
  /** Short label shown under the preview, e.g. "Vòng tròn". */
  label: string
  /** One continuous stroke — the order is the suggested drawing direction. */
  points: GlyphPoint[]
  /** Other shapes that also count as this glyph (e.g. a spiral wound the other way). */
  alternates?: GlyphPoint[][]
}

function poly(...pts: [number, number][]): GlyphPoint[] {
  return pts.map(([x, y]) => ({ x, y }))
}

/** Sample a parametric curve t ∈ [t0, t1] into `n` points. */
function curve(n: number, t0: number, t1: number, f: (t: number) => [number, number]): GlyphPoint[] {
  const out: GlyphPoint[] = []
  for (let i = 0; i < n; i++) {
    const t = t0 + ((t1 - t0) * i) / (n - 1)
    const [x, y] = f(t)
    out.push({ x, y })
  }
  return out
}

const deg = (d: number) => (d * Math.PI) / 180

/** Arc on a circle centred (cx, cy) radius r, angles in degrees (y-down: 90° = bottom). */
function arc(cx: number, cy: number, r: number, fromDeg: number, toDeg: number, n = 24): GlyphPoint[] {
  return curve(n, deg(fromDeg), deg(toDeg), (t) => [cx + r * Math.cos(t), cy + r * Math.sin(t)])
}

function star(): GlyphPoint[] {
  const pts: GlyphPoint[] = []
  for (let k = 0; k <= 5; k++) {
    const a = deg(-90 + k * 144)
    pts.push({ x: 0.5 + 0.5 * Math.cos(a), y: 0.5 + 0.5 * Math.sin(a) })
  }
  return pts
}

function heart(): GlyphPoint[] {
  // Classic heart curve, starting at the top cusp; y flipped for screen space.
  return curve(48, 0, Math.PI * 2, (t) => {
    const x = 16 * Math.pow(Math.sin(t), 3)
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    return [(x + 17) / 34, (17 - y) / 34]
  })
}

function infinity(): GlyphPoint[] {
  return curve(48, 0, Math.PI * 2, (t) => {
    const d = 1 + Math.sin(t) * Math.sin(t)
    return [0.5 + (0.5 * Math.cos(t)) / d, 0.5 + (0.5 * Math.sin(t) * Math.cos(t)) / d]
  })
}

function spiral(): GlyphPoint[] {
  return curve(56, 0, 1, (t) => {
    const r = 0.04 + 0.46 * t
    const a = t * 2.25 * Math.PI * 2
    return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]
  })
}

export const GLYPHS: Record<GlyphId, Glyph> = {
  circle: { id: 'circle', label: 'Vòng tròn', points: arc(0.5, 0.5, 0.5, -90, 270, 40) },
  triangle: { id: 'triangle', label: 'Tam giác', points: poly([0.5, 0], [1, 0.9], [0, 0.9], [0.5, 0]) },
  zigzag: { id: 'zigzag', label: 'Chữ Z', points: poly([0, 0], [1, 0], [0, 1], [1, 1]) },
  bolt: { id: 'bolt', label: 'Tia sét', points: poly([0.65, 0], [0.15, 0.55], [0.85, 0.45], [0.35, 1]) },
  v: { id: 'v', label: 'Chữ V', points: poly([0, 0], [0.5, 1], [1, 0]) },
  caret: { id: 'caret', label: 'Mái nhà ^', points: poly([0, 1], [0.5, 0], [1, 1]) },
  w: { id: 'w', label: 'Chữ W', points: poly([0, 0], [0.25, 1], [0.5, 0.35], [0.75, 1], [1, 0]) },
  s: {
    id: 's',
    label: 'Chữ S',
    points: [...arc(0.5, 0.25, 0.25, -30, -270, 20), ...arc(0.5, 0.75, 0.25, -90, 150, 20).slice(1)],
  },
  // Left- or right-handed, a spiral may be wound either way: its mirror image counts too.
  spiral: { id: 'spiral', label: 'Xoắn ốc', points: spiral(), alternates: [spiral().map((p) => ({ x: 1 - p.x, y: p.y }))] },
  star: { id: 'star', label: 'Ngôi sao', points: star() },
  heart: { id: 'heart', label: 'Trái tim', points: heart() },
  infinity: { id: 'infinity', label: 'Vô cực ∞', points: infinity() },
  arc: { id: 'arc', label: 'Cánh cung )', points: arc(0.1, 0.5, 0.5, -90, 90, 28) },
  'line-h': { id: 'line-h', label: 'Gạch ngang', points: poly([0, 0.5], [1, 0.5]) },
  'line-v': { id: 'line-v', label: 'Gạch dọc', points: poly([0.5, 0], [0.5, 1]) },
}

export const ALL_GLYPH_IDS = Object.keys(GLYPHS) as GlyphId[]

/**
 * Pairs that a sloppy air-drawn stroke can be mistaken for each other — the
 * card dealer never puts both halves of a pair in the same hand, so the
 * recognizer only ever has to tell apart shapes that look clearly different.
 * Tuned with __tests__/lib/doodle-duel-recognizer.test.ts.
 */
export const CONFUSABLE_PAIRS: [GlyphId, GlyphId][] = [
  ['zigzag', 'spiral'],
  ['zigzag', 'triangle'],
  ['zigzag', 'star'],
  ['zigzag', 'heart'],
  ['zigzag', 'circle'],
  ['zigzag', 'arc'],
  ['zigzag', 'w'],
  ['circle', 'heart'],
  ['circle', 'spiral'],
  ['circle', 's'],
  ['circle', 'triangle'],
  ['spiral', 'heart'],
  ['spiral', 'bolt'],
  ['triangle', 'caret'],
  ['bolt', 'star'],
  ['v', 'w'],
  ['zigzag', 's'],
  ['line-h', 'infinity'],
  ['w', 'bolt'],
  ['s', 'spiral'],
]

export function areConfusable(a: GlyphId, b: GlyphId): boolean {
  return CONFUSABLE_PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
}
