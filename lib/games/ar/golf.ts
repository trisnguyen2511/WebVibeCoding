// Gôn Quanh Phòng — the rules: one ball rolling over one hole. Lengths in tiles, x to the right, z down the page (the
// player stands at the lower end), time in seconds. No pictures, no players: the round counts the strokes.

export const STEP = 1 / 120
export const BALL = 0.2
export const CUP = 0.36
/** Strokes after which one picks up the ball and goes on. */
export const MOST = 10
/** Tiles a second at full strength. */
export const HARDEST = 10.5
const SLOW = { green: 2.6, sand: 13, ice: 0.55 }
const HILL = 5.2
const WALL = 0.78
/** Across a corner it loses next to nothing, so that it comes out straight down the next lane. */
const BEND = 0.99
const PEG = { size: 0.34, bounce: 1.15 }
/** Between many pegs it would get faster and faster, until it went through a wall. */
const FASTEST = HARDEST * 1.2
/** Faster than this it jumps over the cup. */
const DROP = 6.8
const LONGEST = 14

export type Slider = { kind: 'box'; /** From here to there and back, the middle of it. */ from: readonly [number, number]; to: readonly [number, number]; /** Half its size. */ size: readonly [number, number]; every: number }
/** Turns around its middle like the sails of a mill. */
export type Sail = { kind: 'bar'; at: readonly [number, number]; /** Half its length. */ long: number; every: number }
export type Mover = Slider | Sail
export const BAR = 0.16

/**
 * `#` wall, ` ` nothing, `.` green, `s` sand, `w` water, `i` ice, `^v<>` a slope rolling that way, `T` tee, `H` cup,
 * `o` a rubber peg, `t` a tree (as solid as a wall), `1`/`2` two ends of a tunnel, and walls across a corner, solid
 * towards it: `a` top left, `b` top right, `c` bottom left, `d` bottom right.
 */
export interface Hole { id: string; name: string; text: string; par: number; rows: readonly string[]; movers?: readonly Mover[] }

export type Happening = 'wall' | 'peg' | 'water' | 'cup' | 'tunnel' | 'stop' | 'sand'
export interface Ball { x: number; z: number; vx: number; vz: number }

export const placeOf = (m: Mover, time: number) => {
  if (m.kind === 'bar') return { x: m.at[0], z: m.at[1], turn: (time / m.every) * Math.PI * 2, vx: 0, vz: 0 }
  const a = (time / m.every) * Math.PI * 2
  const [k, v] = [0.5 - 0.5 * Math.cos(a), (Math.PI / m.every) * Math.sin(a)]
  const [dx, dz] = [m.to[0] - m.from[0], m.to[1] - m.from[1]]
  return { x: m.from[0] + dx * k, z: m.from[1] + dz * k, turn: 0, vx: dx * v, vz: dz * v }
}

const WEDGE: Record<string, readonly [number, number]> = { a: [1, 1], b: [-1, 1], c: [1, -1], d: [-1, -1] }
const SLOPE: Record<string, readonly [number, number]> = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] }
export const slopeOf = (c: string) => SLOPE[c] ?? null
export const wedgeOf = (c: string) => WEDGE[c] ?? null
export const solid = (c: string) => c === '#' || c === ' ' || c === 't'

export class Roll {
  time: number
  ball: Ball
  moving = false
  done = false
  happened: Happening[] = []
  readonly tee: readonly [number, number]
  readonly cup: readonly [number, number]
  private rest: readonly [number, number]
  private since = 0
  private still = 0
  private tunnel = false
  private ends: readonly (readonly [number, number])[]
  private pegs: readonly (readonly [number, number])[]

  constructor(readonly hole: Hole, time = 0, at?: readonly [number, number]) {
    this.time = time
    const find = (c: string) => hole.rows.flatMap((row, z) => Array.from(row).flatMap((o, x): [number, number][] => (o === c ? [[x + 0.5, z + 0.5]] : [])))
    this.tee = find('T')[0]
    this.cup = find('H')[0]
    this.ends = [...find('1'), ...find('2')]
    this.pegs = find('o')
    this.rest = at ?? this.tee
    this.ball = { x: this.rest[0], z: this.rest[1], vx: 0, vz: 0 }
  }

