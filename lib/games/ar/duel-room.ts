// Đấu Trên Giấy — who fights, and the clock. Alone against the machine, or up to four phones around one sheet.
//
// The host's phone runs the fight. Every guest runs a copy of it ahead of time with its own stick, so that the paper
// animal answers at once; each picture from the host puts the copy right, and whatever the host has not seen yet of one's
// own stick is played again on top of it.
import { localSignal, openHub, openLink, supabaseSignal, type HubLink, type PeerHub, type PeerLink, type SignalChannel } from '../p2p'
import { Caller } from './caller'
import { ANIMALS, Duel, GROUNDS, IDLE, ITEMS, KINDS, LIVES, MAX_FIGHTERS, SPORTS, STEP, teamOf, type Animal, type Doing, type Event, type Fighter, type Ground, type Happening, type Input, type Saved, type Sport } from './duel'
import { DuelBot, LEVELS, type Level } from './duel-bot'
import type { Rung } from './duel-ladder'
import { asHat, type Hat } from './hats'
import { online, type Seat } from './seat'
import { PERSON_COLORS, tidyName, type Line, type Person, type Phase } from './site'

/** How many times as large as the printed sheet. */
export const SIZES = [1, 1.6, 2.6] as const
export type Size = (typeof SIZES)[number]
export interface Taste { animal: Animal; size: Size; level: Level; /** Machine players: alone, and to fill up a room. */ foes: 1 | 2 | 3; fill: 0 | 1 | 2; sport: Sport; hat: Hat; ground: Ground }
export type Stage = 'wait' | 'count' | 'play' | 'over'
export interface Fighting { /** Null: the machine. */ id: string | null; name: string; color: string; animal: Animal; wins: number; hat?: Hat }

const KEY = 'wv-ar-dau-giay'
const FIRST: Taste = { animal: 'tho', size: 1, level: 'vua', foes: 1, fill: 0, sport: 'danh', hat: 'khong', ground: 'thuong' }
const one = <T>(list: readonly T[], v: unknown, or: T): T => list.find((x) => x === v) ?? or
const asTaste = (t: Partial<Taste>): Taste => ({ animal: one(ANIMALS, t.animal, FIRST.animal), size: one(SIZES, t.size, FIRST.size), level: one(LEVELS, t.level, FIRST.level), foes: one([1, 2, 3] as const, t.foes, FIRST.foes), fill: one([0, 1, 2] as const, t.fill, FIRST.fill), sport: one(SPORTS, t.sport, FIRST.sport), hat: asHat(t.hat), ground: one(GROUNDS, t.ground, FIRST.ground) })
export function loadTaste(): Taste {
  try { return asTaste((JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Taste> | null) ?? {}) } catch { return FIRST }
}
const saveTaste = (t: Taste) => { try { localStorage.setItem(KEY, JSON.stringify(t)) } catch { /* private mode */ } }

const COUNT = 3
/** Host pictures per second during a fight: one every so many steps. */
const SEND_EVERY = 2
const BEAT_MS = 1000
/** A phone gone this long has left, and the machine takes over its animal. */
const DROP_MS = 20000
/** Somebody who walked out of a fight is waited for this long; then the machine stands in until they are back. */
const AWAY_MS = 15000
/** Steps of a guest waiting at the host: more than this and it is catching up. */
const QUEUE = { most: 8, keep: 2 }
const isPhase = (p: unknown): p is Phase => p === 'away' || p === 'scan' || p === 'build'

export class Ring {
  readonly code: string | null = null
  /** Decides the size and who fills up. */
  readonly boss: boolean = true
  line: Line = 'live'
  silent = false
  people: Person[] = []
  taste: Taste
  rung: Rung | null = null
  size: Size
  stage: Stage = 'wait'
  /** Somebody is missing, and everything stands still. */
  halted = true
  count = COUNT
  seats: Fighting[] = []
  /** The ladder is always a fight. */
  get sport(): Sport { return this.rung ? 'danh' : this.taste.sport }
  /** Which one is mine; -1 while watching. */
  me = 0
  duel: Duel
  /** What happened lately, as the host saw it. */
  get events(): readonly Event[] { return this.duel.events }
  round = 0
  protected phase: Phase = 'away'
  protected stick: Input = IDLE
  protected bots: (DuelBot | null)[] = []
  private paused = false
  private ears = new Set<() => void>()
  private clock: ReturnType<typeof setInterval> | undefined
  private last = 0
  private owed = 0
  private shown = ''

