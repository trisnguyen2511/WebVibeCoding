// Real Action, Mê Cung Tối — it is pitch dark on the TV but for a little lamp. One steers; the way out and the pits are only
// on the phones of the others, who have to say where to go. Alone one sees the whole of it for a moment first.
import { dice } from './birds'
import type { Crew, CrewSays, Hand, Stars } from './crew'
import type { Size } from './games'

const LEVELS: readonly { ms: number; w: number; h: number; pits: number; three: number; two: number }[] = [
  { ms: 80000, w: 4, h: 4, pits: 0, three: 5, two: 3 },
  { ms: 90000, w: 5, h: 4, pits: 1, three: 4, two: 2 },
  { ms: 110000, w: 6, h: 4, pits: 2, three: 4, two: 2 },
]
/** In cells: how thick who walks there is, how quick, and how far the lamp reaches. */
export const BODY = 0.27
const SPEED = 2
const QUICK = 9
export const LAMP = 1.05
export const LAMP_ALONE = 1.35
export const PIT = 0.24
/** Alone: the whole picture for so long. */
export const PEEP_MS = 2800
const FOUND_MS = 1300
const FALL_MS = 900
const FIRST_MS = 900
const STEP_MS = 10
/** So many walls are taken out again, a cell. */
const LOOPS = 0.16
const KID = 0.8

/** Bits of a cell: where it is open. */
const E = 1, S = 2, W = 4, N = 8
const WAYS = [[E, 1, 0, W], [S, 0, 1, N], [W, -1, 0, E], [N, 0, -1, S]] as const
export interface Plan { w: number; h: number; open: number[]; from: number; exit: number; pits: number[] }

export function planOf(seed: number, size: Size): Plan {
  const rnd = dice(seed * 1409 + size * 83 + 29), { w, h, pits } = LEVELS[size], open: number[] = Array(w * h).fill(0), from = Math.floor(rnd() * h) * w
  const join = (c: number, [bit, dx, dy, back]: (typeof WAYS)[number]) => { open[c] |= bit; open[c + dx + dy * w] |= back }
  const inside = (c: number, dx: number, dy: number) => { const x = (c % w) + dx, y = Math.floor(c / w) + dy; return x >= 0 && y >= 0 && x < w && y < h }
  const path = [from], seen = new Set(path)
  while (path.length) {
    const c = path[path.length - 1], next = WAYS.filter(([, dx, dy]) => inside(c, dx, dy) && !seen.has(c + dx + dy * w))
    if (!next.length) { path.pop(); continue }
    const way = next[Math.floor(rnd() * next.length)], to = c + way[1] + way[2] * w
    join(c, way); seen.add(to); path.push(to)
  }
  for (let c = 0; c < w * h; c++) for (const way of WAYS) if (way[0] <= S && inside(c, way[1], way[2]) && !(open[c] & way[0]) && rnd() < LOOPS) join(c, way)
  const plan: Plan = { w, h, open, from, exit: from, pits: [] }, far = stepsTo(plan, from)
  plan.exit = far.indexOf(Math.max(...far))
  // Pits lie beside the way, never on all ways at once.
  const free = open.map((_, c) => ({ c, at: rnd() })).filter(({ c }) => c !== from && c !== plan.exit && far[c] > 1).sort((a, b) => a.at - b.at)
  for (const { c } of free) { if (plan.pits.length >= pits) break; const more = { ...plan, pits: [...plan.pits, c] }; if (stepsTo(more, plan.exit)[from] < 99) plan.pits = more.pits }
  return plan
}
/** How far every cell is from one, around the pits; 99: no way. */
export function stepsTo(p: Plan, to: number): number[] {
  const far: number[] = Array(p.w * p.h).fill(99), line = [to]
  far[to] = 0
  while (line.length) { const c = line.shift() as number; for (const [bit, dx, dy] of WAYS) { const n = c + dx + dy * p.w; if (p.open[c] & bit && far[n] === 99 && !p.pits.includes(n)) { far[n] = far[c] + 1; line.push(n) } } }
  return far
}

export interface MazeSays { plan: Plan; driver: string | null; x: number; y: number }

