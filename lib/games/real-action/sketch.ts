// Real Action, Bút Chung — one crayon, and nobody has all of it: some steer it left and right, the others up and down.
// Every dot of the picture has to be touched; the neater the line, the more hearts. Then the two sides change over.
import { dice } from './birds'
import type { Crew, CrewSays, Hand, Stars } from './crew'
import type { Size } from './games'

type Spot = readonly [number, number]
const ring = (n: number, at: (a: number) => Spot): Spot[] => Array.from({ length: n + 1 }, (_, i) => at((i / n) * Math.PI * 2))
/** In one stroke, −1 … 1 both ways; the name is called out when it is done. */
export const PICTURES: readonly { name: string; fill: string; line: readonly Spot[] }[] = [
  { name: 'Bánh kem', fill: '#FFB4C8', line: [[-0.7, 0.7], [-0.7, 0.1], [-0.45, 0.1], [-0.45, -0.3], [-0.1, -0.3], [-0.1, -0.72], [0.1, -0.72], [0.1, -0.3], [0.45, -0.3], [0.45, 0.1], [0.7, 0.1], [0.7, 0.7], [-0.7, 0.7]] },
  { name: 'Ngôi nhà', fill: '#FFD15C', line: [[-0.6, 0.72], [-0.6, -0.05], [-0.85, -0.05], [0, -0.76], [0.85, -0.05], [0.6, -0.05], [0.6, 0.72], [-0.6, 0.72]] },
  { name: 'Thuyền buồm', fill: '#A9D6F2', line: [[-0.95, 0.25], [0, 0.25], [0, -0.76], [0.65, 0], [0, 0], [0, 0.25], [0.95, 0.25], [0.6, 0.7], [-0.6, 0.7], [-0.95, 0.25]] },
  { name: 'Cây thông', fill: '#A6DB98', line: [[-0.16, 0.76], [-0.16, 0.5], [-0.75, 0.5], [-0.32, 0.02], [-0.55, 0.02], [0, -0.78], [0.55, 0.02], [0.32, 0.02], [0.75, 0.5], [0.16, 0.5], [0.16, 0.76], [-0.16, 0.76]] },
  { name: 'Mèo con', fill: '#FFB184', line: [[-0.75, -0.72], [-0.32, -0.42], [0.32, -0.42], [0.75, -0.72], [0.8, 0.15], [0.42, 0.68], [-0.42, 0.68], [-0.8, 0.15], [-0.75, -0.72]] },
  { name: 'Trái tim', fill: '#F58CA8', line: ring(28, (a) => [0.05 * 16 * Math.sin(a) ** 3, -0.05 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) - 0.05]) },
  { name: 'Ngôi sao', fill: '#FFD84A', line: ring(10, (a) => { const r = Math.round((a / Math.PI) * 5) % 2 ? 0.36 : 0.8; return [Math.sin(a) * r, 0.06 - Math.cos(a) * r] }) },
  { name: 'Con cá', fill: '#7FC4F0', line: [[-1, -0.42], [-0.55, 0], [-1, 0.42], ...Array.from({ length: 19 }, (_, i): Spot => { const a = Math.PI - 0.35 - (i / 18) * (Math.PI * 2 - 0.7); return [0.2 + Math.cos(a) * 0.72, Math.sin(a) * 0.56] }), [-1, -0.42]] },
]
const LEVELS: readonly { ms: number; speed: number; of: readonly number[]; three: number; two: number }[] = [
  { ms: 80000, speed: 0.56, of: [0, 1, 2, 4], three: 8, two: 4 },
  { ms: 85000, speed: 0.66, of: [0, 1, 2, 3, 4, 5], three: 9.5, two: 4.5 },
  { ms: 85000, speed: 0.78, of: [3, 4, 5, 6, 7], three: 10, two: 5 },
]
/** Half the width and height of the sheet. */
export const PAPER = { x: 1.3, y: 0.95 }
/** So near is touched; so near is neat. */
export const TOUCH = 0.13
const NEAT = 0.1
/** The paper helps a little: a moving pen is drawn to the line it is near. */
const HELP = 2.2
const HELP_FROM = 0.24
const GAP = 0.13
const QUICK = 11
const FIRST_MS = 900
/** To look at it. */
const SHOW_MS = 1900
const STEP_MS = 10
const KID = 1.4

export interface Dot { x: number; y: number; hit: boolean }
/** Who steers which way; both: somebody is alone. */
export interface PenSays { flat: string[]; up: string[] }
export interface Drawn { pic: number; hearts: 1 | 2 | 3; at: number }

const nearest = (x: number, y: number, line: readonly Spot[]) => {
  let best = { d: Infinity, x, y }
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay, f = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    const px = ax + dx * f, py = ay + dy * f, d = Math.hypot(px - x, py - y)
    if (d < best.d) best = { d, x: px, y: py }
  }
  return best
}
export const dotsOf = (line: readonly Spot[]): Dot[] => {
  const dots: Dot[] = []
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / GAP))
    for (let k = 0; k < n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; if (!dots.some((d) => Math.hypot(d.x - x, d.y - y) < GAP * 0.45)) dots.push({ x, y, hit: false }) }
  }
  return dots
}

