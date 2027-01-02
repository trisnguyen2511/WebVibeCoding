// Săn Ma Quanh Phòng — one night with one phone or several. The host's phone knows where the ghosts are; the others say
// where they stand, where they point and whether they suck, and are told what happens.
import { localSignal, openHub, openLink, supabaseSignal, type HubLink, type PeerHub, type PeerLink, type SignalChannel } from '../p2p'
import type { Vec3 } from './anchor'
import { Caller } from './caller'
import { GHOSTS, Hunt, MOST_HUNTERS, starsOf, STEP, type Doing, type Event, type Ghost, type Hunter, type Input, type Night, type Present, type Slime } from './ghost'
import { GEARS, type Bag } from './ghost-gear'
import { nextNight, nightOf, NIGHTS, loadStars } from './ghost-nights'
import { online, type Seat } from './seat'
import { PERSON_COLORS, tidyName, type Line, type Person, type Phase } from './site'

export type Spook = Pick<Ghost, 'id' | 'kind' | 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'hp' | 'doing' | 'since' | 'by'>
export type Blob = Pick<Slime, 'id' | 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz'>
/** What there is to draw and to say. */
export interface Picture {
  time: number
  wave: number
  left: number
  over: Hunt['over']
  stars: number
  ghosts: readonly Spook[]
  slimes: readonly Blob[]
  hunters: readonly Hunter[]
  /** Things to choose from, and what has been kept. */
  presents: readonly Present[]
  bag: Bag
}
export type Stage = 'wait' | 'count' | 'play' | 'over'
/** `dai`: the night without end. */
export type NightId = string
export const ENDLESS = 'dai'
export const nameOf = (id: NightId) => nightOf(id)?.name ?? 'Đêm không ngủ'

const COUNT = 3
const TICK_MS = 16
const CATCH_UP = 0.25
const IDLE: Input = { p: [0, 0, 0], d: [0, 0, -1], on: false }

export class Haunt {
  line: Line = 'live'
  silent = false
  people: Person[]
  stage: Stage = 'wait'
  count = COUNT
  picture: Picture
  /** Which hunter I am, or -1 when I come in with the next night. */
  me = 0
  /** Whose phone is whose hunter. */
  seats: string[]
  aims: Input[] = []
  protected phase: Phase = 'away'
  protected mine: Input = IDLE
  protected news: Event[] = []
  protected hunt: Hunt
  private paused = false
  private owed = 0
  private last = Date.now()
  private ears = new Set<() => void>()
  private clock: ReturnType<typeof setInterval>

  constructor(readonly code: string | null, readonly boss: boolean, readonly self: { id: string; name: string }, public night: NightId, protected seed: () => number = () => Math.floor(Math.random() * 1e9)) {
    this.people = [{ id: self.id, name: self.name, color: 0, phase: 'away' }]
    this.seats = [self.id]
    this.hunt = new Hunt(nightOf(night), 1, this.seed())
    this.picture = this.draw()
    this.clock = setInterval(() => this.tick(), TICK_MS)
  }

  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  protected changed() { this.ears.forEach((f) => f()) }

  get waves(): number | null { return nightOf(this.night)?.waves.length ?? null }
  get hunter(): Hunter | undefined { return this.picture.hunters[this.me] }
  /** Everything since somebody last asked. */
  hear(): Event[] { return this.news.splice(0) }

