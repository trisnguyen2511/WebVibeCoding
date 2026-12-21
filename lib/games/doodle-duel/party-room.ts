// Party room lobby (pure, no DOM): who sits where, ready / camera checks,
// FFA or two teams, and the texts of the "stand in a circle" diagram.
//
// The host keeps a HostRoom (members in seat order — the host is always seat 0)
// and sends each guest a `roster` after every change; guests only display it.
// Seat order = the circle order the engine uses (createPartyGame): seats go
// CLOCKWISE seen from above, so seat i + 1 stands on seat i's LEFT (everyone
// facing the middle).

import { DUEL_CONFIG } from './config'
import { NetCap, PlayerCard } from './netcode'
import { PartyJoinVerdict, PartyMode, PartyRules, PartySeat, PartyStart, PARTY_RULES, partyJoinCheck, partyTeams, validPartyTeams } from './party'

const P = DUEL_CONFIG.party

export const HOST_KEY = 'host'

export interface RoomMember {
  /** 'host' for the host, else the guest's link id. */
  key: string
  player: PlayerCard
  caps: NetCap[]
  ready: boolean
  /** Camera opened on that phone (null = not known yet). */
  cam: boolean | null
  /** 'teams' mode: 0 = Đội A, 1 = Đội B (kept while in FFA so switching back restores it). */
  team: number
  /** An older build (no 'party' cap): the room is a classic 1v1. */
  legacy: boolean
}

export interface HostRoom {
  members: RoomMember[]
  mode: PartyMode
  /** A match is on (late joiners are turned away). */
  started: boolean
  maxPlayers: number
}

export function newHostRoom(host: PlayerCard, caps: NetCap[], maxPlayers: number = P.maxPlayers): HostRoom {
  return {
    members: [{ key: HOST_KEY, player: host, caps, ready: true, cam: null, team: 0, legacy: false }],
    mode: 'ffa',
    started: false,
    maxPlayers: Math.max(P.minPlayers, Math.min(P.maxPlayers, maxPlayers)),
  }
}

/** The room holds an older build's guest: it is a classic 1v1. */
export const roomIsLegacy = (r: HostRoom): boolean => r.members.some((m) => m.legacy)

const replace = (r: HostRoom, key: string, f: (m: RoomMember) => RoomMember): HostRoom => ({
  ...r,
  members: r.members.map((m) => (m.key === key ? f(m) : m)),
})

/** The smaller team (ties → A), for a newcomer in teams mode. */
function nextTeam(members: RoomMember[]): number {
  const a = members.filter((m) => m.team === 0).length
  const b = members.length - a
  return b < a ? 1 : 0
}

/**
 * A phone said hello. Already seated → its card is refreshed. Otherwise the join
 * rules decide (partyJoinCheck); on ok it takes the next seat.
 */
export function roomJoin(r: HostRoom, key: string, hello: { v: number; player: PlayerCard; caps?: NetCap[] }): { room: HostRoom; verdict: PartyJoinVerdict } {
  const caps = hello.caps ? [...hello.caps] : []
  if (r.members.some((m) => m.key === key)) {
    const room = replace(r, key, (m) => ({ ...m, player: hello.player, caps }))
    return { room, verdict: { ok: true, legacy: !caps.includes('party') } }
  }
  const verdict = partyJoinCheck({ v: hello.v, caps }, { players: r.members.length, maxPlayers: r.maxPlayers, started: r.started, legacy: roomIsLegacy(r) })
  if (!verdict.ok) return { room: r, verdict }
  const member: RoomMember = { key, player: hello.player, caps, ready: false, cam: null, team: nextTeam(r.members), legacy: verdict.legacy }
  return { room: { ...r, members: [...r.members, member] }, verdict }
}

/** A guest left / was kicked / dropped: everyone after them moves up a seat. */
export function roomLeave(r: HostRoom, key: string): HostRoom {
  if (key === HOST_KEY || !r.members.some((m) => m.key === key)) return r
  return { ...r, members: r.members.filter((m) => m.key !== key) }
}

export function roomSetReady(r: HostRoom, key: string, ready: boolean): HostRoom {
  if (key === HOST_KEY) return r
  return replace(r, key, (m) => ({ ...m, ready: ready && m.cam !== false }))
}

/** Whether that phone's camera opened. AR is mandatory: no camera = not ready. */
export function roomSetCam(r: HostRoom, key: string, ok: boolean): HostRoom {
  return replace(r, key, (m) => ({ ...m, cam: ok, ready: ok ? m.ready : false }))
}

