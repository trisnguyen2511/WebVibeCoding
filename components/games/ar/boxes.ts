// Figures made of little lumps of clay, in one piece: boxes with soft edges, balls and rolls.
import * as THREE from 'three'
import { tone } from './dough'

/** Without one it is a box. `tru` stands upright and is round seen from above, `vien` too, and its ends are round as well; `tam` is a slab with wide round corners. */
export type Form = 'cau' | 'tru' | 'vien' | 'tam'
/** Size, middle, colour. */
export type Box = [w: number, h: number, d: number, x: number, y: number, z: number, color: string, form?: Form]

interface Lump { corners: readonly { s: readonly [number, number, number]; d: readonly [number, number, number] }[]; index: readonly number[] }
const lumps: Lump[] = []
/** An eighth of a ball in every corner, with the sides and edges between them: so many steps around each edge. */
function lump(n: number): Lump {
  if (lumps[n]) return lumps[n]
  const corners: { s: [number, number, number]; d: [number, number, number] }[] = []
  const index: number[] = []
  const at = new Map<string, number>()
  const signs = [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => [x, y, z] as [number, number, number])))
  const id = (s: readonly number[], i: number, j: number) => at.get(`${s}|${i}|${j}`) ?? 0
  for (const s of signs) for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    // Evenly spread along every edge, so that a ball is as round everywhere.
    const d = [i, j, n - i - j].map((v) => Math.sin(((v / n) * Math.PI) / 2))
    const long = Math.hypot(...d)
    at.set(`${s}|${i}|${j}`, corners.length)
    corners.push({ s, d: d.map((v, k) => (v / long) * s[k]) as [number, number, number] })
  }
  // Which way round does not have to be known beforehand: the outside is where the corners look.
  const three = (a: number, b: number, c: number) => {
    const p = [a, b, c].map((k) => corners[k].s.map((v, i) => v * 2 + corners[k].d[i]))
    const [u, v] = [p[1].map((x, i) => x - p[0][i]), p[2].map((x, i) => x - p[0][i])]
    const out = (u[1] * v[2] - u[2] * v[1]) * (p[0][0] + p[1][0] + p[2][0]) + (u[2] * v[0] - u[0] * v[2]) * (p[0][1] + p[1][1] + p[2][1]) + (u[0] * v[1] - u[1] * v[0]) * (p[0][2] + p[1][2] + p[2][2])
    index.push(a, ...(out > 0 ? [b, c] : [c, b]))
  }
  const four = (a: number, b: number, c: number, d: number) => { three(a, b, c); three(a, c, d) }
  for (const s of signs) for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    three(id(s, i, j), id(s, i + 1, j), id(s, i, j + 1))
    if (i + j < n - 1) three(id(s, i + 1, j), id(s, i + 1, j + 1), id(s, i, j + 1))
  }
  for (let axis = 0; axis < 3; axis++) for (const s of signs) {
    const over = s.map((v, k) => (k === axis ? -v : v))
    // The edge between this corner and the one across.
    if (s[axis] > 0) for (let t = 0; t < n; t++) {
      const p = (k: number): [number, number] => (axis === 0 ? [0, k] : axis === 1 ? [k, 0] : [k, n - k])
      four(id(s, ...p(t)), id(s, ...p(t + 1)), id(over, ...p(t + 1)), id(over, ...p(t)))
    }
    const [b, c] = [(axis + 1) % 3, (axis + 2) % 3]
    // The flat side this way, once for all four of its corners.
    if (s[b] > 0 && s[c] > 0) {
      const tip: [number, number] = axis === 0 ? [n, 0] : axis === 1 ? [0, n] : [0, 0]
      const turn = (y: number, z: number) => { const o = [...s]; o[b] = y; o[c] = z; return id(o, ...tip) }
      four(turn(1, 1), turn(1, -1), turn(-1, -1), turn(-1, 1))
    }
  }
  return (lumps[n] = { corners, index })
}

/** `soft`: how round the edges are, at most, in the unit of the list; `steps`: around an edge. */
export function boxes(list: readonly Box[], soft = 0.1, steps = 2): THREE.BufferGeometry {
  const [at, up, hue, index]: number[][] = [[], [], [], []]
  const most = Math.max(...list.map((b) => Math.min(b[0], b[2])))
  for (const [w, h, d, x, y, z, color, form] of list) {
    const half = [w / 2, h / 2, d / 2]
    const edge = Math.min(soft, Math.min(w, h, d) * 0.46)
    const r = form === 'cau' ? half : form === 'tru' ? [half[0], Math.min(soft, half[1]), half[2]] : form === 'vien' ? [half[0], Math.min(half[0], half[1]), half[2]] : form === 'tam' ? [Math.min(half[0], half[2]) * 0.34, half[1], Math.min(half[0], half[2]) * 0.34] : [edge, edge, edge]
    // Small ones and plain edges do not need as many.
    const { corners, index: faces } = lump(form ? steps + (Math.min(w, d) > most * 0.35 ? 2 : 0) : Math.max(w, h, d) < soft * 2 ? Math.max(1, steps - 1) : steps)
    const c = tone(color)
    const from = at.length / 3
    for (const { s, d: dir } of corners) {
      const n = dir.map((v, k) => v / r[k])
      const long = Math.hypot(...n)
      at.push(x + s[0] * (half[0] - r[0]) + dir[0] * r[0], y + s[1] * (half[1] - r[1]) + dir[1] * r[1], z + s[2] * (half[2] - r[2]) + dir[2] * r[2])
      up.push(n[0] / long, n[1] / long, n[2] / long)
      hue.push(c.r, c.g, c.b)
    }
    for (let i = 0; i < faces.length; i += 3) {
      const [p, q, r] = [0, 1, 2].map((k) => (from + faces[i + k]) * 3)
      const same = (m: number, n: number) => Math.abs(at[m] - at[n]) + Math.abs(at[m + 1] - at[n + 1]) + Math.abs(at[m + 2] - at[n + 2]) < 1e-9
      // A ball has no sides or edges: what would be one is a single spot.
      if (!same(p, q) && !same(q, r) && !same(p, r)) index.push(p / 3, q / 3, r / 3)
    }
  }
  const g = new THREE.BufferGeometry()
  for (const [name, values] of [['position', at], ['normal', up], ['color', hue]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(values, 3))
  g.setIndex(index)
  return g
}

/** A crumb, in whatever colour: splinters, chips, dust. */
export const splinter = () => boxes([[1, 1, 1, 0, 0, 0, '#FFFFFF', 'cau']], 0.5, 1)
