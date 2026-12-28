import { settle, type Transfer } from './split-bill'

/** Points of a table game. Every change is an entry, so totals are worked out, never stored, and anything can be undone. */
export interface ScorePlayer { id: string; name: string; /** Index in PLAYER_COLORS. */ color: number; /** Whole games won at this table. */ wins?: number }
export interface Round {
  id: string
  scores: Record<string, number>
  /** When it was written; 0 for rounds saved before times were kept. */
  at: number
  /** Points added by hand on the counter, not a round of the game. */
  tap?: boolean
}
export interface ScoreBoard {
  id: string
  name: string
  players: ScorePlayer[]
  rounds: Round[]
  lowWins: boolean
  /** What some win the others lose, so every round adds up to 0 and the last score fills itself in. */
  zeroSum: boolean
  /** The game is over once somebody has this many points; 0 for no limit. */
  target: number
  /** Money for one point; 0 when it is only for fun. */
  pointValue: number
  /** Points for one press of + or − on the counter. */
  step: number
  /** With two players across a table, the far tile is turned around. */
  flip: boolean
  /** Points for coming first, second… Empty for the usual ones. */
  rankPoints: number[]
  /** Rounds are written as finishing order instead of points. */
  byRank: boolean
}
export interface ScoreStore { boards: ScoreBoard[]; current: string; /** Counter without the page header. */ full: boolean }

export const SCORES_KEY = 'wv-score-board'
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 12
export const MAX_ROUNDS = 1000
export const MAX_BOARDS = 30
export const MAX_STEP = 1000
/** Presses this close together are one entry in the history. */
export const BURST_MS = 2500
export const MAX_SCORE = 99_999
const NAME_MAX = 24

/** The Lucky Wheel's colours, with the text that reads best on each. */
export const PLAYER_COLORS: { bg: string; dark: boolean }[] = [
  { bg: '#DB2777', dark: false }, { bg: '#4F46E5', dark: false }, { bg: '#0891B2', dark: true }, { bg: '#D97706', dark: true },
  { bg: '#059669', dark: true }, { bg: '#DC2626', dark: false }, { bg: '#2563EB', dark: false }, { bg: '#EA580C', dark: true },
  { bg: '#9333EA', dark: false }, { bg: '#0D9488', dark: true }, { bg: '#16A34A', dark: true }, { bg: '#7C3AED', dark: false },
]

export const newId = () => Math.random().toString(36).slice(2, 10)
export const emptyBoard = (name = 'Bàn 1'): ScoreBoard => ({ id: newId(), name, players: [], rounds: [], lowWins: false, zeroSum: false, target: 0, pointValue: 0, step: 1, flip: false, rankPoints: [], byRank: false })
export function emptyStore(): ScoreStore {
  const board = emptyBoard()
  return { boards: [board], current: board.id, full: false }
}

/** "An, Bình" or one name per line, numbered or not → new players, up to the limit. */
export function addPlayers(board: ScoreBoard, text: string): ScoreBoard {
  const names = text.split(/[,;\n]/).map((n) => n.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim().slice(0, NAME_MAX)).filter(Boolean)
  const players = board.players.slice()
  for (const name of names.slice(0, MAX_PLAYERS - players.length)) {
    const free = PLAYER_COLORS.findIndex((_, i) => !players.some((p) => p.color === i))
    players.push({ id: newId(), name, color: Math.max(0, free) })
  }
  return { ...board, players }
}

export const removePlayer = (board: ScoreBoard, id: string): ScoreBoard => ({
  ...board,
  players: board.players.filter((p) => p.id !== id),
  rounds: board.rounds.map((r) => ({ ...r, scores: Object.fromEntries(Object.entries(r.scores).filter(([k]) => k !== id)) })),
})

/** Adds an entry. When the list is full the two oldest become one, so totals never change. */
export function addEntry(board: ScoreBoard, scores: Record<string, number>, at: number, tap = false): ScoreBoard {
  let rounds = [...board.rounds, { id: newId(), scores, at, ...(tap ? { tap: true } : {}) }]
  if (rounds.length > MAX_ROUNDS) {
    const [a, b, ...rest] = rounds
    const merged = { ...a.scores }
    for (const [id, v] of Object.entries(b.scores)) merged[id] = (merged[id] ?? 0) + v
    rounds = [{ ...b, scores: merged }, ...rest]
  }
  return { ...board, rounds }
}

