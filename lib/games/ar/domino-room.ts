// Domino Quanh Phòng — friends on one floor. Everybody builds at once; the host's floor is the true one. Every phone tells
// what has changed on its own floor since it last said so, the host passes it on, and once a second a checksum finds out
// whether anybody has missed something. A push sends the whole layout, and every phone lets it fall by itself.
import { localSignal, openHub, openLink, supabaseSignal, type HubLink, type PeerHub, type PeerLink, type SignalChannel } from '../p2p'
import { Caller } from './caller'
import { COLORS, free, KINDS, MOST, type Piece } from './domino'
import { FAR, SEATS, SIZES, Yard, type Mates, type Size } from './domino-yard'
import { online, type Seat } from './seat'
import { MAX_PEOPLE, PERSON_COLORS, tidyName, type Line, type Person, type Phase } from './site'

/** id, kind (one more than there are: a domino white in front), x, z, yaw, colour. */
export type Wire = [number, number, number, number, number, number]
interface Edit { add: Wire[]; gone: number[] }
export type DominoMsg =
  // guest → host
  | { k: 'join'; id: string; name: string; /** Another one after a reload: its edits are counted anew. */ s: number }
  | { k: 'phase'; phase: Phase }
  | ({ k: 'mine'; n: number } & Edit)
  | { k: 'spot'; at: [number, number] }
  | { k: 'push' }
  | { k: 'need' }
  | { k: 'bye' }
  // host → guest
  | { k: 'who'; people: Person[]; size: Size; /** Edits of yours that got here. */ n: number; sum: number; g: number; down: boolean }
  | ({ k: 'edit' } & Edit)
  | { k: 'all'; list: Wire[]; g: number; down: boolean }
  | { k: 'spots'; list: [number, number, number][] }
  | { k: 'end' }
  | { k: 'full' }
  // both
  | { k: 'again'; g: number }

const TICK_MS = 130
const BEAT_MS = 1000
/** Away this long: the others need not wait. */
const DROP_MS = 20000
/** A finger not heard of for this long has been lifted. */
const SPOT_MS = 600
/** Each builds in a colour of their own to begin with, the one nearest to their name's. */
const BRUSH = [2, 3, 4, 6, 1, 0]

// A JSON trip turns -0 into 0.
const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0
const wire = (p: Piece): Wire => [p.id, p.secret ? KINDS.length : KINDS.indexOf(p.kind), p.x, p.z, p.yaw, p.color]
const piece = ([id, kind, x, z, yaw, color]: Wire): Piece => ({ id, kind: KINDS[kind] ?? 'quan', x, z, yaw, color, ...(kind === KINDS.length && { secret: true }) })
const isId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0
const isWire = (w: unknown): w is Wire => Array.isArray(w) && w.length === 6 && w.every((v) => typeof v === 'number' && Number.isFinite(v)) && isId(w[0]) && (!!KINDS[w[1]] || w[1] === KINDS.length) && Math.abs(w[2]) <= FAR && Math.abs(w[3]) <= FAR && !!COLORS[w[5]]
const wires = (v: unknown): Wire[] => (Array.isArray(v) ? v.slice(0, MOST).filter(isWire) : [])
const idsOf = (v: unknown): number[] => (Array.isArray(v) ? v.slice(0, MOST * 2).filter(isId) : [])
const isPhase = (p: unknown): p is Phase => p === 'away' || p === 'scan' || p === 'build'
const isSpot = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Math.abs(n) <= FAR * 2)

/** What a floor looked like when it was last talked about. */
class Known {
  private was = new Map<number, string>()
  reset(list: readonly Wire[]) { this.was = new Map(list.map((w) => [w[0], w.join()])) }
  learn({ add, gone }: Edit) {
    gone.forEach((id) => this.was.delete(id))
    add.forEach((w) => this.was.set(w[0], w.join()))
  }
  /** What is different now. */
  news(pieces: readonly Piece[]): Edit | null {
    const edit: Edit = { add: [], gone: [] }
    const here = new Set<number>()
    for (const p of pieces) {
      // Exactly what goes out, or the same row would fall differently over there.
      p.x = r3(p.x)
      p.z = r3(p.z)
      p.yaw = r3(p.yaw)
      here.add(p.id)
      const w = wire(p)
      if (this.was.get(p.id) !== w.join()) edit.add.push(w)
    }
    this.was.forEach((_, id) => { if (!here.has(id)) edit.gone.push(id) })
    if (!edit.add.length && !edit.gone.length) return null
    this.learn(edit)
    return edit
  }
}
export const sumOf = (pieces: readonly Piece[]) => pieces.reduce((n, p) => {
  let h = pieces.length
  for (const v of wire(p)) h = Math.imul(h ^ Math.round(v * 1000), 0x9e3779b1) ^ (h >>> 15)
  return (n + h) | 0
}, 0)

