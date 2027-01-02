// Two-player peer link for games: a WebRTC data channel between two phones,
// with Supabase Realtime used only to exchange the signalling messages
// (offer / answer / ICE). If a direct connection can't be made in time
// (strict NAT, no TURN), it falls back to relaying game messages through the
// same Realtime channel, batched to stay under its rate limit.
//
// Rooms of more than two (star topology): the host opens a hub (`openHub`) —
// one link per guest, all negotiated at once over the same signalling room.
// Every signalling message carries `from` (the sender's id) and `to` (the peer
// it is for), so the hub routes each guest's answer / ICE / relay to that
// guest's link. Guests use the plain `openLink('guest', …)` (an older build's
// guest works unchanged). In relay mode the hub packs every guest's messages
// into ONE broadcast per flush (see packRelay), so the host stays under the
// Realtime budget however many guests fall back to it.
//
// Shared helper for the Games feature (lib/games/*.ts) — no game logic here.

import type { RealtimeChannel } from '@supabase/supabase-js'

export type LinkRole = 'host' | 'guest'
export type LinkStatus = 'waiting' | 'connecting' | 'open' | 'relay' | 'lost' | 'closed'

export interface SendOptions {
  /** Lossy/fast messages (state snapshots, hand position). Default: reliable. */
  fast?: boolean
  /** Fast messages with the same key replace each other while queued. */
  key?: string
}

export interface PeerLink<T> {
  readonly role: LinkRole
  readonly status: LinkStatus
  /** Round-trip time in ms (null until measured). */
  readonly rttMs: number | null
  send(msg: T, opts?: SendOptions): void
  onMessage(cb: (msg: T) => void): () => void
  onStatus(cb: (s: LinkStatus) => void): () => void
  close(): void
}

/** The signalling transport: a broadcast room both peers join. */
export interface SignalChannel {
  send(event: string, payload: Record<string, unknown>): void
  on(event: string, cb: (payload: Record<string, unknown>) => void): void
  /** Resolves once messages can be sent. */
  ready(): Promise<void>
  close(): void
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
]

const CONNECT_TIMEOUT_MS = 9000
const HELLO_EVERY_MS = 1200
const PING_EVERY_MS = 1000
const LOST_AFTER_MS = 6000
/** Relay mode: flush the outbox at most this often (Realtime allows ~10 msgs/s per client). */
const RELAY_FLUSH_MS = 130

// ── Room codes ────────────────────────────────────────────────

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function makeRoomCode(len = 5, rnd: () => number = Math.random): string {
  let s = ''
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[Math.floor(rnd() * CODE_ALPHABET.length)]
  return s
}

/** Clean up whatever the player typed into a room code (or null if it can't be one). */
export function normalizeRoomCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  // Codes never contain 0/1 — map the look-alikes back to letters that exist.
  const fixed = s.replace(/0/g, 'Q').replace(/1/g, 'J')
  if (fixed.length < 4 || fixed.length > 8) return null
  for (const ch of fixed) if (!CODE_ALPHABET.includes(ch)) return null
  return fixed
}

// ── Signalling transports ─────────────────────────────────────

export function supabaseSignal(room: string): SignalChannel {
  // The Supabase client is loaded on first use, so pages that only *might* go online
  // don't ship it in their first load. Calls made before it arrives queue on `chP` in order.
  const sbP = import('@/lib/supabase-browser').then((m) => m.getSupabaseBrowser())
  const chP: Promise<RealtimeChannel> = sbP.then((sb) => sb.channel(`game-link-${room}`, { config: { broadcast: { self: false } } }))
  // Never leave a rejected promise unobserved (offline / chunk load failure / no config):
  // that failure is reported through ready() instead.
  chP.catch(() => undefined)
  const handlers: [string, (p: Record<string, unknown>) => void][] = []
  let resolveReady: () => void = () => undefined
  let rejectReady: (e: unknown) => void = () => undefined
  const ready = new Promise<void>((res, rej) => {
    resolveReady = res
    rejectReady = rej
  })
  let subscribed = false
  let closed = false
  const ensure = () => {
    if (subscribed) return
    subscribed = true
    void chP
      .then((ch) => {
        if (closed) return
        for (const [event, cb] of handlers) ch.on('broadcast', { event }, ({ payload }) => cb(payload as Record<string, unknown>))
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') resolveReady()
        })
      })
      .catch((e: unknown) => rejectReady(e))
  }
  return {
    send: (event, payload) => {
      void chP.then((ch) => ch.send({ type: 'broadcast', event, payload })).catch(() => undefined)
    },
    on: (event, cb) => {
      handlers.push([event, cb])
    },
    ready: () => {
      ensure()
      return ready
    },
    close: () => {
      closed = true
      void Promise.all([sbP, chP])
        .then(([sb, ch]) => sb.removeChannel(ch))
        .catch(() => undefined)
    },
  }
}

