// Đấu Trên Giấy — the rules. Paper animals on a sheet of paper push each other over the edge. The more blows somebody
// has taken, the further the next one sends them. Lengths in centimetres on A4, x to the right, z down the page, time in
// seconds. No pictures, no network: the room steps it, people and machine players steer through the same `Input`.

export const STEP = 1 / 60
/** Half the sheet. */
export const SHEET = { x: 10.5, z: 14.85 }
export const MAX_FIGHTERS = 4

export const ANIMALS = ['tho', 'gau', 'ech', 'rong', 'meo', 'voi'] as const
export type Animal = (typeof ANIMALS)[number]
export interface Kind { name: string; icon: string; text: string; /** 1 is usual, for all of these. */ speed: number; power: number; weight: number; reach: number; dash: number; /** With a ball only. */ kick: number; /** How quickly it gathers strength. */ gather?: number }
export const KINDS: Record<Animal, Kind> = {
  tho: { name: 'Thỏ', icon: '🐰', text: 'Chạy nhanh nhất, đòn nhẹ', speed: 1.17, power: 0.98, weight: 1, reach: 1, dash: 1.05, kick: 0.93 },
  gau: { name: 'Gấu', icon: '🐻', text: 'Chậm nhưng khó đẩy, đòn nặng', speed: 0.86, power: 1.06, weight: 1.08, reach: 1, dash: 0.9, kick: 1.22 },
  ech: { name: 'Ếch', icon: '🐸', text: 'Lướt xa, né giỏi', speed: 1.05, power: 1.05, weight: 1.02, reach: 1, dash: 1.35, kick: 0.92 },
  rong: { name: 'Rồng', icon: '🐲', text: 'Tay dài, đánh trước', speed: 0.96, power: 0.97, weight: 0.98, reach: 1.13, dash: 1, kick: 1.08 },
  meo: { name: 'Mèo', icon: '🐱', text: 'Tụ lực nhanh gần gấp đôi, mình nhẹ', speed: 1.1, power: 1.02, weight: 0.97, reach: 1, dash: 1.1, kick: 0.96, gather: 1.85 },
  voi: { name: 'Voi', icon: '🐘', text: 'Nặng nhất, vòi dài, đi chậm', speed: 0.77, power: 0.95, weight: 1.11, reach: 1.08, dash: 0.8, kick: 1.15 },
}

export const ITEMS = ['tay', 'keo', 'but', 'bang', 'quat'] as const
export type Item = (typeof ITEMS)[number]
/** `lasts`: seconds; 0 for what works at once; `tay` waits for the next blow. */
export const GOODS: Record<Item, { name: string; icon: string; text: string; lasts: number }> = {
  tay: { name: 'Cục tẩy', icon: '🧽', text: 'Cú đấm tới mạnh gấp rưỡi', lasts: 15 },
  keo: { name: 'Keo dán', icon: '🧴', text: 'Khó bị đẩy', lasts: 6 },
  but: { name: 'Bút chì', icon: '✏️', text: 'Đánh xa hơn', lasts: 8 },
  bang: { name: 'Băng keo', icon: '🩹', text: 'Dán lành vết rách', lasts: 0 },
  quat: { name: 'Quạt', icon: '🌀', text: 'Thổi bay mọi người quanh bạn', lasts: 0 },
}