  tile(x: number, z: number): string { return this.hole.rows[Math.floor(z)]?.[Math.floor(x)] ?? ' ' }

  /** `power` 0..1. */
  hit(angle: number, power: number) {
    if (this.moving || this.done) return
    const v = HARDEST * Math.max(0.04, Math.min(1, power))
    this.rest = [this.ball.x, this.ball.z]
    this.ball.vx = Math.cos(angle) * v
    this.ball.vz = Math.sin(angle) * v
    this.moving = true
    this.since = this.still = 0
  }

  step() {
    this.time += STEP
    const b = this.ball
    if (this.done) return
    if (!this.moving) {
      // Something that moves may still bump into a ball lying about.
      this.movers(false)
      if (Math.hypot(b.vx, b.vz) > 0.1) { this.moving = true; this.since = this.still = 0 }
      return
    }
    this.since += STEP
    const under = this.tile(b.x, b.z)
    const hill = SLOPE[under]
    if (hill) { b.vx += hill[0] * HILL * STEP; b.vz += hill[1] * HILL * STEP }
    const v = Math.hypot(b.vx, b.vz)
    const slow = under === 's' ? SLOW.sand : under === 'i' ? SLOW.ice : SLOW.green
    const k = v ? Math.max(0, v - slow * STEP) / v : 0
    b.vx *= k
    b.vz *= k
    b.x += b.vx * STEP
    b.z += b.vz * STEP
    this.movers(true)
    this.walls()
    const fast = Math.hypot(b.vx, b.vz)
    if (fast > FASTEST) { b.vx *= FASTEST / fast; b.vz *= FASTEST / fast }

    const [cx, cz] = [this.cup[0] - b.x, this.cup[1] - b.z]
    const far = Math.hypot(cx, cz)
    if (far < CUP) {
      if (v < DROP && far < CUP * 0.85) {
        this.done = true
        this.moving = false
        Object.assign(b, { x: this.cup[0], z: this.cup[1], vx: 0, vz: 0 })
        this.happened.push('cup')
        return
      }
      b.vx += (cx / (far || 1)) * 9 * STEP
      b.vz += (cz / (far || 1)) * 9 * STEP
    }
    if (this.tile(b.x, b.z) === 'w') {
      this.happened.push('water')
      this.back()
      return
    }
    this.through()
    const now = Math.hypot(b.vx, b.vz)
    this.still = now < 0.12 ? this.still + STEP : 0
    if ((now < 0.03 && !SLOPE[this.tile(b.x, b.z)]) || this.still > 0.5 || this.since > LONGEST) this.stop()
  }

  private stop() {
    this.ball.vx = this.ball.vz = 0
    this.moving = false
    this.rest = [this.ball.x, this.ball.z]
    this.happened.push('stop')
  }
  /** To where it was struck from. */
  private back() {
    Object.assign(this.ball, { x: this.rest[0], z: this.rest[1], vx: 0, vz: 0 })
    this.moving = false
  }

  private through() {
    const b = this.ball
    const i = this.ends.findIndex(([x, z]) => Math.hypot(x - b.x, z - b.z) < 0.34)
    if (i < 0) { this.tunnel = false; return }
    if (this.tunnel || this.ends.length < 2) return
    const [x, z] = this.ends[1 - i]
    b.x = x
    b.z = z
    this.tunnel = true
    this.happened.push('tunnel')
  }

  private bounce(nx: number, nz: number, over: number, keep: number, wx = 0, wz = 0): number {
    const b = this.ball
    b.x += nx * over
    b.z += nz * over
    const into = (b.vx - wx) * nx + (b.vz - wz) * nz
    if (into >= 0) return 0
    b.vx -= nx * into * (1 + keep)
    b.vz -= nz * into * (1 + keep)
    return -into
  }

