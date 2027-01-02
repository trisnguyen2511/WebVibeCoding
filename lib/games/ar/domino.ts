// Domino Quanh Phòng — the pieces and how they fall. One unit is the height of a domino; x to the right of the sheet, z
// towards its bottom edge. Nothing here knows about the camera.

export const WIDE = 0.5
export const THICK = 0.17
/** From the middle of one piece to the middle of the next. */
export const STEP = 0.5
export const MOST = 400
/** The line trails behind the finger by this much, which makes round corners out of shaky hands. */
const TRAIL = 0.9
/** The most one piece may be turned against the one before. */
const TURN = 0.55
/** How hard things fall: about a dozen pieces a second. */
const PULL = 42
const KICK = 1.5
const PUSH = 2.2
/** How much of its speed one hands on to the next. */
const PASS = 0.85
/** Turned away further than this (cosine), a piece is hit on its edge and stays. */
const EDGE = 0.3
/** How far ahead the ball looks. */
const HOMES = 3
const DT = 1 / 120
export const COLORS = ['#F4F1EA', '#E5484D', '#F59E0B', '#22C55E', '#38BDF8', '#7C3AED', '#EC4899'] as const

/** Domino, ball, bell, confetti cannon, and a vase nobody may touch. */
export type Kind = 'quan' | 'bong' | 'chuong' | 'phao' | 'binh'
export const KINDS: readonly Kind[] = ['quan', 'bong', 'chuong', 'phao', 'binh']
/** How far from its middle a piece that is no domino can be touched. */
export const ROUND: Record<Exclude<Kind, 'quan'>, number> = { bong: 0.3, chuong: 0.34, phao: 0.3, binh: 0.3 }
export interface Piece {
  id: number
  kind: Kind
  x: number
  z: number
  /** Which way its flat side looks: (sin, cos). */
  yaw: number
  /** Index into COLORS. */
  color: number
  /** Part of the puzzle: neither moved nor rubbed out. */
  fixed?: boolean
  /** A domino that is white in front: its colour shows once it lies down. */
  secret?: boolean
}
/** From corner to corner. `low`: a puddle. Nothing can stand in it, but a ball rolls across. */
export interface Wall { x0: number; z0: number; x1: number; z1: number; low?: boolean }

/** What a piece is doing since the push. */
export interface Fall {
  /** From upright, 0..π/2. */
  a: number
  w: number
  dir: 1 | -1
  /** Which one it was, counting from the first. 0: still standing. */
  nth: number
  /** What lies in its way, nearest first: the angle at which it is touched. */
  ahead: { id: number; at: number; tips: 1 | -1 | 0 }[]
  /** Against a wall. */
  stop: number
  done: boolean
  /** The ball: where to. */
  vx: number
  vz: number
}
export interface Hit { id: number; kind: Kind; nth: number; x: number; z: number; /** 0..1 */ loud: number }

export const inWall = (walls: readonly Wall[], x: number, z: number, room = 0.2) => walls.some((w) => x > w.x0 - room && x < w.x1 + room && z > w.z0 - room && z < w.z1 + room)
/** Whether the straight way from one point to the other goes through a wall. */
export function blocked(walls: readonly Wall[], x0: number, z0: number, x1: number, z1: number): boolean {
  return walls.some((w) => {
    let [lo, hi] = [0, 1]
    for (const [from, d, a, b] of [[x0, x1 - x0, w.x0, w.x1], [z0, z1 - z0, w.z0, w.z1]]) {
      if (Math.abs(d) < 1e-9) { if (from < a || from > b) return false; continue }
      const [p, q] = [(a - from) / d, (b - from) / d]
      lo = Math.max(lo, Math.min(p, q))
      hi = Math.min(hi, Math.max(p, q))
    }
    return lo <= hi
  })
}

/** Squares to look things up by place. */
class Near {
  private cells = new Map<string, Piece[]>()
  constructor(pieces: readonly Piece[]) {
    for (const p of pieces) {
      const key = `${Math.floor(p.x)},${Math.floor(p.z)}`
      const list = this.cells.get(key)
      if (list) list.push(p)
      else this.cells.set(key, [p])
    }
  }
  /** Everything within (at least) one unit. */
  around(x: number, z: number, far = 1): Piece[] {
    const out: Piece[] = []
    for (let i = Math.floor(x - far); i <= Math.floor(x + far); i++) for (let k = Math.floor(z - far); k <= Math.floor(z + far); k++) out.push(...(this.cells.get(`${i},${k}`) ?? []))
    return out
  }
}

