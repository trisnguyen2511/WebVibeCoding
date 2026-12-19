'use client'
// Lobby side of multiplayer: create a room (code + QR) or join one, swap
// player cards, and tell each other when you're ready. The match itself is
// run by <Battle net={…}>.

import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { NET_VERSION, NetMessage, PlayerCard } from '@/lib/games/doodle-duel/netcode'
import { LinkRole, LinkStatus, PeerLink, SignalChannel, localSignal, makeRoomCode, normalizeRoomCode, openLink, supabaseSignal } from '@/lib/games/p2p'

export interface OnlineRoom {
  role: LinkRole
  code: string
  link: PeerLink<NetMessage>
  status: LinkStatus
  rival: PlayerCard | null
  rivalReady: boolean
  error: string | null
}

function makeSignal(code: string): SignalChannel {
  const local = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('net') === 'local'
  return local ? localSignal(code) : supabaseSignal(code)
}

export function onlineAvailable(): boolean {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('net') === 'local') return true
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
}

/** One room at a time. `onStart` fires on the guest when the host starts a match (also for rematches). */
export function useOnlineRoom(me: PlayerCard, onStart: (seed: number, hazards: boolean) => void) {
  const [room, setRoom] = useState<OnlineRoom | null>(null)
  const roomRef = useRef<OnlineRoom | null>(null)
  roomRef.current = room
  const meRef = useRef(me)
  meRef.current = me
  const startRef = useRef(onStart)
  startRef.current = onStart

  const patch = (p: Partial<OnlineRoom>) => setRoom((r) => (r ? { ...r, ...p } : r))

  const open = useCallback((role: LinkRole, code: string) => {
    roomRef.current?.link.close()
    const link = openLink<NetMessage>(role, makeSignal(code))
    const sayHello = () => link.send({ t: 'hello', v: NET_VERSION, player: meRef.current })
    link.onStatus((st) => {
      patch({ status: st })
      if (st === 'open' || st === 'relay') sayHello()
      if (st === 'closed') patch({ rival: null, rivalReady: false })
    })
    link.onMessage((m) => {
      if (m.t === 'hello') {
        if (m.v !== NET_VERSION) {
          patch({ error: 'Hai máy đang chạy phiên bản game khác nhau — tải lại trang trên cả hai máy nhé.' })
          return
        }
        setRoom((r) => {
          if (r && !r.rival) window.setTimeout(sayHello, 0) // make sure they got ours too
          return r ? { ...r, rival: m.player, error: null } : r
        })
      } else if (m.t === 'ready') patch({ rivalReady: true })
      else if (m.t === 'start') startRef.current(m.seed, m.hazards)
      else if (m.t === 'leave') patch({ rivalReady: false })
    })
    setRoom({ role, code, link, status: link.status, rival: null, rivalReady: false, error: null })
  }, [])

  const create = useCallback(() => open('host', makeRoomCode()), [open])
  const join = useCallback(
    (input: string): boolean => {
      const code = normalizeRoomCode(input)
      if (!code) return false
      open('guest', code)
      return true
    },
    [open]
  )
  const leave = useCallback(() => {
    roomRef.current?.link.send({ t: 'leave' })
    roomRef.current?.link.close()
    setRoom(null)
  }, [])
  const sendReady = useCallback(() => roomRef.current?.link.send({ t: 'ready' }), [])
  /** After a match: the guest must say "ready" again. */
  const resetReady = useCallback(() => patch({ rivalReady: false }), [])

  // Close the link when leaving the page.
  useEffect(() => () => roomRef.current?.link.close(), [])

  return { room, create, join, leave, sendReady, resetReady }
}

const STATUS_TEXT: Record<LinkStatus, string> = {
  waiting: 'Đang chờ bạn vào phòng…',
  connecting: 'Đang kết nối…',
  open: 'Đã kết nối trực tiếp (P2P)',
  relay: 'Đã kết nối qua máy chủ (chậm hơn chút)',
  lost: 'Mạng chập chờn…',
  closed: 'Đã ngắt kết nối',
}

