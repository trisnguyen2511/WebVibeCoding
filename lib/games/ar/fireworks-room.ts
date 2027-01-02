// Pháo Hoa Quanh Phòng — friends under one sky. Every phone launches by itself and says so; the host passes it on. A
// rocket that gets lost is only a rocket, so nothing is said twice.
import { localSignal, openHub, openLink, supabaseSignal, type HubLink, type PeerHub, type PeerLink, type SignalChannel } from '../p2p'
import { Caller } from './caller'
import { COLORS, KINDS, SIZES, Sky, tidyMessage, type Rocket, type Size } from './fireworks'
import { online, type Seat } from './seat'
import { MAX_PEOPLE, PERSON_COLORS, tidyName, type Line, type Person, type Phase } from './site'

/** kind, x, z, height, colour, second colour, word. */
export type Wire = [number, number, number, number, number, number, string]
export type FireMsg =
  // guest → host
  | { k: 'join'; id: string; name: string }
  | { k: 'phase'; phase: Phase }
  | { k: 'bye' }
  // host → guest
  | { k: 'who'; people: Person[]; size: Size }
  | { k: 'end' }
  | { k: 'full' }
  // both
  | { k: 'up'; r: Wire }

const BEAT_MS = 1000
const DROP_MS = 20000
/** As far away as anybody can see, in heights of a burst. */
const FAR = 30
/** Rockets a second from one phone; a show is well below. */
const A_SECOND = 9

const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0
type Sent = Omit<Rocket, 'id' | 'at' | 'theirs'>
export const wire = (r: Sent): Wire => [KINDS.findIndex((k) => k.id === r.kind), r3(r.x), r3(r.z), r3(r.y), r.color, r.second, r.word ?? '']
export function rocketOf(w: unknown): Sent | null {
  if (!Array.isArray(w) || w.length !== 7) return null
  const [kind, x, z, y, color, second, word] = w as Wire
  if (![kind, x, z, y, color, second].every((v) => typeof v === 'number' && Number.isFinite(v))) return null
  if (!KINDS[kind] || !COLORS[color] || !COLORS[second] || Math.abs(x) > FAR || Math.abs(z) > FAR || y < 0.2 || y > 3) return null
  const text = Array.from(tidyMessage(word)).slice(0, 10).join('')
  return { kind: KINDS[kind].id, x, z, y, color, second, word: KINDS[kind].id === 'chu' ? text || '2027' : undefined }
}
const isPhase = (p: unknown): p is Phase => p === 'away' || p === 'scan' || p === 'build'

/** A sky that has not moved for so long is not being looked at. */
const AWAKE_MS = 1500

export abstract class Party {
  line: Line = 'live'
  silent = false
  people: Person[] = []
  size: Size = 'phong'
  readonly sky = new Sky('')
  protected phase: Phase = 'away'
  private movedAt = 0
  private ears = new Set<() => void>()

  constructor(readonly me: string, readonly code: string | null) { this.sky.onLaunch = (r) => this.say(r) }
  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  protected changed() { this.ears.forEach((f) => f()) }
  protected abstract say(r: Rocket): void
  abstract see(phase: Phase): void
  close() {
    this.sky.onLaunch = null
    this.ears.clear()
  }
  /** The sky moves on through here, so that it is known to be moving. */
  advance(dt: number) {
    this.movedAt = Date.now()
    return this.sky.advance(dt)
  }
  /** Only for who is looking: behind a menu or another app they would pile up and all go off at once. */
  protected show(r: Sent) {
    if (this.phase === 'build' && Date.now() - this.movedAt < AWAKE_MS) this.sky.join(r)
  }
}

export class NoParty extends Party {
  constructor() { super('me', null) }
  protected say() { /* nobody to tell */ }
  see() { /* as above */ }
}

interface Guest { person: Person; link: HubLink<FireMsg>; lostAt: number | null; /** When its latest rockets came. */ said: number[] }

export class HostParty extends Party {
  private guests: Guest[] = []
  private self: Person
  private timer: ReturnType<typeof setInterval>

  constructor(me: { id: string; name: string; code: string }, private hub: PeerHub<FireMsg>, size: Size) {
    super(me.id, me.code)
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
    this.timer = setInterval(() => this.beat(), BEAT_MS)
  }

