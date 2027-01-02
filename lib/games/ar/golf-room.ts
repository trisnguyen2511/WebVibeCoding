// Gôn Quanh Phòng — everybody with a phone of their own, all on the same hole at once. Balls do not touch each other, so
// every phone rolls its own and tells the rest where it is; the host keeps the score and says which hole is next.
import { localSignal, openHub, openLink, supabaseSignal, type HubLink, type PeerHub, type PeerLink, type SignalChannel } from '../p2p'
import { Caller } from './caller'
import { MOST } from './golf'
import { dayCourse } from './golf-day'
import { COURSES, type Course } from './golf-holes'
import { OWN, unpack, type OwnCourse } from './golf-own'
import { Round, SIZES, type Other, type Size } from './golf-round'
import { online, type Seat } from './seat'
import { MAX_PEOPLE, PERSON_COLORS, tidyName, type Line, type Person, type Phase } from './site'

/** x, z, vx, vz, strokes, done. */
type BallNow = [number, number, number, number, number, number]
type Scores = Record<string, (number | null)[]>
export type GolfMsg =
  // guest → host
  | { k: 'join'; id: string; name: string }
  | { k: 'phase'; phase: Phase }
  | { k: 'ball'; g: number; h: number; b: BallNow }
  | { k: 'next'; g: number; h: number; ended: boolean }
  | { k: 'bye' }
  // host → guest
  | { k: 'who'; people: Person[]; course: string; /** Holes the host drew. */ own?: readonly string[]; size: Size; g: number; h: number; ended: boolean; scores: Scores }
  | { k: 'balls'; g: number; h: number; t: number; list: [string, BallNow][] }
  | { k: 'end' }
  | { k: 'full' }

const packOf = (c: Course) => (c.id === OWN ? (c as OwnCourse).pack : undefined)
const TICK_MS = 100
const BEAT_MS = 1000
/** Away this long: the others need not wait. */
const DROP_MS = 20000
/** For a hole somebody was not there for. */
const MISSED = 2
const isPhase = (p: unknown): p is Phase => p === 'away' || p === 'scan' || p === 'build'
const isBall = (b: unknown): b is BallNow => Array.isArray(b) && b.length === 6 && b.every((n) => typeof n === 'number' && Number.isFinite(n))
const r2 = (v: number) => Math.round(v * 100) / 100

/** One phone's round in a room: my own ball, and what is known of the others. */
export class ClubRound extends Round {
  constructor(private club: Club, holes: Course['holes'], start: number) {
    super(holes, ['…'], start)
    this.stage = 'aim'
    this.sync()
  }

  get together() { return false }
  get others() { return this.club.others }
  get waiting() { return this.club.waiting }

  /** The list of players and their scores is the host's. */
  sync() {
    const { people, me, scores } = this.club
    if (!people.length) return
    this.players = people.map((p) => ({ name: p.id === me ? 'Bạn' : p.name, color: PERSON_COLORS[p.color], scores: (scores[p.id] ?? []).map((s) => s ?? undefined) as number[] }))
    this.turn = Math.max(0, people.findIndex((p) => p.id === me))
    // What I have just done, before the host has heard of it.
    if (this.stage === 'done') this.player.scores[this.at] = this.strokes
    else if (this.stage === 'aim' && !this.strokes && this.player.scores[this.at]) {
      // Back after a reload, and this hole was done before it.
      this.strokes = this.player.scores[this.at]
      this.stage = 'done'
    }
    this.changed()
  }

  to(at: number, ended: boolean) {
    if (ended) {
      this.stage = 'end'
      return this.changed()
    }
    if (at !== this.at || this.stage === 'end') {
      this.at = at
      this.fresh()
      this.stage = 'aim'
      this.changed()
    }
  }

  protected finish(strokes: number) {
    super.finish(strokes)
    this.club.report()
  }
  next() { this.club.next() }
  again() { /* friends are waiting */ }
}

