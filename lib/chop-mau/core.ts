// Chộp Màu — the rules, as pure functions. No timers, no network, no DOM.
//
// Every phone lies on the table and is a piece of the board. Each player owns one colour; that colour shows on ONE
// phone at a time. Tap it and it scores, then jumps to another phone. A phone cannot know whose finger touched it, so
// a tap always scores for the colour that was tapped: tapping someone else's colour only helps them.
//
// There is no server. The state of a colour is a tiny register {n, s, at, x2}:
//   n  — how many times it has moved (its "epoch")
//   s  — its score
//   at — the phone it sits on
// Only the phone that holds a colour moves it on (tap or timeout), so its history is a straight line and any two
// copies are merged by "the later one wins" (`newer`). A lost message is healed by the next heartbeat.

export const MAX_PLAYERS = 8
export const MIN_PLAYERS = 2
/** Spare phones: no colour, no player, just more table for the colours to jump to. */
export const MAX_EXTRAS = 8
export const NAME_MAX = 14
export const DURATIONS = [30, 45, 60, 90] as const
export type Seconds = (typeof DURATIONS)[number]

/** "Put your phone on the table" — counted down on every phone before the colours show. */
export const COUNTDOWN_MS = 5000
/** A colour nobody taps moves on by itself, with no point. */
export const HOP_TIMEOUT_MS = 5000
/** A colour stuck on a phone that went silent is pulled back by the others. */
export const RESCUE_AFTER_MS = HOP_TIMEOUT_MS + 3000
/** A phone is "here" while it was heard from this recently. */
export const ALIVE_MS = 3500
export const BEAT_MS = 1000
/** Colours a phone shows side by side before it has to squeeze. */
export const SLOTS = 2
/** One hop in this many lands as a double. */
export const X2_CHANCE = 0.12
/** The host waits this long after the buzzer for the last taps to arrive. */
export const SETTLE_MS = 800

export type IconName = 'heart' | 'sun' | 'bolt' | 'clover' | 'fish' | 'moon' | 'star' | 'flower'

export interface PlayerColor {
  name: string
  hex: string
  /** Text and icon colour on top of `hex`. */
  ink: string
  icon: IconName
  iconName: string
}

/** Game pieces, not UI accents: one colour and one icon per seat. */
export const COLORS: readonly PlayerColor[] = [
  { name: 'Đỏ', hex: '#EF4444', ink: '#FFFFFF', icon: 'heart', iconName: 'trái tim' },
  { name: 'Cam', hex: '#F97316', ink: '#FFFFFF', icon: 'sun', iconName: 'mặt trời' },
  { name: 'Vàng', hex: '#FACC15', ink: '#08080E', icon: 'bolt', iconName: 'tia sét' },
  { name: 'Lá', hex: '#22C55E', ink: '#08080E', icon: 'clover', iconName: 'cỏ bốn lá' },
  { name: 'Ngọc', hex: '#22D3EE', ink: '#08080E', icon: 'fish', iconName: 'con cá' },
  { name: 'Dương', hex: '#3B82F6', ink: '#FFFFFF', icon: 'moon', iconName: 'mặt trăng' },
  { name: 'Tím', hex: '#A855F7', ink: '#FFFFFF', icon: 'star', iconName: 'ngôi sao' },
  { name: 'Hồng', hex: '#EC4899', ink: '#FFFFFF', icon: 'flower', iconName: 'bông hoa' },
]

export interface Tile {
  n: number
  s: number
  at: string
  x2: boolean
}

/** Index = colour. `null` = that colour is not in this round. */
export type Board = (Tile | null)[]

export type Phase = 'lobby' | 'countdown' | 'play' | 'result'

export interface Player {
  id: string
  name: string
  color: number
  wins: number
}

/** A spare phone someone put on the table. It shows colours like any other, and scores for nobody. */
export interface Extra {
  id: string
  /** Whose it is, if they said. May be empty. */
  name: string
}