/** One push, until everything has come to rest. */
export class Run {
  time = 0
  /** How many dominoes have fallen. */
  count = 0
  over = false
  readonly falls = new Map<number, Fall>()
  private near: Near
  private byId: Map<number, Piece>
  private moving: Piece[] = []
  private owed = 0
  private hits: Hit[] = []
  /** Seconds since anything happened. */
  private quiet = 0

  private walls: readonly Wall[]

  constructor(readonly pieces: readonly Piece[], walls: readonly Wall[] = []) {
    this.walls = walls.filter((w) => !w.low)
    this.near = new Near(pieces)
    this.byId = new Map(pieces.map((p) => [p.id, p]))
  }

  /** Gives a piece a push; `way`: roughly where to, otherwise towards the nearest neighbour. */
  push(id: number, way?: readonly [number, number]): boolean {
    const p = this.byId.get(id)
    if (!p || this.falls.has(id)) return false
    let to = way
    if (!to) {
      const next = this.near.around(p.x, p.z, 1.2).filter((o) => o.id !== id).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
      to = next ? [next.x - p.x, next.z - p.z] : [Math.sin(p.yaw), Math.cos(p.yaw)]
    }
    if (p.kind === 'quan') this.tip(p, to[0] * Math.sin(p.yaw) + to[1] * Math.cos(p.yaw) >= 0 ? 1 : -1, PUSH)
    else this.touch(p, to[0], to[1], 1)
    return true
  }

  /** What has happened since the last time. */
  hear(): Hit[] { return this.hits.splice(0) }

  advance(dt: number) {
    this.owed = Math.min(0.2, this.owed + dt)
    while (this.owed >= DT && !this.over) {
      this.owed -= DT
      this.step()
    }
  }

  private tip(p: Piece, dir: 1 | -1, w: number) {
    const [fx, fz] = [Math.sin(p.yaw) * dir, Math.cos(p.yaw) * dir]
    const ahead: Fall['ahead'] = []
    for (const o of this.near.around(p.x, p.z, 1.4)) {
      if (o === p) continue
      const [dx, dz] = [o.x - p.x, o.z - p.z]
      const d = dx * fx + dz * fz
      const side = Math.abs(dx * fz - dz * fx)
      if (o.kind !== 'quan') {
        const r = ROUND[o.kind]
        if (d > 0 && d - r - THICK / 2 < 0.96 && side < WIDE / 2 + r) ahead.push({ id: o.id, at: Math.asin(Math.max(0.05, Math.min(0.96, d - r - THICK / 2))), tips: 0 })
        continue
      }
      const facing = fx * Math.sin(o.yaw) + fz * Math.cos(o.yaw)
      const half = (WIDE / 2) * Math.abs(facing) + (THICK / 2) * Math.sqrt(1 - Math.min(1, facing * facing))
      const deep = (THICK / 2) * Math.abs(facing) + (WIDE / 2) * Math.sqrt(1 - Math.min(1, facing * facing))
      const room = d - deep - THICK / 2
      if (d < 0.06 || room > 0.96 || side > (WIDE / 2 + half) * 0.92) continue
      ahead.push({ id: o.id, at: Math.asin(Math.max(0.05, room)), tips: Math.abs(facing) < EDGE ? 0 : facing > 0 ? 1 : -1 })
    }
    ahead.sort((a, b) => a.at - b.at)
    let stop = Math.PI / 2
    for (let d = 0.1; d < 1; d += 0.05) if (inWall(this.walls, p.x + fx * d, p.z + fz * d, 0)) { stop = Math.asin(d); break }
    this.falls.set(p.id, { a: 0, w, dir, nth: ++this.count, ahead: ahead.filter((o) => o.at <= stop), stop, done: false, vx: 0, vz: 0 })
    this.moving.push(p)
  }

  /** Something hits a piece that is no domino. */
  private touch(p: Piece, dx: number, dz: number, loud: number) {
    if (this.falls.has(p.id)) return
    const far = Math.hypot(dx, dz) || 1
    const rolls = p.kind === 'bong'
    this.falls.set(p.id, { a: 0, w: 0, dir: 1, nth: this.count, ahead: [], stop: 0, done: !rolls, vx: rolls ? (dx / far) * 5 : 0, vz: rolls ? (dz / far) * 5 : 0 })
    if (rolls) this.moving.push(p)
    this.hits.push({ id: p.id, kind: p.kind, nth: this.count, x: p.x, z: p.z, loud })
  }

  /** Where a ball is now, its piece being where it started. */
  readonly balls = new Map<number, { x: number; z: number; gone: number }>()