  close() {
    super.close()
    clearInterval(this.timer)
    this.hub.broadcast({ k: 'end' })
    this.hub.close()
  }
  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    this.self = { ...this.self, phase }
    this.list()
  }
  resize(size: Size) {
    this.size = size
    this.list()
  }
  protected say(r: Rocket) { this.tell({ k: 'up', r: wire(r) }) }
  private tell(m: FireMsg, but?: Guest) { this.guests.forEach((g) => { if (g !== but) g.link.send(m) }) }

  private hear(link: HubLink<FireMsg>, m: FireMsg) {
    if (m.k === 'join') return this.join(link, m)
    const guest = this.guests.find((g) => g.link === link)
    if (!guest) return
    guest.lostAt = null
    if (m.k === 'bye') this.left(guest)
    else if (m.k === 'phase') {
      if (!isPhase(m.phase) || m.phase === guest.person.phase) return
      guest.person = { ...guest.person, phase: m.phase }
      this.list()
    } else if (m.k === 'up') {
      const now = Date.now()
      guest.said = guest.said.filter((t) => now - t < 1000)
      const r = guest.said.length < A_SECOND ? rocketOf(m.r) : null
      if (!r) return
      guest.said.push(now)
      this.show(r)
      // What goes on to the others is what was understood, not what was sent.
      this.tell({ k: 'up', r: wire(r) }, guest)
    }
  }
  private join(link: HubLink<FireMsg>, m: { id: string; name: string }) {
    if (typeof m.id !== 'string' || !m.id || m.id === this.me) return
    const guest = this.guests.find((g) => g.person.id === m.id)
    if (guest) {
      const old = guest.link
      Object.assign(guest, { link, lostAt: null })
      if (old !== link) this.hub.drop(old)
    } else {
      if (this.guests.length >= MAX_PEOPLE - 1) return link.send({ k: 'full' })
      const color = PERSON_COLORS.findIndex((_, c) => c > 0 && this.guests.every((g) => g.person.color !== c))
      this.guests.push({ person: { id: m.id, name: tidyName(m.name) || 'Khách', color, phase: 'away' }, link, lostAt: null, said: [] })
    }
    this.list()
  }
  private left(guest: Guest) {
    this.guests = this.guests.filter((g) => g !== guest)
    this.list()
  }
  private list() {
    this.people = [this.self, ...this.guests.map((g) => g.person)]
    this.who()
    this.changed()
  }
  private who() { this.tell({ k: 'who', people: this.people, size: this.size }) }
  private beat() {
    this.guests.filter((g) => g.lostAt && Date.now() - g.lostAt > DROP_MS).forEach((g) => {
      this.hub.drop(g.link)
      this.left(g)
    })
    this.who()
  }
}

export class GuestParty extends Party {
  line: Line = 'dialing'
  private name: string
  private caller: Caller<FireMsg>
  private timer: ReturnType<typeof setInterval>

  constructor(me: { id: string; name: string; code: string }, open: () => PeerLink<FireMsg>) {
    super(me.id, me.code)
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
    this.timer = setInterval(() => { if (this.caller.tick()) this.caller.send({ k: 'phase', phase: this.phase }) }, BEAT_MS)
  }
  close() {
    super.close()
    clearInterval(this.timer)
    this.caller.send({ k: 'bye' })
    this.caller.close()
  }
  see(phase: Phase) {
    if (phase === this.phase) return
    this.phase = phase
    this.caller.send({ k: 'phase', phase })
  }
  protected say(r: Rocket) { if (this.line === 'live') this.caller.send({ k: 'up', r: wire(r) }) }

  private hear(m: FireMsg) {
    if (m.k === 'up') {
      const r = rocketOf(m.r)
      if (r) this.show(r)
    }
    else if (m.k === 'who') {
      if (!Array.isArray(m.people) || !Object.keys(SIZES).includes(m.size)) return
      this.people = m.people.slice(0, MAX_PEOPLE).flatMap((p) => (p && typeof p.id === 'string' && !!PERSON_COLORS[p.color] && isPhase(p.phase) ? [{ id: p.id, name: tidyName(p.name), color: p.color, phase: p.phase }] : []))
      this.size = m.size
      if (this.line !== 'live') {
        this.caller.live()
        this.line = 'live'
        this.silent = false
        this.caller.send({ k: 'phase', phase: this.phase })
      }
      this.changed()
    } else if (m.k === 'end' || m.k === 'full') {
      this.people = []
      this.caller.end(m.k === 'end' ? 'over' : 'full')
    }
  }
}

const signal = (code: string): SignalChannel => (online ? supabaseSignal(`ar-phao-hoa-${code}`) : localSignal(`ar-phao-hoa-${code}`))
export function enterParty(seat: Seat, name: string, size: Size): Party {
  const me = { id: seat.id, code: seat.code, name }
  return seat.host ? new HostParty(me, openHub<FireMsg>(signal(seat.code), { maxPeers: MAX_PEOPLE * 2 }), size) : new GuestParty(me, () => openLink<FireMsg>('guest', signal(seat.code)))
}