export function OnlinePanel({
  room,
  me,
  onName,
  onCreate,
  onJoin,
  onLeave,
  ready,
  initialCode,
}: {
  room: OnlineRoom | null
  me: PlayerCard
  onName: (name: string) => void
  onCreate: () => void
  onJoin: (code: string) => boolean
  onLeave: () => void
  /** Guest: already pressed "ready". */
  ready: boolean
  initialCode: string | null
}) {
  const [code, setCode] = useState(initialCode ?? '')
  const [bad, setBad] = useState(false)
  const [copied, setCopied] = useState(false)
  const available = onlineAvailable()
  const link =
    room && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${room.code}${new URLSearchParams(window.location.search).get('net') === 'local' ? '&net=local' : ''}`
      : ''

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Doodle Duel', text: `Vào đấu phép với mình! Mã phòng ${room?.code}`, url: link })
      else {
        await navigator.clipboard.writeText(link)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      }
    } catch {
      /* cancelled */
    }
  }

  if (!available) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-3 text-xs text-muted">
        👥 Chơi online cần máy chủ kết nối (Supabase) — chưa được cấu hình trên bản này.
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-accent/40 bg-surface p-4">
      <label className="block text-[11px] font-semibold text-muted">
        Tên của bạn
        <input
          value={me.name}
          maxLength={16}
          onChange={(e) => onName(e.target.value)}
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="Phù thuỷ vô danh"
        />
      </label>

      {!room ? (
        <div className="mt-3 grid gap-2">
          <button onClick={onCreate} className="rounded-xl bg-accent py-2.5 text-sm font-bold text-white">
            ➕ Tạo phòng mới
          </button>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase())
                setBad(false)
              }}
              maxLength={8}
              placeholder="MÃ PHÒNG"
              className={`min-w-0 flex-1 rounded-xl border bg-background px-3 py-2 text-center font-mono text-base tracking-[0.3em] text-fg outline-none focus:border-accent ${bad ? 'border-red-400' : 'border-border'}`}
            />
            <button onClick={() => setBad(!onJoin(code))} className="shrink-0 rounded-xl border border-accent px-4 text-sm font-bold text-accent-soft">
              Vào
            </button>
          </div>
          {bad && <p className="text-[11px] text-red-400">Mã phòng gồm 5 ký tự chữ/số — kiểm tra lại nhé.</p>}
          <p className="text-[11px] text-muted">Mỗi người một điện thoại. Một người tạo phòng, người kia quét QR hoặc nhập mã.</p>
        </div>
      ) : (
        <div className="mt-3">
          <div className="flex items-start gap-3">
            {room.role === 'host' && (
              <div className="shrink-0 rounded-xl bg-white p-1.5">
                <QRCodeSVG value={link} size={104} bgColor="#FFFFFF" fgColor="#08080E" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-muted">{room.role === 'host' ? 'Mã phòng của bạn' : 'Đang vào phòng'}</div>
              <div className="font-mono text-2xl font-bold tracking-[0.25em] text-fg">{room.code}</div>
              <div className={`mt-1 text-[11px] ${room.status === 'open' || room.status === 'relay' ? 'text-emerald-400' : room.status === 'closed' || room.status === 'lost' ? 'text-red-400' : 'text-muted'}`}>
                {room.status === 'open' || room.status === 'relay' ? '● ' : '○ '}
                {STATUS_TEXT[room.status]}
              </div>
              {room.role === 'host' && (
                <button onClick={share} className="mt-2 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-fg">
                  {copied ? '✓ Đã chép link' : '🔗 Gửi link mời'}
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-border bg-background/60 p-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-xl">{me.avatar}</span>
              <span className="flex-1 truncate font-semibold text-fg">{me.name || 'Bạn'}</span>
              <span className="text-[10px] text-muted">{room.role === 'host' ? 'chủ phòng' : ready ? '✅ sẵn sàng' : 'khách'}</span>
            </div>
            <div className="my-1.5 text-center font-display text-xs font-bold text-accent-soft">VS</div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-xl">{room.rival?.avatar ?? '❔'}</span>
              <span className="flex-1 truncate font-semibold text-fg">{room.rival?.name ?? 'Chưa có ai…'}</span>
              {room.rival && room.role === 'host' && (
                <span className="text-[10px] text-muted">{room.rivalReady ? '✅ sẵn sàng' : '⏳ chưa sẵn sàng'}</span>
              )}
            </div>
          </div>
          {room.error && <p className="mt-2 text-[11px] text-red-400">{room.error}</p>}
          <button onClick={onLeave} className="mt-2 w-full rounded-xl border border-border py-2 text-xs font-semibold text-muted">
            Rời phòng
          </button>
        </div>
      )}
    </div>
  )
}
