// Real Action, Bắt Ma — a dark attic, everybody has a torch. Ghosts are only to be seen by their eyes until a light falls on them.
// Two lights on one ghost catch it far quicker than one, and the big one laughs at a single torch.
import { dice } from './birds'
import type { Crew, CrewSays, Hand, Stars } from './crew'
import type { Size } from './games'

/** Half the width and height of the attic; the light of a torch. */
export const ROOM = { x: 1.6, y: 0.9 }
export const BEAM = 0.27
export const GHOST_MS = 60000
const LEVELS: readonly { pace: number; flee: number; big: number; bats: number; three: number; two: number }[] = [
  { pace: 0.22, flee: 0.24, big: 4, bats: 0, three: 15, two: 9 },
  { pace: 0.34, flee: 0.38, big: 4, bats: 0, three: 13, two: 8 },
  { pace: 0.3, flee: 0.34, big: 4, bats: 2, three: 13, two: 8 },
]
/** A crew of so many is so many times as good as one. */
const CREW = [1, 1, 1.9, 2.7, 3.4]
const SMALL_MS = 1300
const BIG_MS = 2900
const BIG_POINTS = 3
/** Together it goes quicker than one after the other. */
const PAIR = 1.5
const LONE_ON_BIG = 0.22
const HEAL = 0.35
const LIFE_MS = 11000
/** It is there, but not to be caught yet. */
const RISE_MS = 500
/** A bat sleeps on for so long under a light, then every torch goes out. */
const WAKE_MS = 700
export const DARK_MS = 1600
const BAT_AGAIN_MS = 6000
const FIRST_MS = 900
const STEP_MS = 20
const FOLLOW = 9
const KID = 1.35

export interface Ghost { n: number; kind: 'be' | 'to'; x: number; y: number; born: number; /** 0 … 1: nearly caught. */ hold: number; /** How many lights are on it. */ lit: number; turn: number }
export interface Bat { n: number; x: number; y: number; stir: number; from: number }
export interface Light { id: string; x: number; y: number }
export interface Caught { n: number; kind: Ghost['kind']; x: number; y: number; at: number; by: string[] }

export class Ghosts implements Crew {
  ghosts: Ghost[] = []
  bats: Bat[] = []
  lights: Light[] = []
  points = 0
  count = 0
  fled = 0
  frights = 0
  /** All torches are out until then. */
  darkTill = 0
  caught: Caught | null = null
  over = false
  private crew = 1
  private n = 0
  private at = 0
  private rnd: () => number
  constructor(private seed: number, readonly size: Size) { this.rnd = dice(seed * 1733 + size * 59 + 11) }
  get cost() { return -this.points }
  get stars(): Stars { const { three, two } = LEVELS[this.size], each = this.points / CREW[this.crew]; return each >= three ? 3 : each >= two ? 2 : 1 }
  dark(ms: number) { return ms < this.darkTill }