  constructor(taste: Taste) {
    this.taste = taste
    this.size = taste.size
    this.seats = this.seated()
    this.duel = this.fresh()
  }

  private fresh() { return new Duel(this.seats.map((s) => s.animal), Math.random, this.sport, this.sport === 'bong' ? 'thuong' : this.rung ? this.rung.ground ?? 'thuong' : this.taste.ground) }

  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  protected changed() { this.ears.forEach((f) => f()) }

  /** What my thumb wants, in the sheet's own directions. */
  steer(input: Input) { this.stick = input }

  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    clearInterval(this.clock)
    if (phase !== 'away') {
      this.last = Date.now()
      this.clock = setInterval(() => this.tick(), STEP * 1000)
    }
    this.halted = this.held()
    this.changed()
  }

  /** The menu is open. Only alone: friends should not have to wait for that. */
  pause(on: boolean) { this.paused = on }

  setTaste(t: Partial<Taste>) {
    this.taste = asTaste({ ...this.taste, ...t })
    this.size = this.taste.size
    saveTaste(this.taste)
    this.changed()
  }

  choose(rung: Rung | null) {
    this.rung = rung
    this.again()
  }

  again() {
    this.stage = 'wait'
    this.seats = this.seated()
    this.duel = this.fresh()
    this.changed()
  }

  close() {
    this.ears.clear()
    clearInterval(this.clock)
  }

  /** Machine players, each a different animal where there are enough. */
  protected machines(n: number, taken: readonly Animal[]): Fighting[] {
    const free = [...ANIMALS.filter((a) => !taken.includes(a)).sort(() => Math.random() - 0.5), ...ANIMALS]
    return free.slice(0, n).map((animal) => ({ id: null, name: KINDS[animal].name, color: '', animal, wins: 0 }))
  }

  protected seated(): Fighting[] {
    const { rung, taste } = this
    const foes = rung ? rung.foes.map((animal, i) => ({ id: null, name: KINDS[animal].name, color: '', animal, wins: 0, hat: rung.hats?.[i] })) : this.machines(this.sport === 'bong' ? (taste.foes > 1 ? 3 : 1) : taste.foes, [taste.animal])
    return this.coloured([{ id: 'me', name: 'Bạn', animal: taste.animal, wins: 0, hat: taste.hat }, ...foes])
  }

  /** Two in a team wear the same colour. */
  protected coloured(seats: Omit<Fighting, 'color'>[]): Fighting[] { return seats.map((s, i) => ({ ...s, color: PERSON_COLORS[this.sport === 'bong' ? teamOf(i) : i] })) }

  protected held(): boolean { return this.phase !== 'build' || this.paused }
  protected input(i: number): Input { return i === this.me ? this.stick : this.bots[i]?.steer(this.duel, STEP) ?? IDLE }
  /** A fight has been won. */
  protected won() { /* alone it is not counted */ }
  protected sent(_now: boolean) { /* nobody to send it to */ }

  private tick() {
    const now = Date.now()
    this.owed += Math.min(0.2, (now - this.last) / 1000)
    this.last = now
    const before = this.stage
    while (this.owed >= STEP) {
      this.owed -= STEP
      this.halted = this.held()
      if (!this.halted) this.step()
      this.sent(before !== this.stage)
    }
    this.look()
  }

  /** Tells the page, but only when something it writes down is different. */
  protected look() {
    const { duel } = this
    const shown = [this.stage, this.halted, Math.ceil(this.count), duel.tears, duel.nextTear < 3, duel.score, duel.pause > 0, duel.ball && Math.floor(duel.time), ...duel.fighters.map((f) => `${Math.round(f.hurt)},${f.lives},${f.has}`)].join()
    if (shown === this.shown) return
    this.shown = shown
    this.changed()
  }

  protected step() {
    if (this.stage === 'wait') {
      this.seats = this.seated()
      if (this.seats.length < 2) return
      const level = this.rung?.level ?? this.taste.level
      this.duel = this.fresh()
      this.bots = this.seats.map((s, i) => (s.id === null ? new DuelBot(i, level) : null))
      this.round++
      this.count = COUNT
      this.stage = 'count'
    } else if (this.stage === 'count') {
      if ((this.count -= STEP) <= 0) this.stage = 'play'
    } else if (this.stage === 'play') {
      this.duel.step(this.seats.map((_, i) => this.input(i)))
      if (this.duel.winner !== null) {
        this.won()
        this.stage = 'over'
      }
    }
  }
}