export interface Settings {
  seconds: Seconds
  /** Grey static that shows up to distract. Worth nothing. */
  noise: boolean
  /** Now and then a colour lands as a double. */
  x2: boolean
}

export interface RoomState {
  host: string
  players: Player[]
  extras: Extra[]
  settings: Settings
  phase: Phase
  round: number
  /** Countdown: ms until the colours show. Play: ms left. Otherwise 0. */
  msLeft: number
  /** Phones in this round, fixed when it starts: whoever joins later sits it out. */
  seats: string[]
  /** Countdown: where every colour starts. Play: the host's copy. Result: the final score. */
  board: Board
}

export const DEFAULT_SETTINGS: Settings = { seconds: 45, noise: true, x2: true }

export const emptyBoard = (): Board => COLORS.map(() => null)

export const newRoom = (host: string, name: string): RoomState => ({
  host,
  players: [{ id: host, name: cleanName(name), color: 0, wins: 0 }],
  extras: [],
  settings: { ...DEFAULT_SETTINGS },
  phase: 'lobby',
  round: 0,
  msLeft: 0,
  seats: [],
  board: emptyBoard(),
})

/** A name as typed, tidied. Empty stays empty. */
export const tidyName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
export const cleanName = (name: string) => tidyName(name) || 'Bạn'

// ── Merging ───────────────────────────────────────────────────

/** Of two copies of the same colour, the one that is further along. Same answer on every phone. */
export function newer(a: Tile, b: Tile): Tile {
  if (a.n !== b.n) return a.n > b.n ? a : b
  // Same step reached two ways (a tap raced a rescue): the tap, which scored, wins.
  if (a.s !== b.s) return a.s > b.s ? a : b
  if (a.at !== b.at) return a.at > b.at ? a : b
  return a.x2 ? a : b
}

export function mergeBoard(mine: Board, theirs: Board): Board {
  return COLORS.map((_, c) => {
    const a = mine[c] ?? null
    const b = theirs[c] ?? null
    if (!a) return b
    if (!b) return a
    return newer(a, b)
  })
}

export const sameTile = (a: Tile | null, b: Tile | null) => a === b || (!!a && !!b && a.n === b.n && a.s === b.s && a.at === b.at && a.x2 === b.x2)

// ── Moving a colour ───────────────────────────────────────────

const pick = <T,>(list: readonly T[], rnd: () => number): T => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]

/**
 * Where a colour goes next: another phone when there is one, and one with a free place when there is one.
 * `phones` are the phones that can take it (in the round and still heard from).
 */
export function destination(board: Board, color: number, phones: readonly string[], from: string, rnd: () => number): string {
  const others = phones.filter((p) => p !== from)
  if (others.length === 0) return from
  const load = new Map<string, number>(others.map((p) => [p, 0]))
  board.forEach((t, c) => {
    if (t && c !== color && load.has(t.at)) load.set(t.at, (load.get(t.at) ?? 0) + 1)
  })
  const roomy = others.filter((p) => (load.get(p) ?? 0) < SLOTS)
  if (roomy.length) return pick(roomy, rnd)
  const least = Math.min(...others.map((p) => load.get(p) ?? 0))
  return pick(others.filter((p) => (load.get(p) ?? 0) === least), rnd)
}

/** The colour was tapped on the phone that holds it: it scores and jumps. */
export function hit(board: Board, color: number, phones: readonly string[], from: string, rnd: () => number, x2: boolean): Tile | null {
  const t = board[color]
  if (!t) return null
  return { n: t.n + 1, s: t.s + (t.x2 ? 2 : 1), at: destination(board, color, phones, from, rnd), x2: x2 && rnd() < X2_CHANCE }
}

/** Nobody tapped it in time (or its phone went silent): it jumps, no point. */
export function skip(board: Board, color: number, phones: readonly string[], from: string, rnd: () => number): Tile | null {
  const t = board[color]
  if (!t) return null
  return { n: t.n + 1, s: t.s, at: destination(board, color, phones, from, rnd), x2: false }
}