  private step() {
    this.time += DT
    this.quiet += DT
    for (const p of this.moving.slice()) {
      const f = this.falls.get(p.id)
      if (!f || f.done) continue
      if (p.kind === 'bong') this.roll(p, f)
      else this.fall(p, f)
    }
    this.moving = this.moving.filter((p) => !this.falls.get(p.id)?.done)
    if (!this.moving.length || this.quiet > 4) this.over = true
  }

  private fall(p: Piece, f: Fall) {
    f.w += PULL * 1.5 * Math.sin(Math.max(0.04, f.a)) * DT
    let most = f.stop
    let waits = false
    const a = f.a + f.w * DT
    for (const o of f.ahead) {
      if (a < o.at) break
      const other = this.byId.get(o.id)
      if (!other) continue
      if (other.kind !== 'quan') {
        this.touch(other, Math.sin(p.yaw) * f.dir, Math.cos(p.yaw) * f.dir, Math.min(1, f.w / 8))
        // The ball rolls off; bells and cannons stand firm.
        if (other.kind !== 'bong') most = Math.min(most, o.at)
        continue
      }
      let g = this.falls.get(o.id)
      if (!g && o.tips) {
        this.tip(other, o.tips, Math.max(KICK, f.w * PASS))
        g = this.falls.get(o.id)
        this.quiet = 0
        this.hits.push({ id: o.id, kind: 'quan', nth: this.count, x: other.x, z: other.z, loud: Math.min(1, f.w / 8) })
      }
      // Leans on the other one, and goes down with it until it lies on its edge.
      const end = Math.PI / 2 - Math.asin(Math.min(1, THICK / Math.max(THICK, Math.sin(o.at) + THICK)))
      const share = g ? Math.min(1, g.a / (Math.PI / 2 - 0.3)) : 0
      most = Math.min(most, o.at + Math.max(0, end - o.at) * share)
      if (g && !g.done && share < 1) waits = true
    }
    if (a < most) f.a = a
    else {
      f.a = Math.max(f.a, most)
      f.w = Math.min(f.w, 2)
      if (!waits) f.done = true
    }
  }

  private roll(p: Piece, f: Fall) {
    const at = this.balls.get(p.id) ?? { x: p.x, z: p.z, gone: 0 }
    const v = Math.hypot(f.vx, f.vz)
    const next = Math.max(0, v - 1.1 * DT)
    if (next < 0.05) { f.done = true; return }
    this.quiet = 0
    f.vx *= next / v
    f.vz *= next / v
    for (const w of this.walls) {
      const [nx, nz] = [Math.max(w.x0, Math.min(w.x1, at.x)), Math.max(w.z0, Math.min(w.z1, at.z))]
      const [dx, dz] = [at.x - nx, at.z - nz]
      const d = Math.hypot(dx, dz)
      if (d >= ROUND.bong || d < 1e-6) continue
      const into = (f.vx * dx + f.vz * dz) / d
      if (into < 0) { f.vx -= (1.7 * into * dx) / d; f.vz -= (1.7 * into * dz) / d }
    }
    // A kind ball: it bends a little towards what stands just about in its way.
    if (at.gone > 0.3 && Math.floor(this.time / DT) % 6 === 0) {
      let best: number | null = null
      let near = HOMES
      for (const o of this.near.around(at.x, at.z, HOMES)) {
        const d = Math.hypot(o.x - at.x, o.z - at.z)
        const off = turnTo(Math.atan2(f.vx, f.vz), Math.atan2(o.x - at.x, o.z - at.z))
        if (o === p || o.kind === 'binh' || this.falls.has(o.id) || d > near || Math.abs(off) > 0.5) continue
        near = d
        best = off
      }
      if (best !== null) {
        const a = Math.atan2(f.vx, f.vz) + Math.max(-0.09, Math.min(0.09, best))
        f.vx = Math.sin(a) * next
        f.vz = Math.cos(a) * next
      }
    }
    at.x += f.vx * DT
    at.z += f.vz * DT
    at.gone += next * DT
    this.balls.set(p.id, at)
    for (const o of this.near.around(at.x, at.z, 1)) {
      if (o === p) continue
      const [dx, dz] = [o.x - at.x, o.z - at.z]
      const ahead = dx * f.vx + dz * f.vz
      if (ahead <= 0) continue
      const fallen = this.falls.get(o.id)
      if (o.kind === 'quan') {
        const [n, s] = [dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw), dx * Math.cos(o.yaw) - dz * Math.sin(o.yaw)]
        if (Math.abs(n) > ROUND.bong + THICK / 2 || Math.abs(s) > WIDE / 2 + 0.1) continue
        if (fallen) { if (fallen.nth && fallen.a < 1) { f.vx *= 0.4; f.vz *= 0.4 } continue }
        const into = f.vx * Math.sin(o.yaw) + f.vz * Math.cos(o.yaw)
        if (Math.abs(into) / next < EDGE) { f.vx *= -0.3; f.vz *= -0.3; continue }
        this.tip(o, into > 0 ? 1 : -1, KICK + next * 0.5)
        this.hits.push({ id: o.id, kind: 'quan', nth: this.count, x: o.x, z: o.z, loud: Math.min(1, next / 5) })
        f.vx *= 0.35
        f.vz *= 0.35
      } else if (!fallen && Math.hypot(dx, dz) < ROUND.bong + ROUND[o.kind]) {
        this.touch(o, f.vx, f.vz, Math.min(1, next / 5))
        f.vx *= 0.3
        f.vz *= 0.3
      }
    }
  }
}

