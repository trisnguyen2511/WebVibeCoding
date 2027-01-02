// A room for a few phones: one host, the others talk to it. Two roads lead from phone to phone.
//
// The socket (room-socket.ts): everybody is on it, it is there within a second and gets through any router. Every
// message goes past the server, a few times a second, so it is not the quickest.
// Direct (WebRTC): phone to phone, over the same Wi-Fi a few thousandths of a second. Takes a while to set up, and some
// routers never let it happen.
//
// So a room starts on the socket straight away, looks for the direct road meanwhile, takes it once something has really
// come through, and is back on the socket two seconds after it goes dead. Neither the game nor the player has to wait
// for any of that. Messages that matter carry a number and are said again until the other side has confirmed them, so
// changing roads, a lost packet or a phone that was asleep loses nothing and repeats nothing.
//
// Same interface as the older p2p.ts (`PeerHub`, `PeerLink`): a game can move from one to the other.

import type { HubLink, LinkStatus, PeerHub, PeerLink, SendOptions } from './p2p'
import type { Parcel, RoomSocket } from './room-socket'

/**
 * `tu`: whatever works best. `wifi`: everybody is at home on one Wi-Fi, never stop trying to go direct, and only within
 * that Wi-Fi. `net`: all over the socket, for networks that make direct connections come and go.
 */
export type Road = 'tu' | 'wifi' | 'net'
export const ROADS: readonly Road[] = ['tu', 'wifi', 'net']
export const isRoad = (v: unknown): v is Road => ROADS.includes(v as Road)

const TICK_MS = 250
const HI_MS = 600
const PING_MS = { socket: 1000, direct: 500 }
/** Not heard for this long: the line is lost. It goes on trying, and is back as soon as anything arrives. */
const LOST_MS = 5000
/** The direct road is given up sooner: there is another one. */
const DIRECT_DEAD_MS = 2000
/** A phone busy for longer than this (starting the camera takes seconds) has not been listening: that is not silence. */
const ASLEEP_MS = 1200
/** A message that matters is said again when it has not been confirmed for this long. */
const AGAIN_MS = { socket: 700, direct: 1500 }
/** Silent for this long: perhaps it is this phone's socket that is dead. */
const REVIVE_MS = 3500
const REVIVE_EVERY_MS = 8000
/** Setting up the direct road may take this long, and is tried again after so many ms; the last one counts from then on. */
const DIRECT_TRY_MS = { tu: 12000, wifi: 6000, net: 0 }
const DIRECT_AGAIN: Record<'tu' | 'wifi', readonly number[]> = { tu: [6000, 20000, 60000], wifi: [3000, 6000] }
/** Characters in one go: a data channel takes 64 kB from any phone, the server 256 kB. */
const MOST = { link: 40000, parcel: 180000 }
/** So many messages waiting, and nobody is ever going to read them. */
const MOST_WAITING = 800
const HELD_MS = 15000
const STUN: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }]

/**
 * Ms between two parcels of one phone over the socket, with so many phones on it. Each parcel counts once for the sender
 * and once for every listener, and the server has had enough at about a hundred a second for everybody together.
 */
export const pace = (phones: number) => Math.max(90, phones * phones * 11)

/** [number, message, 1 if it is for the connection itself] */
type Entry = [number, unknown, 1?]
/** [number, key, message]: an older one than the last with that key is thrown away. */
type Quick = [number, string, unknown]
/** What one phone tells another, on either road. `a`: everything up to this number has arrived. `p`, `q`: ping, and its echo. */
export interface Words { m?: Entry[]; f?: Quick[]; a?: number; p?: number; q?: number; bye?: 1 }

interface Waiting { n: number; body: unknown; inner?: 1; size: number; at: number; road: 'socket' | 'direct' | null }
type Inner = { s: 'offer' | 'answer'; g: number; sdp: string } | { s: 'ice'; g: number; list: RTCIceCandidateInit[] } | { s: 'road'; road: Road }

const sizeOf = (v: unknown) => JSON.stringify(v)?.length ?? 0

