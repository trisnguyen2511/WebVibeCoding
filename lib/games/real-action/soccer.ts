// Real Action, Đá Bóng — a field from above, a goal at either end. Tilt to run; running into the ball kicks it. The left
// side shoots to the right, the right side to the left.
import { dice } from './birds'
import type { Rower } from './dragon'
import type { Size } from './games'
import type { Duel } from './volley'

/** Half of the field, and how far from the middle the posts are, in units of half its height. */
export const FIELD = { x: 1.62, y: 0.92 }
/** How deep a goal is. */
export const NET = 0.2
const LEVELS: readonly { goal: number; posts: number }[] = [{ goal: 3, posts: 0.5 }, { goal: 3, posts: 0.43 }, { goal: 3, posts: 0.36 }]
export const SOCCER_LIMIT_MS = 100000
export const PLAYER = 0.13
export const BALL = 0.085
const STEP_MS = 8
/** Full tilt ends at about PUSH / DRAG. */
const PUSH = 5.6
const DRAG = 4.6
const KID = 1.22
/** One against two runs a little faster. */
const ALONE = 1.14
const ROLL = 0.8
const WALL = 0.72
/** Running into it: so much of one's own speed, and at least so much. */
const KICK = 1.75
const TAP = 0.55
const FASTEST = 3.2
/** Corners are round, or the ball would stay there. */
const CORNER = 0.36
/** Hardly moved for so long: a new ball in the middle. */
const STUCK_MS = 6000
const PAUSE_MS = 2000
const FIRST_MS = 900

export interface Runner { id: string; side: 0 | 1; x: number; y: number; vx: number; vy: number; kickAt: number }
export interface Goal { side: 0 | 1; /** Who touched it last; null: an own goal. */ id: string | null; at: number }

export class Soccer implements Duel {
  runners: Runner[] = []
  ball = { x: 0, y: 0, vx: 0, vy: 0 }
  points: [number, number] = [0, 0]
  goal: Goal | null = null
  /** For the sounds: kicks and bounces off the wall, and how hard the last one was. */
  kicks = 0
  bounces = 0
  hard = 0
  over = false
  private touched: Runner | null = null
  private at = 0
  private spot = { x: 0, y: 0, at: 0 }
  private rnd: () => number
  constructor(private seed: number, readonly size: Size) { this.rnd = dice(seed * 389 + size * 23 + 7) }
  get posts() { return LEVELS[this.size].posts }
  get lead() { return this.points[1] - this.points[0] }

  tick(ms: number, crew: readonly Rower[]) {
    if (this.over) return
    for (const r of crew) if (!this.runners.some((q) => q.id === r.id)) this.runners.push({ id: r.id, side: r.side, x: 0, y: 0, vx: 0, vy: 0, kickAt: -Infinity })
    if (!this.at && !this.goal && !this.kicks) this.line(crew)
    this.at = Math.max(this.at, ms - 300)
    for (; this.at + STEP_MS <= ms && !this.over; this.at += STEP_MS) if (ms >= FIRST_MS) this.step(this.at + STEP_MS, crew)
    if (ms >= SOCCER_LIMIT_MS && !this.goal) this.over = true
  }
  /** To the places for a new ball. */
  private line(crew: readonly Rower[]) {
    for (const side of [0, 1] as const) {
      const mates = this.runners.filter((r) => r.side === side && crew.some((h) => h.id === r.id))
      mates.forEach((r, i) => Object.assign(r, { x: (side ? 1 : -1) * (i % 2 ? 1.05 : 0.5), y: mates.length > 1 ? (i % 2 ? 0.16 : -0.16) : 0, vx: 0, vy: 0 }))
    }
    // Never quite the same.
    Object.assign(this.ball, { x: 0, y: (this.rnd() - 0.5) * 0.5, vx: 0, vy: 0 })
    this.touched = null
    this.spot = { x: 0, y: 0, at: this.at }
  }

