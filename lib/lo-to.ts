/**
 * Lô Tô (the Tết fair bingo): tickets, the caller's draw and the ticket check. Pure — no DOM, no storage.
 * There is no server: a ticket is a pure function of (room code, ticket number), so the caller's device can
 * re-create any player's ticket from the number that player reads out.
 */

export const MAX_NUMBER = 90
export const ROWS = 3
export const COLS = 9
export const PER_ROW = 5
export const MAX_TICKETS = 3
export const MAX_TICKET_NO = 9999
export const ROOM_LENGTH = 4
/** No I, O, 0 or 1: a code is read across a table and typed on a phone. */
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const AUTO_SECONDS = [0, 5, 8, 12] as const
export type AutoSeconds = (typeof AUTO_SECONDS)[number]
export type Role = 'caller' | 'player'

/** 3 rows × 9 columns; `null` is a blank cell. */
export type Ticket = (number | null)[][]

export interface PlayerTicket { no: number; marks: number[] }
export interface LoTo {
  role: Role | null
  caller: { room: string | null; called: number[] }
  player: { room: string | null; tickets: PlayerTicket[] }
  settings: { muted: boolean; plain: boolean; auto: AutoSeconds }
}

export const emptyGame = (): LoTo => ({
  role: null,
  caller: { room: null, called: [] },
  player: { room: null, tickets: [] },
  settings: { muted: false, plain: false, auto: 0 },
})

/* ── Room code and ticket number: both arrive from links and from typing ── */

/** A room code from a link or an input, or null when it is not one. */
export function normalizeRoom(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const code = raw.trim().toUpperCase()
  if (code.length !== ROOM_LENGTH) return null
  for (let i = 0; i < code.length; i++) if (ROOM_ALPHABET.indexOf(code[i]) < 0) return null
  return code
}

/** `rand(n)` gives an integer in 0..n-1. */
export function makeRoom(rand: (n: number) => number): string {
  let code = ''
  for (let i = 0; i < ROOM_LENGTH; i++) code += ROOM_ALPHABET[rand(ROOM_ALPHABET.length)]
  return code
}

/** "27", " 0027 " or 27 → 27; anything outside 1..9999 → null. */
export function parseTicketNo(raw: unknown): number | null {
  const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : ''
  if (!/^\d{1,6}$/.test(text)) return null
  const n = Number(text)
  return n >= 1 && n <= MAX_TICKET_NO ? n : null
}

/** A ticket number the player does not hold yet (a random start, then the next free one), or null when none is left. */
export function freshTicketNo(taken: readonly number[], rand: (n: number) => number): number | null {
  const start = rand(MAX_TICKET_NO)
  for (let i = 0; i < MAX_TICKET_NO; i++) {
    const n = ((start + i) % MAX_TICKET_NO) + 1
    if (taken.indexOf(n) < 0) return n
  }
  return null
}

/* ── Tickets ── */

/** First and last number of a column: 1–9, 10–19, … 70–79, 80–90. */
export function columnRange(col: number): [number, number] {
  return [col === 0 ? 1 : col * 10, col === COLS - 1 ? MAX_NUMBER : col * 10 + 9]
}

export const columnOf = (n: number): number => Math.min(COLS - 1, Math.floor(n / 10))

