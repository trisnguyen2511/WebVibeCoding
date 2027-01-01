// Xây Khối AR — building together. Every phone has scanned the same sheet, so a cell number means the same spot in the
// room to everybody: only cells and camera positions travel, never pictures.
//
// The host's phone owns the building. Changes get a running number (`rev`) in the order the host accepted them. A guest
// shows its own changes at once and lays them over the host's world until the host has answered. Whoever misses a number
// asks for the whole building again, so a bad connection can delay things but not make two phones disagree for good.
import { isSize, MAX_BLOCKS, pack, unpack, type Size, type World } from './world'
import { applied, fitting, isChange, MAX_PEOPLE, NONE, Site, tidyName, type Change, type Friend, type Line, type Look, type Person, type Phase } from './site'
import type { HubLink, PeerHub, PeerLink } from '../p2p'

/** Changes as plain numbers: key, from, to, key, from, to … */
type Flat = number[]
type Spot = [string, ...number[]]

export type Msg =
  // guest → host
  | { k: 'join'; id: string; name: string }
  | { k: 'try'; n: number; e: Flat }
  | { k: 'see'; phase: Phase; s: number[] | null }
  | { k: 'again' }
  // host → guest
  | { k: 'world'; rev: number; size: Size; part: number; parts: number; b: number[] }
  | { k: 'set'; rev: number; e: Flat; by: string; n: number }
  /** Number n has been dealt with, whatever became of it. */
  | { k: 'done'; n: number }
  | { k: 'beat'; rev: number; people: Person[] }
  | { k: 'eyes'; all: Spot[] }
  | { k: 'full' }
  | { k: 'end' }

/** Blocks per message: well under what a data channel takes in one go. */
const PART = 600
/** More changes than this at once (sample house, clear): send the building instead. */
const MANY = 200
const BEAT_MS = 2000
/** How often positions are sent: ten a second look fluent once smoothed. */
const LOOK_MS = 100
const IDLE_LOOK_MS = 1000
/** A guest gone this long loses its place in the list; coming back later is fine. */
const DROP_MS = 20000
const RETRY_MS = 2000
const REDIAL_MS = 3000

const flat = (changes: readonly Change[]): Flat => changes.flatMap((c) => [c.key, c.from, c.to])
function unflat(raw: unknown): Change[] {
  const out: Change[] = []
  if (!Array.isArray(raw)) return out
  for (let i = 0; i + 2 < raw.length && out.length < MAX_BLOCKS; i += 3) {
    const c = { key: raw[i], from: raw[i + 1], to: raw[i + 2] } as Change
    if (isChange(c)) out.push(c)
  }
  return out
}

const round = (v: number) => Math.round(v * 1000) / 1000
const spotOf = ({ p, d, cell }: Look): number[] => [...p.map(round), ...d.map(round), cell ?? NONE]
function lookOf(s: unknown): Look | null {
  if (!Array.isArray(s) || s.length !== 7 || !s.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e8)) return null
  return { p: [s[0], s[1], s[2]], d: [s[3], s[4], s[5]], cell: s[6] === NONE ? null : s[6] }
}
const isPhase = (v: unknown): v is Phase => v === 'away' || v === 'scan' || v === 'build'

// ── Host ──────────────────────────────────────────────────────

interface Guest { person: Person; link: HubLink<Msg>; look: Look | null; seen: Set<number>; lostAt: number | null }

export class HostSite extends Site {
  readonly code: string
  private rev = 1
  private me: Person
  private guests = new Map<string, Guest>()
  private look: Look | null = null
  private dirty = false
  private timers: ReturnType<typeof setInterval>[]

