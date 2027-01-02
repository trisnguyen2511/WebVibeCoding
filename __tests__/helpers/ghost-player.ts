// Somebody who plays Săn Ma: turns the phone no faster than an arm does, notices things late, trembles a little, lets the
// beam cool, and steps aside when slime comes.
import { Hunt, KINDS, off, STEP, TORCH, type Input, type Night } from '@/lib/games/ar/ghost'
import type { Vec3 } from '@/lib/games/ar/anchor'

export interface Skill { /** Degrees a second. */ turn: number; /** Seconds to notice. */ late: number; /** Degrees. */ shake: number; /** 0..1, how often slime is dealt with. */ awake: number }
export const SKILLS: Record<'moi' | 'quen' | 'gioi', Skill> = {
  moi: { turn: 70, late: 0.7, shake: 5, awake: 0.5 },
  quen: { turn: 130, late: 0.4, shake: 3, awake: 0.8 },
  gioi: { turn: 200, late: 0.25, shake: 1.8, awake: 0.95 },
}
export class Player {
  input: Input = { p: [0, 1.4, 0], d: [0, 0, -1], on: false }
  private aim: number | null = null
  private wait = 0
  private seen = new Map<number, boolean>()
  private step = 0
  private pick = 0
  private t = 0
  constructor(private skill: Skill, private rnd: () => number, private who = 0) {}

  act(h: Hunt): Input {
    const { skill, input } = this
    const { p } = input
    this.t += STEP
    const me = h.hunters[this.who]
    // Slime that will hit: shoot it, or step aside.
    const danger = h.slimes.find((s) => {
      const d = Math.hypot(s.x - p[0], s.y - p[1], s.z - p[2])
      if (d > 1.4) return false
      if (!this.seen.has(s.id)) this.seen.set(s.id, this.rnd() < skill.awake)
      return this.seen.get(s.id)
    })
    if (danger) this.step = 0.55
    this.step = Math.max(0, this.step - STEP)
    const s = danger ?? null
    const x = s ? -s.vz : 0
    const z = s ? s.vx : 0
    const n = Math.hypot(x, z) || 1
    const home = [-p[0], -p[2]]
    p[0] += s ? (x / n) * 0.7 * STEP : home[0] * 0.5 * STEP
    p[2] += s ? (z / n) * 0.7 * STEP : home[1] * 0.5 * STEP

    let g = h.ghosts.find((o) => o.id === this.aim && o.doing !== 'in')
    if (!g) {
      this.wait += STEP
      if (this.wait > skill.late) {
        // Those that hide are only found by looking around.
        const list = h.ghosts.filter((o) => o.doing !== 'in' && (o.kind !== 'tang' || off(input, o.x, o.y, o.z) < TORCH * 1.6))
        g = list.sort((a, b) => off(input, a.x, a.y, a.z) - off(input, b.x, b.y, b.z))[0]
        this.aim = g?.id ?? null
        this.wait = 0
      }
    }
    // Nothing else about: the thing nearest to where one looks anyway, or whichever one has made up one's mind for.
    const o = h.presents[this.pick % Math.max(1, h.presents.length)]
    if (!h.presents.length) this.pick = Math.floor(this.rnd() * 3)
    const want: Vec3 = o ? [o.x - p[0], o.y - p[1], o.z - p[2]] : g ? [g.x - p[0], g.y - p[1], g.z - p[2]] : [input.d[0] * Math.cos(0.5) - input.d[2] * Math.sin(0.5), -0.05, input.d[0] * Math.sin(0.5) + input.d[2] * Math.cos(0.5)]
    const shake = (skill.shake * Math.PI) / 180
    const len = Math.hypot(...want) || 1
    const goal = want.map((v, i) => v / len + Math.sin(this.t * (5 + i * 1.7) + i) * shake * 0.6)
    const angle = Math.acos(Math.max(-1, Math.min(1, (goal[0] * input.d[0] + goal[1] * input.d[1] + goal[2] * input.d[2]) / Math.hypot(...goal))))
    const k = Math.min(1, ((skill.turn * Math.PI) / 180) * STEP / (angle || 1e-6), 1)
    const d = input.d.map((v, i) => v + (goal[i] / Math.hypot(...goal) - v) * k)
    const l = Math.hypot(...d)
    input.d = d.map((v) => v / l) as Vec3
    const cool = input.on ? me.heat < 0.9 : me.heat < 0.45
    if (o) { input.on = !me.jam && cool && off(input, o.x, o.y, o.z) < 0.16; return input }
    input.on = !!g && !me.jam && cool && off(input, g.x, g.y, g.z) < 0.25
    return input
  }
}
export const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
export function playNight(night: Night | null, skill: Skill, seed: number, people = 1, most = 600) {
  const h = new Hunt(night, people, seed)
  const players = Array.from({ length: people }, (_, i) => new Player(skill, seeded(seed * 31 + i), i))
  const first = { ...KINDS }
  for (let t = 0; t < most && !h.over; t += STEP) h.step(players.map((p) => p.act(h)))
  return { h, kinds: first }
}
