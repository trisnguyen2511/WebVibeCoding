/**
 * Bầu Cua — the Tết dice game, played with pretend points ("xu") on one phone.
 * Pure rules only: bets, payout, banker, saved state. No UI imports.
 *
 * Faces are numbered in the order of the traditional mat:
 * 0 Nai, 1 Bầu, 2 Gà / 3 Cá, 4 Cua, 5 Tôm.
 */

export type Face = 0 | 1 | 2 | 3 | 4 | 5
export type Roll = [Face, Face, Face]
export type Phase = 'bet' | 'result'
/** Bets per player id: six amounts, one per face. */
export type Bets = Record<string, number[]>

export const FACES: Face[] = [0, 1, 2, 3, 4, 5]
export const FACE_NAMES = ['Nai', 'Bầu', 'Gà', 'Cá', 'Cua', 'Tôm'] as const
export const CHIPS = [5, 10, 20, 50] as const
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const NAME_MAX = 16
export const HISTORY_MAX = 20
export const MAX_XU = 999_999
export const MIN_START = 10
export const MAX_START = 10_000
export const LOAN = 50
/** How many player colours the page has (indexes into the shared palette). */
export const COLOR_COUNT = 12

export interface BcPlayer {
  id: string
  name: string
  /** Index in the shared player palette. */
  color: number
  balance: number
  /** Xu borrowed from the host so far. */
  loan: number
}

export interface BauCua {
  players: BcPlayer[]
  /** The player who pays and collects, or null when everyone plays against the pot. */
  bankerId: string | null
  startXu: number
  chip: number
  phase: Phase
  /** While betting: what is on the mat. After a roll: the bets that were just settled. */
  bets: Bets
  roll: Roll | null
  /** What each player won or lost in the roll being shown. */
  deltas: Record<string, number>
  /** Newest first, at most HISTORY_MAX. */
  history: Roll[]
  /** How many dice showed each face since the last reset. */
  counts: number[]
  muted: boolean
  /** Whose turn it is to bet. */
  turn: string | null
}

export const newId = () => Math.random().toString(36).slice(2, 10)
const zeros = () => [0, 0, 0, 0, 0, 0]
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

export function emptyGame(): BauCua {
  return { players: [], bankerId: null, startXu: 100, chip: 10, phase: 'bet', bets: {}, roll: null, deltas: {}, history: [], counts: zeros(), muted: false, turn: null }
}

export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
export const initials = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? '?'
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')

/** Players allowed to bet: everyone but the banker. */
export const bettors = (g: BauCua) => g.players.filter((p) => p.id !== g.bankerId)
export const betTotal = (g: BauCua, id: string) => sum(g.bets[id] ?? [])
export const tileTotal = (g: BauCua, face: Face) => sum(Object.keys(g.bets).map((id) => g.bets[id][face] ?? 0))
export const anyBet = (g: BauCua) => Object.keys(g.bets).some((id) => sum(g.bets[id]) > 0)

/** Xu a player can still put on the mat. */
export function available(g: BauCua, id: string): number {
  const p = g.players.find((x) => x.id === id)
  if (!p || id === g.bankerId) return 0
  return Math.max(0, p.balance - (g.phase === 'bet' ? betTotal(g, id) : 0))
}

function fixTurn(g: BauCua): BauCua {
  const list = bettors(g)
  return list.some((p) => p.id === g.turn) ? g : { ...g, turn: list[0]?.id ?? null }
}

function without<T>(map: Record<string, T>, id: string): Record<string, T> {
  const next = { ...map }
  delete next[id]
  return next
}

export function addPlayer(g: BauCua, rawName: string, id = newId()): BauCua {
  const name = cleanName(rawName)
  if (!name || g.players.length >= MAX_PLAYERS || g.players.some((p) => p.id === id)) return g
  const free = Array.from({ length: COLOR_COUNT }, (_, i) => i).find((i) => !g.players.some((p) => p.color === i)) ?? 0
  return fixTurn({ ...g, players: [...g.players, { id, name, color: free, balance: g.startXu, loan: 0 }] })
}

export function renamePlayer(g: BauCua, id: string, rawName: string): BauCua {
  const name = cleanName(rawName)
  if (!name) return g
  return { ...g, players: g.players.map((p) => (p.id === id ? { ...p, name } : p)) }
}

export function removePlayer(g: BauCua, id: string): BauCua {
  return fixTurn({
    ...g,
    players: g.players.filter((p) => p.id !== id),
    bankerId: g.bankerId === id ? null : g.bankerId,
    bets: without(g.bets, id),
    deltas: without(g.deltas, id),
  })
}