export class Sketch implements Crew {
  pic: number
  dots: Dot[] = []
  x = 0
  y = 0
  /** What has been drawn so far of this one. */
  line: Spot[] = []
  hearts = 0
  done: Drawn[] = []
  over = false
  flat: string[] = []
  up: string[] = []
  private vx = 0
  private vy = 0
  private n = 0
  private at = 0
  private far = 0
  private neat = 0
  private bag: number[] = []
  private rnd: () => number
  constructor(private seed: number, readonly size: Size) { this.rnd = dice(seed * 1511 + size * 43 + 17); this.pic = this.draw(); this.begin() }
  get ms() { return LEVELS[this.size].ms }
  /** A picture half done is half a heart more. */
  get points() { return this.hearts + (this.resting ? 0 : this.part) }
  get part() { return this.dots.filter((d) => d.hit).length / Math.max(1, this.dots.length) }
  get cost() { return this.part === 1 / this.dots.length && !this.done.length ? 0 : -Math.round(this.points * 10) }
  get stars(): Stars { const { three, two } = LEVELS[this.size]; return this.points >= three ? 3 : this.points >= two ? 2 : 1 }
  get last(): Drawn | null { return this.done[this.done.length - 1] ?? null }
  /** A finished one is being looked at. */
  resting = false

  private draw() {
    if (!this.bag.length) this.bag = LEVELS[this.size].of.map((p) => ({ p, at: this.rnd() + (p === this.pic ? 2 : 0) })).sort((a, b) => b.at - a.at).map((q) => q.p)
    return this.bag.pop() as number
  }
  private begin() {
    this.dots = dotsOf(PICTURES[this.pic].line)
    const [x, y] = PICTURES[this.pic].line[0]
    this.x = x; this.y = y; this.vx = this.vy = this.far = this.neat = 0
    this.line = [[x, y]]
    this.dots[0].hit = true
    this.resting = false
  }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    // A Mochi without a phone holds on as well, but leaves the work to the people where it can.
    const here = hands.filter((h) => h.here), side = (h: Hand, i: number) => (i + this.n) % 2 === 0
    this.flat = here.length < 2 ? here.map((h) => h.id) : here.filter(side).map((h) => h.id)
    this.up = here.length < 2 ? this.flat : here.filter((h, i) => !side(h, i)).map((h) => h.id)
    if (this.resting && ms - (this.last?.at ?? 0) >= SHOW_MS) { this.n++; this.pic = this.draw(); this.begin(); this.tick(ms, hands); return }
    const mean = (ids: string[], of: (h: Hand) => number) => { const all = here.filter((h) => ids.includes(h.id)); return all.length ? all.reduce((s, h) => s + of(h), 0) / all.length : 0 }
    const { speed } = LEVELS[this.size], tx = mean(this.flat, (h) => h.x) * speed, ty = mean(this.up, (h) => h.y ?? 0) * speed, touch = TOUCH * (here.some((h) => h.kid) ? KID : 1)
    this.at = Math.max(this.at, ms - 300)
    for (; this.at + STEP_MS <= ms; this.at += STEP_MS) if (ms >= FIRST_MS && !this.resting) this.step(tx, ty, touch, this.at + STEP_MS)
    if (ms >= this.ms) this.over = true
  }

  private step(tx: number, ty: number, touch: number, ms: number) {
    const dt = STEP_MS / 1000, k = 1 - Math.exp(-QUICK * dt), { line } = PICTURES[this.pic]
    this.vx += (tx - this.vx) * k
    this.vy += (ty - this.vy) * k
    const to = nearest(this.x, this.y, line), help = to.d < HELP_FROM ? HELP * dt * Math.min(1, Math.hypot(this.vx, this.vy) / 0.4) : 0
    this.x = Math.min(1.25, Math.max(-1.25, this.x + this.vx * dt + (to.x - this.x) * help))
    this.y = Math.min(0.9, Math.max(-0.9, this.y + this.vy * dt + (to.y - this.y) * help))
    const [lx, ly] = this.line[this.line.length - 1], went = Math.hypot(this.x - lx, this.y - ly)
    if (went > 0.03) { this.line.push([this.x, this.y]); this.far += went; if (to.d < NEAT) this.neat += went }
    for (const d of this.dots) if (!d.hit && Math.hypot(d.x - this.x, d.y - this.y) < touch) d.hit = true
    if (!this.dots.every((d) => d.hit)) return
    const good = this.neat / (this.far || 1), hearts = good >= 0.86 ? 3 : good >= 0.66 ? 2 : 1
    this.hearts += hearts
    this.done.push({ pic: this.pic, hearts, at: ms })
    this.resting = true
  }

  says(): CrewSays { return { mine: [], act: null, got: this.hearts, bad: 0, pen: { flat: this.flat, up: this.up } } }

  bot(_id: string, skill: number, ms: number) {
    // The next dot along the line from the last one that was touched.
    const n = this.dots.length, from = this.dots.reduce((best, d, i) => (d.hit && Math.hypot(d.x - this.x, d.y - this.y) < Math.hypot(this.dots[best].x - this.x, this.dots[best].y - this.y) ? i : best), 0)
    let next: Dot | null = null
    for (let i = 1; i < n && !next; i++) { const d = this.dots[(from + i) % n]; if (!d.hit) next = d }
    if (!next) return { x: 0, y: 0, swing: false }
    const wild = (1 - skill) * 0.5 * Math.sin(ms / 370 + this.seed), to = (v: number) => Math.max(-1, Math.min(1, v * 7 + wild))
    return { x: to(next.x - this.x), y: to(next.y - this.y), swing: false }
  }
}