// ── Several phones ────────────────────────────────────────────

type Num = number
export interface Wire { t: Num; r: Num; w: Num; f: Num[][]; g: Num[][]; e: Num[][]; b: Num[][]; /** Football: the ball, the score, and the wait for the next kick-off. */ k?: Num[] }
export type DuelMsg =
  // guest → host
  | { k: 'join'; id: string; name: string; animal: Animal; hat?: Hat }
  | { k: 'phase'; phase: Phase }
  | { k: 'animal'; animal: Animal; hat?: Hat }
  /** The last few steps of the stick, so that one lost packet does no harm. `n`: number of the last one. */
  | { k: 'in'; n: number; i: number[][] }
  | { k: 'again'; round: number }
  | { k: 'bye' }
  // host → guest
  | { k: 'who'; people: Person[]; seats: Fighting[]; round: number }
  | { k: 'snap'; n: number; round: number; stage: Stage; halted: boolean; count: number; size: number; s: Wire; ack: number[]; /** The sheet, as counted in `GROUNDS`. */ g?: number }
  | { k: 'end' }
  | { k: 'full' }

const STAGES: readonly Stage[] = ['wait', 'count', 'play', 'over']
const DOINGS: readonly Doing[] = ['free', 'blow', 'dash', 'stun', 'fall', 'gone']
const HAPPENINGS: readonly Happening[] = ['blow', 'strong', 'swing', 'out', 'pick', 'tear', 'gust', 'dash', 'back', 'kick', 'goal']
const r3 = (v: number) => Math.round(v * 1000) / 1000
const inputOut = (i: Input) => [r3(i.x), r3(i.z), (i.hit ? 1 : 0) + (i.dash ? 2 : 0)]
const numbers = (v: unknown, length: number): v is number[] => Array.isArray(v) && v.length === length && v.every((n) => typeof n === 'number' && Number.isFinite(n))
/** Nobody runs faster by sending a longer stick. */
const inputIn = (v: unknown): Input | null => {
  if (!numbers(v, 3)) return null
  const n = Math.max(1, Math.hypot(v[0], v[1]))
  return { x: v[0] / n, z: v[1] / n, hit: (v[2] & 1) > 0, dash: (v[2] & 2) > 0 }
}

export function toWire(s: Saved): Wire {
  return {
    t: s.time,
    r: s.tears,
    w: s.winner === null ? -1 : s.winner === 'draw' ? -2 : s.winner,
    f: s.fighters.map((f) => [ANIMALS.indexOf(f.animal), f.x, f.z, f.vx, f.vz, f.face, f.hurt, f.lives, DOINGS.indexOf(f.doing), f.since, f.charge, f.held, f.rest, f.dashRest, f.safe, f.has ? ITEMS.indexOf(f.has) : -1, f.left, f.by ?? -1, f.byAt, f.out, f.place].map(r3)),
    g: s.things.map((t) => [t.id, ITEMS.indexOf(t.what), r3(t.x), r3(t.z), r3(t.at)]),
    e: s.events.map((e) => [e.id, HAPPENINGS.indexOf(e.what), r3(e.at), r3(e.x), r3(e.z), e.who]),
    b: s.before.map(inputOut),
    ...(s.ball ? { k: [s.ball.x, s.ball.z, s.ball.vx, s.ball.vz, ...s.score, s.pause].map(r3) } : {}),
  }
}