/** One press on the counter; quick presses for the same player grow into one entry, and vanish when they cancel out. */
export function press(board: ScoreBoard, id: string, delta: number, at: number): ScoreBoard {
  const own = burstOf(board, id, at)
  if (!own) return addEntry(board, { [id]: delta }, at, true)
  const sum = own.scores[id] + delta
  return { ...board, rounds: board.rounds.flatMap((r) => (r !== own ? [r] : sum ? [{ ...r, scores: { [id]: sum }, at }] : [])) }
}

/** The entry this player's quick presses are being added to, also while others press theirs. */
export function burstOf(board: ScoreBoard, id: string, at: number): Round | null {
  for (let i = board.rounds.length - 1; i >= 0; i--) {
    const r = board.rounds[i]
    const ids = Object.keys(r.scores)
    if (!r.tap || ids.length !== 1) return null
    if (ids[0] === id) return at - r.at <= BURST_MS ? r : null
    if (at - r.at > BURST_MS * 4) return null
  }
  return null
}

/** The player takes `amount` from everybody else, or pays it to everybody else when negative. */
export const collect = (board: ScoreBoard, id: string, amount: number): Record<string, number> =>
  Object.fromEntries(board.players.map((p) => [p.id, p.id === id ? amount * (board.players.length - 1) : -amount || 0]))

export const totalOf = (board: ScoreBoard, id: string) => board.rounds.reduce((sum, r) => sum + (r.scores[id] ?? 0), 0)
export const sumOf = (board: ScoreBoard) => board.players.reduce((sum, p) => sum + totalOf(board, p.id), 0)

/** Rounds of the game are numbered; points added by hand are not. */
export function roundNumbers(board: ScoreBoard): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of board.rounds) if (!r.tap) out.set(r.id, out.size + 1)
  return out
}

export type RankStyle = 'even' | 'ladder' | 'winner'
export const RANK_STYLES: [RankStyle, string][] = [['even', 'Đối xứng'], ['ladder', 'Kiểu Phỏm'], ['winner', 'Nhất ăn hết']]

/** Usual points by place, always adding up to 0. For four people: 2 1 −1 −2, 6 −1 −2 −3 or 3 −1 −1 −1. */
export function stylePoints(style: RankStyle, n: number, lowWins: boolean): number[] {
  const half = Math.floor(n / 2)
  const best = lowWins ? -1 : 1
  return Array.from({ length: n }, (_, i) => {
    if (style === 'even') return best * (i < half ? half - i : i >= n - half ? n - half - i - 1 : 0) || 0
    if (style === 'ladder') return best * (i ? -i : (n * (n - 1)) / 2)
    return best * (i ? -1 : n - 1)
  })
}

/** Points by place: the table's own when set for this many players, else the even ones. */
export const rankPoints = (board: ScoreBoard): number[] =>
  board.rankPoints.length === board.players.length ? board.rankPoints : stylePoints('even', board.players.length, board.lowWins)

export const placeName = (i: number, n: number) => (i === n - 1 && n > 2 ? 'Bét' : ['Nhất', 'Nhì', 'Ba', 'Tư'][i] ?? `Thứ ${i + 1}`)

/** Scores for a finishing order; whoever is left when one name is missing came last. Null while more are missing. */
export function scoresByRank(board: ScoreBoard, order: string[], times = 1): Record<string, number> | null {
  const rest = board.players.filter((p) => !order.includes(p.id)).map((p) => p.id)
  if (rest.length > 1) return null
  const points = rankPoints(board)
  return Object.fromEntries([...order, ...rest].map((id, i) => [id, points[i] * times]))
}

/** Next step for the counter's quick button: 1, 5, 10, with a custom step in its place among them. */
export function nextStep(step: number, custom: number): number {
  const steps = Array.from(new Set([1, 5, 10, custom])).sort((a, b) => a - b)
  return steps[(steps.indexOf(step) + 1) % steps.length]
}

export function movePlayer(board: ScoreBoard, id: string, dir: -1 | 1): ScoreBoard {
  const from = board.players.findIndex((p) => p.id === id)
  const to = from + dir
  if (from < 0 || !board.players[to]) return board
  const players = board.players.slice()
  ;[players[from], players[to]] = [players[to], players[from]]
  return { ...board, players }
}

/** Groups of people who played at other tables, latest first, each group once. */
export function knownGroups(store: ScoreStore, max = 4): ScorePlayer[][] {
  const seen = new Set<string>()
  const groups = store.boards.slice().reverse().filter((b) => {
    const key = b.players.map((p) => p.name.toLowerCase()).sort().join('|')
    const named = b.players.some((p) => !/^Người \d+$/.test(p.name))
    if (b.id === store.current || b.players.length < MIN_PLAYERS || !named || seen.has(key)) return false
    seen.add(key)
    return true
  })
  return groups.slice(0, max).map((b) => b.players)
}