  constructor(from: { size: Size; blocks: World }, me: { id: string; name: string; code: string }, private hub: PeerHub<Msg>) {
    super(from)
    this.code = me.code
    this.me = { id: me.id, name: tidyName(me.name) || 'Chủ phòng', color: 0, phase: 'away' }
    this.people = [this.me]
    hub.onPeer((link) => {
      link.onMessage((m) => this.hear(link, m))
      link.onStatus((s) => {
        const guest = this.guestOn(link)
        if (!guest) return
        if (s === 'closed') this.remove(guest)
        else guest.lostAt = s === 'lost' ? Date.now() : null
      })
    })
    this.timers = [setInterval(() => this.beat(), BEAT_MS), setInterval(() => this.sendEyes(), LOOK_MS)]
  }

  edit(changes: readonly Change[]): Change[] { return this.accept(changes, this.me.id, 0) }

  setSize(size: Size) {
    super.setSize(size)
    this.rev++
    this.sendWorld()
  }

  see(phase: Phase, look: Look | null) {
    this.look = look
    this.dirty = true
    if (phase !== this.me.phase) {
      this.me = { ...this.me, phase }
      this.list()
    }
  }

  friends(): Friend[] { return Array.from(this.guests.values(), (g) => ({ ...g.person, look: g.look })) }

  close() {
    super.close()
    this.timers.forEach(clearInterval)
    this.hub.broadcast({ k: 'end' })
    this.hub.close()
  }

  private accept(changes: readonly Change[], by: string, n: number): Change[] {
    const good = super.edit(changes)
    if (good.length) {
      this.rev++
      if (good.length > MANY) this.sendWorld()
      else this.hub.broadcast({ k: 'set', rev: this.rev, e: flat(good), by, n })
    }
    return good
  }

  private guestOn(link: HubLink<Msg>) { return Array.from(this.guests.values()).find((g) => g.link === link) }

  private hear(link: HubLink<Msg>, m: Msg) {
    if (m.k === 'join') return this.join(link, m)
    const guest = this.guestOn(link)
    if (!guest) return
    guest.lostAt = null
    if (m.k === 'again') this.sendWorld(link)
    else if (m.k === 'see') {
      guest.look = lookOf(m.s)
      this.moves++
      this.dirty = true
      if (isPhase(m.phase) && m.phase !== guest.person.phase) {
        guest.person = { ...guest.person, phase: m.phase }
        this.list()
      }
    } else if (m.k === 'try' && typeof m.n === 'number') {
      const known = guest.seen.has(m.n)
      guest.seen.add(m.n)
      // Said twice because our answer got lost: do not do it twice. Guests only change a block or so at a time.
      const good = known ? [] : this.accept(unflat(m.e).slice(0, MANY), guest.person.id, m.n)
      if (!good.length) link.send({ k: 'done', n: m.n })
    }
  }

  private join(link: HubLink<Msg>, m: { id: string; name: string }) {
    if (typeof m.id !== 'string' || !m.id || m.id === this.me.id) return
    let guest = this.guests.get(m.id)
    if (guest && guest.link !== link) {
      // The same phone on a fresh connection.
      const old = guest.link
      guest.link = link
      guest.lostAt = null
      this.hub.drop(old)
    } else if (!guest) {
      const taken = new Set(this.people.map((p) => p.color))
      const color = Array.from({ length: MAX_PEOPLE }, (_, i) => i).find((i) => !taken.has(i))
      if (color === undefined) return link.send({ k: 'full' })
      guest = { person: { id: m.id, name: tidyName(m.name) || `Bạn ${color}`, color, phase: 'away' }, link, look: null, seen: new Set(), lostAt: null }
      this.guests.set(m.id, guest)
    }
    this.sendWorld(link)
    this.list()
  }

  private remove(guest: Guest) {
    this.guests.delete(guest.person.id)
    this.moves++
    this.list()
  }

  /** Someone came, left, or went from scanning to building. */
  private list() {
    this.people = [this.me, ...Array.from(this.guests.values(), (g) => g.person)]
    this.hub.broadcast({ k: 'beat', rev: this.rev, people: this.people })
    this.changed()
  }