/** Same-browser signalling (two tabs) — for local testing without Supabase. */
export function localSignal(room: string): SignalChannel {
  const bc = new BroadcastChannel(`game-link-${room}`)
  const handlers = new Map<string, ((p: Record<string, unknown>) => void)[]>()
  bc.onmessage = (e: MessageEvent<{ event: string; payload: Record<string, unknown> }>) => {
    for (const cb of handlers.get(e.data.event) ?? []) cb(e.data.payload)
  }
  return {
    send: (event, payload) => bc.postMessage({ event, payload }),
    on: (event, cb) => handlers.set(event, [...(handlers.get(event) ?? []), cb]),
    ready: () => Promise.resolve(),
    close: () => bc.close(),
  }
}

// ── The link ──────────────────────────────────────────────────

interface Envelope<T> {
  /** 'm' game message, 'p' ping, 'q' pong, 'b' bye. */
  k: 'm' | 'p' | 'q' | 'b'
  d?: T
  t?: number
}

/** Fine-tuning for links that belong to a hub (see openHub). */
export interface LinkOptions {
  /** Signalling id to use (a hub shares its id across all its links). */
  myId?: string
  /** Host side of a hub: this link is for the guest with this id (it already said hello) — make the offer at once. */
  peerId?: string
  /** The hub flushes this link's relay outbox itself (one broadcast for every guest). */
  hubRelay?: boolean
  /** How long to try for a direct connection before taking the relay. */
  connectMs?: number
}

/** A hub's link to one guest. */
export interface HubLink<T> extends PeerLink<T> {
  readonly peerId: string
  /** Relay mode: take what is queued for this guest (the hub sends it). */
  takeRelay(): Envelope<T>[]
}

/**
 * Relay packet for the hub's guests, given what each relay guest is owed and
 * what goes to all of them (`shared`). One guest → the classic `{ to, batch }`
 * (an older build's guest understands only that); several → one packet
 * `{ to: '*', multi: { id: batch }, all }` that every guest unpacks.
 */
export function packRelay<E>(hubId: string, perPeer: Record<string, E[]>, shared: E[]): Record<string, unknown> | null {
  const ids = Object.keys(perPeer)
  if (!ids.length) return null
  if (ids.length === 1) {
    const batch = perPeer[ids[0]].concat(shared)
    return batch.length ? { from: hubId, to: ids[0], batch } : null
  }
  const multi: Record<string, E[]> = {}
  let any = shared.length > 0
  for (const id of ids)
    if (perPeer[id].length) {
      multi[id] = perPeer[id]
      any = true
    }
  return any ? { from: hubId, to: '*', multi, all: shared } : null
}

/** Guest: the envelopes for me in a relay packet from my peer (classic or hub-packed), in order. */
export function unpackRelay<E>(p: Record<string, unknown>, myId: string, peerId: string | null): E[] {
  if (p.to === myId) return Array.isArray(p.batch) ? (p.batch as E[]) : []
  if (p.to !== '*' || !peerId || p.from !== peerId) return []
  const multi = p.multi && typeof p.multi === 'object' ? (p.multi as Record<string, unknown>) : {}
  const own = Array.isArray(multi[myId]) ? (multi[myId] as E[]) : []
  const all = Array.isArray(p.all) ? (p.all as E[]) : []
  return own.concat(all)
}

