// Săn Ma Quanh Phòng — the rules. Ghosts float around the hunters, who point their phone at one and hold to suck it in.
// Metres in the room, seconds; no pictures. Everything that moves is relative to where the hunters stand, so a sheet on
// the table works as well as one on the floor.
import type { Vec3 } from './anchor'
import { DEAL, deal, GEARS, GIFT, SPARK, type Bag, type Gear } from './ghost-gear'

export const STEP = 1 / 60
export const HEARTS = 3
export const MOST_HUNTERS = 4

export type GhostKind = 'thuong' | 'nhat' | 'nhanh' | 'giap' | 'tang' | 'vang' | 'chua' | 'deo' | 'con' | 'ninja'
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
  // New ones at the end: their number travels between phones.
  deo: { name: 'Ma kẹo dẻo', text: 'Hút được thì nó tách làm hai con nhỏ', hp: 1.5, speed: 0.35, size: 0.2, points: 3, every: 9, balls: 1 },
  con: { name: 'Ma con', text: 'Một nửa con kẹo dẻo, nhỏ mà lanh', hp: 0.7, speed: 0.7, size: 0.11, points: 1, every: 0, balls: 0 },
  ninja: { name: 'Ma ninja', text: 'Bạn nhìn là nó lẻn ra sau lưng. Quay nhanh hơn nó', hp: 1.1, speed: 0.85, size: 0.16, points: 5, every: 8, balls: 1 },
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
/** Looked at from within so many degrees, a ninja goes round to one's back. */
const SNEAK = { seen: 50 * deg, far: 1.5 }
const ENTER = 0.7
export const CHARGE = 1.3
const BALL = { speed: 1.15, hit: 0.23, left: 4, hp: 0.16, fan: 17 * deg }
const SAFE = 1.8
const COMBO = 5
/** Without end: from this wave on ghosts get tougher, by so much every wave. */
export const TOUGHER = { from: 6, by: 0.14 }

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
/** Something to keep, floating until it is sucked in. */
export interface Present { id: number; gear: Gear; x: number; y: number; z: number; /** 1 is untouched. */ hp: number }
const COAT_EVERY = 2
export interface Hunter { hearts: number; heat: number; /** Too hot: has to cool down first. */ jam: boolean; safe: number; score: number; caught: number; combo: number; comboLeft: number; /** Ghosts in the beam now. */ holding: number; on: boolean; /** Slime balls that will not hurt. */ coat: number }
export type What = 'in' | 'caught' | 'throw' | 'hurt' | 'pop' | 'jam' | 'wave' | 'away' | 'hide' | 'win' | 'lose' | 'gifts' | 'got' | 'coat'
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
  presents: Present[] = []
  /** What has been kept: it works for everybody. */
  bag: Bag = {}
  hunters: Hunter[]
  events: Event[] = []
  /** Who has been out here at all. */
  came = new Set<number>()
  private gone = new Set<number>()
  over: 'win' | 'lose' | null = null
  private rnd: () => number
  private ids = 0
  private quiet = 2.5
  private pending: { kind: GhostKind; at: number }[] = []
  private between = 0
  /** After which wave things came last, and how long they have been there. */
  private dealt = 0
  private offered = 0

  /** `night` null: waves without end. */
  constructor(readonly night: Night | null, people: number, seed: number) {
    this.rnd = seeded(seed)
    this.hunters = Array.from({ length: people }, () => ({ hearts: HEARTS, heat: 0, jam: false, safe: 0, score: 0, caught: 0, combo: 0, comboLeft: 0, holding: 0, on: false, coat: 0 }))
  }

  get score() { return this.hunters.reduce((n, h) => n + h.score, 0) }
  get waves(): number | null { return this.night?.waves.length ?? null }
  has(gear: keyof typeof GIFT) { return (this.bag[gear] ?? 0) * GIFT[gear] }
  /** How near the middle of the screen counts. */
  get cone() { return BEAM.cone * (1 + this.has('loa')) }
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
    if (this.presents.length) this.presentStep(inputs, alive)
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
    const due = !this.night && this.wave > this.dealt && this.wave % DEAL.every === 0
    if (this.presents.length || this.pending.length || this.ghosts.length > (this.wave && this.more() && !due ? 1 : 0)) return
    if (!this.more()) return this.wave ? this.end('win') : undefined
    this.between += STEP
    if (this.between < (this.wave ? 1.2 : 0.8)) return
    this.between = 0
    if (due) return this.lay(inputs, alive)
    const kinds = this.night ? this.night.waves[this.wave] : this.endless(this.wave)
    this.wave++
    this.pending = kinds.map((kind, i) => ({ kind, at: i * 0.55 }))
    this.tell('wave', undefined, -1, this.wave)
    // Dry again only every other wave: every wave made it worth three of anything else.
    if (this.wave % COAT_EVERY === 0) for (const h of this.hunters) h.coat = this.bag.ao ?? 0
    // Without end, every big one caught gives everybody a heart back.
    if (!this.night && this.wave > 1 && (this.wave - 1) % 6 === 0) this.hunters.forEach((h) => { if (h.hearts > 0) h.hearts = Math.min(HEARTS, h.hearts + 1) })
  }
  // ── Things to keep ──
  /** Side by side before somebody who is still up. */
  private lay(inputs: readonly Input[], alive: readonly number[]) {
    if (!alive.length) return
    const { p, d } = inputs[alive[0]]
    const ahead = Math.atan2(d[2], d[0])
    const list = deal(this.bag, this.hunters.some((h, i) => this.came.has(i) && h.hearts < HEARTS), this.rnd)
    this.dealt = this.wave
    this.offered = 0
    this.presents = list.map((gear, i) => {
      const a = ahead + (i - (list.length - 1) / 2) * DEAL.apart
      return { id: ++this.ids, gear, x: p[0] + Math.cos(a) * DEAL.far, y: p[1] - 0.05, z: p[2] + Math.sin(a) * DEAL.far, hp: 1 }
    })
    this.tell('gifts', this.presents[0])
  }
  private presentStep(inputs: readonly Input[], alive: readonly number[]) {
    this.offered += STEP
    // They are close together: only the one nearest to the middle.
    const aims = alive.filter((i) => this.hunters[i].on).map((i) => {
      const far = this.presents.map((o) => off(inputs[i], o.x, o.y, o.z))
      const best = Math.min(...far)
      return { i, o: best < BEAM.cone ? this.presents[far.indexOf(best)] : null }
    })
    for (const o of this.presents) {
      const by = aims.find((a) => a.o === o)?.i
      o.hp = by === undefined ? Math.min(1, o.hp + STEP) : o.hp - STEP / DEAL.hold
      if (by === undefined) continue
      this.hunters[by].holding++
      if (o.hp <= 0) return this.keep(o, by)
    }
    if (this.offered > DEAL.stays) this.presents = []
  }
  private keep(o: Present, by: number) {
    this.presents = []
    this.bag = { ...this.bag, [o.gear]: (this.bag[o.gear] ?? 0) + 1 }
    if (o.gear === 'ao') for (const h of this.hunters) h.coat = this.bag.ao ?? 0
    for (const h of this.hunters) h.heat = 0
    // Who walked out stays out.
    if (o.gear === 'tim') this.hunters.forEach((h, i) => { if (this.came.has(i) && !this.gone.has(i)) h.hearts = Math.min(HEARTS, h.hearts + 1) })
    this.tell('got', o, by, GEARS.indexOf(o.gear))
  }
  /** Left the room for good. */
  leave(i: number) {
    this.gone.add(i)
    if (this.hunters[i]) this.hunters[i].hearts = 0
  }

  private more() { return !this.night || this.wave < this.night.waves.length }
  private endless(n: number): GhostKind[] {
    if (n % 6 === 5) return [...Array.from({ length: n > 20 ? 2 : 1 }, () => 'chua' as const), ...Array.from({ length: Math.min(5, Math.floor(n / 6)) }, () => (n > 12 ? 'giap' as const : 'thuong' as const))]
    const list: [GhostKind, number][] = [['thuong', 5], ['nhat', n > 0 ? 3 : 0], ['nhanh', n > 1 ? 3 : 0], ['giap', n > 2 ? 3 : 0], ['tang', n > 4 ? 3 : 0], ['deo', n > 3 ? 2 : 0], ['ninja', n > 6 ? 2 : 0], ['vang', n > 1 ? 0.8 : 0]]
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
  /** A step further round, on the side where it is; where it is as long as nobody looks. */
  private behind(g: Ghost, i: Input): [number, number, number] {
    const at = Math.atan2(g.z - i.p[2], g.x - i.p[0])
    if (off(i, g.x, g.y, g.z) > SNEAK.seen) return [i.p[0] + Math.cos(at) * SNEAK.far, i.p[1] + Math.sin(this.time * 1.3 + g.id) * 0.3, i.p[2] + Math.sin(at) * SNEAK.far]
    const turn = Math.atan2(Math.sin(at - Math.atan2(i.d[2], i.d[0])), Math.cos(at - Math.atan2(i.d[2], i.d[0])))
    const to = at + (turn < 0 ? -1 : 1) * 0.9
    return [i.p[0] + Math.cos(to) * SNEAK.far, g.y, i.p[2] + Math.sin(to) * SNEAK.far]
  }
  private enter(kind: GhostKind, i: Input) {
    const [x, y, z] = this.spot(i, this.night?.spread ?? 360)
    this.appear(kind, x, y, z)
  }
  private appear(kind: GhostKind, x: number, y: number, z: number) {
    const k = KINDS[kind]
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
    h.heat = Math.max(0, Math.min(1, h.heat + (h.on ? STEP / (BEAM.heat * (1 + this.has('quat'))) : -STEP / BEAM.cool)))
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
    const sucking = alive.filter((i) => this.hunters[i].on && dist(g.x, g.y, g.z, inputs[i].p) < BEAM.far && off(inputs[i], g.x, g.y, g.z) < (g.by === i ? Math.max(BEAM.held, this.cone) : this.cone) + k.size / 4)
    g.by = sucking.includes(g.by) ? g.by : sucking[0] ?? -1
    if (sucking.length) {
      sucking.forEach((i) => this.hunters[i].holding++)
      if (g.doing !== 'held') this.turn(g, 'held')
      g.alone = 0
      // Two phones suck faster; with more hunters about, ghosts are tougher.
      g.hp -= (STEP * sucking.length * (1 + this.has('manh'))) / (k.hp * this.tough)
      if (g.hp <= 0) return this.catch(g, g.by)
    } else {
      if (g.doing === 'held') this.turn(g, 'roam')
      g.alone += STEP
      if (g.alone > HEAL.after) g.hp = Math.min(1, g.hp + (STEP * HEAL.rate) / Math.max(1, k.hp))
    }
    this.fly(g, k, inputs, near)
    if (g.doing !== 'held') this.mood(g, k, inputs, alive, near)
  }
  /** With more about, and late in a night without end. */
  private get tough() { return (1 + 0.5 * (this.hunters.length - 1)) * (this.night ? 1 : 1 + Math.max(0, this.wave - TOUGHER.from) * TOUGHER.by) }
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
        ;[g.gx, g.gy, g.gz] = g.kind === 'ninja' ? this.behind(g, i) : this.spot(i, this.night && this.night.spread < 360 ? this.night.spread : 150)
        g.change = g.kind === 'ninja' ? 0.25 : this.between2(1.6, 3.4)
      }
    }
    const [dx, dy, dz] = [g.gx - g.x, g.gy - g.y, g.gz - g.z]
    const far = Math.hypot(dx, dy, dz) || 1
    const pace = g.doing === 'charge' ? 0 : k.speed * (1 - this.has('keo')) * (held ? 0.85 : Math.min(1, far * 1.5))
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
    const fast = BALL.speed * (1 - this.has('nhay'))
    for (let n = 0; n < k.balls; n++) {
      const a = (n - (k.balls - 1) / 2) * BALL.fan
      const [vx, vz] = [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)]
      this.slimes.push({ id: ++this.ids, x: g.x, y: g.y, z: g.z, vx: (vx / far) * fast, vy: (dy / far) * fast, vz: (vz / far) * fast, left: (BALL.left * BALL.speed) / fast, hp: BALL.hp })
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
      if (h.on && dist(s.x, s.y, s.z, inputs[i].p) < BEAM.far && off(inputs[i], s.x, s.y, s.z) < this.cone * 1.2) {
        s.hp -= STEP
        if (s.hp <= 0) {
          s.left = 0
          return this.tell('pop', s, i)
        }
      }
      if (dist(s.x, s.y, s.z, inputs[i].p) < BALL.hit) {
        s.left = 0
        if (h.safe) return
        if (h.coat > 0) {
          h.coat--
          h.safe = SAFE / 2
          return this.tell('coat', s, i, h.coat)
        }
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
    const points = Math.round(KINDS[g.kind].points * Math.min(5, h.combo) * (1 + this.has('vang')))
    h.score += points
    // Two in one breath leave the beam cooler.
    h.heat = Math.max(0, h.heat - 0.25)
    this.tell('caught', g, by, points, g.kind)
    if (g.kind === 'deo') for (const side of [-1, 1]) this.appear('con', g.x + side * 0.22 * (this.rnd() + 0.5), g.y + side * 0.1, g.z + side * 0.22 * (this.rnd() - 0.5))
    const spark = this.has('set')
    // It weakens the others, and never catches one by itself.
    if (spark) for (const o of this.ghosts) if (o !== g && o.doing !== 'gone' && o.doing !== 'in' && Math.hypot(o.x - g.x, o.y - g.y, o.z - g.z) < SPARK) { o.hp = Math.max(Math.min(o.hp, 0.15), o.hp - spark / KINDS[o.kind].hp / this.tough); o.alone = 0 }
  }
}

/** One star for getting through, one more for every heart lost less than two. */
export const starsOf = (h: Hunt) => (h.over === 'win' ? Math.max(1, Math.min(3, Math.max(...h.hunters.map((o, i) => (h.came.has(i) ? o.hearts : 0))))) : 0)
