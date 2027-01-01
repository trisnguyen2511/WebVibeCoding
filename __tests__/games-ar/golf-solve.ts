// Plays a hole through: tries strokes in all directions, keeps the best places reached, and goes on from there.
import { Roll, STEP, type Hole } from '@/lib/games/ar/golf'

interface Spot { at: readonly [number, number]; time: number; way: string[] }
/** Fewest strokes found, and how many of the first strokes go straight in. */
export function solve(hole: Hole, most: number, angles = 60, powers = [0.25, 0.4, 0.55, 0.7, 0.85, 1]): { strokes: number; direct: number; way: string[] } | null {
  const start = new Roll(hole)
  // Steps from the cup for every tile a ball can roll over: walls count, water does not help.
  const far = new Map<string, number>()
  const line: [number, number][] = [[Math.floor(start.cup[0]), Math.floor(start.cup[1])]]
  far.set(line[0].join(), 0)
  while (line.length) {
    const [x, z] = line.shift()!
    const c = hole.rows[z][x]
    const next: [number, number][] = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]
    if (c === '2' || c === '1') hole.rows.forEach((r, j) => Array.from(r).forEach((o, i) => { if ((o === '1' || o === '2') && o !== c) next.push([i, j]) }))
    for (const n of next) if (!far.has(n.join()) && !'# tw'.includes(hole.rows[n[1]]?.[n[0]] ?? ' ')) { far.set(n.join(), far.get([x, z].join())! + 1); line.push(n) }
  }
  let spots: Spot[] = [{ at: start.tee, time: 0, way: [] }]
  for (let stroke = 1; stroke <= most; stroke++) {
    const next: (Spot & { far: number })[] = []
    let direct = 0
    for (const s of spots) for (let a = 0; a < angles; a++) for (const p of powers) for (const wait of hole.movers ? [0, 0.9, 1.8] : [0]) {
      const r = new Roll(hole, s.time + wait, s.at)
      const way = [...s.way, `${Math.round((a / angles) * 360)}°${p}`]
      r.hit((a / angles) * Math.PI * 2, p)
      while (r.moving) r.step()
      if (r.done) { direct++; if (stroke > 1 || a === angles - 1) return { strokes: stroke, direct, way }; continue }
      if (r.happened.includes('water')) continue
      const at = [r.ball.x, r.ball.z] as const
      next.push({ at, time: r.time, way, far: far.get(at.map(Math.floor).join()) ?? 99 })
    }
    if (direct) return { strokes: stroke, direct, way: [] }
    const seen = new Set<string>()
    spots = next.sort((a, b) => a.far - b.far).filter((s) => { const k = s.at.map((v) => Math.round(v * 1.5)).join(); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 8)
  }
  return null
}
export const seconds = (n: number) => Math.round(n / STEP)