  private step(ms: number, crew: readonly Rower[]) {
    const dt = STEP_MS / 1000, { ball } = this
    if (this.goal && ms - this.goal.at >= PAUSE_MS) {
      this.goal = null
      if (Math.max(...this.points) >= LEVELS[this.size].goal || ms >= SOCCER_LIMIT_MS) { this.over = true; return }
      this.line(crew)
    }
    const up = this.runners.filter((r) => crew.some((h) => h.id === r.id && h.here))
    for (const r of up) {
      const h = crew.find((q) => q.id === r.id) as Rower, x = h.x, y = h.y ?? 0, long = Math.max(1, Math.hypot(x, y)), few = up.filter((q) => q.side === r.side).length < up.filter((q) => q.side !== r.side).length
      const push = (PUSH * (h.kid ? KID : 1) * (few ? ALONE : 1)) / long
      r.vx += (x * push - r.vx * DRAG) * dt
      r.vy += (y * push - r.vy * DRAG) * dt
      r.x = Math.min(FIELD.x, Math.max(-FIELD.x, r.x + r.vx * dt))
      r.y = Math.min(FIELD.y, Math.max(-FIELD.y, r.y + r.vy * dt))
    }
    up.forEach((a, i) => up.slice(i + 1).forEach((b) => {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, in_ = PLAYER * 1.7 - d
      if (in_ <= 0) return
      const nx = dx / d, ny = dy / d
      a.x -= (nx * in_) / 2; a.y -= (ny * in_) / 2; b.x += (nx * in_) / 2; b.y += (ny * in_) / 2
    }))
    const drag = Math.exp(-ROLL * dt)
    ball.vx *= drag; ball.vy *= drag
    ball.x += ball.vx * dt; ball.y += ball.vy * dt
    if (this.goal) { this.net(); return }
    for (const r of up) this.kick(r, ms)
    const fast = Math.hypot(ball.vx, ball.vy)
    if (fast > FASTEST) { ball.vx *= FASTEST / fast; ball.vy *= FASTEST / fast }
    this.walls()
    if (Math.abs(ball.x) > FIELD.x + BALL * 0.6) return this.score(ball.x > 0 ? 0 : 1, ms)
    if (Math.hypot(ball.x - this.spot.x, ball.y - this.spot.y) > 0.3) this.spot = { x: ball.x, y: ball.y, at: ms }
    else if (ms - this.spot.at > STUCK_MS && this.touched) { Object.assign(ball, { x: 0, y: 0, vx: 0, vy: 0 }); this.spot = { x: 0, y: 0, at: ms } }
  }
  private kick(r: Runner, ms: number) {
    const { ball } = this, dx = ball.x - r.x, dy = ball.y - r.y, d = Math.hypot(dx, dy), reach = PLAYER + BALL
    if (d >= reach) return
    const nx = d ? dx / d : r.side ? -1 : 1, ny = d ? dy / d : 0, run = Math.max(0, r.vx * nx + r.vy * ny), now = ball.vx * nx + ball.vy * ny, want = Math.max(run * KICK, run > 0.15 ? TAP : 0.1)
    ball.x = r.x + nx * reach
    ball.y = r.y + ny * reach
    if (now >= want) return
    ball.vx += (want - now) * nx
    ball.vy += (want - now) * ny
    // A ball that is only held does not clatter.
    if (want - now > 0.35 && ms - r.kickAt > 130) { r.kickAt = ms; this.kicks++; this.hard = want }
    this.touched = r
  }
  private walls() {
    const { ball, posts } = this, X = FIELD.x - BALL, Y = FIELD.y - BALL, was = this.bounces, hits = Math.hypot(ball.vx, ball.vy) > 0.4
    if (Math.abs(ball.y) > Y) { ball.y = Math.sign(ball.y) * Y; if (ball.vy * ball.y > 0) { ball.vy *= -WALL; this.bounces++ } }
    if (Math.abs(ball.x) > X && Math.abs(ball.y) > posts - BALL * 0.5) {
      // Beside the goal, or off the post.
      if (Math.abs(ball.x) < FIELD.x) { ball.x = Math.sign(ball.x) * X; if (ball.vx * ball.x > 0) { ball.vx *= -WALL; this.bounces++ } }
      else { ball.y = Math.sign(ball.y) * (posts - BALL * 0.5); ball.vy *= -WALL }
    }
    const cx = FIELD.x - CORNER, cy = FIELD.y - CORNER
    if (Math.abs(ball.x) > cx && Math.abs(ball.y) > cy) {
      const ox = ball.x - Math.sign(ball.x) * cx, oy = ball.y - Math.sign(ball.y) * cy, d = Math.hypot(ox, oy), far = CORNER - BALL
      if (d > far) { const nx = ox / d, ny = oy / d, out = ball.vx * nx + ball.vy * ny; ball.x -= nx * (d - far); ball.y -= ny * (d - far); if (out > 0) { ball.vx -= nx * out * (1 + WALL); ball.vy -= ny * out * (1 + WALL); this.bounces++ } }
    }
    if (!hits) this.bounces = was
  }
  private score(side: 0 | 1, ms: number) {
    this.points[side]++
    this.goal = { side, id: this.touched && this.touched.side === side ? this.touched.id : null, at: ms }
  }
  /** Lies in the net. */
  private net() {
    const { ball, posts } = this, far = FIELD.x + NET - BALL
    if (Math.abs(ball.x) > far) { ball.x = Math.sign(ball.x) * far; ball.vx *= -0.2 }
    if (Math.abs(ball.x) < FIELD.x + BALL) { ball.x = Math.sign(ball.x) * (FIELD.x + BALL); ball.vx *= -0.2 }
    if (Math.abs(ball.y) > posts - BALL) { ball.y = Math.sign(ball.y) * (posts - BALL); ball.vy *= -0.4 }
    ball.vx *= 0.98; ball.vy *= 0.98
  }

