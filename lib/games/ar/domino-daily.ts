// Domino Quanh Phòng — a new puzzle for every day, the same on every phone. It is made up, solved, and played through by
// the machine before anybody gets to see it: one that the machine cannot do is thrown away.
import { inWall, type Wall } from './domino'
import type { Level } from './domino-levels'
import { Yard } from './domino-yard'

export const DAILY = 'ngay-'
type Point = readonly [number, number]
const EAST = Math.PI / 2
/** Half of the field, in pieces. */
const [WIDE, DEEP] = [5, 4]
const GRID = 0.5
const r1 = (v: number) => Math.round(v * 10) / 10

function dice(text: string) {
  let seed = Array.from(text).reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 17)
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Field { walls: readonly Wall[]; vases: readonly Point[] }
const clear = ({ walls, vases }: Field, x: number, z: number) => Math.abs(x) <= WIDE + 1 && Math.abs(z) <= DEEP + 1 && !inWall(walls, x, z, 0.75) && vases.every(([a, b]) => Math.hypot(a - x, b - z) > 1.35)

/** The shortest way around everything, on a grid, from any of `from`. */
function wayTo(field: Field, from: readonly Point[], to: Point): Point[] | null {
  const key = (i: number, k: number) => i * 1000 + k
  const cell = ([x, z]: Point): [number, number] => [Math.round(x / GRID), Math.round(z / GRID)]
  const [ti, tk] = cell(to)
  const best = new Map<number, { far: number; prev: number | null; at: [number, number] }>()
  const open: { k: number; cost: number }[] = []
  for (const p of from) {
    const c = cell(p)
    best.set(key(...c), { far: 0, prev: null, at: c })
    open.push({ k: key(...c), cost: 0 })
  }
  while (open.length) {
    let low = 0
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[low].cost) low = i
    const { k } = open.splice(low, 1)[0]
    const here = best.get(k)
    if (!here) continue
    const [i, j] = here.at
    if (Math.hypot(i - ti, j - tk) < 1.5) {
      const out: Point[] = []
      for (let n: number | null = k; n !== null; n = best.get(n)?.prev ?? null) out.push((best.get(n)?.at ?? [0, 0]).map((v) => v * GRID) as unknown as Point)
      return out.reverse()
    }
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue
      const [a, b] = [i + di, j + dj]
      const far = here.far + Math.hypot(di, dj)
      const n = key(a, b)
      if ((best.get(n)?.far ?? Infinity) <= far + 1e-9 || !clear(field, a * GRID, b * GRID)) continue
      best.set(n, { far, prev: k, at: [a, b] })
      open.push({ k: n, cost: far + Math.hypot(a - ti, b - tk) })
    }
  }
  return null
}
/** Corners taken round. */
const soft = (way: readonly Point[]) => way.map((p, i): Point => {
  const near = way.slice(Math.max(0, i - 2), i + 3)
  return i < 2 || i > way.length - 3 ? p : [r1(near.reduce((s, q) => s + q[0], 0) / near.length), r1(near.reduce((s, q) => s + q[1], 0) / near.length)]
})

const NAMES = ['Mê cung nhỏ', 'Đường vòng', 'Khu vườn lạ', 'Hẻm nhỏ', 'Bày binh', 'Đi chợ', 'Phòng bừa bộn', 'Lối tắt', 'Kẽ hở', 'Đường quê', 'Rẽ đâu đây', 'Sân gạch']

