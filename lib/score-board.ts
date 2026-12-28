import { settle, type Transfer } from './split-bill'

/** Points of a table game, round by round. Totals are always worked out from the rounds, never stored. */
export interface ScorePlayer { id: string; name: string }
export interface Round { id: string; scores: Record<string, number> }
export interface ScoreBoard {
  players: ScorePlayer[]
  rounds: Round[]
  lowWins: boolean
  /** What some win the others lose, so every round adds up to 0 and the last score fills itself in. */
  zeroSum: boolean
  /** The game is over once somebody has this many points; 0 for no limit. */
  target: number
  /** Money for one point; 0 when it is only for fun. */
  pointValue: number
}

export const SCORES_KEY = 'wv-score-board'
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 12
export const MAX_ROUNDS = 300
export const MAX_SCORE = 99_999
const NAME_MAX = 24

export const emptyBoard = (): ScoreBoard => ({ players: [], rounds: [], lowWins: false, zeroSum: false, target: 0, pointValue: 0 })
export const newId = () => Math.random().toString(36).slice(2, 10)

/** "An, Bình" or one name per line, numbered or not → new players, up to the limit. */
export function addPlayers(board: ScoreBoard, text: string): ScoreBoard {
  const names = text.split(/[,;\n]/).map((n) => n.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim().slice(0, NAME_MAX)).filter(Boolean)
  return { ...board, players: [...board.players, ...names.map((name) => ({ id: newId(), name }))].slice(0, MAX_PLAYERS) }
}

export const removePlayer = (board: ScoreBoard, id: string): ScoreBoard => ({
  ...board,
  players: board.players.filter((p) => p.id !== id),
  rounds: board.rounds.map((r) => ({ ...r, scores: Object.fromEntries(Object.entries(r.scores).filter(([k]) => k !== id)) })),
})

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

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

export function boardText(board: ScoreBoard, money: (n: number) => string): string {
  const name = (id: string) => board.players.find((p) => p.id === id)?.name ?? '?'
  const lines = [`Điểm sau ${board.rounds.length} ván`, ...standings(board).map((r) => `${r.rank}. ${r.player.name}: ${r.total < 0 ? `−${-r.total}` : r.total}`)]
  const pay = board.pointValue > 0 ? payments(board) : null
  if (pay?.length) lines.push('', ...pay.map((t) => `${name(t.from)} → ${name(t.to)}: ${money(t.amount)}`))
  return lines.join('\n')
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : 0)

/** Rebuilds a saved board; anything damaged is left out. */
export function sanitizeBoard(raw: unknown): ScoreBoard {
  if (!isObj(raw)) return emptyBoard()
  const players = (Array.isArray(raw.players) ? raw.players : []).flatMap((p: unknown) =>
    (isObj(p) && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim() ? [{ id: p.id, name: p.name.slice(0, NAME_MAX) }] : [])).slice(0, MAX_PLAYERS)
  const rounds = (Array.isArray(raw.rounds) ? raw.rounds : []).flatMap((r: unknown) => {
    if (!isObj(r) || typeof r.id !== 'string' || !isObj(r.scores)) return []
    const from = r.scores
    const scores: Record<string, number> = {}
    for (const { id } of players) {
      const v = from[id]
      if (typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= MAX_SCORE * MAX_PLAYERS) scores[id] = v
    }
    return [{ id: r.id, scores }]
  }).slice(0, MAX_ROUNDS)
  return { players, rounds, lowWins: raw.lowWins === true, zeroSum: raw.zeroSum === true, target: whole(raw.target, MAX_SCORE), pointValue: whole(raw.pointValue, 100_000_000) }
}
