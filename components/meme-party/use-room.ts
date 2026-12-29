'use client'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchRoom, sendCommand } from '@/lib/meme-party/client'
import { AVATARS, QUIPS } from '@/lib/meme-party/mc'
import { getSupabaseBrowser } from '@/lib/supabase-browser'
import type { Command, RoomView } from '@/lib/meme-party/types'

const POLL_MS = 1500
/** With a live channel, polling is only the safety net. */
const POLL_LIVE_MS = 4000
const hasRealtime = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export interface Reaction {
  id: number
  /** An emoji, or one of the ready-made lines. */
  emoji: string
  /** Who says the line. */
  from?: string
}

/**
 * Keeps this screen in step with the room. The server's answer is the only truth; the Supabase channel just says
 * "something changed, ask again" and carries the flying emoji. Without it the game still runs on polling alone.
 */
export function useRoom(code: string, token: string | null, ready: boolean) {
  const [view, setView] = useState<RoomView | null>(null)
  const [phaseStart, setPhaseStart] = useState(0)
  const [offline, setOffline] = useState(false)
  const [lost, setLost] = useState<{ code: string; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [reactions, setReactions] = useState<Reaction[]>([])
  const [live, setLive] = useState(false)
  const channel = useRef<RealtimeChannel | null>(null)
  const latest = useRef({ version: 0, tag: '', key: '' })
  const asking = useRef(false)
  /** Something changed while an answer was on its way, so that answer may already be old. */
  const askAgain = useRef(false)
  const sending = useRef(false)
  const nextId = useRef(1)

  const accept = useCallback((next: RoomView, tag: string) => {
    if (next.version < latest.current.version) return
    // Another situation starts the clock again.
    const key = `${next.phase}:${next.round?.index ?? -1}:${next.round?.situation?.id ?? ''}`
    if (key !== latest.current.key) setPhaseStart(Date.now() - next.phaseMs)
    latest.current = { version: next.version, tag, key }
    setView(next)
  }, [])

  const refreshRef = useRef<() => Promise<void>>(async () => {})
  const refresh = useCallback(async () => {
    if (!ready || !code) return
    if (asking.current) {
      askAgain.current = true
      return
    }
    asking.current = true
    askAgain.current = false
    const res = await fetchRoom(code, token, latest.current.tag)
    asking.current = false
    if (askAgain.current) setTimeout(() => void refreshRef.current(), 0)
    if (!res.ok) {
      if (res.code === 'gone' || res.code === 'room_not_found' || res.code === 'no_table') setLost({ code: res.code, message: res.error })
      else setOffline(true)
      return
    }
    setOffline(false)
    if (res.result.view) accept(res.result.view, res.result.tag)
  }, [accept, code, ready, token])

  // The 3-2-1 can start any moment: a lost nudge here would leave one phone counting behind the others.
  const tense = view?.phase === 'PICK'
  useEffect(() => {
    if (!ready || lost) return
    void refresh()
    const timer = setInterval(refresh, live && !tense ? POLL_LIVE_MS : POLL_MS)
    const back = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
    }
  }, [live, lost, ready, refresh, tense])

  const fly = useCallback((emoji: string, from?: string) => {
    const id = nextId.current++
    setReactions((list) => [...list.slice(-24), { id, emoji, from }])
    setTimeout(() => setReactions((list) => list.filter((x) => x.id !== id)), from ? SAY_MS : 2600)
  }, [])

  refreshRef.current = refresh
  useEffect(() => {
    if (!hasRealtime || !ready || !code) return
    const ch = getSupabaseBrowser().channel(`meme-room-${code}`)
    ch.on('broadcast', { event: 'changed' }, () => void refreshRef.current())
      .on('broadcast', { event: 'react' }, ({ payload }: { payload?: { emoji?: unknown; from?: unknown } }) => {
        // Anyone can write to the channel, so only what the game itself could have sent gets on screen.
        if (typeof payload?.emoji === 'string' && QUIPS.includes(payload.emoji) && typeof payload.from === 'string' && AVATARS.includes(payload.from)) fly(payload.emoji, payload.from)
        if (typeof payload?.emoji === 'string' && REACTIONS.includes(payload.emoji)) fly(payload.emoji)
      })
      .subscribe((status) => setLive(status === 'SUBSCRIBED'))
    channel.current = ch
    return () => {
      channel.current = null
      setLive(false)
      void getSupabaseBrowser().removeChannel(ch)
    }
  }, [code, fly, ready])

  const send = useCallback(async (command: Command): Promise<boolean> => {
    if (!token || sending.current) return false
    sending.current = true
    setBusy(true)
    setNotice(null)
    const res = await sendCommand(code, token, command)
    sending.current = false
    setBusy(false)
    if (!res.ok) {
      setNotice(res.error)
      void refresh()
      return false
    }
    if (res.result.view) accept(res.result.view, '')
    void channel.current?.send({ type: 'broadcast', event: 'changed', payload: {} })
    return true
  }, [accept, code, refresh, token])

  const mine = view?.members.find((m) => m.id === view.me?.id)?.avatar
  const saidAt = useRef(0)
  const react = useCallback((emoji: string) => {
    const from = QUIPS.includes(emoji) ? mine : undefined
    if (from) {
      // One line at a time, or nobody can read any of them.
      if (Date.now() - saidAt.current < 1200) return
      saidAt.current = Date.now()
    }
    fly(emoji, from)
    void channel.current?.send({ type: 'broadcast', event: 'react', payload: { emoji, from } })
  }, [fly, mine])

  return { view, phaseStart, offline, lost, busy, notice, setNotice, send, react, reactions }
}

/** How long a line stays on screen, see mk-say. */
const SAY_MS = 3800
export const REACTIONS = ['😂', '💀', '🔥', '🤡', '😭']
export type Room = ReturnType<typeof useRoom>