export interface ProgressPoint { label: string; totals: Record<string, number> }

/** Everyone's total at the start and after each entry. */
export function progress(board: ScoreBoard, skipped = 0): ProgressPoint[] {
  const numbers = roundNumbers(board)
  let totals: Record<string, number> = Object.fromEntries(board.players.map((p) => [p.id, 0]))
  return [
    { label: 'Bắt đầu', totals },
    ...board.rounds.map((r, i) => {
      totals = Object.fromEntries(board.players.map((p) => [p.id, totals[p.id] + (r.scores[p.id] ?? 0)]))
      return { label: numbers.has(r.id) ? `Sau ván ${numbers.get(r.id)! + skipped}` : `Lần ghi ${i + 1}`, totals }
    }),
  ]
}

/** Three to six round values covering low to high. */
export function niceTicks(low: number, high: number): number[] {
  const raw = Math.max(1, (high - low) / 4)
  const unit = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 5, 10].map((m) => m * unit).find((s) => s >= raw) ?? raw
  const from = Math.floor(low / step)
  const to = Math.max(from + 2, Math.ceil(high / step))
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step)
}

export interface Standing { player: ScorePlayer; total: number; last: number | null; rank: number }

export function standings(board: ScoreBoard): Standing[] {
  const lastRound = board.rounds[board.rounds.length - 1]
  const rows = board.players.map((player) => ({
    player,
    total: board.rounds.reduce((sum, r) => sum + (r.scores[player.id] ?? 0), 0),
    last: lastRound?.scores[player.id] ?? null,
  }))
  rows.sort((a, b) => (board.lowWins ? a.total - b.total : b.total - a.total))
  // Equal totals share a rank: 1, 1, 3.
  return rows.map((r) => ({ ...r, rank: rows.findIndex((x) => x.total === r.total) + 1 }))
}

/** Who won, once somebody has reached the target. Empty while the game goes on. */
export function winners(board: ScoreBoard): ScorePlayer[] {
  const rows = standings(board)
  if (board.target <= 0 || !rows.some((r) => r.total >= board.target)) return []
  return rows.filter((r) => r.rank === 1).map((r) => r.player)
}

/** A new game at the same table: the points go, whoever won gets one more game to their name. */
export function newGame(board: ScoreBoard): ScoreBoard {
  const won = winners(board)
  return { ...board, rounds: [], players: board.players.map((p) => (won.includes(p) ? { ...p, wins: (p.wins ?? 0) + 1 } : p)) }
}

/** Two people trade seats. */
export function swapPlayers(board: ScoreBoard, a: string, b: string): ScoreBoard {
  const from = board.players.find((p) => p.id === a)
  const to = board.players.find((p) => p.id === b)
  if (!from || !to || from === to) return board
  return { ...board, players: board.players.map((p) => (p === from ? to : p === to ? from : p)) }
}

export interface PlayerStats { player: ScorePlayer; /** Rounds with the best score of everyone. */ firsts: number; best: number; worst: number }

/** Over written rounds only; presses on the counter aren't rounds. */
export function playerStats(board: ScoreBoard): PlayerStats[] {
  const rounds = board.rounds.filter((r) => !r.tap)
  const sign = board.lowWins ? -1 : 1
  return board.players.map((player) => {
    const own = rounds.map((r) => r.scores[player.id] ?? 0)
    const firsts = rounds.filter((r, i) => {
      const all = board.players.map((p) => (r.scores[p.id] ?? 0) * sign)
      const top = Math.max(...all)
      return own[i] * sign === top && all.some((v) => v < top)
    }).length
    return { player, firsts, best: own.length ? Math.max(...own) : 0, worst: own.length ? Math.min(...own) : 0 }
  })
}

export type Entry = { ok: true; scores: Record<string, number>; filled: string | null } | { ok: false; error: string }

