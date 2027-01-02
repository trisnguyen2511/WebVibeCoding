// Đấu Trên Giấy — the ladder: ten fights against the machine, one after the other. Stars are the lives left.
import { LIVES, type Animal } from './duel'
import type { Hat } from './hats'

export interface Rung { id: string; name: string; text: string; foes: readonly Animal[]; hats?: readonly Hat[]; /** As `skillAt` counts. */ level: number }
export const LADDER: readonly Rung[] = [
  { id: 'g1', name: 'Làm quen', text: 'Một chú thỏ hiền. Đẩy nó ra khỏi tờ giấy', foes: ['tho'], level: -0.5 },
  { id: 'g2', name: 'Ếch nhảy', text: 'Nó hay lướt đi. Chờ nó dừng rồi hãy đánh', foes: ['ech'], level: -0.1 },
  { id: 'g3', name: 'Hai đánh một', text: 'Chúng đánh cả nhau, để chúng mệt trước', foes: ['tho', 'gau'], level: 0 },
  { id: 'g4', name: 'Gấu nâu', text: 'Khó đẩy, đòn nặng. Đánh xong thì lướt ra', foes: ['gau'], level: 0.3 },
  { id: 'g5', name: 'Rồng giấy', text: 'Tay nó dài hơn, đừng đứng trước mặt', foes: ['rong'], level: 0.5 },
  { id: 'g6', name: 'Thỏ và ếch', text: 'Cả hai đều nhanh. Giữ chỗ giữa tờ giấy', foes: ['tho', 'ech'], level: 0.5 },
  { id: 'g7', name: 'Đại hội', text: 'Bốn con trên một tờ giấy', foes: ['gau', 'ech', 'rong'], hats: ['sinh-nhat', 'sinh-nhat', 'sinh-nhat'], level: 0.55 },
  { id: 'g8', name: 'Thỏ thần', text: 'Ra đòn rất nhanh. Né rồi đánh trả', foes: ['tho'], hats: ['phu-thuy'], level: 1.1 },
  { id: 'g9', name: 'Song gấu', text: 'Hai con gấu rất rành đường', foes: ['gau', 'gau'], hats: ['dau-bep', 'cuop-bien'], level: 0.9 },
  { id: 'g10', name: 'Rồng vua', text: 'Trận cuối. Ai đứng giữa người đó thắng', foes: ['rong'], hats: ['vuong-mien'], level: 1.45 },
]

const KEY = 'wv-ar-dau-giay-sao'
export type Rungs = Record<string, number>
export function loadRungs(): Rungs {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!raw || typeof raw !== 'object') return {}
    return Object.fromEntries(Object.entries(raw).filter(([id, n]) => LADDER.some((r) => r.id === id) && Number.isInteger(n) && n > 0 && n <= LIVES))
  } catch { return {} }
}
export function saveRung(id: string, stars: number) {
  const now = loadRungs()
  if (stars <= (now[id] ?? 0)) return
  try { localStorage.setItem(KEY, JSON.stringify({ ...now, [id]: stars })) } catch { /* private mode */ }
}
/** Open once the one before is won. */
export const openRung = (i: number, stars: Rungs) => i === 0 || !!stars[LADDER[i - 1].id]
export const nextRung = (stars: Rungs): Rung => LADDER.find((r) => !stars[r.id]) ?? LADDER[LADDER.length - 1]