  private walls() {
    const b = this.ball
    // The deepest first: that way a seam between two walls is never mistaken for a corner.
    for (let round = 0; round < 3; round++) {
      let best = { nx: 0, nz: 0, over: 1e-6, keep: WALL }
      for (let z = Math.floor(b.z) - 1; z <= Math.floor(b.z) + 1; z++) for (let x = Math.floor(b.x) - 1; x <= Math.floor(b.x) + 1; x++) {
        const c = this.hole.rows[z]?.[x] ?? ' '
        const wedge = WEDGE[c]
        if (wedge) {
          const [nx, nz] = [wedge[0] * Math.SQRT1_2, wedge[1] * Math.SQRT1_2]
          const [dx, dz] = [b.x - x - 0.5, b.z - z - 0.5]
          const over = BALL - (dx * nx + dz * nz)
          if (Math.abs(dx * nz - dz * nx) < Math.SQRT1_2 && over > best.over && over < 1) best = { nx, nz, over, keep: BEND }
        } else if (solid(c)) {
          const [px, pz] = [Math.max(x, Math.min(x + 1, b.x)), Math.max(z, Math.min(z + 1, b.z))]
          const [dx, dz] = [b.x - px, b.z - pz]
          const d = Math.hypot(dx, dz)
          if (d > 1e-9 && BALL - d > best.over) best = { nx: dx / d, nz: dz / d, over: BALL - d, keep: WALL }
        }
      }
      if (!best.nx && !best.nz) break
      if (this.bounce(best.nx, best.nz, best.over, best.keep) > 0.6) this.happened.push('wall')
    }
    for (const [x, z] of this.pegs) {
      const [dx, dz] = [b.x - x, b.z - z]
      const d = Math.hypot(dx, dz) || 1e-6
      if (d < PEG.size + BALL && this.bounce(dx / d, dz / d, PEG.size + BALL - d, PEG.bounce) > 0.3) this.happened.push('peg')
    }
  }

  private movers(loud: boolean) {
    const b = this.ball
    for (const m of this.hole.movers ?? []) {
      const at = placeOf(m, this.time)
      let [px, pz, wx, wz, size] = [0, 0, at.vx, at.vz, BALL]
      if (m.kind === 'box') {
        px = Math.max(at.x - m.size[0], Math.min(at.x + m.size[0], b.x))
        pz = Math.max(at.z - m.size[1], Math.min(at.z + m.size[1], b.z))
        if (px === b.x && pz === b.z) pz = b.z > at.z ? at.z + m.size[1] : at.z - m.size[1]
      } else {
        const [ux, uz] = [Math.cos(at.turn), Math.sin(at.turn)]
        const t = Math.max(-m.long, Math.min(m.long, (b.x - at.x) * ux + (b.z - at.z) * uz))
        px = at.x + ux * t
        pz = at.z + uz * t
        const w = (Math.PI * 2) / m.every
        wx = -uz * t * w
        wz = ux * t * w
        size += BAR
      }
      const [dx, dz] = [b.x - px, b.z - pz]
      const d = Math.hypot(dx, dz)
      if (d >= size || d < 1e-9) continue
      const before = [b.x, b.z]
      if (this.bounce(dx / d, dz / d, size - d, 0.6, wx, wz) > 0.5 && loud) this.happened.push('wall')
      // Squeezed against a wall: it lets the thing pass over it.
      if (solid(this.tile(b.x, b.z))) { [b.x, b.z] = before; b.vx = b.vz = 0 }
    }
  }
}

/** The way a stroke would go up to its second bounce, not minding what moves: dots to aim by. */
export function preview(hole: Hole, from: readonly [number, number], angle: number, power: number): [number, number][] {
  const roll = new Roll({ ...hole, movers: undefined }, 0, from)
  roll.hit(angle, power)
  const out: [number, number][] = []
  let bounces = 0
  let gone = 0
  for (let i = 0; i < 400 && roll.moving && bounces < 2; i++) {
    const { x, z } = roll.ball
    roll.step()
    gone += Math.hypot(roll.ball.x - x, roll.ball.z - z)
    if (roll.happened.some((h) => h === 'tunnel' || h === 'water')) break
    if (roll.happened.some((h) => h === 'wall' || h === 'peg')) bounces++
    roll.happened = []
    if (gone > 0.42) { out.push([roll.ball.x, roll.ball.z]); gone = 0 }
    if (out.length >= 24) break
  }
  return out
}

/** Three for better than par, two for par, one for getting there at all. */
export const starsFor = (strokes: number, par: number) => (strokes < par ? 3 : strokes === par ? 2 : strokes < MOST ? 1 : 0)