export abstract class Club {
  line: Line = 'live'
  silent = false
  people: Person[] = []
  scores: Scores = {}
  course: Course = COURSES[0]
  size: Size = 'ban'
  others: Other[] = []
  round: ClubRound | null = null
  /** Which game this is; every new one starts at the first hole. */
  protected g = 1
  protected h = 0
  protected ended = false
  protected phase: Phase = 'away'
  private ears = new Set<() => void>()

  constructor(readonly me: string, readonly code: string | null, readonly boss: boolean) {}

  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  protected changed() { this.ears.forEach((f) => f()) }

  /** Out on the course. */
  play(): ClubRound {
    // Out and in again goes on where the ball lay.
    if (this.round?.holes === this.course.holes) return this.round
    this.round = new ClubRound(this, this.course.holes, this.h)
    if (this.ended) this.round.to(this.h, true)
    this.changed()
    return this.round
  }
  abstract see(phase: Phase): void
  abstract next(): void
  /** My ball, now. */
  abstract report(): void
  close() { this.ears.clear() }

  /** Names of those who are out here and not done with this hole. */
  get waiting(): readonly string[] {
    return this.people.filter((p) => p.id !== this.me && p.phase !== 'away' && !this.scores[p.id]?.[this.h]).map((p) => p.name)
  }

  protected mine(): BallNow | null {
    const r = this.round
    if (!r || r.at !== this.h || r.stage === 'end') return null
    const { x, z, vx, vz } = r.roll.ball
    return [r2(x), r2(z), r2(vx), r2(vz), r.strokes, r.stage === 'done' ? 1 : 0]
  }

  protected seen(list: readonly (readonly [string, BallNow])[]) {
    this.others = list.flatMap(([id, [x, z, vx, vz, , done]]): Other[] => {
      const p = this.people.find((o) => o.id === id)
      return p && id !== this.me && p.phase !== 'away' ? [{ id, name: p.name, color: PERSON_COLORS[p.color], x, z, vx, vz, done: !!done }] : []
    })
  }
}

/** Nobody else here. */
export class Alone extends Club {
  constructor() { super('me', null, true) }
  see() { /* nobody to tell */ }
  next() { /* there is no room */ }
  report() { /* nobody to tell */ }
}

interface Guest { person: Person; link: HubLink<GolfMsg>; lostAt: number | null }

export class HostClub extends Club {
  private guests: Guest[] = []
  private self: Person
  private balls = new Map<string, BallNow>()
  private timer: ReturnType<typeof setInterval>
  private beatTimer: ReturnType<typeof setInterval>

  constructor(me: { id: string; name: string; code: string }, private hub: PeerHub<GolfMsg>, size: Size) {
    super(me.id, me.code, true)
    this.size = size
    this.self = { id: me.id, name: tidyName(me.name) || 'Chủ phòng', color: 0, phase: 'away' }
    this.people = [this.self]
    hub.onPeer((link) => {
      link.onMessage((m) => this.hear(link, m))
      link.onStatus((s) => {
        const guest = this.guests.find((g) => g.link === link)
        if (!guest) return
        if (s === 'lost' || s === 'closed') guest.lostAt ??= Date.now()
        else guest.lostAt = null
      })
    })
    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.beatTimer = setInterval(() => this.beat(), BEAT_MS)
  }