/** What the sheet is like. A fight only: football is played on the plain one. */
export const GROUNDS = ['thuong', 'dau', 'gio', 'mua'] as const
export type Ground = (typeof GROUNDS)[number]
export const GROUND: Record<Ground, { name: string; icon: string; text: string }> = {
  thuong: { name: 'Giấy trắng', icon: '📄', text: 'Giấy thường, không có gì lạ' },
  dau: { name: 'Giấy dầu', icon: '🫗', text: 'Trơn tuột: chạy khó dừng, bị đánh thì trượt xa hơn' },
  gio: { name: 'Quạt thổi', icon: '💨', text: 'Gió thổi rồi đổi chiều. Đánh xuôi gió thì bay xa' },
  mua: { name: 'Mưa đồ', icon: '🎁', text: 'Đồ rơi xuống liên tục, ai nhanh thì được' },
}
const OIL = { grip: 0.28, slide: 0.72 }
/** Every so often from another side, after a little while of nothing. `drift`: how fast it carries somebody who stands; `push`: what it adds to who is sent flying. */
export const WIND = { every: 9, calm: 2, drift: 2.6, push: 13 }
const RAIN = { first: 3, every: 2.6, most: 5 }
/** Which way it blows now, 0..1 strong. */
export function windAt(ground: Ground, time: number): { x: number; z: number } {
  const t = (time % WIND.every) - WIND.calm
  if (ground !== 'gio' || t <= 0) return { x: 0, z: 0 }
  const k = Math.min(1, t * 2, (WIND.every - WIND.calm - t) * 2)
  const [x, z] = [[1, 0], [0, -1], [-1, 0], [0, 1]][Math.floor(time / WIND.every) % 4]
  return { x: x * k, z: z * k }
}

export const BODY = 1.1
const WALK = 9.5
/** How quickly the paper feet grip: cm/s². */
const GRIP = 60
const SLIDE = 34
const DASH = { speed: 27, lasts: 0.2, every: 1.1, safe: 0.2 }
const BLOW = { wait: 0.09, every: 0.42, reach: 2.9, arc: 1.05, push: 13.5, more: 0.19, hurt: 8, stun: 0.2 }
/** Holding the button: after `from` it counts as gathering strength, full after `full`. */
const CHARGE = { from: 0.22, full: 0.95, push: 1.5, hurt: 2.2, slow: 0.42 }
const GUST = { near: 7.5, push: 24, hurt: 3 }
export const LIVES = 3
const FALL = 0.9
/** More than a step, in cm. */
const FOOT = 0.5
const BACK = { safe: 1.6 }
export const TEAR = { first: 35, every: 11, warn: 3, x: 1.45, z: 2.05, leastX: 3.4, leastZ: 4.8 }
const DROP = { first: 6, every: 7, most: 2, stays: 14, near: 1.7 }

/** Paper football: no edge to fall over, a ball, and a goal at either end of the sheet. */
export const SPORTS = ['danh', 'bong'] as const
export type Sport = (typeof SPORTS)[number]
export const BALL = { size: 1.25, /** Half a goal, along x. */ goal: 3.9, kick: 21, charge: 0.95, slow: 11, bounce: 0.7, /** A ball by the fence rolls back in. */ fence: 2.2, back: 17 }
export const GAME = { goals: 5, lasts: 120, /** A draw goes on until somebody scores, but not for ever. */ most: 180, pause: 1.8 }
export interface Ball { x: number; z: number; vx: number; vz: number }
/** Those with an even number play from the near end, the others from the far one. */
export const teamOf = (id: number): 0 | 1 => (id % 2 ? 1 : 0)
/** Which way a team scores: -1 is up the page. */
export const aimOf = (id: number) => (teamOf(id) ? 1 : -1)

export interface Input { x: number; z: number; hit: boolean; dash: boolean }
export const IDLE: Input = { x: 0, z: 0, hit: false, dash: false }

export type Doing = 'free' | 'blow' | 'dash' | 'stun' | 'fall' | 'gone'
export interface Fighter {
  id: number
  animal: Animal
  x: number; z: number; vx: number; vz: number
  /** Which way it looks; radians, 0 to the right, a quarter turn is down the page. */
  face: number
  hurt: number
  lives: number
  doing: Doing
  /** Seconds since it began doing that. */
  since: number
  /** 0..1, how much strength has been gathered. */
  charge: number
  held: number
  rest: number
  dashRest: number
  safe: number
  has: Item | null
  left: number
  /** Who touched it last, for who gets the credit. */
  by: number | null
  byAt: number
  out: number
  place: number
}
export interface Thing { id: number; what: Item; x: number; z: number; at: number }
export type Happening = 'blow' | 'strong' | 'swing' | 'out' | 'pick' | 'tear' | 'gust' | 'dash' | 'back' | 'kick' | 'goal'
export interface Event { id: number; what: Happening; at: number; x: number; z: number; who: number }