/** A friend's finger on the floor. */
export interface Hand { id: string; name: string; color: string; x: number; z: number }

export abstract class Floor implements Mates {
  line: Line = 'live'
  silent = false
  people: Person[] = []
  size: Size = 'ban'
  readonly yard: Yard
  hands: Hand[] = []
  /** Counts the pushes. */
  protected g = 0
  protected phase: Phase = 'away'
  protected known = new Known()
  protected spot: [number, number] | null = null
  private ears = new Set<() => void>()

  constructor(readonly me: string, readonly code: string | null, readonly boss: boolean, before: readonly Omit<Piece, 'id'>[] = []) {
    this.yard = new Yard(null, before)
  }
  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  protected changed() { this.ears.forEach((f) => f()) }

  /** Where my finger is, for every picture. */
  point(at: { x: number; z: number } | null) { this.spot = at && Math.hypot(at.x, at.z) < FAR ? [r3(at.x), r3(at.z)] : null }
  abstract see(phase: Phase): void
  abstract push(): void
  abstract again(): void
  close() { this.ears.clear() }

  /** Who has put down how many, most first. */
  get shares(): { name: string; count: number }[] {
    return this.people.map((p) => ({ name: p.id === this.me ? 'Bạn' : p.name, count: this.yard.pieces.filter((q) => q.kind === 'quan' && q.id % SEATS === p.color).length })).filter((s) => s.count).sort((a, b) => b.count - a.count)
  }
  protected show(list: readonly [number, number, number][]) {
    this.hands = list.flatMap(([color, x, z]): Hand[] => {
      const p = this.people.find((o) => o.color === color)
      return p && p.id !== this.me ? [{ id: p.id, name: p.name, color: PERSON_COLORS[color], x, z }] : []
    })
  }
}

/** Nobody else here. */
export class NoFriends extends Floor {
  constructor() { super('me', null, true) }
  see() { /* nobody to tell */ }
  push() { this.yard.start() }
  again() { this.yard.stand() }
}

interface Guest { person: Person; link: HubLink<DominoMsg>; lostAt: number | null; s: number; n: number; spot: [number, number] | null; spotAt: number }

export class HostFloor extends Floor {
  private guests: Guest[] = []
  private self: Person
  private down = false
  private timer: ReturnType<typeof setInterval>
  private beatTimer: ReturnType<typeof setInterval>