  aim(p: Vec3, d: Vec3, on: boolean) { this.mine = { p, d, on } }
  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    if (phase !== 'build') this.mine = { ...this.mine, on: false }
    this.people = this.people.map((p) => (p.id === this.self.id ? { ...p, phase } : p))
    this.changed()
  }
  /** Only alone: with friends the night goes on. */
  pause(on: boolean) { this.paused = on }
  choose(night: NightId) {
    this.night = night
    this.again()
  }
  again() {
    this.seats = this.people.slice(0, MOST_HUNTERS).map((p) => p.id)
    this.me = this.seats.indexOf(this.self.id)
    this.hunt = new Hunt(nightOf(this.night), this.seats.length, this.seed())
    this.news = []
    this.stage = 'wait'
    this.count = COUNT
    this.picture = this.draw()
    this.changed()
  }
  /** The night after this one. */
  next() {
    const i = NIGHTS.findIndex((n) => n.id === this.night)
    // After the night of the day: wherever one has got to.
    this.choose(i < 0 ? nextNight(loadStars()).id : NIGHTS[i + 1]?.id ?? ENDLESS)
  }
  close() {
    clearInterval(this.clock)
    this.ears.clear()
  }

  /** People who are out here but have not read the sheet yet; without the one whose phone runs the night nothing moves at all. */
  get waiting(): string[] { return this.people.filter((p, i) => (p.phase === 'scan' || (!i && p.phase === 'away')) && this.seats.includes(p.id)).map((p) => p.name) }
  protected inputOf(i: number): Input | undefined { return i === this.me ? this.mine : undefined }
  protected held() { return this.phase !== 'build' || this.paused || this.waiting.length > 0 }
  protected after() { /* the host passes it on */ }

  private draw(): Picture {
    const h = this.hunt
    return { time: h.time, wave: h.wave, left: h.left, over: h.over, stars: starsOf(h), ghosts: h.ghosts, slimes: h.slimes, hunters: h.hunters, presents: h.presents, bag: h.bag }
  }

  protected tick() {
    const now = Date.now()
    const dt = Math.min(CATCH_UP, (now - this.last) / 1000)
    this.last = now
    if (this.stage === 'over' || this.held()) return
    if (this.stage === 'wait') {
      this.stage = 'count'
      this.count = COUNT
      this.changed()
    }
    if (this.stage === 'count') {
      const shown = Math.ceil(this.count)
      this.count -= dt
      if (this.count <= 0) this.stage = 'play'
      if (Math.ceil(this.count) !== shown || this.stage === 'play') this.changed()
      return this.after()
    }
    this.owed += dt
    const before = this.brief()
    while (this.owed >= STEP && !this.hunt.over) {
      this.owed -= STEP
      this.aims = this.seats.map((_, i) => this.inputOf(i) ?? IDLE)
      this.hunt.step(this.seats.map((_, i) => this.inputOf(i)) as Input[])
      this.news.push(...this.hunt.events.splice(0))
    }
    this.picture = this.draw()
    if (this.hunt.over) this.stage = 'over'
    // Words on the screen change now and then, not sixty times a second.
    if (this.brief() !== before) this.changed()
    this.after()
  }
  /** What is written on the screen, in one piece. */
  protected brief() {
    const { wave, left, over, hunters, presents, bag } = this.picture
    return `${this.stage}${wave},${left},${over},${presents.length}${Object.values(bag).join()}${hunters.map((h) => `${h.hearts}${h.score}${h.combo}${h.jam}${h.coat}`).join()}`
  }
}

// ── With friends ──────────────────────────────────────────────

export type GhostMsg =
  | { k: 'join'; id: string; name: string }
  | { k: 'phase'; phase: Phase }
  | { k: 'aim'; a: number[] }
  | { k: 'again'; how: 'again' | 'next' }
  | { k: 'bye' }
  | { k: 'who'; people: Person[]; night: NightId; seats: string[] }
  | { k: 'snap'; n: number; stage: Stage; count: number; w: Wire; a: number[][]; e: [number, number[]][] }
  | { k: 'end' }
  | { k: 'full' }

const SNAP_EVERY = 4
const BEAT_MS = 1000
const DROP_MS = 20000
const AIM_MS = 50
/** Events are said again in every message for a while, in case one gets lost. */
const SAID = 24
const isPhase = (p: unknown): p is Phase => p === 'away' || p === 'scan' || p === 'build'
const DOINGS: readonly Doing[] = ['in', 'roam', 'charge', 'held', 'gone']
const WHATS: readonly Event['what'][] = ['in', 'caught', 'throw', 'hurt', 'pop', 'jam', 'wave', 'away', 'hide', 'win', 'lose', 'gifts', 'got', 'coat']
const r2 = (v: number) => Math.round(v * 100) / 100
const r3 = (v: number) => Math.round(v * 1000) / 1000
const good = (list: unknown, n: number): list is number[] => Array.isArray(list) && list.length === n && list.every((v) => typeof v === 'number' && Number.isFinite(v))