/** One end of a line between two phones: what is waiting to be said, what has arrived, and the direct road. */
class End<T> {
  status: LinkStatus = 'connecting'
  /** What is sent now goes this way. */
  road: 'socket' | 'direct' = 'socket'
  rttMs: number | null = null
  private out: Waiting[] = []
  private quick: { n: number; key?: string; body: unknown; size: number }[] = []
  private said = 0
  private hurried = 0
  private got = 0
  private early = new Map<number, Entry>()
  private latest = new Map<string, number>()
  private owed = false
  private echo: number | null = null
  private heardAt = Date.now()
  private directAt = 0
  private tickedAt = Date.now()
  private pingAt = 0
  private bye = false
  private msgs = new Set<(m: T) => void>()
  private stats = new Set<(s: LinkStatus) => void>()
  // The direct road.
  private pc: RTCPeerConnection | null = null
  private main: RTCDataChannel | null = null
  private fast: RTCDataChannel | null = null
  private g = 0
  private triedAt = 0
  private failedAt = Date.now()
  private fails = 0
  /** When the direct road was taken. */
  private since = 0
  private ice: RTCIceCandidateInit[] = []
  private unplaced: RTCIceCandidateInit[] = []

  constructor(private host: boolean, public choice: Road, private hooks: {
    /** Something is waiting for the socket. */
    kick: () => void
    gone: () => void
    /** The line or its road is different. */
    turned: () => void
  }) {}

  onMessage = (cb: (m: T) => void) => { this.msgs.add(cb); return () => this.msgs.delete(cb) }
  onStatus = (cb: (s: LinkStatus) => void) => { this.stats.add(cb); return () => this.stats.delete(cb) }

  private turn(s: LinkStatus) {
    if (this.status === s || this.status === 'closed') return
    this.status = s
    this.stats.forEach((cb) => cb(s))
    this.hooks.turned()
  }

  /** The other side has answered for the first time. */
  begin() {
    this.heardAt = Date.now()
    this.turn(this.road === 'direct' ? 'open' : 'relay')
    this.flush()
  }

  send(body: T, o?: SendOptions) {
    if (this.status === 'closed') return
    if (o?.fast) {
      // Nobody is listening: by the time they are, it is old.
      if (this.status === 'lost' || this.status === 'connecting') return
      if (o.key) this.quick = this.quick.filter((q) => q.key !== o.key)
      this.quick.push({ n: ++this.hurried, key: o.key, body, size: sizeOf(body) })
    } else this.queue(body)
    this.flush()
  }
  private inner(body: Inner) {
    this.queue(body, 1)
    this.flush()
  }
  private queue(body: unknown, inner?: 1) {
    this.out.push({ n: ++this.said, body, inner, size: sizeOf(body), at: 0, road: null })
    if (this.out.length > MOST_WAITING) this.close()
  }

  private flush() {
    if (this.road === 'direct') this.overDirect()
    else this.hooks.kick()
  }

  /** Everything worth saying now, up to `most` characters; null if there is nothing. */
  take(road: 'socket' | 'direct', most: number): Words | null {
    const now = Date.now()
    const words: Words = {}
    let room = Math.min(most, MOST.link)
    for (const w of this.out) {
      if (w.road === road && now - w.at < Math.max(AGAIN_MS[road], (this.rttMs ?? 0) * 3)) continue
      // In order: what does not fit any more waits, and so does everything behind it.
      if (w.size > room && words.m) break
      room -= w.size + 12
      w.at = now
      w.road = road
      ;(words.m ??= []).push(w.inner ? [w.n, w.body, 1] : [w.n, w.body])
    }
    while (this.quick.length && (this.quick[0].size <= room || (!words.m && !words.f))) {
      const q = this.quick.shift()
      if (!q) break
      room -= q.size + 12
      ;(words.f ??= []).push([q.n, q.key ?? '', q.body])
    }
    if (now - this.pingAt >= PING_MS[road] - TICK_MS / 2) { words.p = now; this.pingAt = now }
    if (this.echo !== null) { words.q = this.echo; this.echo = null }
    if (this.bye) words.bye = 1
    if (!this.owed && !Object.keys(words).length) return null
    words.a = this.got
    this.owed = false
    return words
  }
  /** More than fitted into the last parcel. */
  get more() { const { road } = this; return this.quick.length > 0 || this.out.some((w) => w.road !== road) }