export interface Saved { time: number; tears: number; winner: number | 'draw' | null; fighters: Fighter[]; things: Thing[]; events: Event[]; before: Input[]; ball: Ball | null; score: [number, number]; /** Seconds until the next kick-off. */ pause: number }

export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const around = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** How far one blow sends somebody, in cm: what the whole game is about. */
export const pushOf = (by: Animal, on: Animal, hurt: number, charge = 0) => (BLOW.push + BLOW.more * hurt) * (1 + (CHARGE.push - 1) * charge) * KINDS[by].power / KINDS[on].weight
export const farOf = (speed: number) => (speed * speed) / (2 * SLIDE)

export class Duel {
  time = 0
  fighters: Fighter[]
  things: Thing[] = []
  events: Event[] = []
  /** How often the sheet has been torn. */
  tears = 0
  winner: number | 'draw' | null = null
  ball: Ball | null
  score: [number, number] = [0, 0]
  pause = 0
  private nr = 0
  private before: Input[] = []
  private nextThing: number

  /** `rnd` null: a copy of a fight that runs elsewhere. Nothing new falls from the sky here. */
  constructor(animals: readonly Animal[], private rnd: (() => number) | null = Math.random, readonly sport: Sport = 'danh', readonly ground: Ground = 'thuong') {
    this.nextThing = (ground === 'mua' ? RAIN : DROP).first
    this.ball = sport === 'bong' ? { x: 0, z: 0, vx: 0, vz: 0 } : null
    this.fighters = animals.map((animal, id) => {
      const at = this.corner(id, animals.length)
      return { id, animal, ...at, vx: 0, vz: 0, face: Math.atan2(-at.z, -at.x), hurt: 0, lives: LIVES, doing: 'free', since: 0, charge: 0, held: 0, rest: 0, dashRest: 0, safe: 0, has: null, left: 0, by: null, byAt: 0, out: 0, place: 0 }
    })
  }

  /** Two face each other down the page, more stand in the corners. */
  private corner(id: number, n: number) {
    if (this.sport === 'bong') return { x: id < 2 ? 0 : aimOf(id) * 4, z: -aimOf(id) * (id < 2 ? 6 : 11) }
    if (n <= 2) return { x: 0, z: id ? -7 : 7 }
    return { x: id === 0 || id === 2 ? -5.5 : 5.5, z: id === 0 || id === 3 ? 7 : -7 }
  }

  half(tears = this.tears) { return { x: Math.max(TEAR.leastX, SHEET.x - TEAR.x * tears), z: Math.max(TEAR.leastZ, SHEET.z - TEAR.z * tears) } }
  /** Seconds until the next strip is torn off. */
  get nextTear() { return this.ball ? Infinity : TEAR.first + TEAR.every * this.tears - this.time }

  /** Whether this one has won, alone or with the team. */
  wins(id: number) { return typeof this.winner === 'number' && (this.ball ? teamOf(this.winner) === teamOf(id) : this.winner === id) }

  /** Everything that matters for going on from here. */
  save(): Saved { return { time: this.time, tears: this.tears, winner: this.winner, fighters: this.fighters, things: this.things, events: this.events, before: this.before, ball: this.ball, score: this.score, pause: this.pause } }
  load(s: Saved) {
    Object.assign(this, { ...s, fighters: s.fighters.map((f) => ({ ...f })), before: s.before.map((i) => ({ ...i })), ball: s.ball && { ...s.ball }, score: [...s.score] })
  }
  get wind() { return windAt(this.ground, this.time) }
  /** What everybody did in the last step. */
  get inputs(): readonly Input[] { return this.before }

  private tell(what: Happening, x: number, z: number, who: number) { this.events.push({ id: ++this.nr, what, at: this.time, x, z, who }) }