/** time, wave, left, over, stars; ghosts; slimes; hunters; things to choose from; how many of each kept. */
export interface Wire { t: number[]; g: number[][]; s: number[][]; h: number[][]; o?: number[][]; b?: number[] }
export const toWire = (p: Picture): Wire => ({
  t: [r2(p.time), p.wave, p.left, p.over === 'win' ? 1 : p.over === 'lose' ? 2 : 0, p.stars],
  g: p.ghosts.map((g) => [g.id, GHOSTS.indexOf(g.kind), r3(g.x), r3(g.y), r3(g.z), r2(g.vx), r2(g.vy), r2(g.vz), r2(g.hp), DOINGS.indexOf(g.doing), r2(g.since), g.by]),
  s: p.slimes.map((s) => [s.id, r3(s.x), r3(s.y), r3(s.z), r2(s.vx), r2(s.vy), r2(s.vz)]),
  h: p.hunters.map((h) => [h.hearts, r2(h.heat), +h.jam, r2(h.safe), h.score, h.caught, h.combo, r2(h.comboLeft), h.holding, +h.on, h.coat]),
  o: p.presents.map((o) => [o.id, GEARS.indexOf(o.gear), r3(o.x), r3(o.y), r3(o.z), r2(o.hp)]),
  b: GEARS.map((g) => p.bag[g] ?? 0),
})
export function fromWire(w: Wire): Picture | null {
  if (!w || !good(w.t, 5) || !Array.isArray(w.g) || !Array.isArray(w.s) || !Array.isArray(w.h)) return null
  return {
    time: w.t[0], wave: w.t[1], left: w.t[2], over: w.t[3] === 1 ? 'win' : w.t[3] === 2 ? 'lose' : null, stars: w.t[4],
    ghosts: w.g.slice(0, 30).flatMap((g) => (good(g, 12) && GHOSTS[g[1]] && DOINGS[g[9]] ? [{ id: g[0], kind: GHOSTS[g[1]], x: g[2], y: g[3], z: g[4], vx: g[5], vy: g[6], vz: g[7], hp: g[8], doing: DOINGS[g[9]], since: g[10], by: g[11] }] : [])),
    slimes: w.s.slice(0, 40).flatMap((s) => (good(s, 7) ? [{ id: s[0], x: s[1], y: s[2], z: s[3], vx: s[4], vy: s[5], vz: s[6] }] : [])),
    hunters: w.h.slice(0, MOST_HUNTERS).flatMap((h) => (good(h, 11) ? [{ hearts: h[0], heat: h[1], jam: !!h[2], safe: h[3], score: h[4], caught: h[5], combo: h[6], comboLeft: h[7], holding: h[8], on: !!h[9], coat: h[10] }] : [])),
    presents: (Array.isArray(w.o) ? w.o : []).slice(0, GEARS.length).flatMap((o) => (good(o, 6) && GEARS[o[1]] ? [{ id: o[0], gear: GEARS[o[1]], x: o[2], y: o[3], z: o[4], hp: o[5] }] : [])),
    bag: good(w.b, GEARS.length) ? Object.fromEntries(GEARS.flatMap((g, i) => { const n = Math.min(99, Math.max(0, Math.floor(w.b?.[i] ?? 0))); return n ? [[g, n]] : [] })) : {},
  }
}
const aimOut = ({ p, d, on }: Input) => [...p.map(r3), ...d.map(r3), +on]
function aimIn(a: unknown): Input | null {
  if (!good(a, 7)) return null
  const n = Math.hypot(a[3], a[4], a[5])
  return n > 0.5 && n < 1.5 ? { p: [a[0], a[1], a[2]], d: [a[3] / n, a[4] / n, a[5] / n], on: a[6] === 1 } : null
}
const eventOut = (e: Event) => [WHATS.indexOf(e.what), r2(e.x), r2(e.y), r2(e.z), e.who, e.n, e.kind ? GHOSTS.indexOf(e.kind) : -1]

interface Guest { person: Person; link: HubLink<GhostMsg>; input: Input | undefined; lostAt: number | null }

export class HostHaunt extends Haunt {
  private guests: Guest[] = []
  private beatTimer: ReturnType<typeof setInterval>
  private n = 0
  private ticks = 0
  private serial = 0
  private said: [number, number[]][] = []
  /** Mine, until the screen asks for them. */
  private own: Event[] = []

  constructor(me: { id: string; name: string; code: string }, private hub: PeerHub<GhostMsg>, night: NightId, seed?: () => number) {
    super(me.code, true, { id: me.id, name: tidyName(me.name) || 'Chủ phòng' }, night, seed)
    hub.onPeer((link) => {
      link.onMessage((m) => this.take(link, m))
      link.onStatus((s) => {
        const guest = this.guests.find((g) => g.link === link)
        if (!guest) return
        if (s === 'lost' || s === 'closed') guest.lostAt ??= Date.now()
        else guest.lostAt = null
      })
    })
    this.beatTimer = setInterval(() => this.beat(), BEAT_MS)
  }