  hear(words: Words, road: 'socket' | 'direct') {
    if (this.status === 'closed') return
    const now = Date.now()
    this.heardAt = now
    if (road === 'direct') this.directAt = now
    if (typeof words.a === 'number') { const { a } = words; this.out = this.out.filter((w) => w.n > a) }
    if (typeof words.q === 'number' && words.q <= now) this.rttMs = Math.round(this.rttMs === null ? now - words.q : this.rttMs * 0.7 + (now - words.q) * 0.3)
    if (typeof words.p === 'number') this.echo = words.p
    if (this.status === 'lost') this.turn(this.road === 'direct' ? 'open' : 'relay')
    if (road === 'direct' && this.road === 'socket' && this.choice !== 'net') {
      // Something really came through: this is the road from now on.
      this.road = 'direct'
      this.rttMs = null
      this.since = now
      this.turn('open')
    }
    for (const e of Array.isArray(words.m) ? words.m : []) {
      if (!Array.isArray(e) || typeof e[0] !== 'number') continue
      this.owed = true
      if (e[0] > this.got && this.early.size < MOST_WAITING) this.early.set(e[0], e)
    }
    for (let e = this.early.get(this.got + 1); e; e = this.early.get(this.got + 1)) {
      this.early.delete(e[0])
      this.got = e[0]
      if (e[2]) void this.arrange(e[1] as Inner)
      else this.msgs.forEach((cb) => cb((e as Entry)[1] as T))
    }
    for (const [n, key, body] of Array.isArray(words.f) ? words.f : []) {
      if (n <= (this.latest.get(key) ?? 0) && key) continue
      this.latest.set(key, n)
      this.msgs.forEach((cb) => cb(body as T))
    }
    if (words.bye) return this.shut()
    if (this.owed || this.echo !== null) this.flush()
  }

  /** Every quarter of a second. True if the socket may be to blame for the silence. */
  tick(): boolean {
    if (this.status === 'closed') return false
    const now = Date.now()
    const slept = now - this.tickedAt - TICK_MS
    this.tickedAt = now
    if (slept > ASLEEP_MS) {
      // What was sent meanwhile is still waiting to be read.
      this.heardAt = Math.max(this.heardAt, now - 1000)
      this.directAt = Math.max(this.directAt, now - 500)
    }
    if (this.status === 'connecting') return true
    if (this.road === 'direct' && now - this.directAt > DIRECT_DEAD_MS) this.detour()
    if (now - this.heardAt > LOST_MS) this.turn('lost')
    if (this.pc && this.road === 'socket' && now - this.triedAt > DIRECT_TRY_MS[this.choice]) this.detour()
    if (this.host && !this.pc && this.choice !== 'net' && this.status !== 'lost') {
      const waits = DIRECT_AGAIN[this.choice]
      if (!this.fails || now - this.failedAt > waits[Math.min(this.fails, waits.length) - 1]) void this.offer()
    }
    if (now - this.pingAt >= PING_MS[this.road] || this.out.length) this.flush()
    return now - this.heardAt > REVIVE_MS
  }

  /** Host: everybody goes this way from now on. */
  choose(road: Road) {
    if (road === this.choice) return
    this.choice = road
    this.inner({ s: 'road', road })
    this.fails = 0
    if (road === 'net' || this.road === 'socket') this.detour()
    this.fails = 0
  }

  // ── The direct road ──

  private overDirect() {
    for (;;) {
      const main = this.main
      if (this.road !== 'direct' || main?.readyState !== 'open') return
      const words = this.take('direct', MOST.link)
      if (!words) return
      // Only what may get lost goes over the channel where things get lost.
      const by = !words.m && !words.bye && this.fast?.readyState === 'open' ? this.fast : main
      try { by.send(JSON.stringify(words)) } catch { return this.detour() }
      if (!this.more) return
    }
  }

  /** The direct road is not there, or no more: over the socket, at once. */
  private detour() {
    const { pc } = this
    const was = this.road
    this.pc = null
    this.main = null
    this.fast = null
    this.ice = []
    this.unplaced = []
    // One that held for a while deserves a quick second chance; one that comes and goes does not.
    if (was === 'direct' && Date.now() - this.since > HELD_MS) this.fails = 0
    if (pc) {
      pc.onicecandidate = null
      pc.onconnectionstatechange = null
      pc.close()
      this.fails++
      this.failedAt = Date.now()
    }
    this.road = 'socket'
    if (was === 'direct') {
      this.rttMs = null
      if (this.status === 'open') this.turn('relay')
      this.hooks.kick()
    }
  }