  step(inputs: readonly (Input | undefined)[]) {
    if (this.winner !== null) return
    this.time += STEP
    this.events = this.events.filter((e) => this.time - e.at < 1)
    if (this.pause > 0 && (this.pause -= STEP) <= 0) this.kickOff()
    if (this.nextTear <= 0) {
      const { x, z } = this.half()
      this.tears++
      const now = this.half()
      if (now.x < x || now.z < z) this.tell('tear', 0, 0, -1)
    }
    this.drop()
    for (const f of this.fighters) this.act(f, inputs[f.id] ?? IDLE)
    this.before = this.fighters.map((f) => inputs[f.id] ?? IDLE)
    this.bump()
    if (this.ball) return this.play(this.ball)
    const { x, z } = this.half()
    for (const f of this.fighters) {
      if (f.doing === 'fall' || f.doing === 'gone') continue
      if (Math.abs(f.x) > x || Math.abs(f.z) > z) {
        // Nobody walks over the edge: one is pushed, dashes too far, or stands on a strip when it is torn off.
        const walked = (f.doing === 'free' || f.doing === 'blow') && Math.abs(f.x) < x + FOOT && Math.abs(f.z) < z + FOOT
        if (walked) {
          f.x = Math.max(-x, Math.min(x, f.x))
          f.z = Math.max(-z, Math.min(z, f.z))
          continue
        }
        f.doing = 'fall'
        f.since = 0
        f.charge = f.held = 0
        f.has = null
        this.tell('out', f.x, f.z, f.id)
      } else this.pick(f)
    }
    this.judge()
  }

  // ── Football ──

  private play(ball: Ball) {
    const { x, z } = SHEET
    for (const f of this.fighters) {
      // A fence all around: whoever is knocked against it bounces off.
      if (Math.abs(f.x) > x) { f.x = Math.sign(f.x) * x; f.vx *= -0.35 }
      if (Math.abs(f.z) > z) { f.z = Math.sign(f.z) * z; f.vz *= -0.35 }
      this.pick(f)
      const [dx, dz] = [ball.x - f.x, ball.z - f.z]
      const d = Math.hypot(dx, dz)
      const over = BODY + BALL.size - d
      if (over <= 0) continue
      const [nx, nz] = d > 0.001 ? [dx / d, dz / d] : [0, aimOf(f.id)]
      ball.x += nx * over
      ball.z += nz * over
      const into = (f.vx - ball.vx) * nx + (f.vz - ball.vz) * nz
      if (into <= 0) continue
      ball.vx += nx * into * 1.25
      ball.vz += nz * into * 1.25
    }
    const v = Math.hypot(ball.vx, ball.vz)
    const k = v ? Math.max(0, v - BALL.slow * STEP) / v : 0
    ball.vx *= k
    ball.vz *= k
    ball.x += ball.vx * STEP
    ball.z += ball.vz * STEP
    const mouth = Math.abs(ball.x) < BALL.goal - BALL.size * 0.4
    const [fx, fz] = [x - BALL.size, z - BALL.size]
    if (Math.abs(ball.x) > fx) { ball.x = Math.sign(ball.x) * fx; ball.vx *= -BALL.bounce }
    if (Math.abs(ball.z) > fz && !mouth && Math.abs(ball.z) < z) { ball.z = Math.sign(ball.z) * fz; ball.vz *= -BALL.bounce }
    if (Math.abs(ball.x) > fx - BALL.fence) ball.vx -= Math.sign(ball.x) * BALL.back * STEP
    if (Math.abs(ball.z) > fz - BALL.fence && !mouth) ball.vz -= Math.sign(ball.z) * BALL.back * STEP
    if (Math.abs(ball.z) > z) {
      // In the net, and it stays there until the next kick-off.
      ball.x = Math.max(-BALL.goal + BALL.size, Math.min(BALL.goal - BALL.size, ball.x))
      ball.z = Math.sign(ball.z) * Math.min(z + 1.6, Math.abs(ball.z))
      if (this.pause <= 0) {
        const team = ball.z < 0 ? 0 : 1
        this.score[team]++
        this.pause = GAME.pause
        this.tell('goal', ball.x, ball.z, team)
      }
    }
    const [a, b] = this.score
    if (Math.max(a, b) >= GAME.goals || (a !== b && this.time >= GAME.lasts)) this.winner = a > b ? 0 : 1
    else if (this.time >= GAME.most) this.winner = 'draw'
  }

