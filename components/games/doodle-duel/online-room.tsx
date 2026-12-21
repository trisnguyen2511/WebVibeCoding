'use client'
// Lobby side of multiplayer: create a room (code + QR) or join one, swap
// player cards, and tell each other when you're ready. The match itself is
// run by <Battle net={…}>.

import dynamic from 'next/dynamic'
import { FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import { NET_CAPS, NET_VERSION, NetCap, NetMessage, PlayerCard } from '@/lib/games/doodle-duel/netcode'
import { AR_ONLY_BADGE, AR_ONLY_DESC, AR_ONLY_LABEL, InputSource, arOnlyPlayerStatus, arOnlyStartCheck, readArOnly, readCaps } from '@/lib/games/doodle-duel/ar-only'
import { getGlove } from '@/lib/games/doodle-duel/gloves'
import {
  PhaseTone,
  SignalState,
  checkRoomCode,
  cleanRoomInput,
  formatElapsed,
  inviteText,
  linkBadge,
  phaseInfo,
  phaseIsBusy,
  roomPhase,
  roomSteps,
  ROOM_CODE_LEN,
  ROOM_CODE_MAX,
} from '@/lib/games/doodle-duel/online-room-ui'
import { LinkRole, LinkStatus, PeerLink, SignalChannel, localSignal, makeRoomCode, normalizeRoomCode, openLink, supabaseSignal } from '@/lib/games/p2p'
import { FOCUS, TEXT_2, TEXT_3 } from './ui'

// The QR only shows once you host a room: keep the encoder out of the lobby's first load.
const QRCodeSVG = dynamic(() => import('qrcode.react').then((m) => m.QRCodeSVG), {
  ssr: false,
  loading: () => <span className="block h-[112px] w-[112px]" aria-hidden />,
})

export interface OnlineRoom {
  role: LinkRole
  code: string
  link: PeerLink<NetMessage>
  status: LinkStatus
  rival: PlayerCard | null
  rivalReady: boolean
  error: string | null
  /** Is the signalling channel (room server) reachable? */
  signal: SignalState
  /** Guest: someone answered on this room's channel. */
  peerSeen: boolean
  /** A rival joined at some point since the room was (re)opened. */
  hadRival: boolean
  versionMismatch: boolean
  /** Date.now() when the room was (re)opened — drives timeouts. */
  openedAt: number
  /** Open the same room again (same role + code) — the retry button. */
  reopen: () => void
  /** Room rule (host decides, guest mirrors): both players may only draw with the camera. */
  arOnly: boolean
  /** What the rival's build understands (null until their hello; [] = an older build). */
  rivalCaps: NetCap[] | null
  /** Guest told us whether their camera opened (null = not yet / not needed). */
  rivalCam: boolean | null
}

export const isLocalNet = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('net') === 'local'

/** A signal channel that never connects (used when the real one can't even be created). */
const DEAD_SIGNAL: SignalChannel = { send: () => undefined, on: () => undefined, ready: () => new Promise<void>(() => undefined), close: () => undefined }

/** Wrap the room's signal channel so the screen can tell "server unreachable" from "nobody's there". */
export function makeSignal(code: string, watch: { ready: () => void; failed: () => void; heard: () => void }): SignalChannel {
  let inner: SignalChannel
  try {
    inner = isLocalNet() ? localSignal(code) : supabaseSignal(code)
  } catch {
    watch.failed()
    return DEAD_SIGNAL
  }
  return {
    send: (event, payload) => {
      try {
        inner.send(event, payload)
      } catch {
        /* the timeout will show the error */
      }
    },
    on: (event, cb) =>
      inner.on(event, (p) => {
        watch.heard()
        cb(p)
      }),
    ready: () => {
      const r = inner.ready()
      r.then(watch.ready, watch.failed)
      return r
    },
    close: () => inner.close(),
  }
}

export function onlineAvailable(): boolean {
  if (isLocalNet()) return true
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
}

/** One room at a time. `onStart` fires on the guest when the host starts a match (also for rematches). */
export function useOnlineRoom(me: PlayerCard, onStart: (seed: number, hazards: boolean, arOnly: boolean) => void) {
  const [room, setRoom] = useState<OnlineRoom | null>(null)
  const roomRef = useRef<OnlineRoom | null>(null)
  roomRef.current = room
  const meRef = useRef(me)
  meRef.current = me
  const startRef = useRef(onStart)
  startRef.current = onStart
  /** Guest pressed "ready" — say it again if we reconnect to the host. */
  const meReadyRef = useRef(false)
  /** Host: the room's AR-only rule (kept across reopening the room). */
  const arOnlyRef = useRef(false)

  const open = useCallback((role: LinkRole, code: string) => {
    roomRef.current?.link.close()
    let link: PeerLink<NetMessage> | null = null
    // Only ever patch the room this link belongs to (an old link may still fire late).
    const patch = (p: Partial<OnlineRoom>) => setRoom((r) => (r && link && r.link === link ? { ...r, ...p } : r))
    const signal = makeSignal(code, {
      ready: () => patch({ signal: 'ready' }),
      failed: () => patch({ signal: 'failed' }),
      heard: () => {
        if (role === 'guest') setRoom((r) => (r && link && r.link === link && !r.peerSeen ? { ...r, peerSeen: true } : r))
      },
    })
    const l = openLink<NetMessage>(role, signal)
    link = l
    const sayHello = () => l.send({ t: 'hello', v: NET_VERSION, player: meRef.current, caps: NET_CAPS })
    const sayRules = () => l.send({ t: 'rules', arOnly: arOnlyRef.current })
    l.onStatus((st) => {
      patch({ status: st })
      if (st === 'open' || st === 'relay') sayHello()
      if (st === 'closed') patch({ rival: null, rivalReady: false, rivalCaps: null, rivalCam: null })
    })
    l.onMessage((m) => {
      if (m.t === 'hello') {
        if (m.v !== NET_VERSION) {
          patch({ versionMismatch: true, error: 'Hai máy đang chạy phiên bản game khác nhau — tải lại trang trên cả hai máy nhé.' })
          return
        }
        setRoom((r) => {
          if (!r || r.link !== l) return r
          if (!r.rival) {
            window.setTimeout(sayHello, 0) // make sure they got ours too
            if (role === 'guest' && meReadyRef.current) window.setTimeout(() => l.send({ t: 'ready' }), 0)
          }
          return { ...r, rival: m.player, hadRival: true, error: null, versionMismatch: false, rivalCaps: readCaps(m.caps) }
        })
        // Host: (re)tell the guest the room's rules every time they say hello.
        if (role === 'host') window.setTimeout(sayRules, 0)
      } else if (m.t === 'ready') patch({ rivalReady: true })
      else if (m.t === 'rules') {
        if (role !== 'guest') return
        const on = readArOnly(m.arOnly)
        setRoom((r) => {
          if (!r || r.link !== l || r.arOnly === on) return r
          // Switched on: everyone gets ready again (the guest may need to open the camera now).
          if (on) meReadyRef.current = false
          return { ...r, arOnly: on }
        })
      } else if (m.t === 'cam') {
        if (role !== 'host') return
        patch(m.ok === true ? { rivalCam: true } : { rivalCam: false, rivalReady: false })
      } else if (m.t === 'start') startRef.current(m.seed, m.hazards, readArOnly(m.arOnly))
      else if (m.t === 'leave') patch({ rivalReady: false })
    })
    setRoom({
      role,
      code,
      link: l,
      status: l.status,
      rival: null,
      rivalReady: false,
      error: null,
      // The local (same-browser) channel is ready at once.
      signal: isLocalNet() ? 'ready' : 'pending',
      peerSeen: false,
      hadRival: false,
      versionMismatch: false,
      openedAt: Date.now(),
      reopen: () => open(role, code),
      arOnly: role === 'host' ? arOnlyRef.current : false,
      rivalCaps: null,
      rivalCam: null,
    })
  }, [])

  const create = useCallback(() => {
    arOnlyRef.current = false
    open('host', makeRoomCode())
  }, [open])
  const join = useCallback(
    (input: string): boolean => {
      const code = normalizeRoomCode(cleanRoomInput(input))
      if (!code) return false
      open('guest', code)
      return true
    },
    [open]
  )
  const leave = useCallback(() => {
    roomRef.current?.link.send({ t: 'leave' })
    roomRef.current?.link.close()
    meReadyRef.current = false
    setRoom(null)
  }, [])
  const sendReady = useCallback(() => {
    meReadyRef.current = true
    roomRef.current?.link.send({ t: 'ready' })
  }, [])
  /** Host: switch the AR-only rule (switching it on asks the guest to get ready again). */
  const setArOnly = useCallback((on: boolean) => {
    const r = roomRef.current
    if (!r || r.role !== 'host' || arOnlyRef.current === on) return
    arOnlyRef.current = on
    setRoom((cur) => (cur && cur.link === r.link ? { ...cur, arOnly: on, ...(on ? { rivalReady: false, rivalCam: null } : {}) } : cur))
    r.link.send({ t: 'rules', arOnly: on })
  }, [])
  /** Guest: tell the host whether the camera opened (AR-only rooms). */
  const sendCam = useCallback((ok: boolean) => {
    roomRef.current?.link.send({ t: 'cam', ok })
  }, [])
  /** After a match: the guest must say "ready" again. */
  const resetReady = useCallback(() => {
    meReadyRef.current = false
    setRoom((r) => (r ? { ...r, rivalReady: false } : r))
  }, [])

  // Close the link when leaving the page.
  useEffect(() => () => roomRef.current?.link.close(), [])

  return { room, create, join, leave, sendReady, resetReady, setArOnly, sendCam }
}

// ── small helpers ─────────────────────────────────────────────

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to the old way (http, iframes…) */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

const BTN = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-50 ${FOCUS}`
const BTN_PRIMARY = `${BTN} bg-accent text-white`
const BTN_OUTLINE = `${BTN} border border-accent/60 text-accent-soft`
const BTN_QUIET = `${BTN} border border-border text-fg/80`
const INPUT = `min-h-[44px] w-full rounded-xl border bg-background px-3 text-fg outline-none transition focus:border-accent focus-visible:ring-2 focus-visible:ring-accent-soft/60`

const TONE_BORDER: Record<PhaseTone, string> = {
  busy: 'border-accent/40',
  idle: 'border-border',
  ok: 'border-emerald-400/60',
  warn: 'border-accent-soft/70',
  error: 'border-red-400/70',
}
const TONE_ICON: Record<Exclude<PhaseTone, 'busy'>, string> = { idle: '⏳', ok: '✅', warn: '⚠️', error: '⛔' }

function Spinner() {
  return <span aria-hidden className="inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-accent-soft/30 border-t-accent-soft motion-reduce:animate-none" />
}

function Steps({ steps, current, complete }: { steps: string[]; current: number; complete: boolean }) {
  return (
    <ol className="mt-3 flex items-start" aria-label={`Bước ${Math.min(current + 1, steps.length)} trên ${steps.length}`}>
      {steps.map((label, i) => {
        const done = complete || i < current
        const now = !complete && i === current
        return (
          <li key={label} className="relative flex flex-1 flex-col items-center text-center" aria-current={now ? 'step' : undefined}>
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-2.5 h-0.5 w-full -translate-y-1/2 ${done || now ? 'bg-accent' : 'bg-overlay/10'}`} />}
            <span
              className={`relative z-10 grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold ${
                done ? 'bg-accent text-white' : now ? 'border-2 border-accent-soft bg-surface text-accent-soft' : 'border-2 border-dashed border-fg/25 bg-surface text-transparent'
              }`}
            >
              {done ? '✓' : now ? <span className="h-1.5 w-1.5 rounded-full bg-accent-soft motion-safe:animate-pulse" /> : ''}
            </span>
            <span className={`mt-1 text-[10px] leading-tight ${done || now ? 'font-semibold text-fg' : TEXT_3}`}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