/** Hub: which guest a signalling message comes from (null = not for this hub / not a guest's). */
export function hubRoute(p: Record<string, unknown>, hubId: string): string | null {
  if (p.to !== hubId || typeof p.from !== 'string' || !p.from) return null
  return p.from
}

export function openLink<T>(role: LinkRole, signal: SignalChannel, opts: LinkOptions = {}): PeerLink<T> {
  return makeLink<T>(role, signal, opts)
}

function makeLink<T>(role: LinkRole, signal: SignalChannel, opts: LinkOptions): HubLink<T> {
  const myId = opts.myId ?? Math.random().toString(36).slice(2, 10)
  let peerId: string | null = opts.peerId ?? null
  let status: LinkStatus = role === 'host' ? 'waiting' : 'connecting'
  let rttMs: number | null = null
  let pc: RTCPeerConnection | null = null
  let reliable: RTCDataChannel | null = null
  let fast: RTCDataChannel | null = null
  let pendingIce: RTCIceCandidateInit[] = []
  let remoteSet = false
  let connectTimer: ReturnType<typeof setTimeout> | null = null
  let lastHeard = Date.now()
  let closed = false
  const msgCbs = new Set<(m: T) => void>()
  const statusCbs = new Set<(s: LinkStatus) => void>()
  // Relay mode outbox.
  let outbox: { env: Envelope<T>; key?: string }[] = []

  const setStatus = (s: LinkStatus) => {
    if (status === s || (status === 'closed' && s !== 'closed')) return
    status = s
    statusCbs.forEach((cb) => cb(s))
  }

  const deliver = (env: Envelope<T>) => {
    if (closed) return
    lastHeard = Date.now()
    if (status === 'lost') setStatus(reliable?.readyState === 'open' ? 'open' : 'relay')
    if (env.k === 'm' && env.d !== undefined) msgCbs.forEach((cb) => cb(env.d as T))
    else if (env.k === 'p') rawSend({ k: 'q', t: env.t }, true)
    else if (env.k === 'q' && typeof env.t === 'number') rttMs = Math.round(Date.now() - env.t)
    else if (env.k === 'b') setStatus('closed')
  }

  const rawSend = (env: Envelope<T>, isFast: boolean, key?: string) => {
    if (status === 'relay') {
      if (key) outbox = outbox.filter((o) => o.key !== key)
      outbox.push({ env, key })
      return
    }
    const ch = isFast && fast?.readyState === 'open' ? fast : reliable
    if (ch?.readyState === 'open') {
      try {
        ch.send(JSON.stringify(env))
      } catch {
        /* channel closing */
      }
    }
  }

  const goRelay = () => {
    if (closed || status === 'open' || status === 'relay') return
    if (connectTimer) clearTimeout(connectTimer)
    pc?.close()
    pc = null
    setStatus('relay')
    signal.send('relay-on', { from: myId, to: peerId })
  }

  const setupChannel = (ch: RTCDataChannel) => {
    ch.onmessage = (e) => {
      try {
        deliver(JSON.parse(e.data as string) as Envelope<T>)
      } catch {
        /* ignore bad packet */
      }
    }
    ch.onopen = () => {
      if (ch.label === 'rel') {
        if (connectTimer) clearTimeout(connectTimer)
        lastHeard = Date.now()
        setStatus('open')
      }
    }
    ch.onclose = () => {
      if (ch.label === 'rel' && status === 'open') setStatus('lost')
    }
  }

  const newPeerConnection = () => {
    pc?.close()
    remoteSet = false
    pendingIce = []
    const conn = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    pc = conn
    let batch: RTCIceCandidateInit[] = []
    let batchTimer: ReturnType<typeof setTimeout> | null = null
    conn.onicecandidate = ({ candidate }) => {
      if (!candidate) return
      batch.push(candidate.toJSON())
      if (!batchTimer)
        batchTimer = setTimeout(() => {
          signal.send('ice', { from: myId, to: peerId, list: batch })
          batch = []
          batchTimer = null
        }, 150)
    }
    conn.ondatachannel = (e) => {
      if (e.channel.label === 'rel') reliable = e.channel
      else fast = e.channel
      setupChannel(e.channel)
    }
    if (connectTimer) clearTimeout(connectTimer)
    connectTimer = setTimeout(goRelay, opts.connectMs ?? CONNECT_TIMEOUT_MS)
    return conn
  }

  const addIce = async (list: RTCIceCandidateInit[]) => {
    if (!pc) return
    if (!remoteSet) {
      pendingIce.push(...list)
      return
    }
    for (const c of list) {
      try {
        await pc.addIceCandidate(c)
      } catch {
        /* stale candidate */
      }
    }
  }

  const forMe = (p: Record<string, unknown>) => p.to === myId

  /** Host: offer a connection to the guest `from`. */
  const offerTo = async (from: string) => {
    peerId = from
    setStatus('connecting')
    // Browsers built into TVs often have no WebRTC at all: straight to the relay.
    if (typeof RTCPeerConnection === 'undefined') return goRelay()
    const conn = newPeerConnection()
    reliable = conn.createDataChannel('rel', { ordered: true })
    fast = conn.createDataChannel('fast', { ordered: false, maxRetransmits: 0 })
    setupChannel(reliable)
    setupChannel(fast)
    try {
      const offer = await conn.createOffer()
      await conn.setLocalDescription(offer)
      if (!closed) signal.send('offer', { from: myId, to: from, sdp: offer.sdp ?? '', type: offer.type })
    } catch {
      goRelay()
    }
  }

  // ── signalling handlers ──
  if (role === 'host') {
    if (!opts.peerId) {
      signal.on('hello', (p) => {
        const from = String(p.from)
        if (closed || from === peerId) return
        if (peerId && status !== 'closed' && status !== 'lost' && status !== 'waiting') {
          signal.send('full', { to: from })
          return
        }
        void offerTo(from)
      })
    }
    signal.on('answer', async (p) => {
      if (!forMe(p) || !pc || p.from !== peerId) return
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: String(p.sdp) })
        remoteSet = true
        await addIce(pendingIce.splice(0))
      } catch {
        goRelay()
      }
    })
  } else {
    signal.on('offer', async (p) => {
      if (!forMe(p) || closed) return
      peerId = String(p.from)
      if (typeof RTCPeerConnection === 'undefined') return goRelay()
      const conn = newPeerConnection()
      try {
        await conn.setRemoteDescription({ type: 'offer', sdp: String(p.sdp) })
        remoteSet = true
        const answer = await conn.createAnswer()
        await conn.setLocalDescription(answer)
        signal.send('answer', { from: myId, to: peerId, sdp: answer.sdp ?? '' })
        await addIce(pendingIce.splice(0))
      } catch {
        goRelay()
      }
    })
    signal.on('full', (p) => {
      if (forMe(p)) setStatus('closed')
    })
  }
  signal.on('ice', (p) => {
    if (forMe(p) && p.from === peerId) void addIce((p.list as RTCIceCandidateInit[]) ?? [])
  })
  signal.on('relay-on', (p) => {
    if (!forMe(p) || closed) return
    if (peerId && p.from !== peerId) return
    if (!peerId) peerId = String(p.from)
    if (status !== 'relay') {
      if (connectTimer) clearTimeout(connectTimer)
      pc?.close()
      pc = null
      setStatus('relay')
    }
  })
  signal.on('relay', (p) => {
    if (status !== 'relay') return
    for (const env of unpackRelay<Envelope<T>>(p, myId, peerId)) deliver(env)
  })

  // ── timers ──
  const helloTimer = setInterval(() => {
    if (role === 'guest' && !peerId && !closed) signal.send('hello', { from: myId })
  }, HELLO_EVERY_MS)
  const pingTimer = setInterval(() => {
    if (status === 'open' || status === 'relay' || status === 'lost') {
      rawSend({ k: 'p', t: Date.now() }, true, '__ping')
      if (Date.now() - lastHeard > LOST_AFTER_MS) setStatus('lost')
    }
  }, PING_EVERY_MS)
  const flushTimer = opts.hubRelay
    ? null
    : setInterval(() => {
        if (status !== 'relay' || !outbox.length || !peerId) return
        signal.send('relay', { from: myId, to: peerId, batch: outbox.map((o) => o.env) })
        outbox = []
      }, RELAY_FLUSH_MS)

  // A failed signalling connect is reported by the transport (watchdog / status); don't leave it unhandled here.
  void signal
    .ready()
    .then(() => {
      if (role === 'guest' && !closed) signal.send('hello', { from: myId })
    })
    .catch(() => undefined)
  if (role === 'host' && opts.peerId) void offerTo(opts.peerId)

  return {
    role,
    get status() {
      return status
    },
    get rttMs() {
      return rttMs
    },
    get peerId() {
      return peerId ?? ''
    },
    send: (msg, o) => rawSend({ k: 'm', d: msg }, !!o?.fast, o?.key),
    onMessage: (cb) => {
      msgCbs.add(cb)
      return () => msgCbs.delete(cb)
    },
    onStatus: (cb) => {
      statusCbs.add(cb)
      return () => statusCbs.delete(cb)
    },
    takeRelay: () => {
      const out = outbox.map((o) => o.env)
      outbox = []
      return out
    },
    close: () => {
      if (closed) return
      rawSend({ k: 'b' }, false)
      if (status === 'relay' && peerId) signal.send('relay', { from: myId, to: peerId, batch: outbox.map((o) => o.env).concat([{ k: 'b' }]) })
      outbox = []
      closed = true
      clearInterval(helloTimer)
      clearInterval(pingTimer)
      if (flushTimer) clearInterval(flushTimer)
      if (connectTimer) clearTimeout(connectTimer)
      setTimeout(() => {
        pc?.close()
        signal.close()
      }, 150)
      setStatus('closed')
    },
  }
}

