// Gôn Quanh Phòng — the machine plays a hole through: strokes in all directions, keeps the best places reached, and goes
// on from there. Says whether a hole can be done at all, and in how few strokes.
import { Roll, type Hole } from './golf'

/** Direction, strength, and seconds to wait first. */
export type Stroke = readonly [angle: number, power: number, wait: number]
interface Spot { at: readonly [number, number]; time: number; way: Stroke[] }
const KEPT = 8
const POWERS = [0.25, 0.4, 0.55, 0.7, 0.85, 1]

/** Steps from the cup for every tile a ball can roll over: walls count, water does not help. */
function farFromCup(hole: Hole, cup: readonly [number, number]): Map<string, number> {
  const far = new Map<string, number>()
  const line: [number, number][] = [[Math.floor(cup[0]), Math.floor(cup[1])]]
  far.set(line[0].join(), 0)
  for (let at = line.shift(); at; at = line.shift()) {
    const [x, z] = at
    const c = hole.rows[z][x]
    const next: [number, number][] = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]
    if (c === '2' || c === '1') hole.rows.forEach((r, j) => Array.from(r).forEach((o, i) => { if ((o === '1' || o === '2') && o !== c) next.push([i, j]) }))
    for (const n of next) if (!far.has(n.join()) && !'# tw'.includes(hole.rows[n[1]]?.[n[0]] ?? ' ')) { far.set(n.join(), (far.get(at.join()) ?? 0) + 1); line.push(n) }
  }
  return far
}

/** Works a little at a time; what it returns in the end is the way in, or null. */
export function* tries(hole: Hole, most: number, angles = 48): Generator<void, Stroke[] | null> {
  const start = new Roll(hole)
  const far = farFromCup(hole, start.cup)
  if (!far.has(start.tee.map(Math.floor).join())) return null
  let spots: Spot[] = [{ at: start.tee, time: 0, way: [] }]
  for (let stroke = 1; stroke <= most; stroke++) {
    const next: (Spot & { far: number })[] = []
    for (const s of spots) for (let a = 0; a < angles; a++) {
      for (const p of POWERS) for (const wait of hole.movers?.length ? [0, 0.9, 1.8] : [0]) {
        const r = new Roll(hole, s.time + wait, s.at)
        const angle = (a / angles) * Math.PI * 2
        const way: Stroke[] = [...s.way, [angle, p, wait]]
        r.hit(angle, p)
        while (r.moving) r.step()
        if (r.done) return way
        if (r.happened.includes('water')) continue
        const at = [r.ball.x, r.ball.z] as const
        next.push({ at, time: r.time, way, far: far.get(at.map(Math.floor).join()) ?? 99 })
      }
      yield
    }
    const seen = new Set<string>()
    spots = next.sort((a, b) => a.far - b.far).filter((s) => {
      const k = s.at.map((v) => Math.round(v * 1.5)).join()
      return !seen.has(k) && !!seen.add(k)
    }).slice(0, KEPT)
  }
  return null
}

export function solve(hole: Hole, most: number, angles?: number): Stroke[] | null {
  const work = tries(hole, most, angles)
  for (;;) {
    const { done, value } = work.next()
    if (done) return value ?? null
  }
}

/** The same without holding up the page; `stop` gives up. */
export async function solveSoftly(hole: Hole, most: number, stop: () => boolean): Promise<Stroke[] | null> {
  const work = tries(hole, most)
  for (;;) {
    const until = performance.now() + 12
    while (performance.now() < until) {
      const { done, value } = work.next()
      if (done) return value ?? null
    }
    await new Promise((r) => setTimeout(r, 0))
    if (stop()) return null
  }
}
