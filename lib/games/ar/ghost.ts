// Săn Ma Quanh Phòng — the rules. Ghosts float around the hunters, who point their phone at one and hold to suck it in.
// Metres in the room, seconds; no pictures. Everything that moves is relative to where the hunters stand, so a sheet on
// the table works as well as one on the floor.
import type { Vec3 } from './anchor'

export const STEP = 1 / 60
export const HEARTS = 3
export const MOST_HUNTERS = 4

export type GhostKind = 'thuong' | 'nhat' | 'nhanh' | 'giap' | 'tang' | 'vang' | 'chua'
export interface Kind {
  name: string
  text: string
  /** Seconds in the beam. */
  hp: number
  /** Metres a second. */
  speed: number
  size: number
  points: number
  /** Seconds between slime balls, and how many at once; 0: never. */
  every: number
  balls: number
  /** Leaves by itself after so long. */
  stays?: number
}
export const KINDS: Record<GhostKind, Kind> = {
  thuong: { name: 'Ma trắng', text: 'Hiền, nhưng lâu lâu ném một cục nhầy', hp: 1.3, speed: 0.4, size: 0.17, points: 1, every: 9, balls: 1 },
  nhat: { name: 'Ma nhát', text: 'Nhìn nó lâu mà không hút là nó trốn sang chỗ khác', hp: 1.1, speed: 0.45, size: 0.15, points: 2, every: 0, balls: 0 },
  nhanh: { name: 'Ma gió', text: 'Bay vèo vèo. Đón đầu nó', hp: 0.9, speed: 0.95, size: 0.13, points: 3, every: 0, balls: 0 },
  giap: { name: 'Ma đội nồi', text: 'Lì đòn, và ném nhầy nhiều hơn', hp: 3, speed: 0.3, size: 0.2, points: 3, every: 6.5, balls: 1 },
  tang: { name: 'Ma tàng hình', text: 'Chỉ hiện ra khi đèn rọi gần trúng nó', hp: 1.3, speed: 0.4, size: 0.17, points: 4, every: 10, balls: 1 },
  vang: { name: 'Ma vàng', text: 'Hiếm, và bỏ đi rất nhanh', hp: 0.8, speed: 0.8, size: 0.14, points: 8, every: 0, balls: 0, stays: 9 },
  chua: { name: 'Ma chúa', text: 'To, khoẻ, ném ba cục nhầy một lúc', hp: 12, speed: 0.28, size: 0.42, points: 12, every: 4.2, balls: 3 },
}
export const GHOSTS = Object.keys(KINDS) as GhostKind[]

const deg = Math.PI / 180
/** The beam: how near the middle of the screen a ghost has to be, and how far it may stray once it is caught in it. */
export const BEAM = { cone: 9 * deg, held: 16 * deg, far: 4.5, heat: 3.6, cool: 2, again: 0.3, pull: 0.45 }
/** Within this it shows, if it is the kind that hides. */
export const TORCH = 20 * deg
const AROUND = { near: 1.3, far: 2.5, low: -0.65, high: 0.65 }
const KEEP_OFF = 0.95
/** A ghost left alone gets its strength back. */
const HEAL = { after: 0.9, rate: 0.3 }
const SHY = 1.5
const ENTER = 0.7
export const CHARGE = 1.3
const BALL = { speed: 1.15, hit: 0.23, left: 4, hp: 0.16, fan: 17 * deg }
const SAFE = 1.8
const COMBO = 5

