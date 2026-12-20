// Two-player peer link for games: a WebRTC data channel between two phones,
// with Supabase Realtime used only to exchange the signalling messages
// (offer / answer / ICE). If a direct connection can't be made in time
// (strict NAT, no TURN), it falls back to relaying game messages through the
// same Realtime channel, batched to stay under its rate limit.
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

export function openLink<T>(role: LinkRole, signal: SignalChannel): PeerLink<T> {
  const myId = Math.random().toString(36).slice(2, 10)
  let peerId: string | null = null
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
    connectTimer = setTimeout(goRelay, CONNECT_TIMEOUT_MS)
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

  // ── signalling handlers ──
  if (role === 'host') {
    signal.on('hello', async (p) => {
      const from = String(p.from)
      if (closed || from === peerId) return
      if (peerId && status !== 'closed' && status !== 'lost' && status !== 'waiting') {
        signal.send('full', { to: from })
        return
      }
      peerId = from
      setStatus('connecting')
      const conn = newPeerConnection()
      reliable = conn.createDataChannel('rel', { ordered: true })
      fast = conn.createDataChannel('fast', { ordered: false, maxRetransmits: 0 })
      setupChannel(reliable)
      setupChannel(fast)
      const offer = await conn.createOffer()
      await conn.setLocalDescription(offer)
      signal.send('offer', { from: myId, to: from, sdp: offer.sdp ?? '', type: offer.type })
    })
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
    if (!peerId) peerId = String(p.from)
    if (status !== 'relay') {
      if (connectTimer) clearTimeout(connectTimer)
      pc?.close()
      pc = null
      setStatus('relay')
    }
  })
  signal.on('relay', (p) => {
    if (!forMe(p) || status !== 'relay') return
    for (const env of (p.batch as Envelope<T>[]) ?? []) deliver(env)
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
  const flushTimer = setInterval(() => {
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

  return {
    role,
    get status() {
      return status
    },
    get rttMs() {
      return rttMs
    },
    send: (msg, opts) => rawSend({ k: 'm', d: msg }, !!opts?.fast, opts?.key),
    onMessage: (cb) => {
      msgCbs.add(cb)
      return () => msgCbs.delete(cb)
    },
    onStatus: (cb) => {
      statusCbs.add(cb)
      return () => statusCbs.delete(cb)
    },
    close: () => {
      if (closed) return
      rawSend({ k: 'b' }, false)
      if (status === 'relay' && peerId) signal.send('relay', { from: myId, to: peerId, batch: outbox.map((o) => o.env).concat([{ k: 'b' }]) })
      closed = true
      clearInterval(helloTimer)
      clearInterval(pingTimer)
      clearInterval(flushTimer)
      if (connectTimer) clearTimeout(connectTimer)
      setTimeout(() => {
        pc?.close()
        signal.close()
      }, 150)
      setStatus('closed')
    },
  }
}
