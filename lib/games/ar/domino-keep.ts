// Domino Quanh Phòng — what stays on this phone, and how a layout travels in a link.
import { COLORS, KINDS, MOST, type Piece } from './domino'
import { LEVELS, type Level } from './domino-levels'
import { FAR, SIZES, type Size } from './domino-yard'

const STARS = 'wv-ar-domino-sao'
const LAYOUT = 'wv-ar-domino'
const FELL = 'wv-ar-domino-dai'
export type Stars = Record<string, number>

const DAY = /^ngay-\d{4}-\d\d-\d\d$/
/** Of the ten puzzles, or with `days` of the daily ones too. */
export function loadStars(days = false): Stars {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STARS) ?? '{}')
    return raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).filter(([id, n]) => (LEVELS.some((l) => l.id === id) || (days && DAY.test(id))) && Number.isInteger(n) && n >= 1 && n <= 3)) : {}
  } catch { return {} }
}
export function saveStars(id: string, stars: number) {
  const all = loadStars(true)
  if (stars <= (all[id] ?? 0)) return
  try { localStorage.setItem(STARS, JSON.stringify({ ...all, [id]: stars })) } catch { /* private mode */ }
}
/** Each opens with the one before. */
export const isOpen = (i: number, stars: Stars) => i === 0 || !!stars[LEVELS[i - 1].id] || !!stars[LEVELS[i].id]
export const nextLevel = (stars: Stars): Level => LEVELS.find((l, i) => !stars[l.id] && isOpen(i, stars)) ?? LEVELS[0]

export function loadFell(): number {
  try { return Math.max(0, Math.min(MOST, Math.floor(Number(localStorage.getItem(FELL))) || 0)) } catch { return 0 }
}
/** True: more than ever before in one go. */
export function saveFell(n: number): boolean {
  if (n < 10 || n <= loadFell()) return false
  try { localStorage.setItem(FELL, String(n)) } catch { /* private mode */ }
  return true
}

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const FINE = 4095
/** After all the kinds: dominoes that keep their colour to themselves. */
const SECRET = KINDS.length * COLORS.length
/** Six signs a piece: x and z to 1.6 hundredths, which way it looks, what it is and its colour. */
export function toCode(pieces: readonly Omit<Piece, 'id'>[]): string {
  const two = (v: number) => { const n = Math.max(0, Math.min(FINE, Math.round(((v + FAR) / (2 * FAR)) * FINE))); return ABC[n >> 6] + ABC[n & 63] }
  return pieces.map((p) => {
    const turn = Math.round((((p.yaw / (2 * Math.PI)) % 1) + 1) * 64) % 64
    return two(p.x) + two(p.z) + ABC[turn] + ABC[(p.secret ? SECRET : KINDS.indexOf(p.kind) * COLORS.length) + p.color]
  }).join('')
}
export function fromCode(code: string | null): Omit<Piece, 'id'>[] | null {
  if (!code || code.length % 6 || code.length > MOST * 6 || !/^[\w-]+$/.test(code)) return null
  const out: Omit<Piece, 'id'>[] = []
  for (let i = 0; i < code.length; i += 6) {
    const [a, b, c, d, turn, what] = Array.from(code.slice(i, i + 6), (s) => ABC.indexOf(s))
    const secret = what >= SECRET
    const kind = secret ? 'quan' : KINDS[Math.floor(what / COLORS.length)]
    if (what >= SECRET + COLORS.length) return null
    const near = (hi: number, lo: number) => ((hi * 64 + lo) / FINE) * 2 * FAR - FAR
    out.push({ kind, x: near(a, b), z: near(c, d), yaw: (turn / 64) * 2 * Math.PI, color: what % COLORS.length, ...(secret && { secret }) })
  }
  return out
}
export function loadLayout(): Omit<Piece, 'id'>[] {
  try { return fromCode(localStorage.getItem(LAYOUT)) ?? [] } catch { return [] }
}
export function saveLayout(pieces: readonly Piece[]) {
  try { if (pieces.length) localStorage.setItem(LAYOUT, toCode(pieces)); else localStorage.removeItem(LAYOUT) } catch { /* private mode */ }
}

const SIZE_KEY = 'wv-ar-domino-co'
export function loadSize(): Size {
  try {
    const s = localStorage.getItem(SIZE_KEY)
    return s && s in SIZES ? (s as Size) : 'ban'
  } catch { return 'ban' }
}
export function saveSize(s: Size) { try { localStorage.setItem(SIZE_KEY, s) } catch { /* only until the page is closed */ } }