export function fromWire(w: Wire | undefined): Saved | null {
  if (!w || typeof w !== 'object' || !Array.isArray(w.f) || !Array.isArray(w.g) || !Array.isArray(w.e) || !Array.isArray(w.b) || !numbers([w.t, w.r, w.w], 3)) return null
  if (w.f.length < 1 || w.f.length > MAX_FIGHTERS || !w.f.every((f) => numbers(f, 21) && !!ANIMALS[f[0]] && !!DOINGS[f[8]])) return null
  const fighters = w.f.map((f, id): Fighter => ({
    id, animal: ANIMALS[f[0]], x: f[1], z: f[2], vx: f[3], vz: f[4], face: f[5], hurt: Math.max(0, f[6]), lives: Math.max(0, Math.min(LIVES, Math.round(f[7]))), doing: DOINGS[f[8]], since: f[9], charge: f[10], held: f[11],
    rest: f[12], dashRest: f[13], safe: f[14], has: ITEMS[f[15]] ?? null, left: f[16], by: w.f[f[17]] ? f[17] : null, byAt: f[18], out: f[19], place: f[20],
  }))
  const k = numbers(w.k, 7) ? w.k : null
  return {
    time: w.t,
    tears: Math.max(0, Math.min(99, Math.round(w.r))),
    winner: w.w === -2 ? 'draw' : w.f[w.w] ? w.w : null,
    fighters,
    things: w.g.slice(0, 8).flatMap((t) => (numbers(t, 5) && ITEMS[t[1]] ? [{ id: t[0], what: ITEMS[t[1]], x: t[2], z: t[3], at: t[4] }] : [])),
    events: w.e.slice(-40).flatMap((e) => (numbers(e, 6) && HAPPENINGS[e[1]] ? [{ id: e[0], what: HAPPENINGS[e[1]], at: e[2], x: e[3], z: e[4], who: e[5] }] : [])),
    before: w.b.slice(0, MAX_FIGHTERS).map((i) => inputIn(i) ?? IDLE),
    ball: k && { x: k[0], z: k[1], vx: k[2], vz: k[3] },
    score: k ? [k[4], k[5]] : [0, 0],
    pause: k ? k[6] : 0,
  }
}

interface Guest { person: Person; animal: Animal; hat: Hat; link: HubLink<DuelMsg>; queue: [number, Input][]; last: Input; ack: number; lostAt: number | null; /** Since when the board has not been on their screen. */ outAt: number }

export class HostRing extends Ring {
  readonly code: string
  private self: Person
  private guests: Guest[] = []
  private wins = new Map<string, number>()
  private beatTimer: ReturnType<typeof setInterval>
  private steps = 0
  private n = Date.now()

  constructor(taste: Taste, me: { id: string; name: string; code: string }, private hub: PeerHub<DuelMsg>) {
    super(taste)
    this.code = me.code
    this.self = { id: me.id, name: tidyName(me.name) || 'Chủ phòng', color: 0, phase: 'away' }
    this.people = [this.self]
    this.seats = this.seated()
    hub.onPeer((link) => {
      link.onMessage((m) => this.hear(link, m))
      link.onStatus((s) => {
        const guest = this.guests.find((g) => g.link === link)
        if (!guest) return
        if (s === 'lost' || s === 'closed') guest.lostAt ??= Date.now()
        else guest.lostAt = null
      })
    })
    this.beatTimer = setInterval(() => this.beat(), BEAT_MS)
  }

  see(phase: Phase) {
    if (phase !== this.phase) {
      this.self = { ...this.self, phase }
      this.list()
    }
    super.see(phase)
  }
  pause() { /* the friends play on */ }

  setTaste(t: Partial<Taste>) {
    super.setTaste(t)
    this.list()
  }

  again() {
    super.again()
    this.list()
  }

  close() {
    super.close()
    clearInterval(this.beatTimer)
    this.hub.broadcast({ k: 'end' })
    this.hub.close()
  }

  protected seated(): Fighting[] {
    // Called once from the constructor above, before there is anybody.
    if (!this.self) return []
    const people = [{ person: this.self, animal: this.taste.animal, hat: this.taste.hat }, ...this.guests].map(({ person, animal, hat }) => ({ id: person.id, name: person.name, animal, hat, wins: this.wins.get(person.id) ?? 0 }))
    // Football needs two even teams; with somebody alone in the room it waits for a friend.
    const fill = this.sport === 'bong' ? (people.length > 1 ? people.length % 2 || (people.length === 2 && this.taste.fill === 2 ? 2 : 0) : this.taste.fill ? 1 : 0) : Math.min(this.taste.fill, MAX_FIGHTERS - people.length)
    return this.coloured([...people, ...this.machines(fill, people.map((p) => p.animal))])
  }

