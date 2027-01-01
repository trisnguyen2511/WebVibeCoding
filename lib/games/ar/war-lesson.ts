// Chiến Tranh Trên Bàn — learning by playing: one line at a time, shown when it can be done, gone once it was done.
import { AGE_COST, AGES, BOLT, homeOf, type Side } from './war'
import type { Snap } from './war-room'

/** Which button the lesson is about. */
export type Glow = 'mo' | 'kiem' | 'age' | 'cong'
interface Lesson { id: string; text: (s: Snap, side: Side) => string; glow?: Glow; /** Makes sense now. */ when: (s: Snap, side: Side) => boolean; done: (s: Snap, side: Side, did: ReadonlySet<string>) => boolean }

const army = (s: Snap, side: Side) => s.units.reduce((n, u) => n + (u.side === side ? 1 : 0), 0)
const always = () => true

export const LESSONS: readonly Lesson[] = [
  { id: 'mo', glow: 'mo', text: () => 'Mua Thợ mỏ trước: vàng sẽ về nhanh hơn', when: always, done: (s, side) => s.camps[side].miners > 0 || s.camps[side].queue.includes('mo') },
  { id: 'linh', glow: 'kiem', text: () => 'Mua 2 lính. Ra khỏi thành là lính tự chạy lên', when: always, done: (s, side) => army(s, side) + s.camps[side].queue.filter((q) => q !== 'mo').length >= 2 },
  { id: 'move', text: () => 'Chạm vào lính của bạn, rồi chạm vào vòng vàng quanh mỏ để chiếm', when: (s, side) => army(s, side) >= 1, done: (_, __, did) => did.has('move') },
  { id: 'fire', text: () => 'Chạm thẳng vào lính địch để bắn nỏ', when: (s, side) => s.units.some((u) => u.side !== side && Math.abs(u.x - homeOf(side)) < BOLT.range - 1), done: (_, __, did) => did.has('fire') },
  { id: 'age', glow: 'age', text: (s, side) => `Đủ chiến công ⭐ rồi, bấm Lên ${AGES[s.camps[side].age + 1] ?? 'đời'}`, when: (s, side) => s.camps[side].merit >= (AGE_COST[s.camps[side].age] ?? Infinity), done: (s, side) => s.camps[side].age > 0 },
  { id: 'attack', glow: 'cong', text: () => 'Quân đã đông. Bấm Tấn công để cả đội tiến lên', when: (s, side) => army(s, side) >= 7, done: (s, side) => s.camps[side].order === 'cong' },
  { id: 'lead', text: () => 'Muốn tự tay đánh? Chạm một lính rồi bấm 🎮 Cầm quân', when: (s, side) => s.time > 45 && army(s, side) >= 3, done: (_, __, did) => did.has('lead') },
]

const KEY = 'wv-ar-chien-tranh-hoc'
export function loadLearned(): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])
  } catch { return new Set() }
}
export function saveLearned(learned: ReadonlySet<string>) {
  try { localStorage.setItem(KEY, JSON.stringify(Array.from(learned))) } catch { /* Then they see it again. */ }
}

/** What has just been learned, and what to say next. Nothing is taught out of order, but whoever does it earlier is done with it. */
export function teach(s: Snap, side: Side, did: ReadonlySet<string>, learned: ReadonlySet<string>): { fresh: string[]; next: { id: string; text: string; glow?: Glow } | null } {
  if (s.stage !== 'play') return { fresh: [], next: null }
  const open = LESSONS.filter((l) => !learned.has(l.id))
  const fresh = open.filter((l) => l.done(s, side, did)).map((l) => l.id)
  const next = open.find((l) => !fresh.includes(l.id) && l.when(s, side))
  return { fresh, next: next ? { id: next.id, text: next.text(s, side), ...(next.glow && { glow: next.glow }) } : null }
}