  private beat() {
    for (const g of Array.from(this.guests.values())) {
      if (g.lostAt && Date.now() - g.lostAt > DROP_MS) {
        this.remove(g)
        this.hub.drop(g.link)
      }
    }
    if (this.guests.size) this.hub.broadcast({ k: 'beat', rev: this.rev, people: this.people })
  }

  private sendEyes() {
    if (!this.dirty || !this.guests.size) return
    this.dirty = false
    const all: Spot[] = this.look ? [[this.me.id, ...spotOf(this.look)]] : []
    this.guests.forEach((g, id) => { if (g.look) all.push([id, ...spotOf(g.look)]) })
    this.hub.broadcast({ k: 'eyes', all }, { fast: true, key: 'eyes' })
  }

  private sendWorld(to?: HubLink<Msg>) {
    const all = pack(this.world)
    const parts = Math.max(1, Math.ceil(all.length / (PART * 2)))
    for (let part = 0; part < parts; part++) {
      const m: Msg = { k: 'world', rev: this.rev, size: this.size, part, parts, b: all.slice(part * PART * 2, (part + 1) * PART * 2) }
      if (to) to.send(m)
      else this.hub.broadcast(m)
    }
  }
}

// ── Guest ─────────────────────────────────────────────────────

export class GuestSite extends Site {
  readonly code: string
  readonly boss = false
  line: Line = 'dialing'
  private me: { id: string; name: string }
  private link: PeerLink<Msg> | null = null
  /** The host's world, without what this phone did and the host has not seen. */
  private base: World = new Map()
  private rev = 0
  private parts = new Map<number, number[]>()
  private partsRev = 0
  private waiting = new Map<number, { changes: Change[]; at: number }>()
  /** Not from 1: after a reload the host still remembers the old numbers. */
  private n = Date.now() % 1e9
  private looks = new Map<string, Look>()
  private phase: Phase = 'away'
  private look: Look | null = null
  private lookedAt = 0
  private askedAt = 0
  private joinedAt = 0
  private dialedAt = 0
  private lostAt: number | null = null
  private redial: ReturnType<typeof setTimeout> | undefined
  private timer: ReturnType<typeof setInterval>

  constructor(size: Size, me: { id: string; name: string; code: string }, private open: () => PeerLink<Msg>) {
    super({ size, blocks: new Map() })
    this.code = me.code
    this.me = { id: me.id, name: tidyName(me.name) }
    this.dial()
    this.timer = setInterval(() => this.tick(), 500)
  }

  edit(changes: readonly Change[]): Change[] {
    const good = fitting(this.world, changes)
    if (!good.length) return good
    const n = ++this.n
    this.waiting.set(n, { changes: good, at: Date.now() })
    this.link?.send({ k: 'try', n, e: flat(good) })
    this.show()
    return good
  }

  setSize() { /* the host decides */ }

  see(phase: Phase, look: Look | null) {
    const turned = phase !== this.phase
    this.phase = phase
    this.look = look
    if (turned || Date.now() - this.lookedAt >= (phase === 'build' ? LOOK_MS : IDLE_LOOK_MS)) this.sendLook()
  }

  friends(): Friend[] { return this.people.filter((p) => p.id !== this.me.id).map((p) => ({ ...p, look: this.looks.get(p.id) ?? null })) }

  close() {
    super.close()
    clearInterval(this.timer)
    clearTimeout(this.redial)
    const old = this.link
    this.link = null
    old?.close()
  }

  protected keep() { /* somebody else's house: what this phone has saved stays */ }

  private sendLook() {
    this.lookedAt = Date.now()
    this.link?.send({ k: 'see', phase: this.phase, s: this.look && spotOf(this.look) }, { fast: this.phase === 'build', key: 'see' })
  }

  private dial() {
    const link = this.open()
    this.link = link
    this.dialedAt = Date.now()
    this.lostAt = null
    link.onMessage((m) => { if (this.link === link) this.hear(m) })
    link.onStatus((s) => {
      if (this.link !== link || this.line === 'over' || this.line === 'full') return
      if (s === 'open' || s === 'relay') this.join()
      else if (s === 'lost') {
        this.lostAt = Date.now()
        this.setLine('lost')
      } else if (s === 'closed') this.hangUp()
    })
  }