  private longGone(g: Guest) { return g.lostAt === null && g.person.phase !== 'build' && Date.now() - g.outAt > AWAY_MS }

  protected held() {
    if (this.phase !== 'build') return true
    const fighting = this.stage === 'wait' ? this.guests : this.guests.filter((g) => this.seats.some((s) => s.id === g.person.id) && !this.longGone(g))
    return fighting.some((g) => g.lostAt !== null || g.person.phase !== 'build') || (this.stage === 'wait' && 1 + this.guests.length + this.taste.fill < 2)
  }

  protected step() {
    const { round } = this
    super.step()
    // Who stands where has to be known before the first picture of it arrives.
    if (round !== this.round) this.list()
  }

  protected input(i: number): Input {
    const guest = this.guests.find((g) => g.person.id === this.seats[i].id)
    if (!guest) return super.input(i)
    if (this.longGone(guest)) {
      this.bots[i] ??= new DuelBot(i, this.taste.level)
      guest.queue = []
      guest.last = IDLE
      return super.input(i)
    }
    const { queue } = guest
    if (queue.length > QUEUE.most) {
      const gone = queue.splice(0, queue.length - QUEUE.keep)
      if (gone.some(([, o]) => o.dash)) queue[0] = [queue[0][0], { ...queue[0][1], dash: true }]
    }
    const next = queue.shift()
    if (next) [guest.ack, guest.last] = next
    return guest.last
  }

  protected won() {
    for (const { id } of this.seats.filter((_, i) => this.duel.wins(i))) if (id) this.wins.set(id, (this.wins.get(id) ?? 0) + 1)
    this.seats = this.seats.map((s) => ({ ...s, wins: (s.id && this.wins.get(s.id)) || 0 }))
    this.list()
  }

  protected sent(now: boolean) {
    this.steps++
    if (now || this.steps % (this.stage === 'play' ? SEND_EVERY : 12) === 0) this.publish()
  }

  private publish() {
    if (!this.guests.length) return
    const ack = this.seats.map((s) => this.guests.find((g) => g.person.id === s.id)?.ack ?? 0)
    this.hub.broadcast({ k: 'snap', n: ++this.n, round: this.round, stage: this.stage, halted: this.halted, count: r3(this.count), size: this.size, s: toWire(this.duel.save()), ack, g: GROUNDS.indexOf(this.duel.ground) }, { fast: true, key: 'snap' }, this.guests.map((g) => g.link))
  }

  private hear(link: HubLink<DuelMsg>, m: DuelMsg) {
    if (m.k === 'join') return this.join(link, m)
    const guest = this.guests.find((g) => g.link === link)
    if (!guest) return
    guest.lostAt = null
    if (m.k === 'bye') this.left(guest)
    else if (m.k === 'phase') {
      if (!isPhase(m.phase) || m.phase === guest.person.phase) return
      if (guest.person.phase === 'build') guest.outAt = Date.now()
      guest.person = { ...guest.person, phase: m.phase }
      this.list()
    } else if (m.k === 'animal') {
      const animal = ANIMALS.find((a) => a === m.animal)
      const hat = asHat(m.hat)
      if (!animal || (animal === guest.animal && hat === guest.hat)) return
      Object.assign(guest, { animal, hat })
      this.list()
    } else if (m.k === 'in') {
      if (!Array.isArray(m.i) || typeof m.n !== 'number' || this.stage !== 'play') return
      const list = m.i.slice(-20)
      const newest = guest.queue[guest.queue.length - 1]?.[0] ?? guest.ack
      list.forEach((raw, j) => {
        const n = m.n - (list.length - 1 - j)
        const input = inputIn(raw)
        if (input && n > newest) guest.queue.push([n, input])
      })
    } else if (m.k === 'again' && this.stage === 'over' && m.round === this.round) this.again()
  }