function PlayerRow({ player, you, tag, ready }: { player: PlayerCard | null; you: boolean; tag: 'host' | 'guest'; ready: boolean }) {
  if (!player)
    return (
      <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-dashed border-fg/20 px-3 py-2">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-overlay/[0.06] text-lg">
          ❔
        </span>
        <span className={`flex-1 text-sm ${TEXT_2}`}>Chờ người chơi thứ hai…</span>
      </div>
    )
  const glove = getGlove(player.glove)
  return (
    <div className={`flex min-h-[52px] items-center gap-3 rounded-xl border px-3 py-2 ${you ? 'border-accent/50 bg-accent/[0.06]' : 'border-border bg-background/60'}`}>
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-overlay/[0.06] text-xl">
        {player.avatar}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-fg">{player.name || 'Phù thuỷ'}</span>
          {you && <span className="shrink-0 text-[10px] font-semibold text-accent-soft">(bạn)</span>}
        </span>
        <span className={`block truncate text-[11px] ${TEXT_2}`}>
          {tag === 'host' ? '👑 Chủ phòng' : '🎒 Khách'} · {glove.name}
        </span>
      </span>
      {tag === 'guest' &&
        (ready ? (
          <span className="shrink-0 rounded-full bg-accent px-2 py-1 text-[10px] font-bold text-white">✓ Sẵn sàng</span>
        ) : (
          <span className={`shrink-0 rounded-full bg-overlay/[0.07] px-2 py-1 text-[10px] font-semibold ${TEXT_2}`}>Chưa sẵn sàng</span>
        ))}
    </div>
  )
}

