// Chiến Tranh Trên Bàn — medals: what this phone has counted over all battles, and what that is worth.
import type { Side } from './war'
import { loadBest, loadStars, MISSIONS, PUZZLES, streakOf, won, type Mission, type Stars } from './war-campaign'
import type { Level } from './war-bot'
import type { Snap } from './war-room'

/** Kept from battle to battle. */
const COUNTS = ['battles', 'wins', 'felled', 'bosses', 'clean', 'hard', 'friends', 'hero', 'brave'] as const
export type Counts = Record<(typeof COUNTS)[number], number>
export interface Career { counts: Counts; stars: Stars; best: number; streak: number }

export interface Medal {
  id: string
  icon: string
  name: string
  text: string
  goal: number
  have: (r: Career) => number
}
const solved = (list: readonly Mission[], r: Career) => list.filter((m) => r.stars[m.id]).length
/** So many by one's own hand in one battle. */
const BRAVE = 10
/** What the first two were given for before there was a fourth chapter: nobody loses ground. */
const FIRST = MISSIONS.slice(0, 12)
export const MEDALS: readonly Medal[] = [
  { id: 'thang', icon: '🎖️', name: 'Tân binh', text: 'Thắng trận đầu tiên', goal: 1, have: (r) => r.counts.wins },
  { id: 'ha-100', icon: '⚔️', name: 'Chiến binh', text: 'Hạ 100 lính địch', goal: 100, have: (r) => r.counts.felled },
  { id: 'ha-1000', icon: '🔥', name: 'Huyền thoại', text: 'Hạ 1000 lính địch', goal: 1000, have: (r) => r.counts.felled },
  { id: 'trum', icon: '👹', name: 'Thợ săn trùm', text: 'Hạ 5 con trùm', goal: 5, have: (r) => r.counts.bosses },
  { id: 'sach', icon: '🕊️', name: 'Không rơi một ai', text: 'Thắng mà không mất lính nào', goal: 1, have: (r) => r.counts.clean },
  { id: 'kho', icon: '🧠', name: 'Cao thủ', text: 'Thắng máy mức Khó trong trận tự do', goal: 1, have: (r) => r.counts.hard },
  { id: 'dot-20', icon: '🏰', name: 'Thành đồng', text: 'Trụ tới đợt 20 trong Sinh tồn', goal: 20, have: (r) => r.best },
  { id: 'chien-dich', icon: '🗺️', name: 'Nhà chinh phục', text: 'Qua hết 12 màn đầu của chiến dịch', goal: FIRST.length, have: (r) => solved(FIRST, r) },
  { id: 'du-sao', icon: '🌟', name: 'Hoàn hảo', text: `Lấy đủ ${FIRST.length * 3} sao ở 12 màn đầu`, goal: FIRST.length * 3, have: (r) => FIRST.reduce((n, m) => n + (r.stars[m.id] ?? 0), 0) },
  { id: 'dat-moi', icon: '🧭', name: 'Nhà thám hiểm', text: 'Qua hết 4 màn của Vùng đất mới', goal: MISSIONS.length - FIRST.length, have: (r) => solved(MISSIONS.slice(FIRST.length), r) },
  { id: 'cau-do', icon: '🧩', name: 'Quân sư', text: `Giải hết ${PUZZLES.length} câu đố xếp quân`, goal: PUZZLES.length, have: (r) => solved(PUZZLES, r) },
  { id: 'chuoi-7', icon: '📅', name: 'Chăm chỉ', text: 'Giải câu đố hôm nay 7 ngày liền', goal: 7, have: (r) => r.streak },
  { id: 'ban-be', icon: '🤝', name: 'Chiến hữu', text: 'Đánh xong một trận với bạn', goal: 1, have: (r) => r.counts.friends },
  { id: 'tay-30', icon: '🎮', name: 'Dũng tướng', text: 'Tự tay cầm quân hạ 30 lính', goal: 30, have: (r) => r.counts.hero },
  { id: 'tay-10', icon: '🦁', name: 'Một mình một trận', text: `Tự tay hạ ${BRAVE} lính trong một trận`, goal: 1, have: (r) => r.counts.brave },
]
export const earned = (m: Medal, r: Career) => m.have(r) >= m.goal

/** What a finished battle adds. */
export function count(c: Counts, s: Snap, side: Side, o: { mission: Mission | null; level: Level; online: boolean }): Counts {
  const good = o.mission ? won(o.mission, s, side) : s.winner === side
  const { tally } = s.camps[side]
  return {
    battles: c.battles + 1,
    wins: c.wins + (good ? 1 : 0),
    felled: c.felled + tally.felled,
    bosses: c.bosses + tally.bosses,
    clean: c.clean + (good && !tally.lost && tally.felled > 0 ? 1 : 0),
    hard: c.hard + (good && !o.mission && !o.online && o.level === 'kho' ? 1 : 0),
    friends: c.friends + (o.online ? 1 : 0),
    hero: c.hero + tally.hero,
    brave: c.brave + (tally.hero >= BRAVE ? 1 : 0),
  }
}

const KEY = 'wv-ar-huy-chuong'
/** A streak is easily broken, but a medal stays. */
const KEPT = 'wv-ar-huy-chuong-co'
export function loadRecord(now = new Date()): Career {
  let raw: Partial<Record<string, unknown>> = {}
  try { raw = (JSON.parse(localStorage.getItem(KEY) ?? 'null') as typeof raw | null) ?? {} } catch { /* broken or blocked */ }
  const stars = loadStars()
  return { counts: Object.fromEntries(COUNTS.map((k) => { const n = raw[k]; return [k, typeof n === 'number' && n > 0 && Number.isFinite(n) ? Math.floor(n) : 0] })) as Counts, stars, best: loadBest(), streak: streakOf(stars, now) }
}
export function saveCounts(c: Counts) {
  try { localStorage.setItem(KEY, JSON.stringify(c)) } catch { /* private mode */ }
}
function kept(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '[]')
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}
/** Every medal there is a right to, for good; `fresh` are the ones that were not there before. */
export function award(r: Career): { all: Set<string>; fresh: Medal[] } {
  const had = new Set(kept())
  const fresh = MEDALS.filter((m) => !had.has(m.id) && earned(m, r))
  const all = new Set([...Array.from(had), ...fresh.map((m) => m.id)])
  if (fresh.length) try { localStorage.setItem(KEPT, JSON.stringify(Array.from(all))) } catch { /* private mode */ }
  return { all, fresh }
}
