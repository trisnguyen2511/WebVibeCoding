import { MAX_PLAYERS, PLAYER_COLORS, sanitizeBoard, type Round, type ScoreBoard, type ScoreStore } from '@/lib/score-board'

/** Query parameter that carries a whole result: /tools/score-board?kq=… */
export const SHARE_PARAM = 'kq'
/** Chat apps start cutting links somewhere above 2000 characters. */
export const MAX_CODE = 1800
const VERSION = 1

export interface SharedResult { board: ScoreBoard; /** When it was shared. */ at: number; /** Oldest rounds added up into one entry to keep the link short. */ skipped: number }

const checksum = (bytes: number[]) => bytes.reduce((h, b) => (h * 31 + b) % 65521, 7)

function write(board: ScoreBoard, rounds: Round[], skipped: number, at: number): string {
  const out: number[] = []
  const num = (n: number) => { let v = n; while (v > 127) { out.push((v % 128) + 128); v = Math.floor(v / 128) } out.push(v) }
  const signed = (n: number) => num(n < 0 ? -2 * n - 1 : 2 * n)
  const text = (s: string) => { const b = Array.from(new TextEncoder().encode(s)); num(b.length); out.push(...b) }
  const all = 2 ** board.players.length - 1

  num(VERSION)
  num(Math.floor(at / 60_000))
  num((board.lowWins ? 1 : 0) + (board.zeroSum ? 2 : 0))
  num(board.target)
  num(board.pointValue)
  num(board.step)
  num(skipped)
  text(board.name)
  num(board.players.length)
  board.players.forEach((p) => { text(p.name); num(p.color); num(p.wins ?? 0) })
  rounds.forEach((r) => {
    // Who has a score, one bit each; 0 for everybody, the usual case
    const mask = board.players.reduce((m, p, i) => m + (r.scores[p.id] === undefined ? 0 : 2 ** i), 0)
    const full = mask === all || mask === 0
    num((full ? 0 : mask) * 2 + (r.tap ? 1 : 0))
    board.players.forEach((p) => { if (full || r.scores[p.id] !== undefined) signed(r.scores[p.id] ?? 0) })
  })
  const sum = checksum(out)
  out.push(Math.floor(sum / 256), sum % 256)
  return btoa(out.map((b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const merge = (rounds: Round[], count: number): Round[] => {
  const scores: Record<string, number> = {}
  rounds.slice(0, count).forEach((r) => Object.keys(r.scores).forEach((id) => { scores[id] = (scores[id] ?? 0) + r.scores[id] }))
  return [{ id: 'old', scores, at: 0, tap: true }, ...rounds.slice(count)]
}

/** The result as text for a link. Totals are always exact; only very long games lose their oldest rounds. */
export function encodeResult(board: ScoreBoard, at: number): string {
  const whole = write(board, board.rounds, 0, at)
  if (whole.length <= MAX_CODE) return whole
  let low = 2
  let high = board.rounds.length
  const attempt = (n: number) => write(board, merge(board.rounds, n), board.rounds.slice(0, n).filter((r) => !r.tap).length, at)
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (attempt(mid).length <= MAX_CODE) high = mid
    else low = mid + 1
  }
  return attempt(low)
}

/** Null when the link was cut off or changed on the way. */
export function decodeResult(code: string): SharedResult | null {
  try {
    const bin = atob(code.trim().replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Array.from(bin, (c) => c.charCodeAt(0))
    const body = bytes.slice(0, -2)
    const [hi, lo] = bytes.slice(-2)
    if (bytes.length < 12 || checksum(body) !== hi * 256 + lo) return null
    let i = 0
    const num = () => {
      let v = 0
      for (let unit = 1; ; unit *= 128) {
        const b = body[i++]
        if (b === undefined || unit > 2 ** 42) throw new Error('cut off')
        v += (b % 128) * unit
        if (b < 128) return v
      }
    }
    const signed = () => { const v = num(); return v % 2 ? -(v + 1) / 2 : v / 2 }
    const text = () => { const n = num(); const part = body.slice(i, i + n); i += n; return new TextDecoder().decode(Uint8Array.from(part)) }

    if (num() !== VERSION) return null
    const at = num() * 60_000
    const flags = num()
    const [target, pointValue, step, skipped] = [num(), num(), num(), num()]
    const name = text()
    const count = num()
    if (count < 1 || count > MAX_PLAYERS) return null
    const players = Array.from({ length: count }, (_, k) => ({ id: `p${k}`, name: text(), color: num() % PLAYER_COLORS.length, wins: num() }))
    const rounds: Round[] = []
    while (i < body.length) {
      const head = num()
      const mask = Math.floor(head / 2)
      const scores: Record<string, number> = {}
      players.forEach((p, k) => { if (!mask || Math.floor(mask / 2 ** k) % 2) scores[p.id] = signed() })
      rounds.push({ id: `r${rounds.length}`, scores, at, ...(head % 2 ? { tap: true } : {}) })
    }
    const id = `s${bytes.reduce((h, b) => (Math.imul(h, 16777619) ^ b) >>> 0, 2166136261).toString(36)}`
    const board = sanitizeBoard({ id, name, players, rounds, lowWins: flags % 2 === 1, zeroSum: flags > 1, target, pointValue, step })
    return board.players.length === count ? { board, at, skipped } : null
  } catch { return null }
}

/** Puts a shared result among this phone's own tables. Opening the same link again goes to the table already made from it. */
export function keepResult(store: ScoreStore, board: ScoreBoard): ScoreStore {
  if (store.boards.some((b) => b.id === board.id)) return { ...store, current: board.id }
  const mine = store.boards.filter((b) => b.players.length > 0)
  let name = board.name
  for (let n = 2; mine.some((b) => b.name === name); n++) name = `${board.name.slice(0, 20)} ${n}`
  return { ...store, boards: [...mine, { ...board, name }], current: board.id }
}