export interface Input { p: Vec3; d: Vec3; on: boolean }
export type Doing = 'in' | 'roam' | 'charge' | 'held' | 'gone'
export interface Ghost {
  id: number; kind: GhostKind; x: number; y: number; z: number; vx: number; vy: number; vz: number
  /** 1 is unhurt. */
  hp: number
  doing: Doing; since: number
  gx: number; gy: number; gz: number; change: number
  throwIn: number; looked: number; alone: number; age: number
  /** Whose beam it is in, or -1. */
  by: number
}
export interface Slime { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; hp: number }
export interface Hunter { hearts: number; heat: number; /** Too hot: has to cool down first. */ jam: boolean; safe: number; score: number; caught: number; combo: number; comboLeft: number; /** Ghosts in the beam now. */ holding: number; on: boolean }
export type What = 'in' | 'caught' | 'throw' | 'hurt' | 'pop' | 'jam' | 'wave' | 'away' | 'hide' | 'win' | 'lose'
export interface Event { what: What; x: number; y: number; z: number; /** Hunter. */ who: number; n: number; kind?: GhostKind }

export interface Night { id: string; name: string; text: string; /** One wave after the other. */ waves: readonly (readonly GhostKind[])[]; /** How far around the hunter they come in, in degrees; 360 is everywhere. */ spread: number; /** At least so long between two throws, of all ghosts together. */ calm: number }

const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const dist = (x: number, y: number, z: number, p: Vec3) => Math.hypot(x - p[0], y - p[1], z - p[2])

/** Radians between where the phone points and that spot. */
export function off({ p, d }: Pick<Input, 'p' | 'd'>, x: number, y: number, z: number): number {
  const [a, b, c] = [x - p[0], y - p[1], z - p[2]]
  return Math.acos(Math.max(-1, Math.min(1, (a * d[0] + b * d[1] + c * d[2]) / (Math.hypot(a, b, c) || 1))))
}

export class Hunt {
  time = 0
  wave = 0
  ghosts: Ghost[] = []
  slimes: Slime[] = []
  hunters: Hunter[]
  events: Event[] = []
  /** Who has been out here at all. */
  came = new Set<number>()
  over: 'win' | 'lose' | null = null
  private rnd: () => number
  private ids = 0
  private quiet = 2.5
  private pending: { kind: GhostKind; at: number }[] = []
  private between = 0

  /** `night` null: waves without end. */
  constructor(readonly night: Night | null, people: number, seed: number) {
    this.rnd = seeded(seed)
    this.hunters = Array.from({ length: people }, () => ({ hearts: HEARTS, heat: 0, jam: false, safe: 0, score: 0, caught: 0, combo: 0, comboLeft: 0, holding: 0, on: false }))
  }

  get score() { return this.hunters.reduce((n, h) => n + h.score, 0) }
  get waves(): number | null { return this.night?.waves.length ?? null }
  /** Ghosts of this wave still to be caught, those not here yet included. */
  get left() { return this.ghosts.filter((g) => g.doing !== 'gone').length + this.pending.length }