/** A repeatable random source for one seed text (FNV-1a → mulberry32). */
function seeded(seed: string): () => number {
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The ticket for (room, ticket number): 15 numbers, 5 per row, 1–3 per column, ascending down each column.
 * Same inputs, same ticket — on every device.
 */
export function makeTicket(room: string, ticketNo: number): Ticket {
  const rand = seeded(`lo-to|${room}|${ticketNo}`)
  const int = (n: number) => Math.floor(rand() * n)

  // How many numbers each column holds: one each, then six more spread at random (at most three per column).
  const counts: number[] = []
  for (let c = 0; c < COLS; c++) counts.push(1)
  for (let extra = ROWS * PER_ROW - COLS; extra > 0;) {
    const c = int(COLS)
    if (counts[c] < ROWS) { counts[c]++; extra-- }
  }

  // Which rows: fullest columns first, each taking the rows that still need the most numbers.
  // The needs never drift more than one apart, so every row ends on exactly five.
  const need: number[] = []
  for (let r = 0; r < ROWS; r++) need.push(PER_ROW)
  const order = counts.map((count, col) => ({ col, key: count * 1000 + int(1000) })).sort((a, b) => b.key - a.key || a.col - b.col)
  const ticket: Ticket = []
  for (let r = 0; r < ROWS; r++) {
    const row: (number | null)[] = []
    for (let c = 0; c < COLS; c++) row.push(null)
    ticket.push(row)
  }
  order.forEach(({ col }) => {
    const rows = need
      .map((left, row) => ({ row, key: left * 1000 + int(1000) }))
      .sort((a, b) => b.key - a.key || a.row - b.row)
      .slice(0, counts[col])
      .map((x) => x.row)
      .sort((a, b) => a - b)
    const [low, high] = columnRange(col)
    const pool: number[] = []
    for (let n = low; n <= high; n++) pool.push(n)
    const picked: number[] = []
    for (let i = 0; i < rows.length; i++) picked.push(pool.splice(int(pool.length), 1)[0])
    picked.sort((a, b) => a - b)
    rows.forEach((row, i) => {
      ticket[row][col] = picked[i]
      need[row]--
    })
  })
  return ticket
}

export const rowNumbers = (ticket: Ticket, row: number): number[] => {
  const out: number[] = []
  ;(ticket[row] ?? []).forEach((n) => { if (n !== null) out.push(n) })
  return out
}

export const ticketNumbers = (ticket: Ticket): number[] => {
  const out: number[] = []
  ticket.forEach((_, r) => rowNumbers(ticket, r).forEach((n) => out.push(n)))
  return out
}

/** Rows (0-based) whose five numbers are all in `marked`. */
export function completeRows(ticket: Ticket, marked: readonly number[]): number[] {
  const out: number[] = []
  ticket.forEach((_, r) => {
    const numbers = rowNumbers(ticket, r)
    if (numbers.length === PER_ROW && numbers.every((n) => marked.indexOf(n) >= 0)) out.push(r)
  })
  return out
}

/* ── The caller ── */

/** The next number: one of those not called yet, each equally likely. Null when all 90 are out. */
export function drawNext(called: readonly number[], rand: (n: number) => number): number | null {
  const left: number[] = []
  for (let n = 1; n <= MAX_NUMBER; n++) if (called.indexOf(n) < 0) left.push(n)
  return left.length === 0 ? null : left[rand(left.length)]
}

export interface RowCheck {
  numbers: number[]
  missing: number[]
  /** The call (1-based) that completed this row, or null while it is incomplete. */
  wonAt: number | null
}
export interface TicketCheck {
  ticket: Ticket
  rows: RowCheck[]
  win: boolean
  /** The earliest call at which this ticket had a full row. */
  wonAt: number | null
}

/** Re-creates a player's ticket on the caller's device and compares it with the numbers called so far. */
export function checkTicket(room: string, ticketNo: number, called: readonly number[]): TicketCheck {
  const ticket = makeTicket(room, ticketNo)
  const rows = ticket.map((_, r): RowCheck => {
    const numbers = rowNumbers(ticket, r)
    const missing = numbers.filter((n) => called.indexOf(n) < 0)
    const wonAt = missing.length === 0 ? Math.max.apply(null, numbers.map((n) => called.indexOf(n))) + 1 : null
    return { numbers, missing, wonAt }
  })
  let wonAt: number | null = null
  rows.forEach((row) => { if (row.wonAt !== null && (wonAt === null || row.wonAt < wonAt)) wonAt = row.wonAt })
  return { ticket, rows, win: wonAt !== null, wonAt }
}

/* ── Reading a number out loud ── */

const UNITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']

/** 1–90 the way it is said: 15 "mười lăm", 21 "hai mươi mốt", 24 "hai mươi tư", 90 "chín mươi". */
export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n)
  if (n < 10) return UNITS[n]
  const tens = Math.floor(n / 10)
  const unit = n % 10
  const head = tens === 1 ? 'mười' : `${UNITS[tens]} mươi`
  if (unit === 0) return head
  if (unit === 5) return `${head} lăm`
  if (tens > 1 && unit === 1) return `${head} mốt`
  if (tens > 1 && unit === 4) return `${head} tư`
  return `${head} ${UNITS[unit]}`
}

/** Call-outs in the spirit of the fair callers. `{n}` is where the number goes. */
export const CALL_OUTS: readonly string[] = [
  'Con số gì đây, con số gì đây… là con số {n}!',
  'Cờ ra con mấy, con mấy gì ra… con số {n}!',
  'Lẳng lặng mà nghe, tôi kêu con số… {n}!',
  'Xuân sang Tết đến rộn ràng, cả nhà dò lẹ kẻo nàng… số {n}!',
  'Bánh chưng xanh, câu đối đỏ, số gì ra đó… là số {n}!',
  'Lì xì đầu năm, may mắn cả năm… con số {n}!',
  'Ai chờ con này thì giơ tay lên… con số {n}!',
  'Mai vàng nở rộ trước sân, số ra lần này xin dâng… số {n}!',
  'Dò cho kỹ, nghe cho rành, số này chạy nhanh… là số {n}!',
  'Trống hội vang lên tùng tùng, số gì xuất hiện… con số {n}!',
]

/** What the caller says for `n`: a playful line, or just the number. */
export function callOut(n: number, variant: number, plain: boolean): string {
  const words = numberWords(n)
  if (plain) return `Số ${words}`
  const index = ((Math.floor(variant) % CALL_OUTS.length) + CALL_OUTS.length) % CALL_OUTS.length
  return CALL_OUTS[Number.isFinite(index) ? index : 0].replace('{n}', words)
}

/* ── State changes ── */

export function setRole(g: LoTo, role: Role | null): LoTo {
  return { ...g, role }
}

/** Opens a room on the caller's device (a new code clears the called numbers). */
export function openRoom(g: LoTo, room: string): LoTo {
  return g.caller.room === room ? g : { ...g, caller: { room, called: [] } }
}