/** Luật phòng: the host's switches (the guest sees them read-only, before the match). */
function RoomRules({ room, host, input, camFailed, onArOnly }: { room: OnlineRoom; host: boolean; input: InputSource; camFailed: boolean; onArOnly?: (on: boolean) => void }) {
  const on = room.arOnly
  const mine = arOnlyPlayerStatus({ arOnly: on, input, cameraFailed: camFailed })
  const rivalName = room.rival?.name || 'Bạn kia'
  const start = host ? arOnlyStartCheck({ arOnly: on, rivalName, rivalCaps: room.rivalCaps, rivalCam: room.rivalCam }) : null
  return (
    <div className={`mt-3 rounded-xl border p-3 ${on ? 'border-accent/60 bg-accent/[0.06]' : 'border-border bg-background/60'}`} data-room-rules>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-semibold uppercase tracking-wider ${TEXT_2}`}>Luật phòng</span>
        {!host && <span className={`text-[10px] ${TEXT_3}`}>Chủ phòng chọn</span>}
      </div>
      {host ? (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => onArOnly?.(!on)}
          className={`mt-1.5 flex min-h-[44px] w-full items-center gap-3 rounded-lg text-left ${FOCUS}`}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-fg">{AR_ONLY_LABEL}</span>
            <span className={`block text-[11px] leading-snug ${TEXT_2}`}>{AR_ONLY_DESC}</span>
          </span>
          <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-accent' : 'bg-overlay/15'}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </button>
      ) : (
        <div className="mt-1.5 flex min-h-[44px] items-center gap-3">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-fg">{AR_ONLY_LABEL}</span>
            <span className={`block text-[11px] leading-snug ${TEXT_2}`}>{on ? AR_ONLY_DESC : 'Tắt — vẽ bằng camera hay cảm ứng đều được.'}</span>
          </span>
          <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${on ? 'bg-accent text-white' : `bg-overlay/[0.07] ${TEXT_2}`}`}>{on ? 'BẬT' : 'TẮT'}</span>
        </div>
      )}
      {on && (
        <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-bold text-accent-soft">{AR_ONLY_BADGE}</p>
      )}
      {mine.message && (
        <p role={mine.status === 'camera-failed' ? 'alert' : undefined} className={`mt-2 text-[11px] leading-snug ${mine.status === 'camera-failed' ? 'text-red-400' : TEXT_2}`}>
          {mine.status === 'camera-failed' ? '⛔ ' : '📷 '}
          {mine.message}
        </p>
      )}
      {start && !start.ok && start.reason && (
        <p role="alert" className="mt-2 text-[11px] leading-snug text-red-400">
          ⚠️ {start.reason}
        </p>
      )}
    </div>
  )
}