/** Where every colour starts: spread over the phones, never more than a phone can show. */
export function deal(colors: readonly number[], phones: readonly string[], rnd: () => number): Board {
  const board = emptyBoard()
  for (const c of colors) {
    // '' is no phone, so the first pick is free to land anywhere, the owner's own phone included.
    board[c] = { n: 0, s: 0, at: destination(board, c, phones, '', rnd), x2: false }
  }
  return board
}

// ── A phone's own screen ──────────────────────────────────────

/**
 * Keeps colours where they already are on this screen and puts new arrivals in a free place.
 * `slots[i]` is the colour in place i (null = empty). More colours than places: the screen grows a place.
 */
export function seat(slots: readonly (number | null)[], here: readonly number[], rnd: () => number): (number | null)[] {
  const next: (number | null)[] = slots.map((c) => (c !== null && here.includes(c) ? c : null))
  while (next.length < SLOTS) next.push(null)
  for (const c of here) {
    if (next.includes(c)) continue
    const free = next.flatMap((v, i) => (v === null ? [i] : []))
    if (free.length) next[pick(free, rnd)] = c
    else next.push(c)
  }
  while (next.length > SLOTS && next[next.length - 1] === null) next.pop()
  return next
}

// ── Score ─────────────────────────────────────────────────────

export interface Row {
  id: string
  name: string
  color: number
  score: number
  /** 1 = first. Equal scores share a place. */
  rank: number
  wins: number
}

export function ranking(board: Board, players: readonly Player[]): Row[] {
  const rows = players
    .filter((p) => board[p.color])
    .map((p) => ({ id: p.id, name: p.name, color: p.color, score: board[p.color]?.s ?? 0, rank: 0, wins: p.wins }))
    .sort((a, b) => b.score - a.score || a.color - b.color)
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].score === r.score ? rows[i - 1].rank : i + 1
  })
  return rows
}

// ── The host's side of the room ───────────────────────────────

export const freeColor = (players: readonly Player[]) => COLORS.findIndex((_, c) => !players.some((p) => p.color === c))

/** A phone said hello. Returns the same room when nothing changes. */
export function addPlayer(room: RoomState, id: string, name: string): RoomState {
  const clean = cleanName(name)
  const known = room.players.find((p) => p.id === id)
  if (known) return known.name === clean ? room : { ...room, players: room.players.map((p) => (p.id === id ? { ...p, name: clean } : p)) }
  const color = freeColor(room.players)
  if (room.players.length >= MAX_PLAYERS || color < 0) return room
  return { ...room, players: [...room.players, { id, name: clean, color, wins: 0 }] }
}

const midRound = (room: RoomState) => room.phase === 'countdown' || room.phase === 'play'

/** A spare phone said hello. Returns the same room when nothing changes. */
export function addExtra(room: RoomState, id: string, name: string): RoomState {
  const clean = tidyName(name)
  const known = room.extras.find((x) => x.id === id)
  if (known) return known.name === clean ? room : { ...room, extras: room.extras.map((x) => (x.id === id ? { ...x, name: clean } : x)) }
  if (room.extras.length >= MAX_EXTRAS) return room
  return { ...room, extras: [...room.extras, { id, name: clean }] }
}

/**
 * A phone said hello, as a player or as a spare phone. It can change its mind between rounds: a player hands its
 * colour back, a spare phone takes a free one. Mid-round everyone stays what they are. The host always plays.
 */
export function join(room: RoomState, id: string, name: string, extra: boolean): RoomState {
  const isPlayer = room.players.some((p) => p.id === id)
  const isExtra = room.extras.some((x) => x.id === id)
  if (id === room.host) return addPlayer(room, id, name)
  if (isPlayer && (!extra || midRound(room) || room.extras.length >= MAX_EXTRAS)) return addPlayer(room, id, name)
  if (isExtra && (extra || midRound(room) || room.players.length >= MAX_PLAYERS)) return addExtra(room, id, name)
  if (isPlayer) return addExtra({ ...room, players: room.players.filter((p) => p.id !== id) }, id, name)
  if (isExtra) return addPlayer({ ...room, extras: room.extras.filter((x) => x.id !== id) }, id, name)
  return extra ? addExtra(room, id, name) : addPlayer(room, id, name)
}