// ── The hub (host of a room of up to N guests) ───────────────

export interface PeerHub<T> {
  /** The hub's signalling id. */
  readonly id: string
  /** Every guest link not closed yet. */
  links(): HubLink<T>[]
  /** A guest said hello: here is its new link (fires once per guest). */
  onPeer(cb: (link: HubLink<T>) => void): () => void
  /**
   * The same message to several guests (default: every open / relay one). Guests on the relay
   * share one copy in the hub's packet instead of one per guest.
   */
  broadcast(msg: T, opts?: SendOptions, to?: readonly HubLink<T>[]): void
  /** Hang up on one guest (it may say hello again later). */
  drop(link: HubLink<T>): void
  close(): void
}

const SHARED_KEY_PREFIX = '__all:'

export function openHub<T>(signal: SignalChannel, opts: { maxPeers?: number } = {}): PeerHub<T> {
  const id = Math.random().toString(36).slice(2, 10)
  const maxPeers = opts.maxPeers ?? 5
  const links = new Map<string, HubLink<T>>()
  /** Per-guest signalling handlers (answer / ice / relay-on / relay), routed by `from`. */
  const routes = new Map<string, Map<string, ((p: Record<string, unknown>) => void)[]>>()
  const peerCbs = new Set<(l: HubLink<T>) => void>()
  let shared: { env: Envelope<T>; key?: string }[] = []
  let closed = false

  const route = (event: string) =>
    signal.on(event, (p) => {
      const from = hubRoute(p, id)
      if (!from) return
      for (const cb of routes.get(from)?.get(event) ?? []) cb(p)
    })
  for (const ev of ['answer', 'ice', 'relay-on', 'relay']) route(ev)

  const subSignal = (peer: string): SignalChannel => {
    const own = new Map<string, ((p: Record<string, unknown>) => void)[]>()
    routes.set(peer, own)
    return {
      send: (event, payload) => signal.send(event, payload),
      on: (event, cb) => own.set(event, [...(own.get(event) ?? []), cb]),
      ready: () => signal.ready(),
      // The room's channel stays open for the other guests: only forget this guest's routes.
      close: () => {
        if (routes.get(peer) === own) routes.delete(peer)
      },
    }
  }

  const forget = (l: HubLink<T>) => {
    if (links.get(l.peerId) === l) links.delete(l.peerId)
  }

  signal.on('hello', (p) => {
    if (closed) return
    const from = typeof p.from === 'string' ? p.from : ''
    if (!from) return
    const known = links.get(from)
    if (known && known.status !== 'closed') return // they repeat hello until our offer lands
    if (known) forget(known)
    if (links.size >= maxPeers) {
      signal.send('full', { to: from })
      return
    }
    const link = makeLink<T>('host', subSignal(from), { myId: id, peerId: from, hubRelay: true })
    links.set(from, link)
    link.onStatus((s) => {
      if (s === 'closed') forget(link)
    })
    peerCbs.forEach((cb) => cb(link))
  })

  const flush = setInterval(() => {
    if (closed) return
    const relay = Array.from(links.values()).filter((l) => l.status === 'relay')
    if (!relay.length) {
      shared = []
      return
    }
    const perPeer: Record<string, Envelope<T>[]> = {}
    for (const l of relay) perPeer[l.peerId] = l.takeRelay()
    const packet = packRelay(id, perPeer, shared.map((o) => o.env))
    shared = []
    if (packet) signal.send('relay', packet)
  }, RELAY_FLUSH_MS)

  void signal.ready().catch(() => undefined)

  return {
    id,
    links: () => Array.from(links.values()).filter((l) => l.status !== 'closed'),
    onPeer: (cb) => {
      peerCbs.add(cb)
      return () => peerCbs.delete(cb)
    },
    broadcast: (msg, o, to) => {
      const targets = (to ?? Array.from(links.values())).filter((l) => l.status === 'open' || l.status === 'relay' || l.status === 'lost')
      let relayed = false
      for (const l of targets) {
        // A chosen few: each relay guest queues its own copy. Everyone: one shared copy (below).
        if (l.status === 'relay' && !to) relayed = true
        else l.send(msg, o)
      }
      if (!relayed) return
      // Relay guests: one shared copy (all of them get it — a broadcast is the same for everyone).
      const key = o?.key ? SHARED_KEY_PREFIX + o.key : undefined
      if (key) shared = shared.filter((x) => x.key !== key)
      shared.push({ env: { k: 'm', d: msg }, key })
    },
    drop: (l) => {
      forget(l)
      l.close()
    },
    close: () => {
      if (closed) return
      closed = true
      clearInterval(flush)
      for (const l of Array.from(links.values())) l.close()
      links.clear()
      setTimeout(() => signal.close(), 300)
    },
  }
}