  private open(): RTCPeerConnection {
    const g = this.g
    const pc = new RTCPeerConnection({ iceServers: this.choice === 'wifi' ? [] : STUN })
    this.pc = pc
    this.triedAt = Date.now()
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate || this.pc !== pc) return
      if (!this.ice.length) setTimeout(() => {
        const list = this.ice.splice(0)
        if (this.pc === pc && list.length) this.inner({ s: 'ice', g, list })
      }, 80)
      this.ice.push(candidate.toJSON())
    }
    pc.onconnectionstatechange = () => { if (this.pc === pc && pc.connectionState === 'failed') this.detour() }
    return pc
  }
  private wire(pc: RTCPeerConnection, ch: RTCDataChannel) {
    if (ch.label === 'main') this.main = ch
    else this.fast = ch
    ch.onmessage = (e) => {
      if (this.pc !== pc) return
      try { this.hear(JSON.parse(e.data as string) as Words, 'direct') } catch { /* not ours */ }
    }
    // Knock: whoever hears it knows that this road works, and answers.
    ch.onopen = () => { if (this.pc === pc && ch.label === 'main') try { ch.send(JSON.stringify({ p: Date.now(), a: this.got } satisfies Words)) } catch { /* closed again */ } }
    ch.onclose = () => { if (this.pc === pc) this.detour() }
  }

  private async offer() {
    // Browsers built into other apps may not have it.
    if (typeof RTCPeerConnection === 'undefined') return
    this.g++
    const g = this.g
    try {
      const pc = this.open()
      this.wire(pc, pc.createDataChannel('main', { ordered: true }))
      this.wire(pc, pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }))
      await pc.setLocalDescription(await pc.createOffer())
      if (this.pc === pc) this.inner({ s: 'offer', g, sdp: pc.localDescription?.sdp ?? '' })
    } catch {
      if (this.g === g) this.detour()
    }
  }

  private async arrange(m: Inner) {
    if (m.s === 'road') {
      if (isRoad(m.road)) this.choice = m.road
      if (m.road === 'net') this.detour()
      return this.hooks.turned()
    }
    if (typeof RTCPeerConnection === 'undefined') return
    if (m.s === 'offer' && !this.host) {
      if (this.choice === 'net') return
      this.detour()
      this.g = m.g
      try {
        const pc = this.open()
        pc.ondatachannel = (e) => this.wire(pc, e.channel)
        await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp })
        if (this.pc !== pc) return
        await pc.setLocalDescription(await pc.createAnswer())
        if (this.pc !== pc) return
        this.inner({ s: 'answer', g: m.g, sdp: pc.localDescription?.sdp ?? '' })
        await this.lateIce(pc)
      } catch {
        if (this.g === m.g) this.detour()
      }
    } else if (m.g === this.g && this.pc) {
      const { pc } = this
      try {
        if (m.s === 'answer') {
          await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp })
          await this.lateIce(pc)
        } else if (m.s === 'ice') {
          this.unplaced.push(...m.list)
          if (pc.remoteDescription) await this.lateIce(pc)
        }
      } catch {
        if (this.pc === pc) this.detour()
      }
    }
  }
  private async lateIce(pc: RTCPeerConnection) {
    for (const c of this.unplaced.splice(0)) await pc.addIceCandidate(c).catch(() => undefined)
  }

  /** Says goodbye, if anybody is listening. */
  close() {
    if (this.status === 'closed') return
    this.bye = true
    if (this.road === 'direct') this.overDirect()
    this.hooks.kick()
    this.shut()
  }
  private shut() {
    const { pc } = this
    this.pc = null
    // Goodbye first.
    if (pc) setTimeout(() => pc.close(), 150)
    this.turn('closed')
    this.hooks.gone()
  }
}

// ── What the screen shows ─────────────────────────────────────

export interface NetLook {
  host: boolean
  /** Chosen by the host. */
  choice: Road
  /** This phone is on the socket. */
  up: boolean
  /** The host may change it. */
  choose?: (road: Road) => void
  /** One per phone at the other end. */
  lines: { road: 'socket' | 'direct'; ms: number | null; lost: boolean }[]
}
let look: NetLook | null = null
let owner: object | null = null
const watchers = new Set<() => void>()
export const netLook = () => look
export const onNetLook = (cb: () => void) => { watchers.add(cb); return () => { watchers.delete(cb) } }
function show(who: object, next: NetLook | null) {
  if (next) owner = who
  else if (owner !== who) return
  // What is read on screen changes now and then, not with every ping.
  const calm = next && { ...next, lines: next.lines.map((l) => ({ ...l, ms: l.ms === null ? null : l.ms < 20 ? Math.max(1, l.ms) : Math.round(l.ms / 10) * 10 })) }
  if (JSON.stringify(calm) === JSON.stringify(look)) return
  look = calm
  watchers.forEach((cb) => cb())
}