export function roomSetPlayer(r: HostRoom, key: string, player: PlayerCard): HostRoom {
  return replace(r, key, (m) => ({ ...m, player }))
}

/** FFA ↔ two teams. Switching to teams deals A/B alternately round the circle. */
export function roomSetMode(r: HostRoom, mode: PartyMode): HostRoom {
  if (r.mode === mode) return r
  if (mode === 'ffa') return { ...r, mode }
  const teams = partyTeams('teams', r.members.length)
  return { ...r, mode, members: r.members.map((m, i) => ({ ...m, team: teams[i] })) }
}

/** Teams mode: move the player on `seat` to the other team. */
export function roomToggleTeam(r: HostRoom, seat: number): HostRoom {
  if (r.mode !== 'teams' || !r.members[seat]) return r
  return { ...r, members: r.members.map((m, i) => (i === seat ? { ...m, team: m.team === 0 ? 1 : 0 } : m)) }
}

/** Team per seat as the engine wants it (FFA: everyone alone). */
export function roomTeams(r: HostRoom): number[] {
  return r.mode === 'ffa' ? partyTeams('ffa', r.members.length) : r.members.map((m) => m.team)
}

/** Head count per team (teams mode): [A, B]. */
export function teamCounts(teams: readonly number[]): [number, number] {
  const a = teams.filter((t) => t === 0).length
  return [a, teams.length - a]
}

export function roomRoster(r: HostRoom): PartySeat[] {
  const teams = roomTeams(r)
  return r.members.map((m, i) => ({ seat: i, player: m.player, team: teams[i], ready: m.ready, cam: m.cam }))
}

/** The `roster` message for the guest on `seat`. */
export function rosterFor(r: HostRoom, seat: number, rules: PartyRules = PARTY_RULES) {
  return { t: 'roster' as const, you: seat, seats: roomRoster(r), mode: r.mode, maxPlayers: r.maxPlayers, rules }
}

/** After a match everyone (but the host) presses ready again; cameras stay known. */
export function roomResetReady(r: HostRoom): HostRoom {
  return { ...r, started: false, members: r.members.map((m) => (m.key === HOST_KEY ? m : { ...m, ready: false })) }
}

export interface RoomStartCheck {
  ok: boolean
  /** Why not (Vietnamese, one line), null when ok. */
  reason: string | null
}

const nameOf = (m: { player: PlayerCard }) => m.player.name || 'Phù thuỷ'

function listNames(names: string[]): string {
  if (names.length <= 2) return names.join(' và ')
  return `${names.slice(0, 2).join(', ')} và ${names.length - 2} người nữa`
}

/** Can the host press Bắt đầu? (≥ 2 players, everyone ready with a working camera, both teams filled.) */
export function roomStartCheck(r: HostRoom): RoomStartCheck {
  if (r.members.length < P.minPlayers) return { ok: false, reason: 'Cần ít nhất 2 người để bắt đầu — gửi mã phòng cho bạn nhé.' }
  const guests = r.members.slice(1)
  const noCam = guests.filter((m) => m.cam === false)
  if (noCam.length) return { ok: false, reason: `Camera của ${listNames(noCam.map(nameOf))} chưa mở được — phòng bạn bè bắt buộc dùng cam AR.` }
  const waiting = guests.filter((m) => !m.ready)
  if (waiting.length) return { ok: false, reason: `Chờ ${listNames(waiting.map(nameOf))} bấm Sẵn sàng…` }
  if (r.mode === 'teams' && !validPartyTeams(roomTeams(r), r.members.length)) return { ok: false, reason: 'Mỗi đội cần ít nhất 1 người — chạm vào tên để đổi đội.' }
  return { ok: true, reason: null }
}

// ── the circle diagram ────────────────────────────────────────

/** Who stands either side of `seat` (everyone facing the middle). Null with fewer than 3 players. */
export function seatNeighbours(n: number, seat: number): { left: number; right: number } | null {
  if (n < 3 || seat < 0 || seat >= n) return null
  return { left: (seat + 1) % n, right: (seat - 1 + n) % n }
}

/** The line under the diagram for the whole room. */
export function circleInstruction(n: number): string {
  if (n < 2) return 'Chờ thêm người vào phòng…'
  if (n === 2) return 'Hai người đứng đối diện nhau, cách nhau vài bước, nhìn thẳng vào nhau.'
  return 'Đứng thành vòng tròn theo thứ tự này, theo chiều kim đồng hồ nhìn từ trên xuống — mỗi người nhìn vào giữa vòng.'
}