// ── the panel ─────────────────────────────────────────────────

export function OnlinePanel({
  room,
  me,
  onName,
  onCreate,
  onJoin,
  onLeave,
  ready,
  initialCode,
  onArOnly,
  input = 'camera',
  camFailed = false,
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
  /** Host: switch the room's "📷 Chỉ vẽ bằng cam AR" rule. */
  onArOnly?: (on: boolean) => void
  /** How this player plays when the room doesn't force anything. */
  input?: InputSource
  /** This phone's camera wouldn't open for an AR-only match. */
  camFailed?: boolean
}) {
  const [code, setCode] = useState(() => cleanRoomInput(initialCode ?? ''))
  const [tried, setTried] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [canPaste, setCanPaste] = useState(false)
  const toastTimer = useRef<number | null>(null)
  const ids = useId()
  const available = onlineAvailable()

  // A 1s clock while in a room: timeouts, elapsed time, ping badge.
  useEffect(() => {
    if (!room) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [room])
  useEffect(() => setCanPaste(typeof navigator !== 'undefined' && !!navigator.clipboard?.readText), [])
  useEffect(() => {
    if (!confirmLeave) return
    const t = window.setTimeout(() => setConfirmLeave(false), 3000)
    return () => window.clearTimeout(t)
  }, [confirmLeave])
  useEffect(() => () => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
  }, [])

  const showToast = (text: string) => {
    setToast(text)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1800)
  }

  const link =
    room && typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}?room=${room.code}${isLocalNet() ? '&net=local' : ''}` : ''

  const copyCode = async () => {
    if (!room) return
    showToast((await copyText(room.code)) ? `Đã chép mã ${room.code}` : 'Không chép được — đọc mã cho bạn nhé')
  }
  const share = async () => {
    if (!room) return
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Doodle Duel', text: inviteText(room.code), url: link })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return // the player closed the share sheet
      }
    }
    showToast((await copyText(`${inviteText(room.code)}\n${link}`)) ? 'Đã chép link mời' : 'Không chép được link — gửi mã cho bạn nhé')
  }
  const pasteCode = async () => {
    try {
      const t = await navigator.clipboard.readText()
      setCode(cleanRoomInput(t))
      setTried(false)
    } catch {
      showToast('Không đọc được bộ nhớ tạm — giữ ô nhập để dán')
    }
  }

  const check = checkRoomCode(code)
  const submitJoin = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (check.state === 'ok' && check.code) onJoin(check.code)
  }
  const leave = (keepCode: boolean) => {
    if (room && keepCode) setCode(room.code)
    setConfirmLeave(false)
    setTried(false)
    onLeave()
  }

  const toastEl = (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[7.5rem] z-50 flex justify-center px-4">
      {toast && (
        <span className="rounded-full border border-accent/50 bg-surface px-4 py-2 text-sm font-semibold text-fg shadow-[0_8px_30px_rgba(124,58,237,0.35)] motion-safe:animate-msg-in">
          ✓ {toast}
        </span>
      )}
    </div>
  )

  if (!available) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-surface p-4">
        <div className="flex items-start gap-3">
          <span aria-hidden className="text-2xl leading-none">
            🔌
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-sm font-semibold text-fg">Chơi online chưa được bật</h3>
            <p className={`mt-1 text-xs leading-snug ${TEXT_2}`}>
              Bản game này chưa nối máy chủ phòng chơi nên chưa tạo hay vào phòng được. Bạn vẫn chơi với máy, leo tháp hay đánh trùm bình thường nhé.
            </p>
            {initialCode && (
              <p className={`mt-2 text-xs ${TEXT_2}`}>
                Bạn được mời vào phòng <span className="font-mono font-bold tracking-widest text-fg">{cleanRoomInput(initialCode)}</span> — hãy mở link mời trên bản có chơi online.
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── not in a room: create or join ──
  if (!room) {
    const showErr = tried && check.state !== 'ok'
    return (
      <div className="rounded-2xl border border-accent/40 bg-surface p-4">
        {toastEl}
        <label className="block text-[11px] font-semibold text-muted" htmlFor={`${ids}-name`}>
          Tên của bạn (đối thủ sẽ thấy)
        </label>
        <input
          id={`${ids}-name`}
          value={me.name}
          maxLength={16}
          onChange={(e) => onName(e.target.value)}
          autoComplete="nickname"
          enterKeyHint="done"
          className={`${INPUT} mt-1 border-border text-sm`}
          placeholder="Phù thuỷ vô danh"
        />

        <div className="mt-4">
          <button type="button" onClick={onCreate} className={`${BTN_PRIMARY} w-full flex-col gap-0 py-2.5`}>
            <span className="text-base font-bold">🏠 Tạo phòng mới</span>
            <span className="text-[11px] font-medium text-white/80">Bạn làm chủ phòng · gửi mã / QR cho bạn</span>
          </button>
        </div>

        <div className="my-4 flex items-center gap-3" aria-hidden>
          <span className="h-px flex-1 bg-overlay/10" />
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${TEXT_3}`}>hoặc</span>
          <span className="h-px flex-1 bg-overlay/10" />
        </div>

        <form onSubmit={submitJoin} noValidate>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${ids}-code`} className="text-sm font-semibold text-fg">
              🔑 Vào phòng của bạn
            </label>
            {canPaste && (
              <button type="button" onClick={pasteCode} className={`${BTN} -mr-2 min-h-[44px] px-2 text-xs text-accent-soft`}>
                📋 Dán mã
              </button>
            )}
          </div>
          <div className="mt-1 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <input
                id={`${ids}-code`}
                value={code}
                onChange={(e) => {
                  setCode(cleanRoomInput(e.target.value))
                  setTried(false)
                }}
                onPaste={(e) => {
                  const t = e.clipboardData.getData('text')
                  if (!t) return
                  e.preventDefault()
                  setCode(cleanRoomInput(t))
                  setTried(false)
                }}
                aria-label="Mã phòng"
                aria-invalid={showErr}
                aria-describedby={`${ids}-hint`}
                maxLength={ROOM_CODE_MAX}
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="go"
                placeholder="MÃ PHÒNG"
                className={`${INPUT} min-h-[52px] pr-11 text-center font-mono text-xl font-bold uppercase tracking-[0.3em] placeholder:text-base placeholder:font-semibold placeholder:tracking-[0.2em] placeholder:text-fg/30 ${
                  showErr ? 'border-red-400' : check.state === 'ok' ? 'border-accent/70' : 'border-border'
                }`}
              />
              <span aria-hidden className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] ${check.state === 'ok' ? 'text-accent-soft' : TEXT_3}`}>
                {code.length}/{ROOM_CODE_LEN}
              </span>
            </div>
            <button type="submit" disabled={check.state !== 'ok'} className={`${BTN_OUTLINE} min-h-[52px] shrink-0 px-4 font-bold disabled:border-border disabled:text-fg/40 disabled:opacity-100`}>
              Vào phòng
            </button>
          </div>
          <p id={`${ids}-hint`} aria-live="polite" className={`mt-1.5 text-[11px] ${showErr || check.state === 'bad' ? 'text-red-400' : check.state === 'ok' ? 'text-accent-soft' : TEXT_2}`}>
            {check.message}
          </p>
        </form>
        <p className={`mt-3 text-[11px] leading-snug ${TEXT_3}`}>Mỗi người một điện thoại. Có link mời thì chỉ cần mở link — game tự vào phòng.</p>
      </div>
    )
  }

  // ── in a room ──
  const host = room.role === 'host'
  const elapsedMs = Math.max(0, now - room.openedAt)
  const phase = roomPhase({
    role: room.role,
    status: room.status,
    signal: room.signal,
    peerSeen: room.peerSeen,
    hasRival: !!room.rival,
    hadRival: room.hadRival,
    rivalReady: room.rivalReady,
    meReady: ready,
    versionMismatch: room.versionMismatch,
    elapsedMs,
  })
  const info = phaseInfo(phase, room.role, room.rival?.name || 'Bạn kia')
  const busy = phaseIsBusy(phase)
  const badge = linkBadge(room.status, room.link.rttMs)
  const showQr = host && !room.rival && phase !== 'signal-error'
  const spelled = room.code.split('').join(' ')
  const meCard: PlayerCard = { ...me, name: me.name.trim() || 'Phù thuỷ' }

  return (
    <div className="rounded-2xl border border-accent/40 bg-surface p-4">
      {toastEl}
      {/* Code + invite */}
      <div className={showQr ? 'flex items-center gap-3' : ''}>
        {showQr && (
          <div className="shrink-0 rounded-xl bg-white p-1.5">
            <QRCodeSVG value={link} size={112} bgColor="#FFFFFF" fgColor="#08080E" aria-label={`Mã QR vào phòng ${room.code}`} role="img" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-semibold ${TEXT_2}`}>{host ? 'Mã phòng của bạn' : 'Phòng'}</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${host ? 'bg-accent text-white' : 'bg-overlay/[0.08] text-fg/70'}`}>{host ? 'CHỦ PHÒNG' : 'KHÁCH'}</span>
          </div>
          <div data-room-code={room.code} aria-label={`Mã phòng ${spelled}`} className={`font-mono font-bold leading-tight tracking-[0.2em] text-fg ${host ? 'text-4xl' : 'text-2xl'}`}>
            {room.code}
          </div>
          {host && (
            <div className={`mt-2 grid gap-2 ${showQr ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <button type="button" onClick={copyCode} className={BTN_QUIET}>
                📋 Chép mã
              </button>
              <button type="button" onClick={share} className={BTN_OUTLINE}>
                🔗 Gửi link mời
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Connection status */}
      <div className={`mt-3 rounded-xl border bg-background/60 p-3 ${TONE_BORDER[info.tone]}`}>
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center text-base leading-none">
            {info.tone === 'busy' ? <Spinner /> : <span aria-hidden>{TONE_ICON[info.tone]}</span>}
          </span>
          <div role="status" aria-live="polite" className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-fg">{info.title}</div>
            <p className={`mt-0.5 text-[11px] leading-snug ${TEXT_2}`}>{info.hint}</p>
          </div>
          {busy && (
            <span aria-hidden className={`shrink-0 font-mono text-[11px] ${TEXT_3}`}>
              {formatElapsed(elapsedMs)}
            </span>
          )}
          {badge && !busy && <span className={`shrink-0 rounded-full bg-overlay/[0.07] px-2 py-0.5 font-mono text-[10px] ${TEXT_2}`}>{badge}</span>}
        </div>
        <Steps steps={roomSteps(room.role)} current={info.step} complete={info.complete} />
        {info.retry && (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={room.reopen} className={`${BTN_PRIMARY} flex-1`}>
              {info.retryLabel}
            </button>
            {!host && (
              <button type="button" onClick={() => leave(true)} className={`${BTN_QUIET} flex-1`}>
                ✏️ Đổi mã
              </button>
            )}
          </div>
        )}
      </div>

      {/* Players */}
      <div className="mt-3 grid gap-1.5" aria-label="Người chơi trong phòng">
        <PlayerRow player={meCard} you tag={host ? 'host' : 'guest'} ready={ready} />
        <div aria-hidden className="text-center font-display text-[11px] font-bold tracking-widest text-accent-soft">
          VS
        </div>
        <PlayerRow player={room.rival} you={false} tag={host ? 'guest' : 'host'} ready={room.rivalReady} />
      </div>

      <RoomRules room={room} host={host} input={input} camFailed={camFailed} onArOnly={onArOnly} />

      <button
        type="button"
        onClick={() => (room.rival && !confirmLeave ? setConfirmLeave(true) : leave(false))}
        className={`${BTN} mt-3 w-full border ${confirmLeave ? 'border-red-400 text-red-400' : 'border-border text-fg/70'}`}
      >
        {confirmLeave ? 'Chắc chắn rời? Bấm lần nữa' : '🚪 Rời phòng'}
      </button>
    </div>
  )
}