  bot() { return false }
  /** Where a player without a phone runs. The nearer one goes for the ball, the other one stays in front of the goal. */
  run(id: string, skill: number, ms: number): { x: number; y: number } {
    const me = this.runners.find((r) => r.id === id), { ball } = this
    if (!me || this.goal) return { x: 0, y: 0 }
    const to = me.side ? -1 : 1, near = (r: Runner) => Math.hypot(r.x - ball.x, r.y - ball.y) + (to * (r.x - ball.x) > 0 ? 0.5 : 0), first = !this.runners.some((r) => r !== me && r.side === me.side && near(r) < near(me))
    let tx: number, ty: number
    if (first) {
      const gx = to * FIELD.x - ball.x, gy = -ball.y, g = Math.hypot(gx, gy) || 1, bx = ball.x - (gx / g) * 0.26, by = ball.y - (gy / g) * 0.26, behind = Math.hypot(me.x - bx, me.y - by) < 0.16 || (to * (ball.x - me.x) > 0.1 && Math.abs(me.y - ball.y) < 0.13)
      // On the wrong side of it: round it, not through it.
      const round = to * (me.x - ball.x) > -0.05 && Math.abs(me.y - ball.y) < 0.26
      tx = behind ? ball.x + (gx / g) * 0.3 : bx
      ty = behind ? ball.y + (gy / g) * 0.3 : round ? ball.y + (me.y >= ball.y ? 0.34 : -0.34) : by
    } else { tx = -to * 1.15 + ball.x * 0.2; ty = ball.y * 0.45 }
    const wild = (1 - skill) * 0.7 * Math.sin(ms / 430 + id.charCodeAt(id.length - 1) * 2 + this.seed), dx = (tx - me.x) * 5, dy = (ty - me.y) * 5, long = Math.max(1, Math.hypot(dx, dy)), k = 0.5 + skill * 0.42
    return { x: Math.max(-1, Math.min(1, (dx / long) * k + wild * 0.4)), y: Math.max(-1, Math.min(1, (dy / long) * k + wild)) }
  }
}