  private kickOff() {
    this.pause = 0
    if (this.ball) this.ball = { x: 0, z: 0, vx: 0, vz: 0 }
    for (const f of this.fighters) {
      const at = this.corner(f.id, this.fighters.length)
      Object.assign(f, { ...at, vx: 0, vz: 0, hurt: 0, charge: 0, held: 0, rest: 0, dashRest: 0, safe: 0, face: Math.atan2(-at.z, -at.x) })
      this.turn(f, 'free')
    }
  }

  private act(f: Fighter, input: Input) {
    f.since += STEP
    f.rest = Math.max(0, f.rest - STEP)
    f.dashRest = Math.max(0, f.dashRest - STEP)
    f.safe = Math.max(0, f.safe - STEP)
    if (f.has && (f.left -= STEP) <= 0) f.has = null
    if (f.doing === 'gone') return
    if (f.doing === 'fall') {
      f.x += f.vx * STEP
      f.z += f.vz * STEP
      if (f.since >= FALL) this.lose(f)
      return
    }
    const kind = KINDS[f.animal]
    const oil = this.ground === 'dau'
    const { wind } = this
    const was = this.before[f.id] ?? IDLE
    const wish = Math.hypot(input.x, input.z)
    const [wx, wz] = wish > 0.15 ? [input.x / Math.max(1, wish), input.z / Math.max(1, wish)] : [0, 0]

    if (f.doing === 'stun') {
      // Slides until it stops; then the legs take over again.
      const v = Math.hypot(f.vx, f.vz)
      const next = Math.max(0, v - SLIDE * (oil ? OIL.slide : 1) * STEP)
      if (v) { f.vx *= next / v; f.vz *= next / v }
      // A little steering, enough to save oneself at the very edge.
      f.vx += wx * 7 * STEP
      f.vz += wz * 7 * STEP
      f.vx += (wind.x * WIND.push * STEP) / kind.weight
      f.vz += (wind.z * WIND.push * STEP) / kind.weight
      if (next < 2 && f.since > BLOW.stun) this.turn(f, 'free')
    } else if (f.doing === 'dash') {
      if (f.since >= DASH.lasts) { this.turn(f, 'free'); f.vx *= 0.4; f.vz *= 0.4 }
    } else {
      if (wish > 0.15) f.face += around(Math.atan2(wz, wx) - f.face) * Math.min(1, STEP * (f.charge > 0 ? 7 : 16))
      // Running is worth far more with a ball to get to, so there it counts for less.
      const pace = WALK * (this.ball ? 1 + (kind.speed - 1) * 0.3 : kind.speed) * (f.charge > 0 ? CHARGE.slow : f.doing === 'blow' ? 0.5 : 1)
      const [dx, dz] = [wx * pace - f.vx, wz * pace - f.vz]
      const d = Math.hypot(dx, dz)
      const k = d > 0 ? Math.min(1, (GRIP * (oil ? OIL.grip : 1) * STEP) / d) : 0
      f.vx += dx * k
      f.vz += dz * k
      if (f.doing === 'blow') {
        if (f.since >= BLOW.wait && f.since - STEP < BLOW.wait) this.blow(f)
        if (f.since >= BLOW.wait + 0.12) { this.turn(f, 'free'); f.charge = 0 }
      } else {
        if (input.dash && !was.dash && f.dashRest <= 0) {
          const a = wish > 0.15 ? Math.atan2(wz, wx) : f.face
          this.turn(f, 'dash')
          f.face = a
          f.vx = Math.cos(a) * DASH.speed * kind.dash
          f.vz = Math.sin(a) * DASH.speed * kind.dash
          f.dashRest = DASH.every
          f.safe = Math.max(f.safe, DASH.safe)
          f.held = f.charge = 0
          this.tell('dash', f.x, f.z, f.id)
        } else if (input.hit && f.rest <= 0) {
          f.held += STEP
          f.charge = Math.min(1, Math.max(0, ((f.held - CHARGE.from) * (kind.gather ?? 1)) / (CHARGE.full - CHARGE.from)))
        } else if (f.held > 0) {
          this.turn(f, 'blow')
          f.held = 0
          f.rest = BLOW.every
          this.tell('swing', f.x, f.z, f.id)
        }
      }
    }
    f.x += (f.vx + (f.doing === 'free' ? wind.x * WIND.drift : 0)) * STEP
    f.z += (f.vz + (f.doing === 'free' ? wind.z * WIND.drift : 0)) * STEP
  }

