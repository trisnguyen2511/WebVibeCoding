// Real Action, Húc Văng — everybody stands on a ball on a round floor high up: tilt the phone to roll, and bump the others
// off. Like the bomb, the TV decides: everybody has to agree on who bumped whom.
import { dice } from './birds'
import type { Size } from './games'
import { KID } from './kid'
import type { Vec } from './spin'

/** The floor has a radius of 1. */
export const BALL = 0.15
/** How long, how hard they bounce, and how much of the floor is left at the end. */
const LEVELS: readonly { ms: number; bounce: number; left: number }[] = [{ ms: 40000, bounce: 1.1, left: 0.9 }, { ms: 50000, bounce: 1.35, left: 0.78 }, { ms: 55000, bounce: 1.6, left: 0.64 }]
export const sumoMs = (size: Size) => LEVELS[size].ms
/** Down, and back with a shield for a moment. */
export const DOWN_MS = 1500
export const SAFE_MS = 1600
/** Whoever touched somebody so short before the fall has thrown them off. */
const BLAME_MS = 2500
const STEP_MS = 10
/** Full tilt: so much faster every second; the floor takes away so much. */
const PUSH = 1.7
const DRAG = 1
/** Even a soft touch pushes a little. */
const KICK = 0.55

export interface Pilot { id: string; here: boolean; kid: boolean; /** Tilt, −1 … 1; `y` down the picture. */ x: number; y: number }
export interface Ball { id: string; x: number; y: number; vx: number; vy: number; falls: number; knocks: number; /** When it went over the edge, else null. */ out: number | null; safe: number; by: string; byAt: number; /** Bumps so far, and the latest. */ bumps: number; hitAt: number }

export class Arena {
  balls: Ball[] = []
  private at = 0
  private rnd: () => number
  constructor(readonly seed: number, readonly size: Size) { this.rnd = dice(seed * 433 + size * 19 + 5) }
  /** How far the floor reaches now. */
  floor(ms: number) { const { ms: all, left } = LEVELS[this.size], q = Math.min(1, Math.max(0, ms / all - 0.25) / 0.7); return 1 - (1 - left) * q }
  ball(id: string) { return this.balls.find((b) => b.id === id) }
  private place(n: number, of: number) { const a = (n / of) * Math.PI * 2 + Math.PI; return { x: Math.cos(a) * 0.55, y: Math.sin(a) * 0.55 } }
  /** Where there is most room. */
  private room(b: Ball) {
    let best = { x: 0, y: 0 }, far = -1
    for (let i = 0; i < 7; i++) {
      const a = this.rnd() * 7, r = i ? 0.42 : 0, p = { x: Math.cos(a) * r, y: Math.sin(a) * r }
      const near = Math.min(9, ...this.balls.filter((o) => o !== b && o.out === null).map((o) => Math.hypot(o.x - p.x, o.y - p.y)))
      if (near > far) { far = near; best = p }
    }
    return best
  }
  tick(ms: number, pilots: readonly Pilot[]) {
    if (!this.balls.length) this.balls = pilots.map((p, i) => ({ id: p.id, ...this.place(i, pilots.length), vx: 0, vy: 0, falls: 0, knocks: 0, out: null, safe: 0, by: '', byAt: -Infinity, bumps: 0, hitAt: -Infinity }))
    // A TV that was asleep does not catch up on all of it.
    this.at = Math.max(this.at, ms - 300)
    for (; this.at + STEP_MS <= ms; this.at += STEP_MS) this.step(this.at + STEP_MS, pilots)
  }
  private step(ms: number, pilots: readonly Pilot[]) {
    const dt = STEP_MS / 1000, edge = this.floor(ms)
    for (const b of this.balls) {
      const p = pilots.find((q) => q.id === b.id)
      if (b.out !== null) {
        if (ms - b.out < DOWN_MS) { b.x += b.vx * dt; b.y += b.vy * dt; continue }
        // Away: waits below.
        if (!p?.here) continue
        Object.assign(b, this.room(b), { vx: 0, vy: 0, out: null, safe: ms + SAFE_MS, by: '', byAt: -Infinity })
      }
      const long = Math.max(1, Math.hypot(p?.x ?? 0, p?.y ?? 0)), on = p?.here ? PUSH / long : 0
      b.vx += ((p?.x ?? 0) * on - b.vx * DRAG) * dt
      b.vy += ((p?.y ?? 0) * on - b.vy * DRAG) * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (Math.hypot(b.x, b.y) <= edge) continue
      b.out = ms
      b.falls++
      const who = ms - b.byAt < BLAME_MS ? this.ball(b.by) : undefined
      if (who) who.knocks++
    }
    const up = this.balls.filter((b) => b.out === null && ms >= b.safe)
    up.forEach((a, i) => up.slice(i + 1).forEach((b) => this.meet(a, b, ms, pilots)))
  }
  private meet(a: Ball, b: Ball, ms: number, pilots: readonly Pilot[]) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
    if (d >= BALL * 2) return
    const nx = d ? dx / d : 1, ny = d ? dy / d : 0, heavy = (c: Ball) => (pilots.find((p) => p.id === c.id)?.kid ? KID.weight : 1), ma = heavy(a), mb = heavy(b), all = ma + mb
    // Out of each other first, the heavier one less.
    const in_ = BALL * 2 - d
    a.x -= (nx * in_ * mb) / all; a.y -= (ny * in_ * mb) / all
    b.x += (nx * in_ * ma) / all; b.y += (ny * in_ * ma) / all
    const close = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
    if (close <= 0) return
    const j = (1 + LEVELS[this.size].bounce) * close + KICK
    a.vx -= (nx * j * mb) / all; a.vy -= (ny * j * mb) / all
    b.vx += (nx * j * ma) / all; b.vy += (ny * j * ma) / all
    for (const [c, o] of [[a, b], [b, a]] as const) {
      c.by = o.id
      c.byAt = ms
      // Rolling side by side is one long touch, not fifty.
      if (ms - c.hitAt > 180) c.bumps++
      c.hitAt = ms
    }
  }
}

