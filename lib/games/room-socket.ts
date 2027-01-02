// The socket everybody in a room is on: whatever one says, all the others hear, unless it gets lost on the way.
// It looks after itself. Phones close sockets behind a page's back (the screen goes off, the player switches to Zalo to
// send the link), so a socket that may be dead is thrown away and replaced at once instead of waiting to find out.

export type Parcel = Record<string, unknown>

export interface RoomSocket {
  readonly up: boolean
  /** Lost without a word while the socket is down: whoever needs an answer asks again. */
  send(p: Parcel): void
  on(cb: (p: Parcel) => void): void
  /** Every time it is (again) possible to talk. */
  onUp(cb: () => void): void
  /** Nobody has been heard for a while: start afresh, in case it is this end. */
  revive(): void
  close(): void
}

/** One attempt: calls `up` when it can talk, `down` when it is no more. */
export interface Plug { send(p: Parcel): void; close(): void }
export type Connect = (on: { up: () => void; down: () => void; hear: (p: Parcel) => void }) => Plug

/** No answer for this long: try again. */
const PATIENCE_MS = 6000
/** Waits between tries. The first is short: mostly it is a phone that has just woken up. */
const WAITS = [200, 800, 2000, 4000]
/** In the background for this long, and the socket is not trusted any more. */
const NAP_MS = 1500

export function roomSocket(connect: Connect): RoomSocket {
  const hearers = new Set<(p: Parcel) => void>()
  const uppers = new Set<() => void>()
  let plug: Plug | null = null
  let up = false
  let closed = false
  let tries = 0
  /** Anything an older attempt still has to say is not listened to. */
  let run = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const drop = () => {
    run++
    up = false
    clearTimeout(timer)
    const old = plug
    plug = null
    old?.close()
  }
  const again = () => {
    drop()
    if (!closed) timer = setTimeout(start, WAITS[Math.min(tries++, WAITS.length - 1)])
  }
  function start() {
    drop()
    if (closed) return
    const mine = run
    timer = setTimeout(again, PATIENCE_MS)
    plug = connect({
      up: () => {
        if (mine !== run || up) return
        clearTimeout(timer)
        up = true
        tries = 0
        uppers.forEach((cb) => cb())
      },
      down: () => { if (mine === run) again() },
      hear: (p) => { if (mine === run) hearers.forEach((cb) => cb(p)) },
    })
  }

  let hiddenAt: number | null = null
  const seen = () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now()
    else if (hiddenAt !== null) {
      const nap = Date.now() - hiddenAt
      hiddenAt = null
      if (nap > NAP_MS) start()
    }
  }
  const back = () => start()
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('online', back)
  }
  start()

  return {
    get up() { return up },
    send: (p) => { if (up) plug?.send(p) },
    on: (cb) => { hearers.add(cb) },
    onUp: (cb) => { uppers.add(cb) },
    revive: () => { if (up) start() },
    close: () => {
      closed = true
      drop()
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', seen)
        window.removeEventListener('online', back)
      }
    },
  }
}

/** How often the line to the server is checked; twice that, and it counts as dead. */
const HEARTBEAT_MS = 8000
const EVENT = 'r'

/** Through Supabase Realtime. Every attempt has a client of its own, so nothing is left over from the one before. */
export const supabaseConnect = (room: string, url: string, key: string): Connect => (on) => {
  let gone = false
  let plug: Plug | null = null
  // Loaded when needed: most people play alone.
  import('@supabase/supabase-js').then(({ RealtimeClient }) => {
    if (gone) return
    const client = new RealtimeClient(`${url.replace(/\/$/, '').replace(/^http/, 'ws')}/realtime/v1`, {
      params: { apikey: key },
      heartbeatIntervalMs: HEARTBEAT_MS,
      heartbeatCallback: (s) => { if (s === 'timeout' || s === 'disconnected' || s === 'error') on.down() },
    })
    const channel = client.channel(`game-room-${room}`, { config: { broadcast: { self: false } } })
    channel.on('broadcast', { event: EVENT }, ({ payload }) => on.hear(payload as Parcel))
    channel.subscribe((s) => {
      if (s === 'SUBSCRIBED') on.up()
      else on.down()
    })
    plug = {
      send: (payload) => void channel.send({ type: 'broadcast', event: EVENT, payload }).catch(() => undefined),
      close: () => void client.disconnect(),
    }
  }, () => on.down())
  return {
    send: (p) => plug?.send(p),
    close: () => {
      gone = true
      // What was said last still has to get out.
      if (plug) setTimeout(plug.close, 250)
    },
  }
}

/** Tabs of one browser: for tests and for running the app without Supabase. */
export const tabsConnect = (room: string): Connect => (on) => {
  const bc = new BroadcastChannel(`game-room-${room}`)
  bc.onmessage = (e: MessageEvent<Parcel>) => on.hear(e.data)
  const timer = setTimeout(on.up, 0)
  return { send: (p) => bc.postMessage(p), close: () => { clearTimeout(timer); bc.close() } }
}