  private tell(what: What, at: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }, who = -1, n = 0, kind?: GhostKind) {
    this.events.push({ what, x: at.x, y: at.y, z: at.z, who, n, kind })
  }
  private between2(a: number, b: number) { return a + (b - a) * this.rnd() }

  step(inputs: readonly Input[]) {
    if (this.over) return
    this.time += STEP
    inputs.forEach((o, i) => { if (o) this.came.add(i) })
    const alive = this.hunters.flatMap((h, i) => (h.hearts > 0 && inputs[i] ? [i] : []))
    this.waveStep(inputs, alive)
    this.hunters.forEach((h, i) => this.hunterStep(h, inputs[i]))
    for (const g of this.ghosts) this.ghostStep(g, inputs, alive)
    for (const s of this.slimes) this.slimeStep(s, inputs, alive)
    this.ghosts = this.ghosts.filter((g) => g.doing !== 'gone')
    this.slimes = this.slimes.filter((s) => s.left > 0)
    // Who walked out with hearts left does not keep the night going.
    if (this.hunters.every((h, i) => h.hearts <= 0 || !inputs[i]) && this.hunters.some((h) => h.hearts <= 0)) this.end('lose')
  }

  private end(how: 'win' | 'lose') {
    this.over = how
    this.slimes = []
    this.tell(how)
  }

  // ── Waves ──
  private waveStep(inputs: readonly Input[], alive: readonly number[]) {
    this.quiet -= STEP
    for (const p of this.pending) p.at -= STEP
    const now = this.pending.filter((p) => p.at <= 0)
    if (now.length && alive.length) {
      this.pending = this.pending.filter((p) => p.at > 0)
      now.forEach((p) => this.enter(p.kind, inputs[alive[Math.floor(this.rnd() * alive.length)]]))
    }
    if (this.pending.length || this.ghosts.length > (this.wave && this.more() ? 1 : 0)) return
    if (!this.more()) return this.wave ? this.end('win') : undefined
    this.between += STEP
    if (this.between < (this.wave ? 1.2 : 0.8)) return
    this.between = 0
    const kinds = this.night ? this.night.waves[this.wave] : this.endless(this.wave)
    this.wave++
    this.pending = kinds.map((kind, i) => ({ kind, at: i * 0.55 }))
    this.tell('wave', undefined, -1, this.wave)
    // Without end, every big one caught gives everybody a heart back.
    if (!this.night && this.wave > 1 && (this.wave - 1) % 6 === 0) this.hunters.forEach((h) => { if (h.hearts > 0) h.hearts = Math.min(HEARTS, h.hearts + 1) })
  }
  private more() { return !this.night || this.wave < this.night.waves.length }
  private endless(n: number): GhostKind[] {
    if (n % 6 === 5) return [...Array.from({ length: n > 20 ? 2 : 1 }, () => 'chua' as const), ...Array.from({ length: Math.min(5, Math.floor(n / 6)) }, () => (n > 12 ? 'giap' as const : 'thuong' as const))]
    const list: [GhostKind, number][] = [['thuong', 5], ['nhat', n > 0 ? 3 : 0], ['nhanh', n > 1 ? 3 : 0], ['giap', n > 2 ? 3 : 0], ['tang', n > 4 ? 3 : 0], ['vang', n > 1 ? 0.8 : 0]]
    const all = list.reduce((s, [, w]) => s + w, 0)
    return Array.from({ length: Math.min(10, 2 + Math.floor(n * 0.6)) }, () => {
      let r = this.rnd() * all
      return (list.find(([, w]) => (r -= w) < 0) ?? list[0])[0]
    })
  }

  /** A spot around somebody: near enough to see, not in their face. */
  private spot(i: Input, spread: number, wide = true): [number, number, number] {
    const ahead = Math.atan2(i.d[2], i.d[0])
    const a = ahead + this.between2(-0.5, 0.5) * spread * deg
    const r = this.between2(AROUND.near, wide ? AROUND.far : 2)
    return [i.p[0] + Math.cos(a) * r, i.p[1] + this.between2(AROUND.low, AROUND.high), i.p[2] + Math.sin(a) * r]
  }
  private enter(kind: GhostKind, i: Input) {
    const k = KINDS[kind]
    const [x, y, z] = this.spot(i, this.night?.spread ?? 360)
    this.ghosts.push({ id: ++this.ids, kind, x, y, z, vx: 0, vy: 0, vz: 0, hp: 1, doing: 'in', since: 0, gx: x, gy: y, gz: z, change: 1, throwIn: k.every * this.between2(0.4, 0.9), looked: 0, alone: 9, age: 0, by: -1 })
    this.tell('in', { x, y, z }, -1, 0, kind)
  }

  // ── Hunters ──
  private hunterStep(h: Hunter, i: Input | undefined) {
    h.safe = Math.max(0, h.safe - STEP)
    h.comboLeft = Math.max(0, h.comboLeft - STEP)
    if (!h.comboLeft) h.combo = 0
    h.on = !!i?.on && !h.jam && h.hearts > 0
    h.holding = 0
    h.heat = Math.max(0, Math.min(1, h.heat + (h.on ? STEP / BEAM.heat : -STEP / BEAM.cool)))
    if (h.heat >= 1 && !h.jam) {
      h.jam = true
      h.on = false
      this.tell('jam', undefined, this.hunters.indexOf(h))
    }
    if (h.jam && h.heat <= BEAM.again) h.jam = false
  }

  // ── Ghosts ──
  private ghostStep(g: Ghost, inputs: readonly Input[], alive: readonly number[]) {
    const k = KINDS[g.kind]
    g.since += STEP
    g.age += STEP
    if (g.doing === 'in') {
      if (g.since > ENTER) this.turn(g, 'roam')
      return
    }
    if (!alive.length) return
    const near = alive.reduce((a, b) => (dist(g.x, g.y, g.z, inputs[a].p) <= dist(g.x, g.y, g.z, inputs[b].p) ? a : b))
    const sucking = alive.filter((i) => this.hunters[i].on && dist(g.x, g.y, g.z, inputs[i].p) < BEAM.far && off(inputs[i], g.x, g.y, g.z) < (g.by === i ? BEAM.held : BEAM.cone) + k.size / 4)
    g.by = sucking.includes(g.by) ? g.by : sucking[0] ?? -1
    if (sucking.length) {
      sucking.forEach((i) => this.hunters[i].holding++)
      if (g.doing !== 'held') this.turn(g, 'held')
      g.alone = 0
      // Two phones suck faster; with more hunters about, ghosts are tougher.
      g.hp -= (STEP * sucking.length) / (k.hp * (1 + 0.5 * (this.hunters.length - 1)))
      if (g.hp <= 0) return this.catch(g, g.by)
    } else {
      if (g.doing === 'held') this.turn(g, 'roam')
      g.alone += STEP
      if (g.alone > HEAL.after) g.hp = Math.min(1, g.hp + (STEP * HEAL.rate) / Math.max(1, k.hp))
    }
    this.fly(g, k, inputs, near)
    if (g.doing !== 'held') this.mood(g, k, inputs, alive, near)
  }
  private turn(g: Ghost, doing: Doing) {
    g.doing = doing
    g.since = 0
    g.change = 0
  }

  private fly(g: Ghost, k: Kind, inputs: readonly Input[], near: number) {
    g.change -= STEP
    const i = inputs[near]
    const held = g.doing === 'held'
    if (g.change <= 0) {
      if (held) {
        // Tugs to one side, then to another.
        const a = this.rnd() * Math.PI * 2
        const out = Math.atan2(g.z - i.p[2], g.x - i.p[0])
        ;[g.gx, g.gy, g.gz] = [g.x - Math.sin(out) * Math.cos(a), g.y + Math.sin(a) * 0.6, g.z + Math.cos(out) * Math.cos(a)]
        g.change = this.between2(0.45, 0.9)
      } else {
        ;[g.gx, g.gy, g.gz] = this.spot(i, this.night && this.night.spread < 360 ? this.night.spread : 150)
        g.change = this.between2(1.6, 3.4)
      }
    }
    const [dx, dy, dz] = [g.gx - g.x, g.gy - g.y, g.gz - g.z]
    const far = Math.hypot(dx, dy, dz) || 1
    const pace = g.doing === 'charge' ? 0 : k.speed * (held ? 0.85 : Math.min(1, far * 1.5))
    let [wx, wy, wz] = [(dx / far) * pace, (dy / far) * pace, (dz / far) * pace]
    const [ox, oy, oz] = [g.x - i.p[0], g.y - i.p[1], g.z - i.p[2]]
    const d = Math.hypot(ox, oy, oz) || 1
    // The beam draws it in; nothing ever gets so near that one only sees white.
    const inward = held && d > KEEP_OFF ? -BEAM.pull * (1 - g.hp * 0.6) : d < KEEP_OFF ? 0.8 : 0
    wx += (ox / d) * inward
    wy += (oy / d) * inward
    wz += (oz / d) * inward
    const s = Math.min(1, STEP * (held ? 5 : 2.6))
    g.vx += (wx - g.vx) * s
    g.vy += (wy - g.vy) * s
    g.vz += (wz - g.vz) * s
    g.x += g.vx * STEP
    g.y += g.vy * STEP
    g.z += g.vz * STEP
  }

  private mood(g: Ghost, k: Kind, inputs: readonly Input[], alive: readonly number[], near: number) {
    if (k.stays && g.age > k.stays) {
      g.doing = 'gone'
      return this.tell('away', g, -1, 0, g.kind)
    }
    if (g.kind === 'nhat') {
      const seen = alive.some((i) => off(inputs[i], g.x, g.y, g.z) < BEAM.cone)
      g.looked = seen ? g.looked + STEP : Math.max(0, g.looked - STEP / 2)
      if (g.looked > SHY) {
        this.tell('hide', g, -1, 0, g.kind)
        ;[g.x, g.y, g.z] = this.spot(inputs[near], Math.max(180, this.night?.spread ?? 360))
        g.looked = g.vx = g.vy = g.vz = 0
        this.turn(g, 'in')
      }
    }
    if (!k.every) return
    if (g.doing === 'charge') {
      if (g.since < CHARGE) return
      this.throwAt(g, k, inputs[alive[Math.floor(this.rnd() * alive.length)]])
      return this.turn(g, 'roam')
    }
    g.throwIn -= STEP
    if (g.throwIn > 0 || this.quiet > 0) return
    g.throwIn = k.every * this.between2(0.8, 1.25)
    this.quiet = this.night?.calm ?? Math.max(0.6, 3.2 - this.wave * 0.12)
    this.turn(g, 'charge')
  }

  private throwAt(g: Ghost, k: Kind, { p }: Input) {
    const [dx, dy, dz] = [p[0] - g.x, p[1] - 0.05 - g.y, p[2] - g.z]
    const far = Math.hypot(dx, dy, dz) || 1
    for (let n = 0; n < k.balls; n++) {
      const a = (n - (k.balls - 1) / 2) * BALL.fan
      const [vx, vz] = [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)]
      this.slimes.push({ id: ++this.ids, x: g.x, y: g.y, z: g.z, vx: (vx / far) * BALL.speed, vy: (dy / far) * BALL.speed, vz: (vz / far) * BALL.speed, left: BALL.left, hp: BALL.hp })
    }
    this.tell('throw', g, -1, k.balls, g.kind)
  }

  private slimeStep(s: Slime, inputs: readonly Input[], alive: readonly number[]) {
    s.left -= STEP
    s.x += s.vx * STEP
    s.y += s.vy * STEP
    s.z += s.vz * STEP
    for (const i of alive) {
      const h = this.hunters[i]
      if (h.on && dist(s.x, s.y, s.z, inputs[i].p) < BEAM.far && off(inputs[i], s.x, s.y, s.z) < BEAM.cone * 1.2) {
        s.hp -= STEP
        if (s.hp <= 0) {
          s.left = 0
          return this.tell('pop', s, i)
        }
      }
      if (dist(s.x, s.y, s.z, inputs[i].p) < BALL.hit) {
        s.left = 0
        if (h.safe) return
        h.hearts--
        h.safe = SAFE
        h.combo = 0
        return this.tell('hurt', s, i, h.hearts)
      }
    }
  }

  private catch(g: Ghost, by: number) {
    const h = this.hunters[by]
    g.doing = 'gone'
    h.combo++
    h.comboLeft = COMBO
    h.caught++
    const points = KINDS[g.kind].points * Math.min(5, h.combo)
    h.score += points
    // Two in one breath leave the beam cooler.
    h.heat = Math.max(0, h.heat - 0.25)
    this.tell('caught', g, by, points, g.kind)
  }
}

/** One star for getting through, one more for every heart lost less than two. */
export const starsOf = (h: Hunt) => (h.over === 'win' ? Math.max(1, Math.min(3, Math.max(...h.hunters.map((o, i) => (h.came.has(i) ? o.hearts : 0))))) : 0)
