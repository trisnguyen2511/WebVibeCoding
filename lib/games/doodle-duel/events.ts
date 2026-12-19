// Sự kiện mùa — a themed match on the lobby around Noel, Tết and Trung Thu.
// Pure data: the date decides which event is on; the lobby starts the match.

import { ArenaId } from './arenas'
import { BossId } from './boss'
import { MatchRules } from './engine'

export type SeasonEventId = 'noel' | 'tet' | 'trung-thu'

export interface SeasonEvent {
  id: SeasonEventId
  name: string
  emoji: string
  blurb: string
  arena: ArenaId
  /** The boss the card points you at. */
  boss: BossId
  rules: Partial<MatchRules>
  /** Turn hazards on (the event's own hazard pool). */
  hazards: boolean
  /** Month (1-12) and day, both ends included. Tết moves with the lunar calendar, so its window is wide. */
  from: [number, number]
  to: [number, number]
}

export const SEASON_EVENTS: SeasonEvent[] = [
  {
    id: 'noel',
    name: 'Mùa Giáng Sinh',
    emoji: '🎄',
    blurb: 'Đấu dưới tuyết ở Đêm Noel — Kẹo Gậy, Ông Già Noel, Cầu Tuyết, Tường Băng, Ca Cao ra gấp 3, kính hay đóng băng',
    arena: 'noel',
    boss: 'snow-queen',
    rules: { weaponWeights: { snowball: 3, 'ice-wall': 2.5, cocoa: 2.5, 'keo-gay': 3, 'ong-gia-noel': 3 }, hazardPool: ['frost-glass'] },
    hazards: true,
    from: [12, 15],
    to: [12, 31],
  },
  {
    id: 'tet',
    name: 'Tết Nguyên Đán',
    emoji: '🧧',
    blurb: 'Phố Hoa ngày Tết — Lì Xì, Bánh Chưng, Pháo Hoa ra gấp 3 và đoàn lân vào sân',
    arena: 'tet',
    boss: 'tao-quan',
    rules: { weaponWeights: { 'li-xi': 3, 'banh-chung': 3, fireworks: 2.5 }, hazardPool: ['lion-dance'] },
    hazards: true,
    from: [1, 20],
    to: [2, 25],
  },
  {
    id: 'trung-thu',
    name: 'Tết Trung Thu',
    emoji: '🌕',
    blurb: 'Đêm Rằm ở sân đình — Đèn Ông Sao và Thỏ Ngọc ra gấp 3, đèn trời bay lên che mắt',
    arena: 'trung-thu',
    boss: 'chi-hang',
    rules: { weaponWeights: { 'den-ong-sao': 3, 'tho-ngoc': 3 }, hazardPool: ['sky-lanterns'] },
    hazards: true,
    from: [9, 1],
    to: [9, 30],
  },
]

const key = (month: number, day: number) => month * 100 + day

/** The event running on this (local) date, if any. */
export function eventFor(d: Date): SeasonEvent | null {
  const k = key(d.getMonth() + 1, d.getDate())
  return SEASON_EVENTS.find((e) => k >= key(...e.from) && k <= key(...e.to)) ?? null
}

/** Whole days left including today (1 on the last day). */
export function eventDaysLeft(e: SeasonEvent, d: Date): number {
  const end = new Date(d.getFullYear(), e.to[0] - 1, e.to[1])
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((end.getTime() - today.getTime()) / 86400000) + 1
}