export const isMember = (room: RoomState, id: string) => room.players.some((p) => p.id === id) || room.extras.some((x) => x.id === id)

/** A player or a spare phone leaves the room. The host never does. */
export function removeMember(room: RoomState, id: string): RoomState {
  if (id === room.host || !isMember(room, id)) return room
  return { ...room, players: room.players.filter((p) => p.id !== id), extras: room.extras.filter((x) => x.id !== id) }
}

/** "Máy phụ 2 · của Tí" */
export function extraLabel(room: RoomState, id: string): string {
  const i = room.extras.findIndex((x) => x.id === id)
  if (i < 0) return 'Máy phụ'
  return `Máy phụ ${i + 1}${room.extras[i].name ? ` · của ${room.extras[i].name}` : ''}`
}

/** Colours can be swapped only between rounds, and only for one nobody holds. */
export function setColor(room: RoomState, id: string, color: number): RoomState {
  if (midRound(room)) return room
  if (!Number.isInteger(color) || color < 0 || color >= COLORS.length) return room
  if (room.players.some((p) => p.color === color) || !room.players.some((p) => p.id === id)) return room
  return { ...room, players: room.players.map((p) => (p.id === id ? { ...p, color } : p)) }
}

export function setSettings(room: RoomState, patch: Partial<Settings>): RoomState {
  if (midRound(room)) return room
  return { ...room, settings: { ...room.settings, ...patch } }
}

/** `present` = the phones heard from just now; the others sit this round out. Spare phones are table, not players. */
export function startRound(room: RoomState, present: readonly string[], rnd: () => number): RoomState {
  const playing = room.players.filter((p) => present.includes(p.id))
  if (playing.length < MIN_PLAYERS) return room
  const seats = [...playing.map((p) => p.id), ...room.extras.filter((x) => present.includes(x.id)).map((x) => x.id)]
  return {
    ...room,
    phase: 'countdown',
    round: room.round + 1,
    msLeft: COUNTDOWN_MS,
    seats,
    board: deal(playing.map((p) => p.color), seats, rnd),
  }
}

export function finishRound(room: RoomState, board: Board): RoomState {
  const rows = ranking(board, room.players)
  const top = rows.filter((r) => r.rank === 1 && r.score > 0).map((r) => r.id)
  return {
    ...room,
    phase: 'result',
    msLeft: 0,
    board,
    players: room.players.map((p) => (top.includes(p.id) ? { ...p, wins: p.wins + 1 } : p)),
  }
}

export const toLobby = (room: RoomState): RoomState => ({ ...room, phase: 'lobby', msLeft: 0, seats: [], board: emptyBoard() })

// ── Room codes ────────────────────────────────────────────────

export const makeCode = (rnd: () => number = Math.random) => String(1000 + Math.floor(rnd() * 9000))
export const isCode = (s: string) => /^\d{4}$/.test(s)

// ── What comes off the wire ───────────────────────────────────
// The channel is open to anyone who knows the code, so nothing is trusted to have the right shape.

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{6,16}$/.test(v)

export function parseTile(v: unknown): Tile | null {
  if (!isObj(v) || !whole(v.n, 1e6) || !whole(v.s, 2e6) || !isId(v.at) || typeof v.x2 !== 'boolean') return null
  return { n: v.n, s: v.s, at: v.at, x2: v.x2 }
}

export function parseBoard(v: unknown): Board | null {
  if (!Array.isArray(v) || v.length !== COLORS.length) return null
  return v.map((t) => parseTile(t))
}

function parsePlayer(v: unknown): Player | null {
  if (!isObj(v) || !isId(v.id) || typeof v.name !== 'string' || !whole(v.color, COLORS.length - 1) || !whole(v.wins, 9999)) return null
  return { id: v.id, name: cleanName(v.name), color: v.color, wins: v.wins }
}

