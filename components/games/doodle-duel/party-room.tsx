'use client'
// Phòng chơi với bạn bè (2–6 người): the host opens a hub (one WebRTC link per
// guest, star topology), keeps the seat list (lib/.../party-room.ts) and sends
// every guest the roster after each change. Guests join with the plain guest
// link. An older build on the other end (no 'party' cap) gets today's 1v1 with
// the mirror protocol — the room then locks at 2.
//
// The match itself is run by <Battle net={…}>; this hook only hands over the links.

import dynamic from 'next/dynamic'
import { FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import { NET_CAPS_PARTY, NET_VERSION, NetCap, NetMessage, PlayerCard } from '@/lib/games/doodle-duel/netcode'
import { readArOnly, readCaps } from '@/lib/games/doodle-duel/ar-only'
import { getGlove } from '@/lib/games/doodle-duel/gloves'
import { PARTY_REFUSAL_TEXT, PartyMode, PartyRefusal, PartySeat, PartyStart, partyStartFor, readRefusal } from '@/lib/games/doodle-duel/party'
import {
  HOST_KEY,
  HostRoom,
  PARTY_MODE_DESC,
  PARTY_MODE_LABEL,
  TEAM_LABEL,
  circleInstruction,
  neighbourText,
  newHostRoom,
  readPartyStart,
  readRoster,
  roomIsLegacy,
  roomJoin,
  roomLeave,
  roomResetReady,
  roomRoster,
  roomSetCam,
  roomSetMode,
  roomSetPlayer,
  roomSetReady,
  roomStartCheck,
  roomTeams,
  roomToggleTeam,
  rosterFor,
  seatDiagramPoints,
  teamCounts,
} from '@/lib/games/doodle-duel/party-room'
import { SignalState, checkRoomCode, cleanRoomInput, formatElapsed, inviteText, linkBadge, ROOM_CODE_LEN, ROOM_CODE_MAX, SIGNAL_TIMEOUT_MS, JOIN_TIMEOUT_MS } from '@/lib/games/doodle-duel/online-room-ui'
import { HubLink, LinkRole, LinkStatus, PeerHub, PeerLink, SendOptions, groupLink, makeRoomCode, normalizeRoomCode, openHub, openLink } from '@/lib/games/p2p'
import { copyText, isLocalNet, makeSignal, onlineAvailable } from './online-room'
import { INK_LIVE_LABEL } from './pause-settings'
import { FOCUS, TEXT_2, TEXT_3 } from './ui'

const QRCodeSVG = dynamic(() => import('qrcode.react').then((m) => m.QRCodeSVG), {
  ssr: false,
  loading: () => <span className="block h-[104px] w-[104px]" aria-hidden />,
})

/** Lobby: a guest whose link stays 'lost' this long is dropped from the room. */
const LOBBY_LOST_DROP_MS = 15000
/** A refused / kicked phone gets this long to receive the reason before the link closes. */
const REFUSE_CLOSE_MS = 400

export interface GuestRoster {
  you: number
  seats: PartySeat[]
  mode: PartyMode
  maxPlayers: number
}

export interface FriendRoom {
  role: LinkRole
  code: string
  signal: SignalState
  openedAt: number
  /** Guest: the link to the host. Host: 'waiting' alone, 'open' once someone is in. */
  status: LinkStatus
  /** Guest: something answered on the room's channel. */
  peerSeen: boolean
  /** Guest: the host's card / caps (from its hello). */
  hostCard: PlayerCard | null
  hostCaps: NetCap[] | null
  /** Guest (party host): the seats as the host last sent them. */
  roster: GuestRoster | null
  /** Guest: the host turned us away. */
  refused: PartyRefusal | null
  versionMismatch: boolean
  /** Guest of an older host: its "AR only" rule. */
  legacyArOnly: boolean
  /** Guest: the host left the room. */
  hostLeft: boolean
  /** Host: the room (seats, mode, ready / camera). */
  host: HostRoom | null
  /** Host: link status per member key. */
  linkStatus: Record<string, LinkStatus>
  /** Guest: the link to the host. */
  link: PeerLink<NetMessage> | null
  reopen: () => void
}

/** What a guest's phone gets when the host starts a match. */
export interface GuestStart {
  seed: number
  hazards: boolean
  arOnly: boolean
  /** Party room (null = an older host: classic 1v1). */
  party: PartyStart | null
  link: PeerLink<NetMessage>
  host: PlayerCard
  hostCaps: NetCap[] | null
}

/** What the host's phone gets from startMatch. */
export type HostMatch =
  | { kind: 'legacy'; link: PeerLink<NetMessage>; rival: PlayerCard; rivalCaps: NetCap[]; arOnly: boolean }
  | {
      kind: 'party'
      start: PartyStart
      /** Link to the guest on each seat (seat 0 = the host: null). */
      links: (PeerLink<NetMessage> | null)[]
      broadcast: (msg: NetMessage, opts?: SendOptions) => void
      /** All the guests seen as one link (status chip, emotes, leave). */
      group: PeerLink<NetMessage>
    }

/** Guest-side: the room is an older host's classic 1v1. */
export const guestIsLegacy = (r: FriendRoom): boolean => r.role === 'guest' && r.hostCaps !== null && !r.hostCaps.includes('party')

export function usePartyRoom(me: PlayerCard, onStart: (s: GuestStart) => void) {
  const [room, setRoom] = useState<FriendRoom | null>(null)
  const roomRef = useRef<FriendRoom | null>(null)
  roomRef.current = room
  const meRef = useRef(me)
  meRef.current = me
  const startRef = useRef(onStart)
  startRef.current = onStart
  const meReadyRef = useRef(false)
  // Host plumbing (refs: the message handlers need the latest values synchronously).
  const hubRef = useRef<PeerHub<NetMessage> | null>(null)
  const guestLinkRef = useRef<PeerLink<NetMessage> | null>(null)
  const hostRef = useRef<HostRoom | null>(null)
  const linksRef = useRef(new Map<string, HubLink<NetMessage>>())
  const lostSinceRef = useRef(new Map<string, number>())
  /** Bumped on every (re)open: callbacks of an older room do nothing. */
  const genRef = useRef(0)

  const closeAll = useCallback(() => {
    genRef.current++
    hubRef.current?.close()
    hubRef.current = null
    guestLinkRef.current?.close()
    guestLinkRef.current = null
    linksRef.current = new Map()
    lostSinceRef.current = new Map()
    hostRef.current = null
  }, [])

  // ── host ──
  const setHost = useCallback((next: HostRoom) => {
    hostRef.current = next
    setRoom((r) => (r && r.role === 'host' ? { ...r, host: next, status: next.members.length > 1 ? 'open' : 'waiting' } : r))
  }, [])

  const sendRosters = useCallback(() => {
    const h = hostRef.current
    if (!h) return
    h.members.forEach((m, seat) => {
      if (seat === 0 || m.legacy) return
      linksRef.current.get(m.key)?.send(rosterFor(h, seat))
    })
  }, [])

  const commit = useCallback(
    (next: HostRoom) => {
      setHost(next)
      sendRosters()
    },
    [setHost, sendRosters]
  )

  const dropGuest = useCallback(
    (key: string, reason?: PartyRefusal) => {
      const link = linksRef.current.get(key)
      linksRef.current.delete(key)
      lostSinceRef.current.delete(key)
      if (link) {
        if (reason) link.send({ t: 'refuse', reason })
        window.setTimeout(() => hubRef.current?.drop(link), reason ? REFUSE_CLOSE_MS : 0)
      }
      const h = hostRef.current
      if (h && h.members.some((m) => m.key === key)) commit(roomLeave(h, key))
    },
    [commit]
  )

  const sayHello = (l: PeerLink<NetMessage>) => l.send({ t: 'hello', v: NET_VERSION, player: meRef.current, caps: NET_CAPS_PARTY })

  const create = useCallback(() => {
    closeAll()
    const gen = genRef.current
    const code = makeRoomCode()
    const live = () => gen === genRef.current
    const patch = (p: Partial<FriendRoom>) => live() && setRoom((r) => (r ? { ...r, ...p } : r))
    const signal = makeSignal(code, { ready: () => patch({ signal: 'ready' }), failed: () => patch({ signal: 'failed' }), heard: () => undefined })
    const hub = openHub<NetMessage>(signal, { maxPeers: 5 })
    hubRef.current = hub
    hostRef.current = newHostRoom(meRef.current, NET_CAPS_PARTY)
    hub.onPeer((link) => {
      if (!live()) return
      const key = link.peerId
      linksRef.current.set(key, link)
      const setLinkStatus = (st: LinkStatus) => live() && setRoom((r) => (r ? { ...r, linkStatus: { ...r.linkStatus, [key]: st } } : r))
      link.onStatus((st) => {
        if (!live()) return
        setLinkStatus(st)
        if (st === 'open' || st === 'relay') {
          lostSinceRef.current.delete(key)
          sayHello(link)
        } else if (st === 'lost') lostSinceRef.current.set(key, Date.now())
        else if (st === 'closed') {
          if (linksRef.current.get(key) === link) linksRef.current.delete(key)
          lostSinceRef.current.delete(key)
          const h = hostRef.current
          if (h && h.members.some((m) => m.key === key)) commit(roomLeave(h, key))
        }
      })
      link.onMessage((m) => {
        if (!live()) return
        const h = hostRef.current
        if (!h) return
        if (m.t === 'hello') {
          if (m.v !== NET_VERSION) {
            dropGuest(key, 'version')
            return
          }
          const seated = h.members.some((x) => x.key === key)
          const { room: next, verdict } = roomJoin(h, key, { v: m.v, player: m.player, caps: readCaps(m.caps) })
          if (!verdict.ok) {
            dropGuest(key, verdict.reason)
            return
          }
          commit(next)
          if (!seated) window.setTimeout(() => sayHello(link), 0)
          // An older build only knows the 1v1 room: AR is mandatory in friend rooms when it can apply the rule.
          if (verdict.legacy) link.send({ t: 'rules', arOnly: readCaps(m.caps).includes('ar-only') })
        } else if (m.t === 'ready') commit(roomSetReady(h, key, true))
        else if (m.t === 'cam') commit(roomSetCam(h, key, m.ok === true))
        else if (m.t === 'leave') dropGuest(key)
      })
    })
    setRoom({
      role: 'host',
      code,
      signal: isLocalNet() ? 'ready' : 'pending',
      openedAt: Date.now(),
      status: 'waiting',
      peerSeen: false,
      hostCard: null,
      hostCaps: null,
      roster: null,
      refused: null,
      versionMismatch: false,
      legacyArOnly: false,
      hostLeft: false,
      host: hostRef.current,
      linkStatus: {},
      link: null,
      reopen: () => create(),
    })
  }, [closeAll, commit, dropGuest])

  // ── guest ──
  const join = useCallback(
    (input: string): boolean => {
      const code = normalizeRoomCode(cleanRoomInput(input))
      if (!code) return false
      const open = () => {
        closeAll()
        const gen = genRef.current
        const live = () => gen === genRef.current
        const patch = (p: Partial<FriendRoom>) => live() && setRoom((r) => (r ? { ...r, ...p } : r))
        const signal = makeSignal(code, {
          ready: () => patch({ signal: 'ready' }),
          failed: () => patch({ signal: 'failed' }),
          heard: () => live() && setRoom((r) => (r && !r.peerSeen ? { ...r, peerSeen: true } : r)),
        })
        const l = openLink<NetMessage>('guest', signal)
        guestLinkRef.current = l
        l.onStatus((st) => {
          patch({ status: st })
          if (st === 'open' || st === 'relay') sayHello(l)
        })
        l.onMessage((m) => {
          if (!live()) return
          if (m.t === 'hello') {
            if (m.v !== NET_VERSION) {
              patch({ versionMismatch: true })
              return
            }
            const caps = readCaps(m.caps)
            setRoom((r) => {
              if (!r) return r
              if (!r.hostCard) {
                window.setTimeout(() => sayHello(l), 0)
                if (meReadyRef.current) window.setTimeout(() => l.send({ t: 'ready' }), 0)
              }
              return { ...r, hostCard: m.player, hostCaps: caps, versionMismatch: false }
            })
          } else if (m.t === 'roster') {
            const ro = readRoster(m)
            if (ro) patch({ roster: ro })
          } else if (m.t === 'refuse') {
            patch({ refused: readRefusal(m.reason) ?? 'full' })
          } else if (m.t === 'rules') {
            const on = readArOnly(m.arOnly)
            setRoom((r) => {
              if (!r || r.legacyArOnly === on) return r
              if (on) meReadyRef.current = false
              return { ...r, legacyArOnly: on }
            })
          } else if (m.t === 'start') {
            const r = roomRef.current
            const party = m.party ? readPartyStart(m.party) : null
            startRef.current({
              seed: m.seed,
              hazards: m.hazards,
              arOnly: party ? true : readArOnly(m.arOnly),
              party,
              link: l,
              host: r?.hostCard ?? { name: 'Chủ phòng', avatar: '🧙', glove: 'classic' },
              hostCaps: r?.hostCaps ?? null,
            })
          } else if (m.t === 'leave') patch({ hostLeft: true })
        })
        setRoom({
          role: 'guest',
          code,
          signal: isLocalNet() ? 'ready' : 'pending',
          openedAt: Date.now(),
          status: l.status,
          peerSeen: false,
          hostCard: null,
          hostCaps: null,
          roster: null,
          refused: null,
          versionMismatch: false,
          legacyArOnly: false,
          hostLeft: false,
          host: null,
          linkStatus: {},
          link: l,
          reopen: open,
        })
      }
      open()
      return true
    },
    [closeAll]
  )

  const leave = useCallback(() => {
    hubRef.current?.broadcast({ t: 'leave' })
    guestLinkRef.current?.send({ t: 'leave' })
    // Give the goodbye a moment to go out (relay flushes every ~130 ms).
    const hub = hubRef.current
    const link = guestLinkRef.current
    hubRef.current = null
    guestLinkRef.current = null
    genRef.current++
    window.setTimeout(() => {
      hub?.close()
      link?.close()
    }, 250)
    hostRef.current = null
    linksRef.current = new Map()
    meReadyRef.current = false
    setRoom(null)
  }, [])

  const sendReady = useCallback(() => {
    meReadyRef.current = true
    guestLinkRef.current?.send({ t: 'ready' })
  }, [])
  const sendCam = useCallback((ok: boolean) => {
    guestLinkRef.current?.send({ t: 'cam', ok })
  }, [])

  // Host controls.
  const setMode = useCallback((mode: PartyMode) => {
    const h = hostRef.current
    if (h && !h.started) commit(roomSetMode(h, mode))
  }, [commit])
  const toggleTeam = useCallback((seat: number) => {
    const h = hostRef.current
    if (h && !h.started) commit(roomToggleTeam(h, seat))
  }, [commit])
  const kick = useCallback((seat: number) => {
    const m = hostRef.current?.members[seat]
    if (m && m.key !== HOST_KEY) dropGuest(m.key, 'kicked')
  }, [dropGuest])
  const setHostCam = useCallback((ok: boolean) => {
    const h = hostRef.current
    if (h) setHost(roomSetCam(h, HOST_KEY, ok))
  }, [setHost])

  /** Host: start (or restart) a match with everyone seated now. Null if the room can't start. */
  const startMatch = useCallback((seed: number, hazards: boolean, gifts: boolean): HostMatch | null => {
    const h = hostRef.current
    const hub = hubRef.current
    if (!h || !hub || h.members.length < 2) return null
    const legacy = h.members.find((m) => m.legacy)
    if (legacy) {
      const link = linksRef.current.get(legacy.key)
      if (!link) return null
      const arOnly = legacy.caps.includes('ar-only')
      link.send({ t: 'start', seed, hazards, arOnly })
      commit({ ...h, started: true })
      return { kind: 'legacy', link, rival: legacy.player, rivalCaps: legacy.caps, arOnly }
    }
    const players = h.members.map((m) => m.player)
    const teams = roomTeams(h)
    const rules = { arOnly: true as const, gifts }
    const links: (PeerLink<NetMessage> | null)[] = h.members.map((m, seat) => (seat === 0 ? null : linksRef.current.get(m.key) ?? null))
    links.forEach((l, seat) => l?.send({ t: 'start', seed, hazards, arOnly: true, party: partyStartFor(seat, h.mode, players, teams, rules) }))
    commit({ ...h, started: true })
    const broadcast = (msg: NetMessage, opts?: SendOptions) => hub.broadcast(msg, opts)
    const live = links.filter((l): l is PeerLink<NetMessage> => !!l)
    return { kind: 'party', start: partyStartFor(0, h.mode, players, teams, rules), links, broadcast, group: groupLink(live, broadcast) }
  }, [commit])

  /** Back in the lobby after a match: the room reopens to newcomers, guests press ready again. */
  const resetAfterMatch = useCallback(() => {
    meReadyRef.current = false
    const h = hostRef.current
    if (h) commit(roomResetReady(h))
  }, [commit])

  // Lobby upkeep (host): keep my own card fresh, drop guests lost for too long.
  const meKey = `${me.name}|${me.avatar}|${me.glove}`
  useEffect(() => {
    const h = hostRef.current
    if (h && roomRef.current?.role === 'host') commit(roomSetPlayer(h, HOST_KEY, meRef.current))
    const l = guestLinkRef.current
    if (l && (l.status === 'open' || l.status === 'relay')) sayHello(l)
  }, [meKey, commit])
  useEffect(() => {
    if (room?.role !== 'host') return
    const t = window.setInterval(() => {
      const now = Date.now()
      // During a match the battle decides (its own grace, then out where they stand).
      if (hostRef.current?.started) return
      lostSinceRef.current.forEach((since, key) => {
        if (now - since > LOBBY_LOST_DROP_MS) dropGuest(key)
      })
    }, 1000)
    return () => window.clearInterval(t)
  }, [room?.role, dropGuest])

  useEffect(() => () => closeAll(), [closeAll])

  return { room, create, join, leave, sendReady, sendCam, setMode, toggleTeam, kick, setHostCam, startMatch, resetAfterMatch }
}

export type PartyRoomApi = ReturnType<typeof usePartyRoom>

// ── panel ─────────────────────────────────────────────────────

const BTN = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-50 ${FOCUS}`
const BTN_PRIMARY = `${BTN} bg-accent text-white`
const BTN_OUTLINE = `${BTN} border border-accent/60 text-accent-soft`
const BTN_QUIET = `${BTN} border border-border text-fg/80`
const INPUT = `min-h-[44px] w-full rounded-xl border bg-background px-3 text-fg outline-none transition focus:border-accent focus-visible:ring-2 focus-visible:ring-accent-soft/60`

/** Team colours (in-game FX colours, also used on the room list so both match). */
export const TEAM_RING = ['border-sky-400/70 text-sky-300', 'border-amber-400/70 text-amber-300'] as const
export const TEAM_DOT = ['bg-sky-400', 'bg-amber-400'] as const

interface SeatView {
  seat: number
  player: PlayerCard
  team: number
  ready: boolean
  cam: boolean | null
  link?: LinkStatus
}

function Badge({ ok, label }: { ok: boolean | null; label: string }) {
  return (
    <span
      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${ok === true ? 'bg-emerald-500/20 text-emerald-300' : ok === false ? 'bg-red-500/20 text-red-300' : `bg-overlay/[0.07] ${TEXT_2}`}`}
    >
      {label}
    </span>
  )
}

