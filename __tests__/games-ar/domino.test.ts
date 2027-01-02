import { blocked, free, Pen, Run, STEP, type Kind, type Piece } from '@/lib/games/ar/domino'

let id = 0
const piece = (x: number, z: number, yaw = 0, kind: Kind = 'quan'): Piece => ({ id: ++id, kind, x, z, yaw, color: 0 })
const row = (n: number, z = 0) => Array.from({ length: n }, (_, i) => piece(i * STEP, z, Math.PI / 2))
const finish = (r: Run) => { const hits = []; for (let t = 0; t < 60 && !r.over; t += 1 / 60) { r.advance(1 / 60); hits.push(...r.hear()) } return hits }
/** What a finger going through these points leaves behind. */
function drawn(points: [number, number][], walls: { x0: number; z0: number; x1: number; z1: number }[] = [], all: Piece[] = []) {
  const pen = new Pen(() => all, (x, z, yaw) => { if (!free(all, x, z) || walls.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1)) return null; const p = piece(x, z, yaw); all.push(p); return p })
  points.forEach(([x, z]) => pen.to(x, z))
  pen.end(...points[points.length - 1])
  return all
}
const bend = (r: number, turns = 1, n = 200): [number, number][] => Array.from({ length: n * turns + 1 }, (_, i) => [Math.cos((i / n) * 2 * Math.PI) * r, Math.sin((i / n) * 2 * Math.PI) * r])

test('a row falls one after the other, at an even pace', () => {
  const list = row(40)
  const r = new Run(list)
  expect(r.push(list[0].id)).toBe(true)
  const hits = finish(r)
  expect(r.count).toBe(40)
  expect(hits.map((h) => h.id)).toEqual(list.slice(1).map((p) => p.id))
  expect(r.over).toBe(true)
  const pace = 39 / r.time
  expect(pace).toBeGreaterThan(8)
  expect(pace).toBeLessThan(18)
  // They lie on each other like tiles, the last one flat.
  const a = list.map((p) => r.falls.get(p.id)!.a)
  expect(a[39]).toBeCloseTo(Math.PI / 2, 1)
  a.slice(0, 38).forEach((v) => { expect(v).toBeGreaterThan(0.9); expect(v).toBeLessThan(1.5) })
})
test('pushed from the other end, it falls the other way', () => {
  const list = row(10)
  const r = new Run(list)
  r.push(list[9].id)
  finish(r)
  expect(r.count).toBe(10)
  expect(r.falls.get(list[0].id)!.dir).toBe(-1)
})
test('a gap too wide stops it, and so does one standing sideways', () => {
  const list = [...row(5), ...row(5).map((p) => ({ ...p, x: p.x + 5 * STEP + 0.8 }))]
  const r = new Run(list)
  r.push(list[0].id)
  finish(r)
  expect(r.count).toBe(5)
  const edge = row(6)
  edge[3].yaw = 0
  const q = new Run(edge)
  q.push(edge[0].id)
  finish(q)
  expect(q.count).toBe(3)
  // Leaning on the one that stood firm.
  expect(q.falls.get(edge[2].id)!.a).toBeLessThan(0.9)
})
test('what a finger draws stands evenly and falls to the last piece, round corners too', () => {
  for (const points of [[[0, 0], [8, 0]], [[0, 0], [5, 0], [5, 5]], [[0, 0], [5, 0], [1, 2]], bend(3), bend(1.6)] as [number, number][][]) {
    const list = drawn(points)
    for (let i = 1; i < list.length; i++) expect(Math.hypot(list[i].x - list[i - 1].x, list[i].z - list[i - 1].z)).toBeLessThan(STEP + 0.12)
    const r = new Run(list)
    r.push(list[0].id, [list[1].x - list[0].x, list[1].z - list[0].z])
    finish(r)
    expect(`${r.count}/${list.length}`).toBe(`${list.length}/${list.length}`)
  }
})
test('a line that starts at another one splits the fall in two', () => {
  const a = drawn([[0, 0], [8, 0]])
  const n = a.length
  drawn([[4.1, 0.3], [6, 5]], [], a)
  expect(a.length).toBeGreaterThan(n + 7)
  drawn([[5.1, -0.3], [5, -5]], [], a)
  const r = new Run(a)
  r.push(a[0].id)
  finish(r)
  expect(r.count).toBe(a.length)
})
test('a line begun at the end of another goes on from there', () => {
  const a = drawn([[0, 0], [4, 0]])
  const n = a.length
  drawn([[4, 0.2], [4, 5]], [], a)
  const r = new Run(a)
  r.push(a[0].id)
  finish(r)
  expect(n).toBeGreaterThan(6)
  expect(r.count).toBe(a.length)
})
test('a line stops at a wall and goes on behind it', () => {
  const a = drawn([[0, 0], [2, 0], [4, 0], [5, 0], [8, 0]], [{ x0: 2.5, z0: -2, x1: 3.5, z1: 2 }])
  expect(a.some((p) => p.x > 2.5 && p.x < 3.5)).toBe(false)
  expect(a.some((p) => p.x > 6)).toBe(true)
})
test('a tap is one piece; on top of another there is none', () => {
  expect(drawn([[1, 1]])).toHaveLength(1)
  expect(free([piece(0, 0)], 0.2, 0)).toBe(false)
  expect(free([piece(0, 0)], 0.5, 0)).toBe(true)
  expect(free([piece(0, 0)], 0.45, 0, 'bong')).toBe(false)
})
test('the ball carries the push over a gap', () => {
  const list = [...row(5), piece(5 * STEP + 0.1, 0, 0, 'bong'), ...row(4).map((p) => ({ ...p, x: p.x + 7 }))]
  const r = new Run(list)
  r.push(list[0].id)
  const hits = finish(r)
  expect(hits.some((h) => h.kind === 'bong')).toBe(true)
  expect(r.count).toBe(9)
  expect(r.balls.get(list[5].id)!.x).toBeGreaterThan(5)
})
test('bells ring once and stop what leans on them', () => {
  const list = [...row(3), piece(3 * STEP + 0.15, 0, 0, 'chuong')]
  const r = new Run(list)
  r.push(list[0].id)
  expect(finish(r).filter((h) => h.kind === 'chuong')).toHaveLength(1)
})
test('a wall holds a falling piece up, and is not drawn through', () => {
  const wall = { x0: 1.2, z0: -1, x1: 1.6, z1: 1 }
  const list = [piece(0.8, 0, Math.PI / 2)]
  const r = new Run(list, [wall])
  r.push(list[0].id, [1, 0])
  finish(r)
  expect(r.falls.get(list[0].id)!.a).toBeLessThan(0.6)
  expect(blocked([wall], 0, 0, 3, 0)).toBe(true)
  expect(blocked([wall], 0, 2, 3, 2)).toBe(false)
  expect(blocked([wall], 0, 0, 0, 3)).toBe(false)
})
test('the same push gives the same fall, however the time is cut up', () => {
  const end = (dt: number) => {
    const list = drawn(bend(2.5)).map((p, i) => ({ ...p, id: i }))
    const r = new Run(list)
    r.push(0)
    for (let t = 0; t < 30 && !r.over; t += dt) r.advance(dt)
    return [r.count, r.time.toFixed(2)]
  }
  expect(end(1 / 120)).toEqual(end(1 / 30))
})