  private spot() {
    // Not where another one is.
    let best = { x: 0, y: 0 }, far = -1
    for (let i = 0; i < 6; i++) {
      const x = (this.rnd() * 2 - 1) * (ROOM.x - 0.25), y = (this.rnd() * 2 - 1) * (ROOM.y - 0.2), d = Math.min(2, ...[...this.ghosts, ...this.bats].map((g) => Math.hypot(g.x - x, g.y - y)))
      if (d > far) { far = d; best = { x, y } }
    }
    return best
  }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const here = hands.filter((h) => h.here)
    this.crew = Math.max(this.crew, Math.min(4, here.length))
    this.at = Math.max(this.at, ms - 400)
    for (; this.at + STEP_MS <= ms; this.at += STEP_MS) this.step(this.at + STEP_MS, here)
    if (ms >= GHOST_MS) this.over = true
  }

  private step(ms: number, here: readonly Hand[]) {
    const dt = STEP_MS / 1000, { pace, flee, big, bats } = LEVELS[this.size], k = 1 - Math.exp(-FOLLOW * dt)
    this.lights = here.map((h) => { const was = this.lights.find((l) => l.id === h.id) ?? { id: h.id, x: 0, y: 0 }; return { id: h.id, x: was.x + (h.x * ROOM.x - was.x) * k, y: was.y + ((h.y ?? 0) * ROOM.y - was.y) * k } })
    if (ms < FIRST_MS) return
    while (this.ghosts.length < Math.min(4, here.length + 1)) { const n = this.n++; this.ghosts.push({ n, kind: here.length > 1 && n % big === big - 1 ? 'to' : 'be', ...this.spot(), born: ms, hold: 0, lit: 0, turn: this.rnd() * 6.28 }) }
    while (this.bats.length < bats) this.bats.push({ n: this.n++, ...this.spot(), stir: 0, from: ms + 1500 })
    const on = this.dark(ms) ? [] : this.lights, by = (p: { x: number; y: number }) => on.filter((l) => Math.hypot(l.x - p.x, l.y - p.y) < BEAM * (here.find((h) => h.id === l.id)?.kid ? KID : 1))
    for (const g of this.ghosts) {
      const lit = ms - g.born < RISE_MS ? [] : by(g)
      g.lit = lit.length
      g.turn += (this.rnd() - 0.5) * 5 * dt * 2
      let vx = Math.cos(g.turn) * pace, vy = Math.sin(g.turn) * pace
      if (lit.length) {
        // Away from the light, and it cannot hold out for ever.
        const lx = lit.reduce((s, l) => s + l.x, 0) / lit.length, ly = lit.reduce((s, l) => s + l.y, 0) / lit.length, d = Math.hypot(g.x - lx, g.y - ly) || 1, run = flee * (1 - g.hold * 0.5)
        vx = ((g.x - lx) / d) * run + vx * 0.35; vy = ((g.y - ly) / d) * run + vy * 0.35
      }
      g.x += vx * dt; g.y += vy * dt
      if (Math.abs(g.x) > ROOM.x - 0.16) { g.x = Math.sign(g.x) * (ROOM.x - 0.16); g.turn = Math.PI - g.turn }
      if (Math.abs(g.y) > ROOM.y - 0.16) { g.y = Math.sign(g.y) * (ROOM.y - 0.16); g.turn = -g.turn }
      const force = !lit.length ? 0 : g.kind === 'to' && lit.length < 2 ? LONE_ON_BIG : lit.length === 1 ? 1 : lit.length * PAIR
      g.hold = lit.length ? g.hold + (STEP_MS * force) / (g.kind === 'to' ? BIG_MS * 2 : SMALL_MS) : Math.max(0, g.hold - HEAL * dt)
      if (g.hold >= 1) { this.points += g.kind === 'to' ? BIG_POINTS : 1; this.count++; this.caught = { n: g.n, kind: g.kind, x: g.x, y: g.y, at: ms, by: lit.map((l) => l.id) } }
      else if (ms - g.born > LIFE_MS && !lit.length) { g.hold = 2; this.fled++ }
    }
    this.ghosts = this.ghosts.filter((g) => g.hold < 1)
    for (const b of this.bats) {
      b.stir = ms > b.from && by(b).length ? b.stir + STEP_MS : Math.max(0, b.stir - STEP_MS)
      if (b.stir >= WAKE_MS) { this.darkTill = ms + DARK_MS; this.frights++; b.stir = -1 }
    }
    if (this.bats.some((b) => b.stir < 0)) this.bats = this.bats.map((b) => (b.stir < 0 ? { ...b, ...this.spot(), stir: 0, from: ms + BAT_AGAIN_MS } : b))
  }

  says(): CrewSays { return { mine: this.ghosts.some((g) => g.lit) ? this.lights.filter((l) => this.ghosts.some((g) => g.lit && Math.hypot(l.x - g.x, l.y - g.y) < BEAM * KID)).map((l) => l.id) : [], act: null, got: this.points, bad: this.frights } }

  bot(id: string, skill: number, ms: number) {
    const mine = Number(id.slice(4)) || 0, l = this.lights.find((q) => q.id === id) ?? { x: 0, y: 0 }
    // Helps where there is a light already, or goes to the next one.
    const g = this.ghosts.slice().sort((a, b) => Math.hypot(a.x - l.x, a.y - l.y) - (a.lit ? 0.8 : 0) - (a.kind === 'to' ? 0.5 : 0) - (Math.hypot(b.x - l.x, b.y - l.y) - (b.lit ? 0.8 : 0) - (b.kind === 'to' ? 0.5 : 0)))[0]
    if (!g) return { x: 0, y: 0, swing: false }
    const t = ms / 1000, wide = (1 - skill) * 0.55, x = l.x + (g.x - l.x) * (0.25 + skill * 0.55) + Math.sin(t * 1.3 + mine * 2) * wide, y = l.y + (g.y - l.y) * (0.25 + skill * 0.55) + Math.cos(t * 1.7 + mine) * wide
    return { x: Math.max(-1, Math.min(1, x / ROOM.x)), y: Math.max(-1, Math.min(1, y / ROOM.y)), swing: false }
  }
}