/** Makes a player the banker (their own bets come off the mat), or null for "no banker". */
export function setBanker(g: BauCua, id: string | null): BauCua {
  if (id !== null && !g.players.some((p) => p.id === id)) return g
  return fixTurn({ ...g, bankerId: id, bets: id && g.phase === 'bet' ? without(g.bets, id) : g.bets })
}

/** Hands the bowl to the next player in the list. */
export function rotateBanker(g: BauCua): BauCua {
  if (g.players.length === 0) return g
  const at = g.players.findIndex((p) => p.id === g.bankerId)
  return setBanker(g, g.players[(at + 1) % g.players.length].id)
}

/** Starting xu for new players; balances change only on a reset. */
export function setStartXu(g: BauCua, value: number): BauCua {
  if (!Number.isFinite(value)) return g
  return { ...g, startXu: Math.min(MAX_START, Math.max(MIN_START, Math.round(value))) }
}

export type BetRefusal = 'phase' | 'banker' | 'player' | 'amount' | 'balance'

/** Adds `amount` xu on a face. Returns the reason when the bet is refused; the game is then unchanged. */
export function placeBet(g: BauCua, id: string, face: Face, amount: number): { game: BauCua; refused: BetRefusal | null } {
  const refuse = (refused: BetRefusal) => ({ game: g, refused })
  if (g.phase !== 'bet') return refuse('phase')
  if (id === g.bankerId) return refuse('banker')
  if (!g.players.some((p) => p.id === id)) return refuse('player')
  if (!Number.isInteger(amount) || amount <= 0 || !FACES.includes(face)) return refuse('amount')
  if (amount > available(g, id)) return refuse('balance')
  const mine = [...(g.bets[id] ?? zeros())]
  mine[face] += amount
  return { game: { ...g, bets: { ...g.bets, [id]: mine } }, refused: null }
}

/** Takes up to `amount` xu back from a face. */
export function takeBack(g: BauCua, id: string, face: Face, amount: number): BauCua {
  const mine = g.bets[id]
  if (g.phase !== 'bet' || !mine || !(mine[face] > 0) || !(amount > 0)) return g
  const next = [...mine]
  next[face] = Math.max(0, next[face] - Math.floor(amount))
  return { ...g, bets: sum(next) > 0 ? { ...g.bets, [id]: next } : without(g.bets, id) }
}

export const clearBets = (g: BauCua, id: string): BauCua => (g.phase === 'bet' ? { ...g, bets: without(g.bets, id) } : g)

/** Three dice from a source of whole numbers below n (the browser's secure one in the app). */
export function rollDice(randomInt: (n: number) => number): Roll {
  const die = () => (((randomInt(6) % 6) + 6) % 6) as Face
  return [die(), die(), die()]
}

export const matches = (roll: Roll, face: Face) => roll.filter((f) => f === face).length

/** A bet wins itself once per die showing its face, and is lost when no die shows it. */
export function payout(bet: number, hits: number): number {
  if (!(bet > 0)) return 0
  return hits > 0 ? bet * hits : -bet
}

/**
 * What every bettor wins or loses on this roll. With a banker, the banker gets
 * exactly the opposite of the players' total, so the table always sums to zero.
 */
export function settle(bets: Bets, roll: Roll, bankerId: string | null = null): Record<string, number> {
  const deltas: Record<string, number> = {}
  let players = 0
  for (const id of Object.keys(bets)) {
    if (id === bankerId) continue
    const delta = sum(FACES.map((f) => payout(bets[id][f] ?? 0, matches(roll, f))))
    deltas[id] = delta
    players += delta
  }
  if (bankerId !== null) deltas[bankerId] = players === 0 ? 0 : -players
  return deltas
}

const clampXu = (n: number) => Math.min(MAX_XU, Math.max(-MAX_XU, n))

/** Settles the mat against a roll: balances move, the roll joins the history. */
export function applyRoll(g: BauCua, roll: Roll): BauCua {
  if (g.phase !== 'bet') return g
  const deltas = settle(g.bets, roll, g.bankerId)
  const counts = [...g.counts]
  for (const f of roll) counts[f]++
  return {
    ...g,
    phase: 'result',
    roll,
    deltas,
    counts,
    history: [roll, ...g.history].slice(0, HISTORY_MAX),
    players: g.players.map((p) => (deltas[p.id] ? { ...p, balance: clampXu(p.balance + deltas[p.id]) } : p)),
  }
}

/**
 * Clears the mat for the next round. With `keep`, everyone's last bets go back
 * on the mat — except for players who can no longer afford them (listed in `dropped`).
 */