/** "Bên trái bạn là X, bên phải là Y" for the player on `seat` (2 players: who to face). */
export function neighbourText(names: readonly string[], seat: number): string | null {
  const n = names.length
  if (n < 2 || seat < 0 || seat >= n) return null
  if (n === 2) return `Đứng đối diện ${names[1 - seat] || 'bạn kia'}.`
  const nb = seatNeighbours(n, seat)
  if (!nb) return null
  return `Bên trái bạn là ${names[nb.left] || 'Phù thuỷ'}, bên phải là ${names[nb.right] || 'Phù thuỷ'}.`
}

/**
 * Seat spots for the diagram seen from above, in a box of half-size `r` around
 * (0, 0) with y DOWN (SVG): the viewer's seat at the bottom, the others
 * clockwise on screen — so the viewer's left neighbour is drawn on the left.
 */
export function seatDiagramPoints(n: number, viewerSeat: number, r: number): { seat: number; x: number; y: number }[] {
  const out: { seat: number; x: number; y: number }[] = []
  for (let seat = 0; seat < n; seat++) {
    const a = Math.PI / 2 + (2 * Math.PI * (seat - viewerSeat)) / Math.max(1, n)
    out.push({ seat, x: Math.round(Math.cos(a) * r * 1000) / 1000 || 0, y: Math.round(Math.sin(a) * r * 1000) / 1000 || 0 })
  }
  return out
}

export const PARTY_MODE_LABEL: Record<PartyMode, string> = { ffa: 'Mỗi người một phe', teams: '2 đội' }
export const PARTY_MODE_DESC: Record<PartyMode, string> = {
  ffa: 'Ai cũng là đối thủ — người trụ lại cuối cùng thắng.',
  teams: 'Không đánh được đồng đội — đội còn người cuối cùng thắng.',
}
export const TEAM_LABEL = ['Đội A', 'Đội B'] as const

/** A guest's roster message off the wire (anything odd → null; never throws). */
export function readRoster(v: unknown): { you: number; seats: PartySeat[]; mode: PartyMode; maxPlayers: number } | null {
  if (!v || typeof v !== 'object') return null
  const m = v as Record<string, unknown>
  if (m.t !== 'roster' || !Array.isArray(m.seats) || typeof m.you !== 'number') return null
  const mode: PartyMode = m.mode === 'teams' ? 'teams' : 'ffa'
  const seats: PartySeat[] = []
  for (const s of m.seats.slice(0, P.maxPlayers) as unknown[]) {
    if (!s || typeof s !== 'object') return null
    const o = s as Record<string, unknown>
    const pl = o.player as Record<string, unknown> | undefined
    if (!pl || typeof pl.name !== 'string' || typeof pl.avatar !== 'string' || typeof pl.glove !== 'string') return null
    seats.push({
      seat: seats.length,
      player: { name: pl.name.slice(0, 24), avatar: pl.avatar.slice(0, 8), glove: pl.glove },
      team: typeof o.team === 'number' ? o.team : seats.length,
      ready: o.ready === true,
      cam: o.cam === true ? true : o.cam === false ? false : null,
    })
  }
  if (m.you < 0 || m.you >= seats.length) return null
  return { you: m.you, seats, mode, maxPlayers: typeof m.maxPlayers === 'number' ? m.maxPlayers : P.maxPlayers }
}

/** A `start.party` payload off the wire (anything odd → null; never throws). */
export function readPartyStart(v: unknown): PartyStart | null {
  if (!v || typeof v !== 'object') return null
  const m = v as Record<string, unknown>
  if (!Array.isArray(m.players) || typeof m.you !== 'number') return null
  const players: PlayerCard[] = []
  for (const p of m.players.slice(0, P.maxPlayers) as unknown[]) {
    const o = p as Record<string, unknown> | null
    if (!o || typeof o.name !== 'string' || typeof o.avatar !== 'string' || typeof o.glove !== 'string') return null
    players.push({ name: o.name.slice(0, 24), avatar: o.avatar.slice(0, 8), glove: o.glove })
  }
  if (players.length < P.minPlayers || !Number.isInteger(m.you) || m.you < 0 || m.you >= players.length) return null
  const mode: PartyMode = m.mode === 'teams' ? 'teams' : 'ffa'
  const teams = partyTeams(mode, players.length, Array.isArray(m.teams) ? (m.teams as number[]) : undefined)
  const rules = m.rules && typeof m.rules === 'object' ? (m.rules as Record<string, unknown>) : {}
  return { mode, you: m.you, players, teams, rules: { arOnly: true, gifts: rules.gifts !== false } }
}
