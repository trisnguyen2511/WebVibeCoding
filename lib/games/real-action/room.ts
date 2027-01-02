// Real Action — the lines between the TV and the phones. `TvRoom` runs the show on the TV, `PhoneLine` is one phone's end.
import { localSignal, makeRoomCode, normalizeRoomCode, openHub, openLink, supabaseSignal, type HubLink, type PeerHub, type PeerLink, type SignalChannel } from '../p2p'
import type { Show } from './show'
import { isAnimal, MAX_PLAYERS, tidyName, type Msg, type PhoneSays, type TvSays } from './wire'

/** Without Supabase (tests, local development) only tabs of the same browser find each other. */
export const online = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
export const roomSignal = (code: string): SignalChannel => (online ? supabaseSignal(`ra-${code}`) : localSignal(`ra-${code}`))

const REPEAT_MS = 450

export class TvRoom {
  /** Null while trying; false: the server that brings the phones here cannot be reached. */
  reachable: boolean | null = null
  private hub: PeerHub<Msg>
  private whose = new Map<HubLink<Msg>, string>()
  private lostAt = new Map<HubLink<Msg>, number>()
  private told = ''
  private toldAt = 0
  private giveUp: ReturnType<typeof setTimeout>

  constructor(readonly code: string, private show: Show, signal: SignalChannel = roomSignal(code)) {
    // Spare places for phones that come back before their old line is known to be dead.
    this.hub = openHub<Msg>(signal, { maxPeers: MAX_PLAYERS * 3 })
    this.hub.onPeer((link) => link.onMessage((m) => this.hear(link, m)))
    this.giveUp = setTimeout(() => { this.reachable ??= false }, 10000)
    signal.ready().then(() => { this.reachable = true }, () => { this.reachable = false })
  }

  private hear(link: HubLink<Msg>, m: Msg) {
    if (!m || m.t !== 'phone' || typeof m.id !== 'string' || !m.id) return
    if (!this.show.hear(m, Date.now())) {
      link.send({ t: 'full' }, { key: 'tv' })
      return
    }
    if (this.whose.get(link) === m.id) return
    for (const [old, id] of Array.from(this.whose)) if (id === m.id) this.drop(old)
    this.whose.set(link, m.id)
    // A newcomer should not have to wait for the next repeat.
    this.told = ''
  }

  private drop(link: HubLink<Msg>) {
    this.whose.delete(link)
    this.lostAt.delete(link)
    this.hub.drop(link)
  }

  /** Several times a second: tell everybody, at once when something changed. */
  tick(now = Date.now()) {
    const says = this.show.says(now)
    // The countdown changes all the time; that alone is no news.
    const gist = JSON.stringify({ ...says, startsIn: 0 })
    if (gist !== this.told || now - this.toldAt > REPEAT_MS) {
      this.told = gist
      this.toldAt = now
      this.hub.broadcast(says, { key: 'tv' })
    }
    for (const link of this.hub.links()) {
      if (link.status !== 'lost') this.lostAt.delete(link)
      else if (!this.lostAt.has(link)) this.lostAt.set(link, now)
      else if (now - (this.lostAt.get(link) ?? now) > 6000) this.drop(link)
    }
  }

  close() {
    clearTimeout(this.giveUp)
    this.hub.close()
  }
}

export type PhoneState = 'dialing' | 'live' | 'lost' | 'full'

/** Two phones often cannot reach each other directly: then the detour through the server, and not after an age. */
const DIRECT_MS = 5000
const DIAL_MS = 15000
const SILENT_MS = 5000

export class PhoneLine {
  state: PhoneState = 'dialing'
  tv: TvSays | null = null
  /** Dialling for so long that the code is probably wrong. */
  slow = false
  /** When the current step starts, by this phone's clock. */
  goAt = Infinity
  private link: PeerLink<Msg> | null = null
  private dialedAt = 0
  /** Since when this line carries messages. */
  private throughAt: number | null = null
  private heardAt = 0
  private firstDial = Date.now()
  private saidAt = 0
  private said = ''
  private goStep = ''
  private closed = false
  private id = ''
  private redial: ReturnType<typeof setTimeout> | undefined

  constructor(private open: () => PeerLink<Msg>, private changed: () => void) { this.dial() }

  private dial() {
    if (this.closed) return
    const link = this.open()
    this.link = link
    this.dialedAt = Date.now()
    this.throughAt = null
    link.onMessage((m) => { if (this.link === link) this.hear(m) })
  }

  private hear(m: Msg) {
    const now = Date.now()
    if (m.t === 'full') return this.turn('full')
    if (m.t !== 'tv') return
    this.heardAt = now
    // Everybody hears the TV, also those without a seat. Once one is free it is theirs by itself.
    if (this.state === 'full' && !m.people.some((p) => p.id === this.id)) return
    const step = `${m.step}${m.phase === 'count' || m.phase === 'play' ? '' : m.phase}`
    if (step !== this.goStep) {
      this.goStep = step
      this.goAt = Infinity
    }
    // Every message is late by some, never early: the earliest guess is the best one.
    if (m.phase === 'count' || m.phase === 'play') this.goAt = Math.min(this.goAt, now + m.startsIn)
    this.tv = m
    this.slow = false
    this.state = 'live'
    this.changed()
  }

  private turn(to: PhoneState) {
    if (this.state === to) return
    this.state = to
    this.changed()
  }