  private turn(f: Fighter, doing: Doing) { f.doing = doing; f.since = 0 }

  private blow(f: Fighter) {
    const strong = f.has === 'tay'
    const { ball } = this
    const reach = BLOW.reach * KINDS[f.animal].reach * (f.has === 'but' ? 1.55 : 1) + f.charge * 0.5
    if (ball) {
      const [dx, dz] = [ball.x - f.x, ball.z - f.z]
      const d = Math.hypot(dx, dz)
      const off = around(Math.atan2(dz, dx) - f.face)
      if (d <= reach + BALL.size * 0.8 && Math.abs(off) < BLOW.arc * 1.2) {
        // Mostly where he looks: that is how one aims.
        const a = f.face + off * 0.35
        const speed = BALL.kick * (1 + BALL.charge * f.charge) * KINDS[f.animal].kick * (strong ? 1.5 : 1)
        ball.vx = Math.cos(a) * speed
        ball.vz = Math.sin(a) * speed
        this.tell('kick', ball.x, ball.z, f.id)
        if (strong) f.has = null
      }
    }
    for (const o of this.fighters) {
      if (o === f || o.safe > 0 || o.doing === 'fall' || o.doing === 'gone' || (ball && teamOf(o.id) === teamOf(f.id))) continue
      const [dx, dz] = [o.x - f.x, o.z - f.z]
      const d = Math.hypot(dx, dz)
      if (d > reach + BODY * 0.5 || (d > BODY && Math.abs(around(Math.atan2(dz, dx) - f.face)) > BLOW.arc)) continue
      o.hurt += BLOW.hurt * (1 + (CHARGE.hurt - 1) * f.charge) * KINDS[f.animal].power
      // Halfway between straight away from the other one and where he was looking.
      const a = d > 0.01 ? f.face + around(Math.atan2(dz, dx) - f.face) * 0.5 : f.face
      this.shove(o, a, pushOf(f.animal, o.animal, o.hurt, f.charge) * (strong ? 1.5 : 1), f.id)
      this.tell(strong || f.charge > 0.5 ? 'strong' : 'blow', o.x, o.z, o.id)
      if (strong) f.has = null
    }
  }

  private shove(o: Fighter, a: number, speed: number, by: number) {
    const v = speed * (o.has === 'keo' ? 0.4 : 1)
    o.vx = Math.cos(a) * v
    o.vz = Math.sin(a) * v
    o.charge = o.held = 0
    o.by = by
    o.byAt = this.time
    this.turn(o, 'stun')
  }

  /** Nobody stands inside anybody else; running into someone moves both a little. */
  private bump() {
    const here = this.fighters.filter((f) => f.doing !== 'fall' && f.doing !== 'gone')
    here.forEach((a, i) => here.slice(i + 1).forEach((b) => {
      if (a.doing === 'dash' || b.doing === 'dash') return
      const [dx, dz] = [b.x - a.x, b.z - a.z]
      const d = Math.hypot(dx, dz)
      const over = BODY * 1.7 - d
      if (over <= 0) return
      const [nx, nz] = d > 0.001 ? [dx / d, dz / d] : [1, 0]
      const [wa, wb] = [KINDS[a.animal].weight, KINDS[b.animal].weight]
      a.x -= (nx * over * wb) / (wa + wb)
      a.z -= (nz * over * wb) / (wa + wb)
      b.x += (nx * over * wa) / (wa + wb)
      b.z += (nz * over * wa) / (wa + wb)
    }))
  }