  close() {
    super.close()
    clearInterval(this.beatTimer)
    this.hub.broadcast({ k: 'end' })
    this.hub.close()
  }
  hear() { return this.own.splice(0) }
  see(phase: Phase) {
    if (phase === this.phase) return
    super.see(phase)
    this.tell()
  }
  pause() { /* the friends play on */ }
  again() {
    super.again()
    // Not yet there while the constructor of the one above runs.
    if (this.guests) this.tell()
  }

  protected inputOf(i: number) { return i === this.me ? super.inputOf(i) : this.guests.find((g) => g.person.id === this.seats[i])?.input }

  protected after() {
    for (const e of this.news.splice(0)) {
      this.own.push(e)
      this.said.push([++this.serial, eventOut(e)])
    }
    this.said = this.said.slice(-SAID)
    if (this.guests.length && ++this.ticks % SNAP_EVERY === 0) this.send()
  }
  private send() {
    this.hub.broadcast({ k: 'snap', n: ++this.n, stage: this.stage, count: r2(this.count), w: toWire(this.picture), a: this.aims.map(aimOut), e: this.said }, { fast: true, key: 'snap' }, this.guests.map((g) => g.link))
  }

  private take(link: HubLink<GhostMsg>, m: GhostMsg) {
    if (m.k === 'join') return this.join(link, m)
    const guest = this.guests.find((g) => g.link === link)
    if (!guest) return
    guest.lostAt = null
    if (m.k === 'bye') this.left(guest)
    else if (m.k === 'phase') {
      if (!isPhase(m.phase) || m.phase === guest.person.phase) return
      guest.person = { ...guest.person, phase: m.phase }
      if (m.phase !== 'build') guest.input = undefined
      this.list()
    } else if (m.k === 'aim') guest.input = aimIn(m.a) ?? guest.input
    else if (m.k === 'again' && this.stage === 'over') {
      if (m.how === 'next' && this.picture.over === 'win') this.next()
      else this.again()
    }
  }
  private join(link: HubLink<GhostMsg>, m: { id: string; name: string }) {
    if (typeof m.id !== 'string' || !m.id || m.id === this.self.id) return
    const known = this.guests.find((g) => g.person.id === m.id)
    if (known) {
      const old = known.link
      Object.assign(known, { link, lostAt: null })
      if (old !== link) this.hub.drop(old)
    } else {
      if (this.guests.length >= MOST_HUNTERS - 1) return link.send({ k: 'full' })
      const color = [1, 2, 3].find((c) => this.guests.every((g) => g.person.color !== c)) ?? 1
      this.guests.push({ person: { id: m.id, name: tidyName(m.name) || 'Khách', color, phase: 'away' }, link, input: undefined, lostAt: null })
    }
    this.list()
    // Nothing has happened yet: start over with the friend in it.
    if (this.stage === 'wait' || this.stage === 'count') this.again()
  }
  private left(guest: Guest) {
    this.guests = this.guests.filter((g) => g !== guest)
    this.hunt.leave(this.seats.indexOf(guest.person.id))
    this.list()
  }
  private list() {
    this.people = [{ ...this.people[0], phase: this.phase }, ...this.guests.map((g) => g.person)]
    this.tell()
    this.changed()
  }
  private tell() {
    this.guests.forEach((g) => g.link.send({ k: 'who', people: this.people, night: this.night, seats: this.seats }))
    this.send()
  }
  private beat() {
    this.guests.filter((g) => g.lostAt && Date.now() - g.lostAt > DROP_MS).forEach((g) => {
      this.hub.drop(g.link)
      this.left(g)
    })
    this.tell()
  }
}

export class GuestHaunt extends Haunt {
  line: Line = 'dialing'
  private caller: Caller<GhostMsg>
  private timers: ReturnType<typeof setInterval>[]
  private heard = 0
  private serial = -1