const lineOf = (e: End<never> | End<unknown>) => ({ road: e.road, ms: e.rttMs, lost: e.status === 'lost' })
const newId = () => Math.random().toString(36).slice(2, 10)

/** Runs `run` soon after it is asked to, but never more often than `every()` ms. */
function pacer(every: () => number, run: () => void) {
  let last = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  return {
    kick: () => {
      if (timer) return
      timer = setTimeout(() => { timer = null; last = Date.now(); run() }, Math.max(4, last + every() - Date.now()))
    },
    now: () => { if (timer) clearTimeout(timer); timer = null; last = Date.now(); run() },
    stop: () => { if (timer) clearTimeout(timer) },
  }
}

// ── Guest ─────────────────────────────────────────────────────

export function openLine<T>(socket: RoomSocket): PeerLink<T> {
  const id = newId()
  const me = {}
  let hostId: string | null = null
  let phones = 2
  let hiAt = 0
  let revivedAt = Date.now()
  const end: End<T> = new End<T>(false, 'tu', { kick: () => post.kick(), gone: () => stop(), turned: () => paint() })
  const paint = () => show(me, end.status === 'closed' ? null : { host: false, choice: end.choice, up: socket.up, lines: hostId ? [lineOf(end as End<unknown>)] : [] })
  const post = pacer(() => pace(phones), () => {
    if (!hostId || (end.road === 'direct' && end.status !== 'closed') || !socket.up) return
    const f = end.take('socket', MOST.link)
    if (f) socket.send({ t: 'g', from: id, h: hostId, f })
    if (end.more && end.status !== 'closed') post.kick()
  })
  const hi = () => { hiAt = Date.now(); socket.send({ t: 'hi', from: id }) }
  socket.onUp(() => { if (!hostId) hi(); else post.kick(); paint() })
  socket.on((p) => {
    if (p.t === 'h' && p.from === hostId && hostId) {
      if (typeof p.n === 'number') phones = p.n
      const mine = (p.to as Record<string, Words> | undefined)?.[id]
      if (!mine) return
      const bodies = Array.isArray(p.b) ? p.b : []
      end.hear({ ...mine, m: mine.m?.map(([n, i, x]) => (x ? [n, bodies[i as number], x] : [n, bodies[i as number]]) as Entry), f: mine.f?.map(([n, k, i]) => [n, k, bodies[i as number]] as Quick) }, 'socket')
      return
    }
    if (p.to !== id) return
    if (p.t === 'yo' && !hostId && typeof p.from === 'string') {
      hostId = p.from
      if (isRoad(p.road)) end.choice = p.road
      if (typeof p.n === 'number') phones = p.n
      end.begin()
    } else if (p.t === 'full' || (p.t === 'who' && p.h === hostId)) end.close()
  })
  const timer = setInterval(() => {
    const now = Date.now()
    const silent = end.tick()
    if (end.status === 'closed') return
    if (!hostId && now - hiAt >= HI_MS) hi()
    if (silent && now - revivedAt > REVIVE_EVERY_MS) { revivedAt = now; socket.revive() }
    paint()
  }, TICK_MS)
  function stop() {
    clearInterval(timer)
    post.now()
    post.stop()
    setTimeout(() => socket.close(), 200)
    show(me, null)
  }
  paint()
  return {
    role: 'guest',
    get status() { return end.status },
    get rttMs() { return end.rttMs },
    send: (m, o) => end.send(m, o),
    onMessage: (cb) => end.onMessage(cb),
    onStatus: (cb) => end.onStatus(cb),
    close: () => end.close(),
  }
}

// ── Host ──────────────────────────────────────────────────────

export interface RoomHub<T> extends PeerHub<T> { choose(road: Road): void }