  /** Drops the dead connection and tries a fresh one; the old channel needs a moment to go away. */
  private hangUp() {
    const old = this.link
    // Forgotten before it is closed, or its "closed" would bring us back here.
    this.link = null
    this.lostAt = null
    old?.close()
    if (this.line === 'live') this.setLine('lost')
    clearTimeout(this.redial)
    this.redial = setTimeout(() => this.dial(), 800)
  }

  private join() {
    this.lostAt = null
    this.joinedAt = Date.now()
    this.link?.send({ k: 'join', ...this.me })
  }

  private setLine(line: Line) {
    if (this.line === line) return
    this.line = line
    this.changed()
  }

  private tick() {
    const now = Date.now()
    if (this.line === 'over' || this.line === 'full') return
    const status = this.link?.status
    if (this.lostAt && now - this.lostAt > REDIAL_MS) return this.hangUp()
    const silent = this.line === 'dialing' && now - this.dialedAt > 10000
    if (silent !== this.silent) {
      this.silent = silent
      this.changed()
    }
    if (status !== 'open' && status !== 'relay') return
    // Over the detour through the server a message can get lost: say again whatever has not been answered.
    if (this.line !== 'live') {
      if (now - this.joinedAt > RETRY_MS) this.join()
      return
    }
    this.waiting.forEach((w, n) => {
      if (now - w.at < RETRY_MS) return
      w.at = now
      this.link?.send({ k: 'try', n, e: flat(w.changes) })
    })
    if (now - this.lookedAt > IDLE_LOOK_MS) this.sendLook()
  }

  private hear(m: Msg) {
    if (m.k === 'world') {
      if (m.rev !== this.partsRev) this.parts.clear()
      this.partsRev = m.rev
      this.parts.set(m.part, Array.isArray(m.b) ? m.b : [])
      if (this.parts.size < m.parts) return
      const all = Array.from({ length: m.parts }, (_, i) => this.parts.get(i) ?? []).flat()
      this.parts.clear()
      this.base = unpack(all)
      this.rev = m.rev
      if (isSize(m.size)) this.size = m.size
      this.line = 'live'
      this.silent = false
      this.show()
      this.sendLook()
    } else if (m.k === 'set') {
      if (m.by === this.me.id) this.waiting.delete(m.n)
      if (m.rev === this.rev + 1) {
        this.base = applied(this.base, unflat(m.e))
        this.rev = m.rev
      } else if (m.rev > this.rev) this.again()
      this.show()
    } else if (m.k === 'done') {
      if (this.waiting.delete(m.n)) this.show()
    } else if (m.k === 'beat') {
      if (Array.isArray(m.people)) {
        this.people = m.people.flatMap((p) => (p && typeof p.id === 'string' && Number.isInteger(p.color) && isPhase(p.phase) ? [{ id: p.id, name: tidyName(p.name), color: p.color, phase: p.phase }] : []))
        this.moves++
      }
      if (m.rev !== this.rev) this.again()
      this.changed()
    } else if (m.k === 'eyes') {
      this.looks.clear()
      for (const [id, ...s] of Array.isArray(m.all) ? m.all : []) {
        const look = lookOf(s)
        if (look) this.looks.set(id, look)
      }
      this.moves++
    } else if (m.k === 'end' || m.k === 'full') {
      this.looks.clear()
      this.people = []
      this.setLine(m.k === 'end' ? 'over' : 'full')
    }
  }

  private again() {
    if (Date.now() - this.askedAt < 1000) return
    this.askedAt = Date.now()
    this.link?.send({ k: 'again' })
  }

  /** The host's world with this phone's unanswered changes on top. */
  private show() {
    let world = this.base
    this.waiting.forEach(({ changes }) => { world = applied(world, fitting(world, changes)) })
    this.world = world
    this.changed()
  }
}