  close() {
    super.close()
    clearInterval(this.timer)
    clearInterval(this.beatTimer)
    this.hub.broadcast({ k: 'end' })
    this.hub.close()
  }

  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    this.self = { ...this.self, phase }
    this.list()
  }

  setting(s: { course?: Course; size?: Size }) {
    if (s.size) this.size = s.size
    if (s.course && s.course !== this.course) {
      this.course = s.course
      this.restart()
    }
    this.list()
  }

  private restart() {
    this.g++
    this.h = 0
    this.ended = false
    this.scores = {}
    this.balls.clear()
    // On the page one is not out on the course; in the game the new one starts right away.
    if (this.round) this.round = this.phase === 'away' ? null : this.round
    this.round?.to(0, false)
  }

  next() {
    if (this.ended) this.restart()
    else if (this.people.some((p) => p.phase !== 'away' && !this.scores[p.id]?.[this.h])) return
    else {
      const { holes } = this.course
      // Who was away for it gets a little more than par, so that the sums can be compared.
      for (const p of this.people) {
        const list = (this.scores[p.id] ??= [])
        for (let i = 0; i <= this.h; i++) list[i] ??= Math.min(MOST, holes[i].par + MISSED)
      }
      if (this.h === holes.length - 1) this.ended = true
      else this.h++
      this.balls.clear()
      this.round?.to(this.h, this.ended)
    }
    this.list()
  }

  report() {
    const b = this.mine()
    if (b) this.score(this.me, b)
  }

  private score(id: string, b: BallNow) {
    this.balls.set(id, b)
    const list = (this.scores[id] ??= [])
    if (!b[5] || list[this.h]) return
    list[this.h] = Math.max(1, Math.min(MOST, Math.round(b[4])))
    this.list()
  }

  private tick() {
    this.report()
    const list = Array.from(this.balls)
    this.seen(list)
    if (this.guests.length && list.length) this.hub.broadcast({ k: 'balls', g: this.g, h: this.h, t: r2(this.round?.roll.time ?? 0), list }, { fast: true, key: 'balls' }, this.guests.map((g) => g.link))
  }

  private hear(link: HubLink<GolfMsg>, m: GolfMsg) {
    if (m.k === 'join') return this.join(link, m)
    const guest = this.guests.find((g) => g.link === link)
    if (!guest) return
    guest.lostAt = null
    if (m.k === 'bye') {
      delete this.scores[guest.person.id]
      this.left(guest)
    }
    else if (m.k === 'phase') {
      if (!isPhase(m.phase) || m.phase === guest.person.phase) return
      guest.person = { ...guest.person, phase: m.phase }
      this.list()
    } else if (m.k === 'ball') {
      if (m.g === this.g && m.h === this.h && !this.ended && isBall(m.b)) this.score(guest.person.id, m.b)
    } else if (m.k === 'next' && m.g === this.g && m.h === this.h && m.ended === this.ended) this.next()
  }

  private join(link: HubLink<GolfMsg>, m: { id: string; name: string }) {
    if (typeof m.id !== 'string' || !m.id || m.id === this.me) return
    const known = this.guests.find((g) => g.person.id === m.id)
    if (known) {
      const old = known.link
      Object.assign(known, { link, lostAt: null })
      if (old !== link) this.hub.drop(old)
    } else {
      if (this.guests.length >= MAX_PEOPLE - 1) return link.send({ k: 'full' })
      const color = PERSON_COLORS.findIndex((_, c) => c > 0 && this.guests.every((g) => g.person.color !== c))
      this.guests.push({ person: { id: m.id, name: tidyName(m.name) || 'Khách', color, phase: 'away' }, link, lostAt: null })
    }
    this.list()
  }

  /** Somebody whose line was cut (a phone call) may come back, and finds the holes already played. */
  private left(guest: Guest) {
    this.guests = this.guests.filter((g) => g !== guest)
    this.balls.delete(guest.person.id)
    this.list()
  }

  private list() {
    this.people = [this.self, ...this.guests.map((g) => g.person)]
    this.tell()
    this.round?.sync()
    this.changed()
  }
  private tell() {
    this.guests.forEach((g) => g.link.send({ k: 'who', people: this.people, course: this.course.id, own: packOf(this.course), size: this.size, g: this.g, h: this.h, ended: this.ended, scores: this.scores }))
  }

  private beat() {
    const late = this.guests.filter((g) => g.lostAt && Date.now() - g.lostAt > DROP_MS)
    late.forEach((g) => {
      this.hub.drop(g.link)
      this.left(g)
    })
    this.tell()
  }
}

export class GuestClub extends Club {
  line: Line = 'dialing'
  private name: string
  private caller: Caller<GolfMsg>
  private timer: ReturnType<typeof setInterval>
  private beatTimer: ReturnType<typeof setInterval>
  private said = ''

