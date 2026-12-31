// Chộp Màu — how the phones of one room talk: one broadcast room, everybody hears everybody.
// Supabase Realtime in the real world; a BroadcastChannel between tabs when it is not configured (tests, local dev).

import type { RealtimeChannel } from '@supabase/supabase-js'

export interface Wire {
  send(payload: object): void
  onMessage(cb: (payload: unknown) => void): void
  /** `true` once messages can be sent and heard. */
  onLive(cb: (live: boolean) => void): void
  close(): void
}

export const hasRealtime = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

const room = (code: string) => `chop-mau-${code}`

function supabaseWire(code: string): Wire {
  // Loaded on first use, so the page itself stays light.
  const sbP = import('@/lib/supabase-browser').then((m) => m.getSupabaseBrowser())
  let onMsg: (p: unknown) => void = () => undefined
  let onLive: (l: boolean) => void = () => undefined
  let channel: RealtimeChannel | null = null
  let live = false
  let closed = false
  // Sending before the room is joined would go out over plain HTTP, one request each: keep the few early ones instead.
  let early: object[] = []
  void sbP
    .then((sb) => {
      if (closed) return
      const ch = sb.channel(room(code), { config: { broadcast: { self: false } } })
      channel = ch
      ch.on('broadcast', { event: 'm' }, ({ payload }: { payload?: unknown }) => onMsg(payload)).subscribe((status) => {
        live = status === 'SUBSCRIBED'
        onLive(live)
        if (!live) return
        for (const p of early) void ch.send({ type: 'broadcast', event: 'm', payload: p })
        early = []
      })
    })
    .catch(() => onLive(false))
  return {
    send: (payload) => {
      if (closed) return
      if (live && channel) void channel.send({ type: 'broadcast', event: 'm', payload })
      else early = [...early.slice(-7), payload]
    },
    onMessage: (cb) => { onMsg = cb },
    onLive: (cb) => { onLive = cb; cb(live) },
    close: () => {
      closed = true
      const ch = channel
      if (ch) void sbP.then((sb) => sb.removeChannel(ch)).catch(() => undefined)
    },
  }
}

function localWire(code: string): Wire {
  const bc = new BroadcastChannel(room(code))
  let onMsg: (p: unknown) => void = () => undefined
  bc.onmessage = (e: MessageEvent<unknown>) => onMsg(e.data)
  return {
    send: (payload) => bc.postMessage(payload),
    onMessage: (cb) => { onMsg = cb },
    onLive: (cb) => cb(true),
    close: () => bc.close(),
  }
}

export const openWire = (code: string): Wire => (hasRealtime ? supabaseWire(code) : localWire(code))
