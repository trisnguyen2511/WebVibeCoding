// Real Action, Nghiêng Mâm — everybody holds the same big tray, and a ball rolls about on it. It goes where all of them
// lean on the average: over the sweets, and not into the holes.
import { dice } from './birds'
import type { Crew, CrewSays, Hand, Stars } from './crew'
import type { Size } from './games'

/** The tray has a radius of 1. */
export const BEAD = 0.085
export const SWEET = 0.085
export const HOLE = 0.13
/** `rim`: how the edge is; without one the ball drops off it. */
const LEVELS: readonly { ms: number; holes: number; rim: boolean; drift: number; three: number; two: number }[] = [
  { ms: 42000, holes: 2, rim: true, drift: 0, three: 20, two: 11 },
  { ms: 46000, holes: 3, rim: true, drift: 0.11, three: 22, two: 12 },
  { ms: 50000, holes: 3, rim: false, drift: 0.16, three: 24, two: 13 },
]
const PUSH = 1.55
const DRAG = 1.05
const STEP_MS = 10
/** Gone, until there is a new ball. */
export const GONE_MS = 1300
export const FALL_COST = 2
const MANY = 3
/** A child on the crew: sweets are easier to catch. */
const KID = 1.3

export interface Dot { x: number; y: number }
export interface Sweet extends Dot { n: number; at: number }
export interface Hole extends Dot { a: number; r: number; way: number }

export class Platter implements Crew {
  bead = { x: 0, y: 0, vx: 0, vy: 0 }
  /** The tray itself, for the picture and for everybody to see. */
  tilt: Dot = { x: 0, y: 0 }
  sweets: Sweet[] = []
  holes: Hole[]
  got = 0
  falls = 0
  gone: number | null = null
  ate: { x: number; y: number; at: number } | null = null
  over = false
  private at = 0
  private n = 0
  private rnd: () => number
  constructor(readonly seed: number, readonly size: Size) {
    this.rnd = dice(seed * 619 + size * 43 + 3)
    const { holes, drift } = LEVELS[size], turn = this.rnd() * 7
    this.holes = Array.from({ length: holes }, (_, i) => { const a = turn + (i / holes) * Math.PI * 2, r = 0.55 + this.rnd() * 0.15; return { a, r, way: drift, x: Math.cos(a) * r, y: Math.sin(a) * r } })
  }
  get ms() { return LEVELS[this.size].ms }
  get rim() { return LEVELS[this.size].rim }
  get cost() { return -Math.max(0, this.got - this.falls * FALL_COST) }
  get stars(): Stars { const { three, two } = LEVELS[this.size]; return -this.cost >= three ? 3 : -this.cost >= two ? 2 : 1 }

  private free(): Dot {
    let best: Dot = { x: 0, y: 0 }, far = -1
    for (let i = 0; i < 9; i++) {
      const a = this.rnd() * 7, r = 0.2 + this.rnd() * 0.58, p = { x: Math.cos(a) * r, y: Math.sin(a) * r }
      const near = Math.min(...[...this.holes, ...this.sweets, this.bead].map((o) => Math.hypot(o.x - p.x, o.y - p.y)))
      if (near > far) { far = near; best = p }
    }
    return best
  }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const here = hands.filter((h) => h.here), mean = (of: (h: Hand) => number) => (here.length ? here.reduce((sum, h) => sum + of(h), 0) / here.length : 0)
    this.tilt = { x: mean((h) => h.x), y: mean((h) => h.y ?? 0) }
    while (this.sweets.length < MANY) this.sweets.push({ ...this.free(), n: this.n++, at: ms })
    this.at = Math.max(this.at, ms - 300)
    for (; this.at + STEP_MS <= ms; this.at += STEP_MS) this.step(this.at + STEP_MS, here.some((h) => h.kid) ? KID : 1)
    if (ms >= this.ms) this.over = true
  }
  private step(ms: number, easy: number) {
    const dt = STEP_MS / 1000, b = this.bead
    for (const h of this.holes) { h.a += h.way * dt; h.x = Math.cos(h.a) * h.r; h.y = Math.sin(h.a) * h.r }
    // A hole on its way swallows what lies there.
    this.sweets.forEach((s, i) => { if (this.holes.some((h) => Math.hypot(h.x - s.x, h.y - s.y) < HOLE + SWEET * 0.5)) this.sweets[i] = { ...this.free(), n: this.n++, at: ms } })
    if (this.gone !== null) {
      if (ms - this.gone < GONE_MS) return
      // A new one, in the middle, and nothing it could fall into is there.
      this.gone = null
      this.bead = { x: 0, y: 0, vx: 0, vy: 0 }
      return
    }
    const long = Math.max(1, Math.hypot(this.tilt.x, this.tilt.y))
    b.vx += ((this.tilt.x / long) * PUSH - b.vx * DRAG) * dt
    b.vy += ((this.tilt.y / long) * PUSH - b.vy * DRAG) * dt
    b.x += b.vx * dt
    b.y += b.vy * dt
    const r = Math.hypot(b.x, b.y)
    if (this.rim && r > 1 - BEAD) {
      const nx = b.x / r, ny = b.y / r, out = b.vx * nx + b.vy * ny
      b.x = nx * (1 - BEAD); b.y = ny * (1 - BEAD)
      if (out > 0) { b.vx -= nx * out * 1.45; b.vy -= ny * out * 1.45 }
    }
    if ((!this.rim && r > 1) || this.holes.some((h) => Math.hypot(h.x - b.x, h.y - b.y) < HOLE * 0.82)) { this.gone = ms; this.falls++; return }
    const i = this.sweets.findIndex((s) => Math.hypot(s.x - b.x, s.y - b.y) < (BEAD + SWEET) * easy)
    if (i < 0) return
    const [s] = this.sweets.splice(i, 1)
    this.got++
    this.ate = { x: s.x, y: s.y, at: ms }
    this.sweets.push({ ...this.free(), n: this.n++, at: ms })
  }

  says(): CrewSays { return { mine: [], act: null, got: this.got, bad: this.falls } }

  bot(id: string, skill: number, ms: number) {
    const b = this.bead
    if (this.gone !== null) return { x: 0, y: 0, swing: false }
    const ahead = 0.45, px = b.x + b.vx * ahead, py = b.y + b.vy * ahead
    const goal = this.sweets.slice().sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0] ?? { x: 0, y: 0 }
    let x = (goal.x - px) * 2.2, y = (goal.y - py) * 2.2
    for (const h of this.holes) { const dx = px - h.x, dy = py - h.y, d = Math.hypot(dx, dy) || 1; if (d < 0.36) { const k = ((0.36 - d) / 0.36) * 2.4; x += (dx / d) * k; y += (dy / d) * k } }
    if (!this.rim) { const d = Math.hypot(px, py); if (d > 0.74) { x -= (px / d) * (d - 0.74) * 7; y -= (py / d) * (d - 0.74) * 7 } }
    const sway = Math.sin(ms / 640 + id.charCodeAt(id.length - 1)) * (1 - skill) * 0.8, turn = Math.cos(ms / 820 + id.charCodeAt(id.length - 1) * 2) * (1 - skill) * 0.8, l = Math.max(1, Math.hypot(x, y))
    return { x: Math.min(1, Math.max(-1, x / l + sway)), y: Math.min(1, Math.max(-1, y / l + turn)), swing: false }
  }
}