  /** Call often (every 50–100 ms) with everything there is to say. */
  tick(say: PhoneSays, now = Date.now()) {
    if (this.closed) return
    this.id = say.id
    const status = this.link?.status
    const through = status === 'open' || status === 'relay'
    if (through) {
      this.throughAt ??= now
      const text = JSON.stringify(say)
      // On the detour everybody gets everything: the more there are, the less each may say.
      const pause = status === 'relay' ? 70 * Math.max(1, this.tv?.people.filter((p) => !p.bot).length ?? 1) : 0
      if ((text !== this.said && now - this.saidAt > pause) || now - this.saidAt > REPEAT_MS) {
        this.said = text
        this.saidAt = now
        this.link?.send(say, { fast: true, key: 'me' })
      }
    }
    if (this.state === 'live' && now - this.heardAt > SILENT_MS) this.turn('lost')
    if (this.state !== 'live' && !this.slow && now - Math.max(this.firstDial, this.heardAt) > 12000) {
      this.slow = true
      this.changed()
    }
    // The TV gets its time to answer from the moment the line is through, however long the dialling took.
    const quiet = now - Math.max(this.heardAt, this.throughAt ?? this.dialedAt)
    if (this.link && (status === 'closed' || quiet > (this.throughAt !== null ? SILENT_MS + 1000 : DIAL_MS))) this.hangUp()
  }

  private hangUp() {
    const old = this.link
    this.link = null
    old?.close()
    clearTimeout(this.redial)
    // The old channel needs a moment to go away.
    this.redial = setTimeout(() => this.dial(), 1200)
  }

  /** Says goodbye, so that the seat is free at once. */
  close(last?: PhoneSays) {
    if (last) this.link?.send({ ...last, bye: true }, { key: 'me' })
    this.closed = true
    clearTimeout(this.redial)
    this.link?.close()
  }
}

export const dialRoom = (code: string) => () => openLink<Msg>('guest', roomSignal(code), { connectMs: DIRECT_MS })

// ── What is remembered ────────────────────────────────────────

const ME = 'wv-real-action-me'
const TV = 'wv-real-action-tv'
/** Per tab: a reload lands in the same seat, and the TV in the same room. */
const SEAT = 'wv-real-action-seat'
const ROOM = 'wv-real-action-room'

const read = (store: () => Storage, key: string): Record<string, unknown> => {
  try {
    const raw: unknown = JSON.parse(store().getItem(key) ?? 'null')
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
const write = (store: () => Storage, key: string, value: object) => {
  try { store().setItem(key, JSON.stringify(value)) } catch { /* private mode: forgotten on reload */ }
}

export const loadName = () => tidyName(read(() => localStorage, ME).name)
export function loadFace(): number | null {
  const { face } = read(() => localStorage, ME)
  return isAnimal(face) ? face : null
}
export const loadKid = () => read(() => localStorage, ME).kid === true
export const saveMe = (me: { name?: string; face?: number; kid?: boolean }) => write(() => localStorage, ME, { ...read(() => localStorage, ME), ...me })

export function myId(): string {
  const { id } = read(() => sessionStorage, SEAT)
  if (typeof id === 'string' && id) return id
  const fresh = Math.random().toString(36).slice(2, 12)
  write(() => sessionStorage, SEAT, { id: fresh })
  return fresh
}

/** How hard this arm swings, per game: kept as long as the seat is, because the TV does not ask twice. */
export const loadArms = (): Record<string, number> => {
  const { arms } = read(() => sessionStorage, SEAT)
  return Object.fromEntries(Object.entries(arms && typeof arms === 'object' ? arms : {}).filter((a): a is [string, number] => typeof a[1] === 'number' && a[1] > 0))
}
export const saveArms = (arms: Record<string, number>) => write(() => sessionStorage, SEAT, { ...read(() => sessionStorage, SEAT), arms })

/** Finger instead of sensor, left and right the other way round: asked for once, while trying. */
export interface Hand { finger?: boolean; flipped?: boolean }
export const loadHand = (): Hand => { const { finger, flipped } = read(() => sessionStorage, SEAT); return { finger: finger === true, flipped: typeof flipped === 'boolean' ? flipped : undefined } }
export const saveHand = (hand: Hand) => write(() => sessionStorage, SEAT, { ...read(() => sessionStorage, SEAT), ...hand })

export interface TvKept { best: Record<string, unknown>; book: Record<string, number>; mode: string; music: boolean }
export const loadTv = (): TvKept => {
  const { best, book, mode, music } = read(() => localStorage, TV)
  return { best: best && typeof best === 'object' ? (best as Record<string, unknown>) : {}, book: book && typeof book === 'object' ? Object.fromEntries(Object.entries(book).filter(([, n]) => n === 1 || n === 2 || n === 3)) : {}, mode: typeof mode === 'string' ? mode : '', music: music !== false }
}
export const saveTv = (kept: object) => write(() => localStorage, TV, kept)

export function loadRoom(): { code: string; people: unknown } {
  const { code, people } = read(() => sessionStorage, ROOM)
  return typeof code === 'string' && normalizeRoomCode(code) === code ? { code, people } : { code: makeRoomCode(4), people: [] }
}
export const saveRoom = (code: string, people: object[]) => write(() => sessionStorage, ROOM, { code, people })