function SeatRow({
  s,
  you,
  teams,
  canEdit,
  onToggleTeam,
  onKick,
}: {
  s: SeatView
  you: boolean
  teams: boolean
  canEdit: boolean
  onToggleTeam?: () => void
  onKick?: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (!confirm) return
    const t = window.setTimeout(() => setConfirm(false), 3000)
    return () => window.clearTimeout(t)
  }, [confirm])
  const host = s.seat === 0
  const glove = getGlove(s.player.glove)
  const lost = s.link === 'lost'
  const teamChip = teams && (
    <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${TEAM_RING[s.team === 1 ? 1 : 0]}`}>{TEAM_LABEL[s.team === 1 ? 1 : 0]}</span>
  )
  return (
    <li
      data-seat={s.seat}
      className={`flex min-h-[52px] items-center gap-2 rounded-xl border px-2.5 py-1.5 ${you ? 'border-accent/60 bg-accent/[0.08]' : 'border-border bg-background/60'}`}
    >
      <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-overlay/[0.06] text-lg">
        {s.player.avatar}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1">
          <span className="font-mono text-[10px] text-fg/50">{s.seat + 1}</span>
          <span className="truncate text-sm font-semibold text-fg">{s.player.name || 'Phù thuỷ'}</span>
          {you && <span className="shrink-0 text-[10px] font-semibold text-accent-soft">(bạn)</span>}
        </span>
        <span className={`block truncate text-[11px] ${TEXT_2}`}>
          {host ? '👑 Chủ phòng' : lost ? '📡 Mạng chập chờn…' : '🎒 Khách'} · {glove.name}
        </span>
      </span>
      {teams && canEdit && onToggleTeam ? (
        <button type="button" onClick={onToggleTeam} aria-label={`Đổi đội cho ${s.player.name}`} className={`min-h-[44px] rounded-lg px-1 ${FOCUS}`}>
          {teamChip}
        </button>
      ) : (
        teamChip
      )}
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        {host ? <Badge ok={true} label="✓ Chủ" /> : <Badge ok={s.ready ? true : null} label={s.ready ? '✓ Sẵn sàng' : 'Chưa sẵn sàng'} />}
        <Badge ok={s.cam} label={s.cam === true ? '📷 ✓' : s.cam === false ? '📷 ✗' : host ? '📷 khi bắt đầu' : '📷 ?'} />
      </span>
      {canEdit && onKick && (
        <button
          type="button"
          onClick={() => (confirm ? onKick() : setConfirm(true))}
          aria-label={confirm ? `Bấm lần nữa để mời ${s.player.name} ra` : `Mời ${s.player.name} ra khỏi phòng`}
          className={`grid h-11 min-w-11 shrink-0 place-items-center rounded-lg border text-xs ${confirm ? 'border-red-400 px-1 text-red-300' : 'border-border text-fg/60'} ${FOCUS}`}
        >
          {confirm ? 'Chắc?' : '✕'}
        </button>
      )}
    </li>
  )
}

/** The circle seen from above: you at the bottom, the others clockwise, arrows to the middle. */
export function CircleDiagram({ seats, you, teams }: { seats: SeatView[]; you: number; teams: boolean }) {
  const n = seats.length
  if (n < 2) return null
  const R = 62
  const pts = seatDiagramPoints(n, you, R)
  const names = seats.map((s) => s.player.name || 'Phù thuỷ')
  const nb = neighbourText(names, you)
  return (
    <figure className="mt-3 rounded-xl border border-border bg-background/60 p-3" aria-label="Sơ đồ đứng">
      <div className="flex items-center gap-3">
        <svg viewBox="-100 -100 200 200" className="h-[150px] w-[150px] shrink-0" role="img" aria-label={`Vòng tròn ${n} người, nhìn từ trên xuống`}>
          <circle cx={0} cy={0} r={R} fill="none" stroke="currentColor" className="text-fg/15" strokeDasharray="4 5" />
          {n > 2 && (
            <path d={`M ${R * 0.42} ${-R * 0.88} A ${R * 0.98} ${R * 0.98} 0 0 1 ${R * 0.92} ${-R * 0.36}`} fill="none" stroke="#A78BFA" strokeWidth={2.2} markerEnd="url(#dd-cw)" />
          )}
          <defs>
            <marker id="dd-cw" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M0 0 L10 5 L0 10 z" fill="#A78BFA" />
            </marker>
          </defs>
          <circle cx={0} cy={0} r={4} fill="#A78BFA" />
          {pts.map((p) => {
            const s = seats[p.seat]
            const me = p.seat === you
            const color = teams ? (s.team === 1 ? '#FBBF24' : '#38BDF8') : me ? '#7C3AED' : '#52525B'
            return (
              <g key={p.seat}>
                <line x1={p.x * 0.78} y1={p.y * 0.78} x2={p.x * 0.55} y2={p.y * 0.55} stroke={color} strokeWidth={2} />
                <circle cx={p.x} cy={p.y} r={me ? 17 : 14} fill={me ? '#7C3AED' : '#0F0F1A'} stroke={color} strokeWidth={me ? 3 : 2} />
                <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize={me ? 15 : 13}>
                  {s.player.avatar}
                </text>
                <text x={p.x} y={p.y + (p.y > 10 ? 30 : -21)} textAnchor="middle" fontSize={11} fill="#FAFAFA" fontWeight={me ? 700 : 500}>
                  {me ? 'Bạn' : (s.player.name || 'Phù thuỷ').slice(0, 9)}
                </text>
              </g>
            )
          })}
        </svg>
        <figcaption className="min-w-0 flex-1 text-[12px] leading-snug text-fg">
          <p>{circleInstruction(n)}</p>
          {nb && <p className="mt-1.5 font-semibold text-accent-soft">{nb}</p>}
          <p className={`mt-1.5 text-[11px] ${TEXT_2}`}>Trong trận: xoay điện thoại về phía ai thì đánh người đó.</p>
        </figcaption>
      </div>
    </figure>
  )
}

function ModeSwitch({ mode, host, onMode }: { mode: PartyMode; host: boolean; onMode?: (m: PartyMode) => void }) {
  return (
    <div className="mt-3 rounded-xl border border-border bg-background/60 p-2.5" data-party-mode={mode}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-semibold uppercase tracking-wider ${TEXT_2}`}>Luật thắng</span>
        {!host && <span className={`text-[10px] ${TEXT_3}`}>Chủ phòng chọn</span>}
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Luật thắng">
        {(['ffa', 'teams'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            disabled={!host}
            onClick={() => onMode?.(m)}
            className={`min-h-[44px] rounded-lg border px-2 text-sm font-semibold transition disabled:cursor-default ${FOCUS} ${
              mode === m ? 'border-accent bg-accent/20 text-fg' : `border-border ${host ? 'text-fg/70 hover:border-accent/40' : 'text-fg/40'}`
            }`}
          >
            {m === 'ffa' ? '⚔️' : '🤝'} {PARTY_MODE_LABEL[m]}
          </button>
        ))}
      </div>
      <p className={`mt-1.5 text-[11px] leading-snug ${TEXT_2}`}>{PARTY_MODE_DESC[mode]}</p>
    </div>
  )
}