  private drop() {
    this.things = this.things.filter((t) => this.time - t.at < DROP.stays)
    const { rnd } = this
    if (!rnd || this.time < this.nextThing) return
    const often = this.ground === 'mua' ? RAIN : DROP
    this.nextThing = this.time + often.every * (0.8 + rnd() * 0.4)
    if (this.things.length >= often.most) return
    const { x, z } = this.half(this.tears + 1)
    this.things.push({ id: ++this.nr, what: this.goods[Math.floor(rnd() * this.goods.length)], x: (rnd() * 2 - 1) * (x - 1.5), z: (rnd() * 2 - 1) * (z - 1.5), at: this.time })
  }

  /** Nobody is hurt for long in a football match. */
  private get goods() { return this.ball ? ITEMS.filter((i) => i !== 'bang') : ITEMS }

  private pick(f: Fighter) {
    // It has to land first.
    const t = this.things.find((o) => this.time - o.at > 0.6 && Math.hypot(o.x - f.x, o.z - f.z) < DROP.near)
    if (!t) return
    this.things = this.things.filter((o) => o !== t)
    this.tell('pick', f.x, f.z, f.id)
    if (t.what === 'bang') f.hurt = Math.max(0, f.hurt - 40)
    else if (t.what === 'quat') {
      this.tell('gust', f.x, f.z, f.id)
      const { ball } = this
      if (ball) {
        const [dx, dz] = [ball.x - f.x, ball.z - f.z]
        const d = Math.hypot(dx, dz)
        if (d > 0.01 && d < GUST.near) { ball.vx = (dx / d) * GUST.push; ball.vz = (dz / d) * GUST.push }
      }
      for (const o of this.fighters) {
        const d = Math.hypot(o.x - f.x, o.z - f.z)
        if (o === f || (ball && teamOf(o.id) === teamOf(f.id)) || o.safe > 0 || o.doing === 'fall' || o.doing === 'gone' || d > GUST.near) continue
        o.hurt += GUST.hurt
        this.shove(o, Math.atan2(o.z - f.z, o.x - f.x), ((GUST.push + o.hurt * 0.1) * (1 - (d / GUST.near) * 0.5)) / KINDS[o.animal].weight, f.id)
      }
    } else {
      f.has = t.what
      f.left = GOODS[t.what].lasts
    }
  }

  private lose(f: Fighter) {
    f.lives--
    const by = f.by !== null && this.time - f.byAt < 4 ? this.fighters[f.by] : null
    if (by && by !== f) by.out++
    f.by = null
    if (f.lives <= 0) {
      f.place = this.fighters.filter((o) => o.doing !== 'gone').length
      this.turn(f, 'gone')
      return
    }
    // Where it is emptiest, away from the edge.
    const { x, z } = this.half(this.tears + 1)
    let best = { x: 0, z: 0, far: -1 }
    for (const px of [-0.45, 0, 0.45]) for (const pz of [-0.5, 0, 0.5]) {
      const far = Math.min(...this.fighters.filter((o) => o !== f && o.doing !== 'gone').map((o) => Math.hypot(o.x - px * x, o.z - pz * z)), 99)
      if (far > best.far) best = { x: px * x, z: pz * z, far }
    }
    Object.assign(f, { x: best.x, z: best.z, vx: 0, vz: 0, hurt: 0, safe: BACK.safe, charge: 0, held: 0, rest: 0, dashRest: 0, face: Math.atan2(-best.z, -best.x || 1e-6) })
    this.turn(f, 'free')
    this.tell('back', f.x, f.z, f.id)
  }

  private judge() {
    const left = this.fighters.filter((f) => f.doing !== 'gone')
    if (left.length > 1) return
    this.winner = left[0]?.id ?? 'draw'
    if (left[0]) left[0].place = 1
  }
}