/** The status a group of links shows as one: closed only when all are, else the worst of the rest. */
export function groupStatus(list: readonly LinkStatus[]): LinkStatus {
  const live = list.filter((s) => s !== 'closed')
  if (!live.length) return list.length ? 'closed' : 'waiting'
  for (const s of ['lost', 'connecting', 'waiting', 'relay'] as const) if (live.includes(s)) return s
  return 'open'
}

/**
 * Several links seen as one (a party host's "link to everyone"): sending goes to
 * `send` (e.g. a hub broadcast), messages and status changes come from all of them.
 */
export function groupLink<T>(links: readonly PeerLink<T>[], send: (msg: T, opts?: SendOptions) => void): PeerLink<T> {
  const status = () => groupStatus(links.map((l) => l.status))
  return {
    role: 'host',
    get status() {
      return status()
    },
    get rttMs() {
      const r = links.filter((l) => l.status === 'open' || l.status === 'relay').map((l) => l.rttMs ?? 0)
      return r.length ? Math.max(...r) : null
    },
    send,
    onMessage: (cb) => {
      const offs = links.map((l) => l.onMessage(cb))
      return () => offs.forEach((o) => o())
    },
    onStatus: (cb) => {
      let last = status()
      const offs = links.map((l) =>
        l.onStatus(() => {
          const s = status()
          if (s !== last) {
            last = s
            cb(s)
          }
        })
      )
      return () => offs.forEach((o) => o())
    },
    close: () => undefined,
  }
}