export function newRound(g: BauCua, keep = false): { game: BauCua; dropped: string[] } {
  const bets: Bets = {}
  const dropped: string[] = []
  if (keep) {
    for (const p of bettors(g)) {
      const mine = g.bets[p.id]
      if (!mine || sum(mine) === 0) continue
      if (sum(mine) <= p.balance) bets[p.id] = [...mine]
      else dropped.push(p.id)
    }
  }
  return { game: fixTurn({ ...g, phase: 'bet', bets, roll: null, deltas: {} }), dropped }
}

/** The host lends xu so nobody has to leave the game. */
export function topUp(g: BauCua, id: string, amount = LOAN): BauCua {
  if (!(amount > 0)) return g
  return { ...g, players: g.players.map((p) => (p.id === id ? { ...p, balance: clampXu(p.balance + amount), loan: p.loan + amount } : p)) }
}

/** Same people, same settings; balances, bets and history start over. */
export function resetGame(g: BauCua): BauCua {
  return fixTurn({
    ...emptyGame(),
    players: g.players.map((p) => ({ ...p, balance: g.startXu, loan: 0 })),
    bankerId: g.bankerId,
    startXu: g.startXu,
    chip: g.chip,
    muted: g.muted,
    turn: g.turn,
  })
}

/** Share of all dice that showed each face, 0..1 (all zero before the first roll). */
export function faceShare(counts: number[]): number[] {
  const total = sum(counts)
  return counts.map((c) => (total > 0 ? c / total : 0))
}

// ── Saved state ──────────────────────────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const whole = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback

function readRoll(v: unknown): Roll | null {
  if (!Array.isArray(v) || v.length !== 3 || !v.every((f) => Number.isInteger(f) && f >= 0 && f <= 5)) return null
  return [v[0], v[1], v[2]] as Roll
}

/** Whatever storage holds — always a playable game back. */
export function sanitize(raw: unknown): BauCua {
  const base = emptyGame()
  if (!isObj(raw)) return base
  const startXu = whole(raw.startXu, MIN_START, MAX_START, base.startXu)
  const seen = new Set<string>()
  const players: BcPlayer[] = []
  for (const p of Array.isArray(raw.players) ? raw.players : []) {
    if (players.length >= MAX_PLAYERS) break
    if (!isObj(p) || typeof p.id !== 'string' || !p.id || seen.has(p.id) || typeof p.name !== 'string' || !cleanName(p.name)) continue
    seen.add(p.id)
    players.push({ id: p.id, name: cleanName(p.name), color: whole(p.color, 0, COLOR_COUNT - 1, players.length % COLOR_COUNT), balance: whole(p.balance, -MAX_XU, MAX_XU, startXu), loan: whole(p.loan, 0, MAX_XU, 0) })
  }
  const bankerId = typeof raw.bankerId === 'string' && seen.has(raw.bankerId) ? raw.bankerId : null
  const roll = readRoll(raw.roll)
  const phase: Phase = raw.phase === 'result' && roll ? 'result' : 'bet'

  const bets: Bets = {}
  if (isObj(raw.bets)) {
    for (const p of players) {
      const mine = raw.bets[p.id]
      if (p.id === bankerId || !Array.isArray(mine) || mine.length !== 6) continue
      const clean = mine.map((v) => whole(v, 0, MAX_XU, 0))
      // A bet nobody could have placed (more than the balance) is dropped whole.
      if (sum(clean) === 0 || (phase === 'bet' && sum(clean) > p.balance)) continue
      bets[p.id] = clean
    }
  }
  const deltas: Record<string, number> = {}
  if (phase === 'result' && isObj(raw.deltas)) {
    for (const p of players) {
      const d = whole(raw.deltas[p.id], -MAX_XU, MAX_XU, 0)
      if (d !== 0) deltas[p.id] = d
    }
  }
  const history = (Array.isArray(raw.history) ? raw.history : []).map(readRoll).filter((r): r is Roll => r !== null).slice(0, HISTORY_MAX)
  const counts = Array.isArray(raw.counts) && raw.counts.length === 6 ? raw.counts.map((v) => whole(v, 0, 9_999_999, 0)) : zeros()

  return fixTurn({
    players,
    bankerId,
    startXu,
    chip: (CHIPS as readonly number[]).includes(raw.chip as number) ? (raw.chip as number) : base.chip,
    phase,
    bets,
    roll: phase === 'result' ? roll : null,
    deltas,
    history,
    counts,
    muted: raw.muted === true,
    turn: typeof raw.turn === 'string' ? raw.turn : null,
  })
}