export function callNumber(g: LoTo, n: number): LoTo {
  if (!Number.isInteger(n) || n < 1 || n > MAX_NUMBER || g.caller.called.indexOf(n) >= 0) return g
  return { ...g, caller: { ...g.caller, called: g.caller.called.concat(n) } }
}

export function undoCall(g: LoTo): LoTo {
  if (g.caller.called.length === 0) return g
  return { ...g, caller: { ...g.caller, called: g.caller.called.slice(0, -1) } }
}

/** A new game on the caller's device. The room stays, so players keep their tickets and only clear the marks. */
export function newGame(g: LoTo): LoTo {
  return { ...g, caller: { ...g.caller, called: [] } }
}

/** The player enters a room. The same room keeps the tickets; another room starts with one new ticket. */
export function joinRoom(g: LoTo, room: string, firstTicketNo: number): LoTo {
  if (g.player.room === room && g.player.tickets.length > 0) return g
  return { ...g, player: { room, tickets: [{ no: firstTicketNo, marks: [] }] } }
}

export function addTicket(g: LoTo, no: number): LoTo {
  const { tickets } = g.player
  if (g.player.room === null || tickets.length >= MAX_TICKETS || parseTicketNo(no) === null || tickets.some((t) => t.no === no)) return g
  return { ...g, player: { ...g.player, tickets: tickets.concat({ no, marks: [] }) } }
}

export function removeTicket(g: LoTo, no: number): LoTo {
  if (g.player.tickets.length <= 1) return g
  return { ...g, player: { ...g.player, tickets: g.player.tickets.filter((t) => t.no !== no) } }
}

/** Swaps one ticket for another, in the same place on the screen. */
export function replaceTicket(g: LoTo, no: number, next: number): LoTo {
  if (parseTicketNo(next) === null || g.player.tickets.some((t) => t.no === next)) return g
  return { ...g, player: { ...g.player, tickets: g.player.tickets.map((t) => (t.no === no ? { no: next, marks: [] } : t)) } }
}

/** Marks or unmarks `n` on one ticket. Numbers that are not on the ticket are ignored. */
export function toggleMark(g: LoTo, no: number, n: number): LoTo {
  const room = g.player.room
  if (room === null) return g
  return {
    ...g,
    player: {
      ...g.player,
      tickets: g.player.tickets.map((t) => {
        if (t.no !== no || ticketNumbers(makeTicket(room, t.no)).indexOf(n) < 0) return t
        return { ...t, marks: t.marks.indexOf(n) >= 0 ? t.marks.filter((m) => m !== n) : t.marks.concat(n) }
      }),
    },
  }
}

export function clearMarks(g: LoTo): LoTo {
  return { ...g, player: { ...g.player, tickets: g.player.tickets.map((t) => ({ no: t.no, marks: [] })) } }
}

export function setSettings(g: LoTo, patch: Partial<LoTo['settings']>): LoTo {
  return { ...g, settings: { ...g.settings, ...patch } }
}

/* ── Saved state: storage can hold anything ── */

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function numberList(raw: unknown, allowed: (n: number) => boolean, max: number): number[] {
  const out: number[] = []
  if (!Array.isArray(raw)) return out
  for (let i = 0; i < raw.length && out.length < max; i++) {
    const n: unknown = raw[i]
    if (typeof n === 'number' && Number.isInteger(n) && allowed(n) && out.indexOf(n) < 0) out.push(n)
  }
  return out
}

/** Whatever was saved → a game that is safe to render. */
export function sanitize(raw: unknown): LoTo {
  const g = emptyGame()
  if (!isRecord(raw)) return g
  if (raw.role === 'caller' || raw.role === 'player') g.role = raw.role

  if (isRecord(raw.caller)) {
    g.caller.room = normalizeRoom(raw.caller.room)
    if (g.caller.room !== null) g.caller.called = numberList(raw.caller.called, (n) => n >= 1 && n <= MAX_NUMBER, MAX_NUMBER)
  }

  if (isRecord(raw.player)) {
    const room = normalizeRoom(raw.player.room)
    if (room !== null && Array.isArray(raw.player.tickets)) {
      const tickets: PlayerTicket[] = []
      raw.player.tickets.forEach((item: unknown) => {
        if (!isRecord(item) || tickets.length >= MAX_TICKETS) return
        const no = typeof item.no === 'number' ? parseTicketNo(item.no) : null
        if (no === null || tickets.some((t) => t.no === no)) return
        const numbers = ticketNumbers(makeTicket(room, no))
        tickets.push({ no, marks: numberList(item.marks, (n) => numbers.indexOf(n) >= 0, numbers.length) })
      })
      if (tickets.length > 0) g.player = { room, tickets }
    }
  }
  if (g.role === 'player' && g.player.room === null) g.role = null

  if (isRecord(raw.settings)) {
    g.settings.muted = raw.settings.muted === true
    g.settings.plain = raw.settings.plain === true
    const auto = raw.settings.auto
    AUTO_SECONDS.forEach((s) => { if (auto === s) g.settings.auto = s })
  }
  return g
}