/** Room for one more here? */
export function free(pieces: readonly Piece[], x: number, z: number, kind: Kind = 'quan'): boolean {
  const mine = kind === 'quan' ? 0.2 : ROUND[kind]
  return pieces.every((p) => Math.hypot(p.x - x, p.z - z) >= (kind === 'quan' && p.kind === 'quan' ? 0.3 : mine + (p.kind === 'quan' ? 0.2 : ROUND[p.kind])))
}

/**
 * Draws a line of dominoes behind a finger. Each one turns only a little against the one before, so whatever is drawn
 * also falls. A line begun at another one goes on from its end, or branches off it.
 */
export class Pen {
  readonly made: Piece[] = []
  private first: [number, number] | null = null
  private last: { x: number; z: number; /** Where the line is heading. */ way: number } | null = null

  /** `add` puts a piece down, or does not when there is no room. */
  constructor(private pieces: () => readonly Piece[], private add: (x: number, z: number, yaw: number) => Piece | null) {}

  to(x: number, z: number, near = TRAIL) {
    this.first ??= [x, z]
    if (!this.last && !this.begin(x, z)) return
    for (let i = 0; i < 300 && this.last; i++) {
      const last: { x: number; z: number; way: number } = this.last
      const [dx, dz] = [x - last.x, z - last.z]
      if (Math.hypot(dx, dz) < near) return
      const way = last.way + Math.max(-TURN, Math.min(TURN, turnTo(last.way, Math.atan2(dx, dz))))
      if (this.put(last.x + Math.sin(way) * STEP, last.z + Math.cos(way) * STEP, way)) continue
      // Something in the way: a new line starts on the other side, once the finger is there.
      if (Math.hypot(dx, dz) > STEP * 2.4) { this.last = null; this.first = [x, z] }
      return
    }
  }

  /** The finger is gone: the last bit is drawn too. */
  end(x: number, z: number) {
    if (!this.first) return
    if (this.last) this.to(x, z, STEP)
    // A tap without a stroke: one piece, looking at nobody in particular.
    else if (!this.made.length) this.put(...this.first, 0)
  }

  private put(x: number, z: number, way: number): boolean {
    const p = this.add(x, z, way)
    if (!p) return false
    this.made.push(p)
    this.last = { x, z, way }
    return true
  }

  /** The first one waits until it is known where the line goes. */
  private begin(x: number, z: number): boolean {
    const [fx, fz] = this.first ?? [x, z]
    const way = Math.atan2(x - fx, z - fz)
    if (Math.hypot(x - fx, z - fz) < STEP * 0.5) return false
    const pieces = this.pieces()
    const at = pieces.reduce<Piece | null>((best, p) => (p.kind === 'quan' && Math.hypot(p.x - fx, p.z - fz) < Math.min(0.9, best ? Math.hypot(best.x - fx, best.z - fz) : 9) ? p : best), null)
    if (!at) return this.put(fx, fz, way) || this.move(x, z)
    // Lines are drawn the way they will fall, so a branch goes along unless it clearly turns back.
    const on = Math.cos(turnTo(at.yaw, way)) > -0.5 ? at.yaw : at.yaw + Math.PI
    const [nx, nz] = [Math.sin(on), Math.cos(on)]
    if (free(pieces, at.x + nx * STEP, at.z + nz * STEP)) {
      this.last = { x: at.x, z: at.z, way: on }
      return true
    }
    const side = turnTo(on, way) >= 0 ? 1 : -1
    const off = on + side * Math.min(1, Math.max(0.5, Math.abs(turnTo(on, way))))
    return this.put(at.x + nx * 0.36 + side * nz * 0.38, at.z + nz * 0.36 - side * nx * 0.38, off) || this.put(fx, fz, way) || this.move(x, z)
  }
  private move(x: number, z: number) { this.first = [x, z]; return false }
}
/** From one direction to another, the short way round. */
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