  private join(link: HubLink<DuelMsg>, m: { id: string; name: string; animal: Animal; hat?: Hat }) {
    if (typeof m.id !== 'string' || !m.id || m.id === this.self.id) return
    const known = this.guests.find((g) => g.person.id === m.id)
    if (known) {
      const old = known.link
      Object.assign(known, { link, lostAt: null, queue: [] })
      if (old !== link) this.hub.drop(old)
    } else {
      if (this.guests.length >= MAX_FIGHTERS - 1) return link.send({ k: 'full' })
      const color = [1, 2, 3].find((c) => this.guests.every((g) => g.person.color !== c)) ?? 1
      this.guests.push({ person: { id: m.id, name: tidyName(m.name) || 'Khách', color, phase: 'away' }, animal: one(ANIMALS, m.animal, 'tho'), hat: asHat(m.hat), link, queue: [], last: IDLE, ack: 0, lostAt: null, outAt: Date.now() })
      // Alone until now: a fight against the machine makes way for the friend.
      if (this.guests.length === 1 && !this.seats.some((s, i) => i && s.id)) this.again()
    }
    this.list()
    this.publish()
  }

  private left(guest: Guest) {
    this.guests = this.guests.filter((g) => g !== guest)
    const i = this.seats.findIndex((s) => s.id === guest.person.id)
    if (i > 0 && (this.stage === 'count' || this.stage === 'play')) {
      this.seats[i] = { ...this.seats[i], id: null, name: `${guest.person.name} (máy)` }
      this.bots[i] = new DuelBot(i, this.taste.level)
    }
    if (this.stage === 'over' && !this.guests.length) this.again()
    this.list()
  }

  private list() {
    this.people = [this.self, ...this.guests.map((g) => g.person)]
    if (this.stage === 'wait') this.seats = this.seated()
    this.guests.forEach((g) => g.link.send({ k: 'who', people: this.people, seats: this.seats, round: this.round }))
    this.changed()
  }

  private beat() {
    const gone = this.guests.filter((g) => g.lostAt && Date.now() - g.lostAt > DROP_MS)
    gone.forEach((g) => {
      this.hub.drop(g.link)
      this.left(g)
    })
    this.guests.forEach((g) => g.link.send({ k: 'who', people: this.people, seats: this.seats, round: this.round }))
    if (this.phase === 'away') this.publish()
  }
}

const isFighting = (s: unknown): s is Fighting => {
  const f = s as Fighting | null
  return !!f && typeof f === 'object' && (f.id === null || typeof f.id === 'string') && PERSON_COLORS.includes(f.color) && ANIMALS.includes(f.animal) && Number.isInteger(f.wins)
}

export class GuestRing extends Ring {
  readonly code: string
  readonly boss = false
  line: Line = 'dialing'
  me = -1
  private self: { id: string; name: string }
  private caller: Caller<DuelMsg>
  /** Steps of mine the host has not confirmed. */
  private waiting: [number, Input][] = []
  private nr = Date.now()
  private heard = 0
  private happened: readonly Event[] = []
  private timer: ReturnType<typeof setInterval>

  constructor(taste: Taste, me: { id: string; name: string; code: string }, open: () => PeerLink<DuelMsg>) {
    super(taste)
    this.code = me.code
    this.self = { id: me.id, name: tidyName(me.name) }
    this.seats = []
    this.caller = new Caller(open, {
      hello: () => ({ k: 'join', ...this.self, animal: this.taste.animal, hat: this.taste.hat }),
      hear: (m) => this.hear(m),
      turned: () => {
        this.line = this.caller.line
        this.silent = this.caller.silent
        this.changed()
      },
    })
    this.timer = setInterval(() => { if (this.caller.tick()) this.caller.send({ k: 'phase', phase: this.phase }) }, BEAT_MS)
  }

  get events() { return this.happened ?? [] }

  see(phase: Phase) {
    if (phase !== this.phase) this.caller.send({ k: 'phase', phase })
    super.see(phase)
  }
  pause() { /* the others play on */ }
  setTaste(t: Partial<Taste>) {
    const { size } = this
    super.setTaste(t)
    this.size = size
    if (t.animal || t.hat) this.caller.send({ k: 'animal', animal: this.taste.animal, hat: this.taste.hat })
  }
  again() { this.caller?.send({ k: 'again', round: this.round }) }