export function openRoom<T>(socket: RoomSocket, opts: { maxPeers?: number; road?: Road } = {}): RoomHub<T> {
  const id = newId()
  const me = {}
  const maxPeers = opts.maxPeers ?? 5
  let choice = opts.road ?? 'tu'
  let closed = false
  let revivedAt = Date.now()
  const ends = new Map<string, { end: End<T>; link: HubLink<T> }>()
  /** Closed a moment ago: still owed a goodbye. */
  const leaving = new Map<string, End<T>>()
  const peerCbs = new Set<(l: HubLink<T>) => void>()
  const live = () => Array.from(ends.values())
  const crowd = () => 1 + live().filter((e) => e.end.road === 'socket').length

  const choose = (road: Road) => {
    choice = road
    live().forEach(({ end }) => end.choose(road))
    paint()
  }
  const paint = () => show(me, closed ? null : { host: true, choice, choose, up: socket.up, lines: live().map((e) => lineOf(e.end as End<unknown>)) })
  const post = pacer(() => pace(crowd()), () => {
    if (!socket.up) return
    const b: unknown[] = []
    const where = new Map<unknown, number>()
    const to: Record<string, Words> = {}
    let room = MOST.parcel
    /** What goes to everybody is the same object for everybody, and travels once. */
    const at = (body: unknown) => {
      let i = where.get(body)
      if (i === undefined) { i = b.push(body) - 1; where.set(body, i); room -= sizeOf(body) }
      return i
    }
    const pack = (peer: string, end: End<T>) => {
      const f = room > 0 ? end.take('socket', room) : null
      if (f) to[peer] = { ...f, m: f.m?.map(([n, body, x]) => (x ? [n, at(body), x] : [n, at(body)]) as Entry), f: f.f?.map(([n, k, body]) => [n, k, at(body)] as Quick) }
    }
    ends.forEach(({ end }, peer) => { if (end.road === 'socket') pack(peer, end) })
    leaving.forEach((end, peer) => pack(peer, end))
    leaving.clear()
    if (Object.keys(to).length) socket.send({ t: 'h', from: id, n: crowd(), b, to })
    if (live().some(({ end }) => end.road === 'socket' && end.more)) post.kick()
  })

  socket.onUp(() => { post.kick(); paint() })
  socket.on((p) => {
    const from = typeof p.from === 'string' ? p.from : ''
    if (closed || !from) return
    const known = ends.get(from)
    if (p.t === 'g') {
      if (p.h !== id || !known) socket.send({ t: 'who', to: from, h: p.h })
      else known.end.hear((p.f ?? {}) as Words, 'socket')
    } else if (p.t === 'hi') {
      if (!known && ends.size >= maxPeers) return socket.send({ t: 'full', to: from })
      // Said as often as they ask: the first answer may have got lost.
      socket.send({ t: 'yo', to: from, from: id, road: choice, n: crowd() + (known ? 0 : 1) })
      if (known) return
      const end: End<T> = new End<T>(true, choice, {
        kick: () => post.kick(),
        gone: () => {
          if (ends.get(from)?.end !== end) return
          ends.delete(from)
          leaving.set(from, end)
          post.kick()
        },
        turned: paint,
      })
      const link: HubLink<T> = {
        role: 'host',
        peerId: from,
        get status() { return end.status },
        get rttMs() { return end.rttMs },
        send: (m, o) => end.send(m, o),
        onMessage: (cb) => end.onMessage(cb),
        onStatus: (cb) => end.onStatus(cb),
        takeRelay: () => [],
        close: () => end.close(),
      }
      ends.set(from, { end, link })
      end.begin()
      peerCbs.forEach((cb) => cb(link))
    }
  })
  const timer = setInterval(() => {
    const now = Date.now()
    const silent = live().map(({ end }) => end.tick())
    if (silent.length && silent.every(Boolean) && now - revivedAt > REVIVE_EVERY_MS) { revivedAt = now; socket.revive() }
    paint()
  }, TICK_MS)
  paint()

  return {
    id,
    links: () => live().map((e) => e.link),
    onPeer: (cb) => { peerCbs.add(cb); return () => peerCbs.delete(cb) },
    broadcast: (m, o, to) => (to ?? live().map((e) => e.link)).forEach((l) => l.send(m, o)),
    drop: (l) => l.close(),
    choose,
    close: () => {
      if (closed) return
      live().forEach(({ end }) => end.close())
      post.now()
      post.stop()
      closed = true
      clearInterval(timer)
      setTimeout(() => socket.close(), 200)
      show(me, null)
    },
  }
}