function parseExtra(v: unknown): Extra | null {
  if (!isObj(v) || !isId(v.id) || typeof v.name !== 'string') return null
  return { id: v.id, name: tidyName(v.name) }
}

export function parseSettings(v: unknown): Settings | null {
  if (!isObj(v) || typeof v.noise !== 'boolean' || typeof v.x2 !== 'boolean') return null
  const seconds = DURATIONS.find((d) => d === v.seconds)
  return seconds ? { seconds, noise: v.noise, x2: v.x2 } : null
}

export function parseRoom(v: unknown): RoomState | null {
  if (!isObj(v) || !isId(v.host) || !Array.isArray(v.players) || !Array.isArray(v.seats)) return null
  const players = v.players.map(parsePlayer)
  const settings = parseSettings(v.settings)
  const board = parseBoard(v.board)
  const phase = (['lobby', 'countdown', 'play', 'result'] as const).find((p) => p === v.phase)
  if (!settings || !board || !phase || !whole(v.round, 1e6) || !whole(v.msLeft, 600000)) return null
  if (players.length === 0 || players.length > MAX_PLAYERS || players.some((p) => !p)) return null
  const list = players.filter((p): p is Player => !!p)
  if (new Set(list.map((p) => p.id)).size !== list.length || new Set(list.map((p) => p.color)).size !== list.length) return null
  if (!list.some((p) => p.id === v.host) || !v.seats.every(isId)) return null
  // A host on an older version of the page sends no spare phones at all.
  const rawExtras: unknown[] = Array.isArray(v.extras) ? v.extras : []
  const extras = rawExtras.map(parseExtra).filter((x): x is Extra => !!x)
  if (extras.length !== rawExtras.length || extras.length > MAX_EXTRAS) return null
  if (new Set([...list.map((p) => p.id), ...extras.map((x) => x.id)]).size !== list.length + extras.length) return null
  return { host: v.host, players: list, extras, settings, phase, round: v.round, msLeft: v.msLeft, seats: v.seats.filter(isId), board }
}

export type Msg =
  /** "I am here." Every phone, once a second; carries its copy of the board while playing. */
  | { t: 'beat'; from: string; name: string; extra: boolean; r: number; board: Board | null }
  /** The host's word on the room, once a second and at every change. */
  | { t: 'room'; from: string; room: RoomState }
  /** A colour moved on (tap or timeout). */
  | { t: 'hit'; from: string; r: number; c: number; tile: Tile }
  | { t: 'pick'; from: string; color: number }
  | { t: 'bye'; from: string }
  | { t: 'kick'; from: string; to: string; why: 'kick' | 'full' }
  | { t: 'closed'; from: string }

export function parseMsg(v: unknown): Msg | null {
  if (!isObj(v) || !isId(v.from)) return null
  const from = v.from
  switch (v.t) {
    case 'beat': {
      if (typeof v.name !== 'string' || !whole(v.r, 1e6)) return null
      return { t: 'beat', from, name: v.name, extra: v.extra === true, r: v.r, board: v.board == null ? null : parseBoard(v.board) }
    }
    case 'room': {
      const room = parseRoom(v.room)
      return room && room.host === from ? { t: 'room', from, room } : null
    }
    case 'hit': {
      const tile = parseTile(v.tile)
      return tile && whole(v.r, 1e6) && whole(v.c, COLORS.length - 1) ? { t: 'hit', from, r: v.r, c: v.c, tile } : null
    }
    case 'pick':
      return whole(v.color, COLORS.length - 1) ? { t: 'pick', from, color: v.color } : null
    case 'bye':
      return { t: 'bye', from }
    case 'kick':
      return isId(v.to) && (v.why === 'kick' || v.why === 'full') ? { t: 'kick', from, to: v.to, why: v.why } : null
    case 'closed':
      return { t: 'closed', from }
    default:
      return null
  }
}

export const makeId = (rnd: () => number = Math.random) => Array.from({ length: 10 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rnd() * 36)]).join('')