/** Falls first; who threw more others off is ahead of who fell as often. Less is better. */
export const sumoScore = (falls: number, knocks: number) => falls * 10 + 9 - Math.min(9, knocks)
export const readSumo = (n: number) => ({ falls: Math.floor(n / 10), knocks: 9 - (n % 10) })

/** How a player without a phone tilts. */
export function botTilt(arena: Arena, id: string, skill: number, ms: number): { x: number; y: number } {
  const me = arena.ball(id), still = { x: 0, y: 0 }
  if (!me || me.out !== null) return still
  const edge = arena.floor(ms), ahead = 0.35 + skill * 0.35, px = me.x + me.vx * ahead, py = me.y + me.vy * ahead, far = Math.hypot(px, py)
  /** Another number for every bot and moment, 0 … 1. */
  const chance = (every: number, salt: number) => { const v = Math.sin((Math.floor(ms / every) + 1) * 12.99 + arena.seed * 78.23 + id.charCodeAt(id.length - 1) * 37.7 + salt) * 43758.5; return v - Math.floor(v) }
  const go = (x: number, y: number, hard: number) => { const l = Math.hypot(x, y) || 1; return { x: (x / l) * hard, y: (y / l) * hard } }
  // Back from the edge before anything else, if it has an eye on it.
  if (far > edge * (0.97 - skill * 0.2) && chance(600, 1) > (1 - skill) * 0.55) return go(-px, -py, 0.75 + skill * 0.25)
  const foes = arena.balls.filter((b) => b.id !== id && b.out === null && ms >= b.safe)
  const foe = foes.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0]
  if (!foe) return go(-me.x, -me.y, Math.min(0.5, Math.hypot(me.x, me.y)))
  // Strolls about between two charges, or nobody would have a moment's peace.
  if (chance(1300, 2) > 0.5 + skill * 0.25) return go(-me.x + (chance(1300, 3) - 0.5) * 1.4, -me.y + (chance(1300, 4) - 0.5) * 1.4, 0.45)
  return go(foe.x + foe.vx * 0.25 - me.x, foe.y + foe.vy * 0.25 - me.y, 0.55 + skill * 0.42)
}

/** So many degrees are all the way. */
const FULL = 24
const QUIET = 0.1
/** Towards oneself or away: degrees from how it was held at the start. Left and right is `Roll`. */
export class Pitch {
  private soft: Vec | null = null
  private at: number | null = null
  private rest: number | null = null
  push(a: Vec, t: number) {
    const dt = this.at === null ? 1 : (t - this.at) / 1000
    if (dt <= 0) return
    this.at = t
    const k = this.soft ? 1 - Math.exp(-dt / 0.07) : 1, s = this.soft ?? a
    this.soft = { x: s.x + (a.x - s.x) * k, y: s.y + (a.y - s.y) * k, z: s.z + (a.z - s.z) * k }
  }
  /** 0 on the table, 90 upright. iPhones give every sign the other way round, and the table then is 180. */
  private get degrees() {
    if (!this.soft) return 45
    const { y, z } = this.soft, d = (Math.atan2(y, z) * 180) / Math.PI
    return z < 0 && y < 0 ? d + 180 : d
  }
  /** As it is held now; never quite flat or upright, or one way would be out of reach. */
  level() { this.rest = Math.min(65, Math.max(20, this.degrees)) }
  /** −1 away from oneself, up the picture … 1 towards oneself. */
  get tilt() { return Math.min(1, Math.max(-1, (this.degrees - (this.rest ?? 45)) / FULL)) }
}
/** A hand is never quite still. */
export const calmed = (x: number) => (Math.abs(x) < QUIET ? 0 : (x - Math.sign(x) * QUIET) / (1 - QUIET))
/** Both ways in the one whole number that travels to the TV. */
export const packTilt = (x: number, y: number) => { const n = (v: number) => Math.round((Math.min(1, Math.max(-1, v)) + 1) * 49); return n(x) + n(y) * 100 }
export const readTilt = (n: number) => ({ x: (n % 100) / 49 - 1, y: Math.min(98, Math.floor(n / 100)) / 49 - 1 })