/** What was typed for a round → its scores. An empty field is 0, or the missing part when rounds add up to 0. */
export function readEntry(board: ScoreBoard, typed: Record<string, string>): Entry {
  const scores: Record<string, number> = {}
  const blank: string[] = []
  for (const { id, name } of board.players) {
    const text = (typed[id] ?? '').trim().replace(/−/g, '-')
    if (text === '' || text === '-') { blank.push(id); continue }
    if (!/^[-+]?\d+$/.test(text) || Math.abs(Number(text)) > MAX_SCORE) return { ok: false, error: `Điểm của ${name} chưa đúng` }
    scores[id] = Number(text) || 0
  }
  if (blank.length === board.players.length) return { ok: false, error: '' }
  const sum = Object.values(scores).reduce((a, b) => a + b, 0)
  let filled: string | null = null
  if (board.zeroSum) {
    if (blank.length === 1) { filled = blank[0]; scores[filled] = -sum || 0 }
    else if (sum !== 0) return { ok: false, error: blank.length ? 'Để trống đúng một người, phần còn lại tự tính' : `Tổng đang là ${sum > 0 ? '+' : ''}${sum}, cần bằng 0` }
  }
  for (const id of blank) scores[id] ??= 0
  return { ok: true, scores, filled }
}

/** Who pays whom at the end, or null when the totals don't cancel out. */
export function payments(board: ScoreBoard): Transfer[] | null {
  const rows = standings(board)
  if (rows.reduce((sum, r) => sum + r.total, 0) !== 0) return null
  return settle(rows.map((r) => ({ id: r.player.id, balance: (board.lowWins ? -r.total : r.total) * board.pointValue })))
}

export const plain = (n: number) => (n < 0 ? `−${-n}` : String(n))
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

export function boardText(board: ScoreBoard, money: (n: number) => string, skipped = 0): string {
  const name = (id: string) => board.players.find((p) => p.id === id)?.name ?? '?'
  const rounds = roundNumbers(board).size + skipped
  const lines = [`${board.name}${rounds ? `, sau ${rounds} ván` : ''}`, ...standings(board).map((r) => `${r.rank}. ${r.player.name}: ${r.total < 0 ? `−${-r.total}` : r.total}`)]
  const pay = board.pointValue > 0 ? payments(board) : null
  if (pay?.length) lines.push('', ...pay.map((t) => `${name(t.from)} → ${name(t.to)}: ${money(t.amount)}`))
  return lines.join('\n')
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : 0)

/** Rebuilds a saved board; anything damaged is left out. */
export function sanitizeBoard(raw: unknown, fallbackName = 'Bàn 1'): ScoreBoard {
  const blank = emptyBoard(fallbackName)
  if (!isObj(raw)) return blank
  const players = (Array.isArray(raw.players) ? raw.players : []).flatMap((p: unknown) =>
    (isObj(p) && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim() ? [{ id: p.id, name: p.name.slice(0, NAME_MAX), color: whole(p.color, PLAYER_COLORS.length - 1), ...(whole(p.wins, 9999) && { wins: whole(p.wins, 9999) }) }] : [])).slice(0, MAX_PLAYERS)
  // Boards saved before players had colours
  if (new Set(players.map((p) => p.color)).size === 1) players.forEach((p, i) => { p.color = i })
  const rounds = (Array.isArray(raw.rounds) ? raw.rounds : []).flatMap((r: unknown) => {
    if (!isObj(r) || typeof r.id !== 'string' || !isObj(r.scores)) return []
    const from = r.scores
    const scores: Record<string, number> = {}
    for (const { id } of players) {
      const v = from[id]
      if (typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= MAX_SCORE * MAX_PLAYERS) scores[id] = v
    }
    return [{ id: r.id, scores, at: whole(r.at, 8.64e15), ...(r.tap === true ? { tap: true } : {}) }]
  }).slice(0, MAX_ROUNDS)
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : blank.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, NAME_MAX) : fallbackName,
    step: whole(raw.step, MAX_STEP) || 1,
    flip: raw.flip === true,
    rankPoints: Array.isArray(raw.rankPoints) && raw.rankPoints.every((v) => Number.isInteger(v) && Math.abs(v as number) <= MAX_SCORE) ? (raw.rankPoints as number[]).slice(0, MAX_PLAYERS) : [],
    byRank: raw.byRank === true,
    players, rounds, lowWins: raw.lowWins === true, zeroSum: raw.zeroSum === true, target: whole(raw.target, MAX_SCORE), pointValue: whole(raw.pointValue, 100_000_000),
  }
}

/** Reads what was saved: a list of boards, or the single board of the first version. */
export function sanitizeStore(raw: unknown): ScoreStore {
  if (!isObj(raw)) return emptyStore()
  const boards = (Array.isArray(raw.boards) ? raw.boards : [raw]).slice(0, MAX_BOARDS).map((b: unknown, i: number) => sanitizeBoard(b, `Bàn ${i + 1}`))
  if (boards.length === 0) return emptyStore()
  return { boards, current: boards.find((b) => b.id === raw.current)?.id ?? boards[0].id, full: raw.full === true }
}