  constructor(me: { id: string; name: string; code: string }, private hub: PeerHub<DominoMsg>, size: Size, before: readonly Omit<Piece, 'id'>[] = []) {
    super(me.id, me.code, true, before)
    this.size = size
    this.yard.mates = this
    this.yard.color = BRUSH[0]
    this.known.news(this.yard.pieces)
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
  resize(size: Size) {
    this.size = size
    this.list()
  }

  push() {
    this.flush()
    if (!this.yard.first || this.down) return
    this.g++
    this.down = true
    this.yard.start()
    this.all(this.guests)
  }
  again() {
    this.down = false
    this.yard.stand()
    this.tell({ k: 'again', g: this.g })
  }

  private tell(m: DominoMsg, but?: Guest) { this.guests.forEach((g) => { if (g !== but) g.link.send(m) }) }
  private all(to: readonly Guest[]) {
    const list = this.yard.pieces.map(wire)
    to.forEach((g) => g.link.send({ k: 'all', list, g: this.g, down: this.down }))
  }
  private flush() {
    const edit = this.known.news(this.yard.pieces)
    if (edit) this.tell({ k: 'edit', ...edit })
  }

  private tick() {
    this.flush()
    const now = Date.now()
    const list: [number, number, number][] = this.spot ? [[0, ...this.spot]] : []
    for (const g of this.guests) if (g.spot && now - g.spotAt < SPOT_MS) list.push([g.person.color, ...g.spot])
    this.show(list)
    if (list.length && this.guests.length) this.hub.broadcast({ k: 'spots', list }, { fast: true, key: 'spots' }, this.guests.map((g) => g.link))
  }

  private hear(link: HubLink<DominoMsg>, m: DominoMsg) {
    if (m.k === 'join') return this.join(link, m)
    const guest = this.guests.find((g) => g.link === link)
    if (!guest) return
    guest.lostAt = null
    if (m.k === 'bye') this.left(guest)
    else if (m.k === 'phase') {
      if (!isPhase(m.phase) || m.phase === guest.person.phase) return
      guest.person = { ...guest.person, phase: m.phase }
      this.list()
    } else if (m.k === 'mine') {
      // In order, each once: what is missing is said again.
      if (m.n !== guest.n + 1) return
      guest.n = m.n
      this.take(guest, wires(m.add), idsOf(m.gone))
    } else if (m.k === 'spot') {
      if (isSpot(m.at)) Object.assign(guest, { spot: m.at, spotAt: Date.now() })
    } else if (m.k === 'push') this.push()
    else if (m.k === 'again') { if (m.g === this.g && this.down) this.again() } else if (m.k === 'need') this.all([guest])
  }

  /** Two may have gone for the same spot: the second one is too late. */
  private take(guest: Guest, add: Wire[], gone: number[]) {
    this.flush()
    const out = new Set([...gone, ...add.map((w) => w[0])])
    const there = this.yard.pieces.filter((p) => !out.has(p.id))
    const ok: Wire[] = []
    const late: number[] = []
    for (const w of add) {
      const p = piece(w)
      if (there.length < MOST && free(there, p.x, p.z, p.kind)) { there.push(p); ok.push(w) } else late.push(p.id)
    }
    const edit: Edit = { add: ok, gone: [...gone, ...late] }
    this.yard.merge(ok.map(piece), edit.gone)
    this.known.learn(edit)
    this.tell({ k: 'edit', ...edit }, guest)
    if (late.length) guest.link.send({ k: 'edit', add: [], gone: late })
  }

  private join(link: HubLink<DominoMsg>, m: { id: string; name: string; s: number }) {
    if (typeof m.id !== 'string' || !m.id || m.id === this.me) return
    let guest = this.guests.find((g) => g.person.id === m.id)
    if (guest) {
      const old = guest.link
      Object.assign(guest, { link, lostAt: null })
      if (guest.s !== m.s) Object.assign(guest, { s: m.s, n: 0 })
      if (old !== link) this.hub.drop(old)
    } else {
      if (this.guests.length >= MAX_PEOPLE - 1) return link.send({ k: 'full' })
      const color = PERSON_COLORS.findIndex((_, c) => c > 0 && this.guests.every((g) => g.person.color !== c))
      guest = { person: { id: m.id, name: tidyName(m.name) || 'Khách', color, phase: 'away' }, link, lostAt: null, s: m.s, n: 0, spot: null, spotAt: 0 }
      this.guests.push(guest)
    }
    this.flush()
    this.list()
    this.all([guest])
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
  private who() {
    const sum = sumOf(this.yard.pieces)
    this.guests.forEach((g) => g.link.send({ k: 'who', people: this.people, size: this.size, n: g.n, sum, g: this.g, down: this.down }))
  }
  private beat() {
    this.guests.filter((g) => g.lostAt && Date.now() - g.lostAt > DROP_MS).forEach((g) => {
      this.hub.drop(g.link)
      this.left(g)
    })
    this.flush()
    this.who()
  }
}

export class GuestFloor extends Floor {
  line: Line = 'dialing'
  private name: string
  private caller: Caller<DominoMsg>
  private timer: ReturnType<typeof setInterval>
  private beatTimer: ReturnType<typeof setInterval>
  private readonly s = Math.floor(Math.random() * 2 ** 31)
  private n = 0
  /** Said, but the host has not said it got here. */
  private pending: { n: number; edit: Edit; at: number }[] = []
  private odd = 0
  private painted = false

  constructor(me: { id: string; name: string; code: string }, open: () => PeerLink<DominoMsg>) {
    super(me.id, me.code, false)
    this.yard.mates = this
    this.name = tidyName(me.name)
    this.caller = new Caller(open, {
      hello: () => ({ k: 'join', id: this.me, name: this.name, s: this.s }),
      hear: (m) => this.hear(m),
      turned: () => {
        this.line = this.caller.line
        this.silent = this.caller.silent
        this.changed()
      },
    })
    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.beatTimer = setInterval(() => { if (this.caller.tick()) this.caller.send({ k: 'phase', phase: this.phase }) }, BEAT_MS)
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

  // With nobody to ask, the floor is one's own.
  push() {
    if (this.line !== 'live') return this.yard.start()
    this.flush()
    this.caller.send({ k: 'push' })
  }
  again() {
    if (this.line !== 'live') return this.yard.stand()
    this.caller.send({ k: 'again', g: this.g })
  }

  private flush() {
    const edit = this.known.news(this.yard.pieces)
    if (!edit) return
    const next = { n: ++this.n, edit, at: Date.now() }
    this.pending.push(next)
    this.caller.send({ k: 'mine', n: next.n, ...edit })
  }
  private tick() {
    if (this.line !== 'live') return
    this.flush()
    if (this.spot) this.caller.send({ k: 'spot', at: this.spot }, { fast: true, key: 'spot' })
  }

  private hear(m: DominoMsg) {
    if (m.k === 'who') this.who(m)
    else if (m.k === 'edit') {
      const edit = { add: wires(m.add), gone: idsOf(m.gone) }
      this.yard.merge(edit.add.map(piece), edit.gone)
      this.known.learn(edit)
    } else if (m.k === 'all') {
      if (!Number.isInteger(m.g)) return
      const list = wires(m.list)
      // What I have done meanwhile stays; it is on its way.
      const mine = this.line === 'live' ? this.known.news(this.yard.pieces) : null
      if (mine) {
        this.pending.push({ n: ++this.n, edit: mine, at: 0 })
        this.caller.send({ k: 'mine', n: this.n, ...mine })
      }
      const fresh = m.g !== this.g || this.yard.stage === 'build'
      this.g = m.g
      this.known.reset(list)
      this.yard.merge(list.map(piece), [], true)
      if (m.down && fresh) this.yard.start()
      else if (!m.down && this.yard.stage !== 'build') this.yard.stand()
      for (const { edit } of this.pending) {
        this.yard.merge(edit.add.map(piece), edit.gone)
        this.known.learn(edit)
      }
    } else if (m.k === 'again') {
      if (m.g === this.g && this.yard.stage !== 'build') this.yard.stand()
    } else if (m.k === 'spots') {
      if (Array.isArray(m.list)) this.show(m.list.slice(0, MAX_PEOPLE).filter((o) => Array.isArray(o) && isSpot(o.slice(1))))
      clearTimeout(this.fade)
      this.fade = setTimeout(() => { this.hands = [] }, SPOT_MS)
    } else if (m.k === 'end' || m.k === 'full') {
      this.people = []
      this.hands = []
      this.caller.end(m.k === 'end' ? 'over' : 'full')
    }
  }
  private fade: ReturnType<typeof setTimeout> | undefined

  private who(m: DominoMsg & { k: 'who' }) {
    if (!Array.isArray(m.people) || !(m.size in SIZES) || !Number.isInteger(m.n)) return
    this.people = m.people.slice(0, MAX_PEOPLE).flatMap((p) => (p && typeof p.id === 'string' && !!PERSON_COLORS[p.color] && isPhase(p.phase) ? [{ id: p.id, name: tidyName(p.name), color: p.color, phase: p.phase }] : []))
    this.size = m.size
    const me = this.people.find((p) => p.id === this.me)
    if (me) {
      this.yard.seat = me.color
      if (!this.painted) this.yard.color = BRUSH[me.color]
      this.painted = true
    }
    if (this.line !== 'live') {
      this.caller.live()
      this.line = 'live'
      this.silent = false
      this.caller.send({ k: 'phase', phase: this.phase })
    }
    // The host was away and has forgotten what it once had from me.
    if (m.n < this.n && !this.pending.some((p) => p.n === m.n + 1)) { this.pending = []; this.n = m.n }
    this.pending = this.pending.filter((p) => p.n > m.n)
    const now = Date.now()
    for (const p of this.pending) if (now - p.at > BEAT_MS * 0.9) { p.at = now; this.caller.send({ k: 'mine', n: p.n, ...p.edit }) }
    const same = m.g === this.g && m.down === (this.yard.stage !== 'build') && m.sum === sumOf(this.yard.pieces)
    this.odd = same || this.pending.length || this.yard.busy ? 0 : this.odd + 1
    if (this.odd > 1) { this.odd = 0; this.caller.send({ k: 'need' }) }
    this.changed()
  }
}

const signal = (code: string): SignalChannel => (online ? supabaseSignal(`ar-domino-${code}`) : localSignal(`ar-domino-${code}`))
export function enterFloor(seat: Seat, name: string, size: Size, before: readonly Omit<Piece, 'id'>[]): Floor {
  const me = { id: seat.id, code: seat.code, name }
  return seat.host ? new HostFloor(me, openHub<DominoMsg>(signal(seat.code), { maxPeers: MAX_PEOPLE * 2 }), size, before) : new GuestFloor(me, () => openLink<DominoMsg>('guest', signal(seat.code)))
}