export function PartyPanel({
  room,
  api,
  me,
  onName,
  ready,
  initialCode,
  camFailed,
  inkLive,
  onInkLive,
}: {
  room: FriendRoom | null
  api: PartyRoomApi
  me: PlayerCard
  onName: (name: string) => void
  /** Guest: already pressed ready. */
  ready: boolean
  initialCode: string | null
  /** This phone's camera wouldn't open (AR is mandatory). */
  camFailed: boolean
  inkLive: boolean
  onInkLive: (on: boolean) => void
}) {
  const [code, setCode] = useState(() => cleanRoomInput(initialCode ?? ''))
  const [tried, setTried] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const toastTimer = useRef<number | null>(null)
  const ids = useId()
  const available = onlineAvailable()

  useEffect(() => {
    if (!room) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [room])
  useEffect(() => () => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
  }, [])
  const showToast = (text: string) => {
    setToast(text)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1800)
  }

  const link = room && typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}?room=${room.code}${isLocalNet() ? '&net=local' : ''}` : ''
  const share = async () => {
    if (!room) return
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Doodle Duel', text: inviteText(room.code), url: link })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    showToast((await copyText(`${inviteText(room.code)}\n${link}`)) ? 'Đã chép link mời' : 'Không chép được link — gửi mã cho bạn nhé')
  }

  const toastEl = (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[7.5rem] z-50 flex justify-center px-4">
      {toast && <span className="rounded-full border border-accent/50 bg-surface px-4 py-2 text-sm font-semibold text-fg shadow-[0_8px_30px_rgba(124,58,237,0.35)]">✓ {toast}</span>}
    </div>
  )

  const inkSwitch = (
    <button
      type="button"
      role="switch"
      aria-checked={inkLive}
      onClick={() => onInkLive(!inkLive)}
      className={`mt-3 flex min-h-[44px] w-full items-center gap-3 rounded-xl border border-border bg-background/60 px-3 py-1.5 text-left ${FOCUS}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-fg">{INK_LIVE_LABEL}</span>
        <span className={`block text-[11px] leading-snug ${TEXT_2}`}>{inkLive ? 'Thấy từng nét đối thủ đang vẽ, ngay trên đầu họ.' : 'Chỉ báo “đang vẽ…” như cũ.'}</span>
      </span>
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition ${inkLive ? 'bg-accent' : 'bg-overlay/15'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${inkLive ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  )

  if (!available) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-surface p-4">
        <h3 className="font-display text-sm font-semibold text-fg">🔌 Chơi online chưa được bật</h3>
        <p className={`mt-1 text-xs leading-snug ${TEXT_2}`}>Bản game này chưa nối máy chủ phòng chơi nên chưa tạo hay vào phòng được.</p>
      </div>
    )
  }

  // ── not in a room ──
  if (!room) {
    const check = checkRoomCode(code)
    const showErr = tried && check.state !== 'ok'
    const submit = (e: FormEvent) => {
      e.preventDefault()
      setTried(true)
      if (check.state === 'ok' && check.code) api.join(check.code)
    }
    return (
      <div className="rounded-2xl border border-accent/40 bg-surface p-4">
        {toastEl}
        <label className="block text-[11px] font-semibold text-muted" htmlFor={`${ids}-name`}>
          Tên của bạn (bạn bè sẽ thấy)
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
        <button type="button" onClick={api.create} className={`${BTN_PRIMARY} mt-4 w-full flex-col gap-0 py-2.5`}>
          <span className="text-base font-bold">🏠 Tạo phòng mới</span>
          <span className="text-[11px] font-medium text-white/80">2–6 người · mỗi người một điện thoại · bắt buộc bật camera</span>
        </button>
        <div className="my-4 flex items-center gap-3" aria-hidden>
          <span className="h-px flex-1 bg-overlay/10" />
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${TEXT_3}`}>hoặc</span>
          <span className="h-px flex-1 bg-overlay/10" />
        </div>
        <form onSubmit={submit} noValidate>
          <label htmlFor={`${ids}-code`} className="text-sm font-semibold text-fg">
            🔑 Vào phòng của bạn
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id={`${ids}-code`}
              value={code}
              onChange={(e) => {
                setCode(cleanRoomInput(e.target.value))
                setTried(false)
              }}
              aria-label="Mã phòng"
              aria-invalid={showErr}
              aria-describedby={`${ids}-hint`}
              maxLength={ROOM_CODE_MAX}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              placeholder="MÃ PHÒNG"
              className={`${INPUT} min-h-[52px] min-w-0 flex-1 text-center font-mono text-xl font-bold uppercase tracking-[0.3em] placeholder:text-base placeholder:tracking-[0.2em] placeholder:text-fg/30 ${showErr ? 'border-red-400' : check.state === 'ok' ? 'border-accent/70' : 'border-border'}`}
            />
            <button type="submit" disabled={check.state !== 'ok'} className={`${BTN_OUTLINE} min-h-[52px] shrink-0 px-4 font-bold disabled:border-border disabled:text-fg/40 disabled:opacity-100`}>
              Vào phòng
            </button>
          </div>
          <p id={`${ids}-hint`} aria-live="polite" className={`mt-1.5 text-[11px] ${showErr || check.state === 'bad' ? 'text-red-400' : check.state === 'ok' ? 'text-accent-soft' : TEXT_2}`}>
            {check.message}
          </p>
        </form>
        {inkSwitch}
      </div>
    )
  }

  // ── in a room ──
  const host = room.role === 'host'
  const elapsed = Math.max(0, now - room.openedAt)
  const signalDead = room.signal === 'failed' || (room.signal === 'pending' && elapsed >= SIGNAL_TIMEOUT_MS)
  const h = room.host
  const legacyGuestView = guestIsLegacy(room)
  // Seats as everyone sees them.
  const seats: SeatView[] = host && h
    ? roomRoster(h).map((s, i) => ({ ...s, link: i === 0 ? undefined : room.linkStatus[h.members[i].key] }))
    : room.roster
      ? room.roster.seats
      : legacyGuestView && room.hostCard
        ? [
            { seat: 0, player: room.hostCard, team: 0, ready: true, cam: null },
            { seat: 1, player: me, team: 1, ready, cam: camFailed ? false : null },
          ]
        : []
  const you = host ? 0 : room.roster?.you ?? (legacyGuestView ? 1 : -1)
  const mode: PartyMode = host ? h?.mode ?? 'ffa' : room.roster?.mode ?? 'ffa'
  const teams = mode === 'teams'
  const legacyRoom = host ? !!h && roomIsLegacy(h) : legacyGuestView
  const max = host ? h?.maxPlayers ?? 6 : room.roster?.maxPlayers ?? 6
  const counts = teamCounts(seats.map((s) => s.team))
  const start = host && h ? roomStartCheck(h) : null

  // Guest status line.
  let title = ''
  let hint = ''
  let tone: 'busy' | 'ok' | 'warn' | 'error' = 'busy'
  if (signalDead) {
    title = 'Không kết nối được máy chủ'
    hint = 'Kiểm tra mạng (Wi-Fi / 4G) rồi thử lại.'
    tone = 'error'
  } else if (host) {
    const n = seats.length
    title = n < 2 ? 'Chờ bạn vào phòng' : `${n}/${max} người trong phòng`
    hint = n < 2 ? 'Gửi mã / link mời hoặc cho bạn quét QR. Giữ màn hình này mở nhé.' : start?.reason ?? 'Mọi người đã sẵn sàng — bấm ⚔️ BẮT ĐẦU ở dưới.'
    tone = n < 2 ? 'busy' : start?.ok ? 'ok' : 'warn'
  } else if (room.versionMismatch) {
    title = 'Hai máy khác phiên bản game'
    hint = 'Tải lại trang trên cả hai máy rồi vào lại phòng nhé.'
    tone = 'error'
  } else if (room.refused) {
    title = 'Không vào được phòng'
    hint = PARTY_REFUSAL_TEXT[room.refused]
    tone = 'error'
  } else if (room.hostLeft || room.status === 'closed') {
    title = room.peerSeen && !room.hostCard ? 'Phòng đã đủ người' : 'Mất kết nối với chủ phòng'
    hint = 'Chủ phòng đã rời hoặc tắt màn hình. Thử vào lại nhé.'
    tone = 'error'
  } else if (room.status === 'lost') {
    title = 'Mạng chập chờn…'
    hint = 'Đang chờ tín hiệu từ chủ phòng — đừng tắt màn hình.'
    tone = 'warn'
  } else if (!room.hostCard) {
    const notFound = !room.peerSeen && elapsed >= JOIN_TIMEOUT_MS
    title = notFound ? 'Chưa thấy phòng này' : room.peerSeen ? 'Đang kết nối…' : 'Đang tìm phòng…'
    hint = notFound ? 'Kiểm tra lại mã, hoặc nhờ chủ phòng mở màn hình phòng chơi. Máy vẫn đang tiếp tục tìm.' : 'Thường chỉ vài giây.'
    tone = notFound ? 'warn' : 'busy'
  } else {
    title = ready ? 'Bạn đã sẵn sàng!' : 'Đã vào phòng!'
    hint = ready ? 'Chờ chủ phòng bấm Bắt đầu…' : 'Bấm ✋ SẴN SÀNG ở dưới — camera sẽ được bật.'
    tone = 'ok'
  }
  const badge = host ? null : linkBadge(room.status, room.link?.rttMs ?? null)
  const toneBorder = tone === 'error' ? 'border-red-400/70' : tone === 'warn' ? 'border-accent-soft/70' : tone === 'ok' ? 'border-emerald-400/60' : 'border-accent/40'
  const showQr = host && !signalDead && seats.length < max && !legacyRoom
  const retry = tone === 'error'

  return (
    <div className="rounded-2xl border border-accent/40 bg-surface p-3.5" data-party-room={room.role}>
      {toastEl}
      <div className={showQr ? 'flex items-center gap-3' : ''}>
        {showQr && (
          <div className="shrink-0 rounded-xl bg-white p-1.5">
            <QRCodeSVG value={link} size={104} bgColor="#FFFFFF" fgColor="#08080E" aria-label={`Mã QR vào phòng ${room.code}`} role="img" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-semibold ${TEXT_2}`}>{host ? 'Mã phòng của bạn' : 'Phòng'}</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${host ? 'bg-accent text-white' : 'bg-overlay/[0.08] text-fg/70'}`}>{host ? 'CHỦ PHÒNG' : 'KHÁCH'}</span>
          </div>
          <div data-room-code={room.code} aria-label={`Mã phòng ${room.code.split('').join(' ')}`} className={`font-mono font-bold leading-tight tracking-[0.2em] text-fg ${host ? 'text-3xl' : 'text-2xl'}`}>
            {room.code}
          </div>
          {host && (
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button type="button" onClick={async () => showToast((await copyText(room.code)) ? `Đã chép mã ${room.code}` : 'Không chép được — đọc mã cho bạn nhé')} className={BTN_QUIET}>
                📋 Chép mã
              </button>
              <button type="button" onClick={share} className={BTN_OUTLINE}>
                🔗 Mời
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={`mt-3 rounded-xl border bg-background/60 p-2.5 ${toneBorder}`}>
        <div role="status" aria-live="polite" className="flex items-start gap-2">
          <span aria-hidden className="mt-0.5 text-base leading-none">
            {tone === 'busy' ? '⏳' : tone === 'ok' ? '✅' : tone === 'warn' ? '⚠️' : '⛔'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-fg">{title}</div>
            <p className={`mt-0.5 text-[11px] leading-snug ${TEXT_2}`}>{hint}</p>
          </div>
          {tone === 'busy' && <span className={`shrink-0 font-mono text-[11px] ${TEXT_3}`}>{formatElapsed(elapsed)}</span>}
          {badge && tone !== 'busy' && <span className={`shrink-0 rounded-full bg-overlay/[0.07] px-2 py-0.5 font-mono text-[10px] ${TEXT_2}`}>{badge}</span>}
        </div>
        {retry && (
          <button type="button" onClick={room.reopen} className={`${BTN_PRIMARY} mt-2 w-full`}>
            {host ? '🔄 Mở lại phòng' : '🔄 Thử vào lại'}
          </button>
        )}
      </div>

      {legacyRoom && (
        <p className="mt-2 rounded-lg bg-accent/10 px-2.5 py-1.5 text-[11px] leading-snug text-accent-soft">
          ⚠️ {host ? 'Bạn kia đang dùng bản game cũ' : 'Chủ phòng đang dùng bản game cũ'} — phòng này chỉ chơi 1 đấu 1. Tải lại trang để chơi nhiều người.
        </p>
      )}

      {seats.length > 0 && (
        <>
          {!legacyRoom && <ModeSwitch mode={mode} host={host} onMode={api.setMode} />}
          <div className="mt-3 flex items-baseline justify-between">
            <span className={`text-[11px] font-semibold uppercase tracking-wider ${TEXT_2}`}>
              Người chơi <span className="font-mono">{seats.length}/{max}</span>
            </span>
            {teams && (
              <span className="text-[11px] font-semibold">
                <span className="text-sky-300">{TEAM_LABEL[0]}: {counts[0]}</span> · <span className="text-amber-300">{TEAM_LABEL[1]}: {counts[1]}</span>
              </span>
            )}
          </div>
          {teams && host && <p className={`text-[11px] ${TEXT_3}`}>Chạm nhãn đội để chuyển người chơi sang đội kia.</p>}
          <ul className="mt-1.5 grid gap-1.5" aria-label="Người chơi trong phòng">
            {seats.map((s) => (
              <SeatRow
                key={`${s.seat}-${s.player.name}`}
                s={s}
                you={s.seat === you}
                teams={teams}
                canEdit={host && !(h?.started ?? false)}
                onToggleTeam={host ? () => api.toggleTeam(s.seat) : undefined}
                onKick={host && s.seat > 0 ? () => api.kick(s.seat) : undefined}
              />
            ))}
            {host && seats.length < 2 && (
              <li className="flex min-h-[52px] items-center gap-3 rounded-xl border border-dashed border-fg/20 px-3 text-sm text-fg/60">❔ Chờ người chơi thứ hai…</li>
            )}
          </ul>
          {!legacyRoom && you >= 0 && <CircleDiagram seats={seats} you={you} teams={teams} />}
        </>
      )}

      <p className={`mt-3 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${camFailed ? 'border-red-400/60 text-red-300' : 'border-accent/40 text-accent-soft'}`} role={camFailed ? 'alert' : undefined}>
        {camFailed
          ? '⛔ Không mở được camera trên máy này — phòng bạn bè bắt buộc dùng cam AR. Cho phép quyền camera trong trình duyệt (biểu tượng 🔒 / ⓘ cạnh địa chỉ) rồi bấm lại.'
          : '📷 Phòng bạn bè bắt buộc bật camera AR: vẽ bằng tay trước cam sau, xoay điện thoại về phía người bạn muốn đánh.'}
      </p>
      {inkSwitch}

      <LeaveButton hasOthers={seats.length > 1} onLeave={() => {
        setCode(room.code)
        api.leave()
      }} />
    </div>
  )
}

function LeaveButton({ hasOthers, onLeave }: { hasOthers: boolean; onLeave: () => void }) {
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (!confirm) return
    const t = window.setTimeout(() => setConfirm(false), 3000)
    return () => window.clearTimeout(t)
  }, [confirm])
  return (
    <button
      type="button"
      onClick={() => (hasOthers && !confirm ? setConfirm(true) : onLeave())}
      className={`${BTN} mt-3 w-full border ${confirm ? 'border-red-400 text-red-400' : 'border-border text-fg/70'}`}
    >
      {confirm ? 'Chắc chắn rời? Bấm lần nữa' : '🚪 Rời phòng'}
    </button>
  )
}