export class Maze implements Crew {
  plan: Plan
  x = 0
  y = 0
  private vx = 0
  private vy = 0
  driver: string | null = null
  /** Nobody there to tell the way. */
  alone = false
  n = 0
  found = 0
  falls = 0
  /** In cells, since the beginning: the steps are to be heard. */
  walked = 0
  /** When this one began, and when it was over or somebody fell. */
  since = FIRST_MS
  foundAt: number | null = null
  fellAt: number | null = null
  over = false
  private at = 0
  private turn = 0
  constructor(private seed: number, readonly size: Size) { this.plan = planOf(seed, size); this.home() }
  get ms() { return LEVELS[this.size].ms }
  get cost() { return -this.found }
  get stars(): Stars { const { three, two } = LEVELS[this.size]; return this.found >= three ? 3 : this.found >= two ? 2 : 1 }
  get lamp() { return this.alone ? LAMP_ALONE : LAMP }
  /** The whole of it is to be seen: to somebody alone at the start, and when it is done. */
  lit(ms: number) { return this.foundAt !== null || (this.alone && ms - this.since < PEEP_MS) }
  /** One picture for each maze. */
  get key() { return `${this.seed}.${this.size}.${this.n}` }
  private home() { this.x = (this.plan.from % this.plan.w) + 0.5; this.y = Math.floor(this.plan.from / this.plan.w) + 0.5; this.vx = this.vy = 0 }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const people = hands.filter((h) => h.here && !h.id.startsWith('bot-')), drivers = people.length ? people : hands.filter((h) => h.here)
    this.alone = people.length < 2
    if (!drivers.some((h) => h.id === this.driver)) this.driver = drivers[this.turn++ % Math.max(1, drivers.length)]?.id ?? null
    if (this.foundAt !== null && ms - this.foundAt >= FOUND_MS) {
      this.plan = planOf(this.seed + ++this.n * 101, this.size)
      this.home()
      this.foundAt = null
      this.since = ms
      this.driver = drivers[this.turn++ % Math.max(1, drivers.length)]?.id ?? null
    }
    if (this.fellAt !== null && ms - this.fellAt >= FALL_MS) { this.fellAt = null; this.home() }
    const d = hands.find((h) => h.id === this.driver), long = Math.max(1, Math.hypot(d?.x ?? 0, d?.y ?? 0)), still = ms < FIRST_MS || (this.alone && ms - this.since < PEEP_MS)
    this.at = Math.max(this.at, ms - 300)
    for (; this.at + STEP_MS <= ms; this.at += STEP_MS) if (!still && this.foundAt === null && this.fellAt === null) this.step(((d?.x ?? 0) / long) * SPEED * (d?.kid ? KID : 1), ((d?.y ?? 0) / long) * SPEED * (d?.kid ? KID : 1), this.at + STEP_MS)
    if (ms >= this.ms) this.over = true
  }

  private step(tx: number, ty: number, ms: number) {
    const dt = STEP_MS / 1000, { plan } = this, k = 1 - Math.exp(-QUICK * dt)
    this.vx += (tx - this.vx) * k
    this.vy += (ty - this.vy) * k
    const i = Math.min(plan.w - 1, Math.max(0, Math.floor(this.x))), j = Math.min(plan.h - 1, Math.max(0, Math.floor(this.y))), open = plan.open[i + j * plan.w]
    let x = this.x + this.vx * dt, y = this.y + this.vy * dt
    if (!(open & E)) x = Math.min(x, i + 1 - BODY)
    if (!(open & W)) x = Math.max(x, i + BODY)
    if (!(open & S)) y = Math.min(y, j + 1 - BODY)
    if (!(open & N)) y = Math.max(y, j + BODY)
    // Around a corner: in a doorway there is a wall on either hand, and it leads in gently.
    const dx = x < i + BODY || x > i + 1 - BODY, dy = y < j + BODY || y > j + 1 - BODY, slip = 3 * dt
    if (dx && dy) { if (Math.abs(this.vx) > Math.abs(this.vy)) y += Math.min(slip, Math.max(-slip, Math.min(j + 1 - BODY, Math.max(j + BODY, y)) - y)); else x += Math.min(slip, Math.max(-slip, Math.min(i + 1 - BODY, Math.max(i + BODY, x)) - x)) }
    if (dx && dy && Math.abs(this.vx) > Math.abs(this.vy)) x = Math.min(i + 1 - BODY * 0.4, Math.max(i + BODY * 0.4, x)); else if (dx && dy) y = Math.min(j + 1 - BODY * 0.4, Math.max(j + BODY * 0.4, y))
    if (x === i + 1 - BODY || x === i + BODY) this.vx *= 0.5
    if (y === j + 1 - BODY || y === j + BODY) this.vy *= 0.5
    this.walked += Math.hypot(x - this.x, y - this.y)
    this.x = x
    this.y = y
    const near = (c: number) => Math.hypot((c % plan.w) + 0.5 - x, Math.floor(c / plan.w) + 0.5 - y)
    if (plan.pits.some((c) => near(c) < PIT + BODY * 0.4)) { this.fellAt = ms; this.falls++ }
    else if (near(plan.exit) < 0.36) { this.foundAt = ms; this.found++ }
  }

  says(): CrewSays { const { plan, driver, x, y } = this; return { mine: driver ? [driver] : [], act: null, got: this.found, bad: this.falls, maze: this.alone || !driver ? null : { plan, driver, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 } } }

  bot(id: string, skill: number) {
    const { plan } = this, none = { x: 0, y: 0, swing: false }
    if (id !== this.driver) return none
    const far = stepsTo(plan, plan.exit), i = Math.floor(this.x), j = Math.floor(this.y), c = i + j * plan.w, way = WAYS.find(([bit, dx, dy]) => plan.open[c] & bit && far[c + dx + dy * plan.w] === far[c] - 1)
    const gx = way ? i + 0.5 + way[1] : i + 0.5, gy = way ? j + 0.5 + way[2] : j + 0.5
    // First to the middle of the corridor, then along it.
    const x = way && way[1] ? way[1] : (gx - this.x) * 4, y = way && way[2] ? way[2] : (gy - this.y) * 4, hard = 0.35 + skill * 0.65, l = Math.max(1, Math.hypot(x, y))
    return { x: (x / l) * hard, y: (y / l) * hard, swing: false }
  }
}
