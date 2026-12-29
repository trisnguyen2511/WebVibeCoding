// Points for charm, kept on this phone: a reason to come back.
import type { RoomView } from './types'

export interface Rank {
  icon: string
  name: string
  from: number
}

export const RANKS: Rank[] = [
  { icon: '🥚', name: 'Trứng chưa nở', from: 0 },
  { icon: '🐣', name: 'Mới biết cười', from: 10 },
  { icon: '😏', name: 'Có chút nghề', from: 30 },
  { icon: '🤡', name: 'Hề chuyên nghiệp', from: 65 },
  { icon: '🔥', name: 'Khó đỡ cấp quận', from: 120 },
  { icon: '🦄', name: 'Duyên hiếm có khó tìm', from: 200 },
  { icon: '👑', name: 'Trùm Khó Đỡ', from: 320 },
]

/** Where these points stand. `next` is null at the top; `part` is how far along the way there. */
export function rankOf(points: number): { rank: Rank; next: Rank | null; part: number } {
  const i = Math.max(0, RANKS.filter((r) => points >= r.from).length - 1)
  const rank = RANKS[i]
  const next = RANKS[i + 1] ?? null
  return { rank, next, part: next ? (points - rank.from) / (next.from - rank.from) : 1 }
}

/** What a finished match is worth: one per round played, two per round won, five for the title. */
export function matchPoints(view: RoomView): number {
  const id = view.me?.id
  const played = view.history.flatMap((h) => h.entries.filter((e) => e.playerId === id))
  if (!played.length) return 0
  const row = view.scores.find((s) => s.id === id)
  return played.length + played.filter((e) => e.winner).length * 2 + (row?.rank === 1 && row.wins > 0 ? 5 : 0)
}