function tryOne(id: string, rnd: () => number): Level | null {
  const pick = (lo: number, hi: number) => r1(lo + rnd() * (hi - lo))
  const start: Point = [-WIDE, Math.round(pick(-2.5, 2.5) / GRID) * GRID]
  const walls: Wall[] = []
  for (let n = 1 + Math.floor(rnd() * 2.6); n > 0; n--) {
    const [x, z] = [pick(-3, 2.6), pick(-DEEP, DEEP - 2)]
    const long = pick(1.8, 4.5)
    const next: Wall = rnd() < 0.6 ? { x0: x, z0: z, x1: r1(x + 0.5), z1: r1(z + long) } : { x0: x, z0: z, x1: r1(x + long * 0.8), z1: r1(z + 0.5) }
    if (!walls.some((w) => next.x0 < w.x1 + 1.6 && next.x1 > w.x0 - 1.6 && next.z0 < w.z1 + 1.6 && next.z1 > w.z0 - 1.6)) walls.push(next)
  }
  const taken: Point[] = [start]
  const put = (lo: number, hi: number, room: number): Point | null => {
    for (let i = 0; i < 20; i++) {
      const p: Point = [pick(lo, hi), pick(-DEEP, DEEP)]
      if (!inWall(walls, p[0], p[1], 0.9) && taken.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > room)) { taken.push(p); return p }
    }
    return null
  }
  const bells = Array.from({ length: 1 + Math.floor(rnd() * 2.7) }, () => put(0.5, WIDE, 2.4)).filter((p): p is Point => !!p)
  const vases = Array.from({ length: Math.floor(rnd() * 4.5) }, () => put(-3.5, WIDE, 1.9)).filter((p): p is Point => !!p)
  if (!bells.length || bells.length + vases.length + walls.length < 3) return null
  const field = { walls, vases }
  // The farthest bell first; the others branch off wherever is nearest.
  const far = [...bells].sort((a, b) => Math.hypot(b[0] - start[0], b[1] - start[1]) - Math.hypot(a[0] - start[0], a[1] - start[1]))
  const way: Point[][] = []
  for (const b of far) {
    const line = wayTo(field, way.length ? way.flatMap((s) => s.slice(2, -2)) : [start], b)
    if (!line || (!way.length && line.length < 10)) return null
    const last = line[line.length - 1]
    const d = Math.hypot(b[0] - last[0], b[1] - last[1]) || 1
    way.push([...soft(line), [r1(b[0] - ((b[0] - last[0]) / d) * 0.45), r1(b[1] - ((b[1] - last[1]) / d) * 0.45)]])
  }
  // Something has to be in the way, or there is nothing to puzzle over.
  const long = way[0].reduce((n, q, i) => (i ? n + Math.hypot(q[0] - way[0][i - 1][0], q[1] - way[0][i - 1][1]) : 0), 0)
  if (long < Math.hypot(far[0][0] - start[0], far[0][1] - start[1]) * (bells.length > 1 ? 1.03 : 1.14)) return null
  const level: Level = {
    id, name: NAMES[Math.floor(rnd() * NAMES.length)], text: bells.length > 1 ? `Một cú đẩy, ${bells.length} chiếc chuông` : 'Tìm đường ngắn nhất tới chuông',
    start: [...start, EAST], things: [...bells.map(([x, z]) => ({ kind: 'chuong' as const, x, z })), ...vases.map(([x, z]) => ({ kind: 'binh' as const, x, z }))],
    walls, stock: 99, par: [99, 99], way,
  }
  const yard = new Yard(level)
  yard.showWay()
  const { used } = yard
  yard.push()
  for (let i = 0; i < 2000 && yard.stage === 'run'; i++) yard.advance(1 / 30)
  const r = yard.result
  if (!r || r.rung < bells.length || r.broken) return null
  // A steady hand does with a little more than the machine.
  return { ...level, stock: Math.ceil(used * 1.9), par: [Math.ceil(used * 1.08) + 1, Math.ceil(used * 1.35) + 1] }
}

let made: Level | null = null
/** `day`: 2027-01-02. Null only if sixty tries in a row came to nothing. */
export function dailyPuzzle(day: string): Level | null {
  const id = DAILY + day
  if (made?.id === id) return made
  for (let n = 0; n < 60; n++) {
    const level = tryOne(id, dice(`${id}/${n}`))
    if (level) return (made = level)
  }
  return null
}