  close() {
    super.close()
    clearInterval(this.timer)
    this.caller.send({ k: 'bye' })
    this.caller.close()
  }

  protected held() { return this.phase !== 'build' || this.line !== 'live' || this.halted }

  /** A step ahead of the host, with what is known of everybody else. */
  protected step() {
    if (this.stage === 'count') this.count = Math.max(0.01, this.count - STEP)
    if (this.stage !== 'play' || this.me < 0) return
    this.waiting.push([++this.nr, this.stick])
    if (this.waiting.length > 60) this.waiting.shift()
    this.ahead(this.stick)
    if (this.nr % 2 === 0) this.caller.send({ k: 'in', n: this.nr, i: this.waiting.slice(-12).map(([, i]) => inputOut(i)) }, { fast: true, key: 'in' })
  }

  private ahead(mine: Input) { this.duel.step(this.duel.fighters.map((_, i) => (i === this.me ? mine : this.duel.inputs[i]))) }

  private hear(m: DuelMsg) {
    if (m.k === 'who') {
      if (!Array.isArray(m.people) || !Array.isArray(m.seats) || !Number.isInteger(m.round)) return
      this.people = m.people.slice(0, MAX_FIGHTERS).flatMap((p) => (p && typeof p.id === 'string' && !!PERSON_COLORS[p.color] && isPhase(p.phase) ? [{ id: p.id, name: tidyName(p.name), color: p.color, phase: p.phase }] : []))
      this.seats = m.seats.slice(0, MAX_FIGHTERS).filter(isFighting).map((s) => ({ ...s, hat: asHat(s.hat), name: typeof s.name === 'string' ? s.name.slice(0, 24) : '' }))
      if (m.round !== this.round) this.waiting = []
      this.round = m.round
      this.me = this.seats.findIndex((s) => s.id === this.self.id)
      this.alive()
      this.changed()
    } else if (m.k === 'snap') {
      const saved = fromWire(m.s)
      const stage = STAGES.find((s) => s === m.stage)
      if (!saved || !stage || typeof m.n !== 'number' || m.n <= this.heard || m.round !== this.round || saved.fighters.length !== this.seats.length) return
      this.heard = m.n
      this.stage = stage
      this.halted = m.halted === true
      if (typeof m.count === 'number' && Number.isFinite(m.count)) this.count = m.count
      this.size = one(SIZES, m.size, 1)
      this.happened = saved.events
      const sport = saved.ball ? 'bong' : 'danh'
      const ground = GROUNDS[m.g ?? 0] ?? 'thuong'
      if (this.duel.sport !== sport || this.duel.ground !== ground || this.duel.fighters.length !== saved.fighters.length || saved.fighters.some((f, i) => f.animal !== this.duel.fighters[i].animal)) this.duel = new Duel(saved.fighters.map((f) => f.animal), null, sport, ground)
      this.duel.load(saved)
      const ack = Array.isArray(m.ack) ? m.ack[this.me] : 0
      this.waiting = stage === 'play' && typeof ack === 'number' ? this.waiting.filter(([n]) => n > ack) : []
      if (!this.halted) this.waiting.forEach(([, i]) => this.ahead(i))
      this.alive()
      this.look()
    } else if (m.k === 'end' || m.k === 'full') {
      this.people = []
      this.caller.end(m.k === 'end' ? 'over' : 'full')
    }
  }

  private alive() {
    if (this.line === 'live') return
    this.caller.live()
    this.line = 'live'
    this.silent = false
    // A host that came back counts from its own clock.
    this.heard = 0
    this.caller.send({ k: 'phase', phase: this.phase })
  }
}

const signal = (code: string): SignalChannel => (online ? supabaseSignal(`ar-duel-${code}`) : localSignal(`ar-duel-${code}`))

export function enterRing(seat: Seat, name: string, taste: Taste): HostRing | GuestRing {
  const me = { id: seat.id, code: seat.code, name }
  return seat.host ? new HostRing(taste, me, openHub<DuelMsg>(signal(seat.code), { maxPeers: 6 })) : new GuestRing(taste, me, () => openLink<DuelMsg>('guest', signal(seat.code)))
}