  constructor(me: { id: string; name: string; code: string }, open: () => PeerLink<GhostMsg>) {
    super(me.code, false, { id: me.id, name: tidyName(me.name) }, NIGHTS[0].id)
    this.people = []
    this.me = -1
    this.caller = new Caller(open, {
      hello: () => ({ k: 'join', id: this.self.id, name: this.self.name }),
      hear: (m) => this.take(m),
      turned: () => {
        this.line = this.caller.line
        this.silent = this.caller.silent
        this.changed()
      },
    })
    this.timers = [
      setInterval(() => { if (this.caller.tick()) this.caller.send({ k: 'phase', phase: this.phase }) }, BEAT_MS),
      setInterval(() => { if (this.line === 'live' && this.phase === 'build') this.caller.send({ k: 'aim', a: aimOut(this.mine) }, { fast: true, key: 'aim' }) }, AIM_MS),
    ]
  }

  close() {
    super.close()
    this.timers.forEach(clearInterval)
    this.caller.send({ k: 'bye' })
    this.caller.close()
  }
  /** The host's clock counts. */
  protected tick() { /* see `take` */ }
  see(phase: Phase) {
    if (phase === this.phase) return
    super.see(phase)
    this.caller.send({ k: 'phase', phase })
  }
  pause() { /* the others play on */ }
  choose() { /* the host does */ }
  again() { this.caller.send({ k: 'again', how: 'again' }) }
  next() { this.caller.send({ k: 'again', how: 'next' }) }

  private take(m: GhostMsg) {
    if (m.k === 'who') {
      if (!Array.isArray(m.people) || !Array.isArray(m.seats) || (m.night !== ENDLESS && !nightOf(m.night))) return
      this.people = m.people.slice(0, MOST_HUNTERS).flatMap((p) => (p && typeof p.id === 'string' && !!PERSON_COLORS[p.color] && isPhase(p.phase) ? [{ id: p.id, name: tidyName(p.name), color: p.color, phase: p.phase }] : []))
      this.seats = m.seats.slice(0, MOST_HUNTERS).filter((s) => typeof s === 'string')
      this.night = m.night
      this.me = this.seats.indexOf(this.self.id)
      if (this.line !== 'live') {
        this.caller.live()
        this.line = 'live'
        this.silent = false
        // The host may have loaded the page again and count from the start.
        this.heard = 0
        this.serial = -1
        this.caller.send({ k: 'phase', phase: this.phase })
      }
      this.changed()
    } else if (m.k === 'snap') {
      const next = fromWire(m.w)
      if (!next || typeof m.n !== 'number' || m.n <= this.heard || !['wait', 'count', 'play', 'over'].includes(m.stage) || !Number.isFinite(m.count)) return
      this.heard = m.n
      const before = `${this.brief()}${Math.ceil(this.count)}`
      Object.assign(this, { picture: next, stage: m.stage, count: m.count })
      this.aims = Array.isArray(m.a) ? m.a.slice(0, MOST_HUNTERS).map((a) => aimIn(a) ?? IDLE) : []
      const list = Array.isArray(m.e) ? m.e.slice(-SAID) : []
      for (const [n, e] of list) {
        if (typeof n !== 'number' || n <= this.serial || !good(e, 7) || !WHATS[e[0]]) continue
        // What was before I came, or while I was not looking, is no news.
        if (this.serial >= 0 && this.phase !== 'away') this.news.push({ what: WHATS[e[0]], x: e[1], y: e[2], z: e[3], who: e[4], n: e[5], kind: GHOSTS[e[6]] })
      }
      this.serial = Math.max(this.serial, 0, ...list.map(([n]) => (typeof n === 'number' ? n : 0)))
      if (`${this.brief()}${Math.ceil(this.count)}` !== before) this.changed()
    } else if (m.k === 'end' || m.k === 'full') {
      this.people = []
      this.caller.end(m.k === 'end' ? 'over' : 'full')
    }
  }
}

export const alone = () => new Haunt(null, true, { id: 'me', name: 'Bạn' }, nextNight(loadStars()).id)
const signal = (code: string): SignalChannel => (online ? supabaseSignal(`ar-ghost-${code}`) : localSignal(`ar-ghost-${code}`))
export function enterHaunt(seat: Seat, name: string): HostHaunt | GuestHaunt {
  const me = { id: seat.id, code: seat.code, name }
  return seat.host ? new HostHaunt(me, openHub<GhostMsg>(signal(seat.code), { maxPeers: MOST_HUNTERS * 2 }), nextNight(loadStars()).id) : new GuestHaunt(me, () => openLink<GhostMsg>('guest', signal(seat.code)))
}
export type { Night }