  constructor(me: { id: string; name: string; code: string }, open: () => PeerLink<GolfMsg>) {
    super(me.id, me.code, false)
    this.name = tidyName(me.name)
    this.caller = new Caller(open, {
      hello: () => ({ k: 'join', id: this.me, name: this.name }),
      hear: (m) => this.hear(m),
      turned: () => {
        this.line = this.caller.line
        this.silent = this.caller.silent
        this.changed()
      },
    })
    this.timer = setInterval(() => this.report(), TICK_MS)
    this.beatTimer = setInterval(() => {
      // Said again every second, in case it got lost.
      this.said = ''
      if (this.caller.tick()) this.caller.send({ k: 'phase', phase: this.phase })
    }, BEAT_MS)
  }

  close() {
    super.close()
    clearInterval(this.timer)
    clearInterval(this.beatTimer)
    this.caller.send({ k: 'bye' })
    this.caller.close()
  }

  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    this.caller.send({ k: 'phase', phase })
  }

  next() { this.caller.send({ k: 'next', g: this.g, h: this.h, ended: this.ended }) }

  report() {
    const b = this.mine()
    if (!b || this.line !== 'live') return
    const now = b.join()
    if (now === this.said) return
    this.said = now
    this.caller.send({ k: 'ball', g: this.g, h: this.h, b })
  }

  private hear(m: GolfMsg) {
    if (m.k === 'who') {
      // Every second the same again: only a changed one is a new course.
      const course = m.course !== OWN ? COURSES.find((c) => c.id === m.course) ?? dayCourse(String(m.course)) : packOf(this.course)?.join() === String(m.own) ? this.course : unpack(m.own)
      if (!Array.isArray(m.people) || !course || !(m.size in SIZES) || !Number.isInteger(m.g) || !course.holes[m.h] || !m.scores || typeof m.scores !== 'object') return
      this.people = m.people.slice(0, MAX_PEOPLE).flatMap((p) => (p && typeof p.id === 'string' && !!PERSON_COLORS[p.color] && isPhase(p.phase) ? [{ id: p.id, name: tidyName(p.name), color: p.color, phase: p.phase }] : []))
      this.scores = Object.fromEntries(this.people.map((p) => {
        const list: unknown = m.scores[p.id]
        return [p.id, Array.isArray(list) ? list.slice(0, course.holes.length).map((s) => (typeof s === 'number' && Number.isInteger(s) && s > 0 && s <= MOST ? s : null)) : []]
      }))
      const other = course !== this.course
      const fresh = m.g !== this.g
      Object.assign(this, { course, size: m.size, g: m.g, h: m.h, ended: m.ended === true })
      if (this.round) {
        if (other) this.round = null
        else {
          if (fresh) this.round.to(-1, true)
          this.round.to(m.h, this.ended)
          this.round.sync()
        }
      }
      if (this.line !== 'live') {
        this.caller.live()
        this.line = 'live'
        this.silent = false
        this.said = ''
        this.caller.send({ k: 'phase', phase: this.phase })
      }
      this.changed()
    } else if (m.k === 'balls') {
      if (m.g !== this.g || m.h !== this.h || !Array.isArray(m.list)) return
      this.seen(m.list.slice(0, MAX_PEOPLE).filter((o) => Array.isArray(o) && typeof o[0] === 'string' && isBall(o[1])))
      const roll = this.round?.roll
      // The mills turn alike on all phones, or a friend's ball would seem to go through them.
      if (roll && !roll.moving && typeof m.t === 'number' && m.t > 0 && Math.abs(m.t - roll.time) > 0.15) roll.time = m.t
    } else if (m.k === 'end' || m.k === 'full') {
      this.people = []
      this.caller.end(m.k === 'end' ? 'over' : 'full')
    }
  }
}

const signal = (code: string): SignalChannel => (online ? supabaseSignal(`ar-golf-${code}`) : localSignal(`ar-golf-${code}`))
export function enterClub(seat: Seat, name: string, size: Size): HostClub | GuestClub {
  const me = { id: seat.id, code: seat.code, name }
  return seat.host ? new HostClub(me, openHub<GolfMsg>(signal(seat.code), { maxPeers: MAX_PEOPLE * 2 }), size) : new GuestClub(me, () => openLink<GolfMsg>('guest', signal(seat.code)))
}
