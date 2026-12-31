import { fromJd, toJd, yearName, yearZodiac } from '@/lib/lunar'
import { nextTet } from '@/lib/lunar-events'

// The few days a year the home page says something: the two New Years and the evenings before them.
// Everything is read off the visitor's own clock (local time); Tết comes from the lunar calendar code.

export type OccasionKind = 'ny-eve' | 'ny' | 'tet-eve' | 'tet'

export interface Occasion {
  kind: OccasionKind
  /** The celebration this belongs to — the eve shares it with the day: `ny-2027`, `tet-2027`. */
  id: string
  /** Small line above the title: which day it is. */
  label: string
  title: string
  /** The wish; on an eve, how long is left, to the minute. */
  line: string
  /** Eves only: local midnight (ms) and what begins then, for a countdown that ticks. */
  until?: number
  ahead?: string
}

/** The countdown starts at this hour on an eve. */
export const EVE_FROM_HOUR = 18

const NEW_YEAR_WISHES = [
  'Một năm mới tinh. Chuyện gì khó, cứ để từ từ rồi tính.',
  'Chúc bạn một năm ngủ đủ giấc, ăn ngon miệng, việc gì cũng trôi.',
  'Năm cũ khép lại rồi. Năm nay mình sống chậm hơn một chút nhé.',
  'Chúc năm nay bạn có thật nhiều buổi sáng không phải vội.',
  'Chúc bạn khoẻ, nhà mình vui, còn lại đều thu xếp được.',
  'Năm mới rồi, mong những điều bạn chờ lâu nay sẽ tới.',
  'Cảm ơn bạn đã đi hết một năm. Năm nay nhẹ nhàng hơn nhé.',
  'Năm mới, chúc bạn gặp toàn người dễ thương và việc dễ chịu.',
]

const TET_WISHES = [
  'Chúc cả nhà năm mới an khang, quanh năm đủ đầy.',
  'Tết này về nhà, ăn một bữa cơm thật lâu nhé.',
  'Năm mới sức khoẻ dồi dào, làm đâu được đó.',
  'Chúc bạn một cái Tết ấm: bánh chưng xanh, người thân đủ mặt.',
  'Vạn sự như ý, mà trước hết là bình an.',
  'Tết đến rồi, gác việc lại, lì xì cho mình vài ngày nghỉ.',
  'Chúc nhà mình năm mới tiếng cười nhiều hơn tiếng thở dài.',
  'Xuân sang, mong điều lành tìm đến tận cửa nhà bạn.',
]

const pick = (list: string[], n: number) => list[((n % list.length) + list.length) % list.length]

/** "3 giờ 12 phút", "12 phút", and in the last minute "45 giây". Never negative. */
export function timeLeft(ms: number): { h: number; m: number; s: number } {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 }
}

function leftToTheMinute(ms: number): string {
  const { h, m, s } = timeLeft(ms)
  if (h === 0 && m === 0) return `${s} giây`
  return h > 0 ? `${h} giờ ${m} phút` : `${m} phút`
}

/** What the home page celebrates at that moment on the visitor's clock, or null on an ordinary day. */
export function occasionOn(date: Date): Occasion | null {
  const time = date.getTime()
  if (Number.isNaN(time)) return null
  const [y, month, d, hour] = [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours()]
  // Midnight that ends this day, by the local calendar (so a clock change that night is counted right).
  const midnight = new Date(y, month - 1, d + 1).getTime()
  const eve = (kind: 'ny-eve' | 'tet-eve', id: string, label: string, title: string, ahead: string): Occasion | null =>
    hour < EVE_FROM_HOUR ? null
      : { kind, id, label, title, ahead, until: midnight, line: `Còn ${leftToTheMinute(midnight - time)} nữa là ${ahead}` }

  if (month === 1 && d === 1) {
    return { kind: 'ny', id: `ny-${y}`, label: 'Tết Dương lịch', title: `Chúc mừng năm mới ${y}`, line: pick(NEW_YEAR_WISHES, y) }
  }
  if (month === 12 && d === 31) return eve('ny-eve', `ny-${y + 1}`, `Đêm cuối năm ${y}`, `Sắp sang năm ${y + 1}`, `sang năm ${y + 1}`)

  const jd = toJd({ d, m: month, y })
  // The Tết this day could belong to: the one on or after the day before yesterday.
  const tet = nextTet(jd - 2)
  if (!tet) return null
  const day = jd - tet.jd
  const name = yearName(tet.year)
  if (day === -1) return eve('tet-eve', `tet-${tet.year}`, 'Đêm giao thừa', `Sắp sang năm ${name} ${yearZodiac(tet.year)}`, `Tết ${name}`)
  if (day >= 0 && day <= 2) {
    return {
      kind: 'tet', id: `tet-${tet.year}`, label: `Mùng ${day + 1} Tết`,
      title: `Chúc mừng năm mới ${name} ${yearZodiac(tet.year)}`,
      // A different wish on each of the three days, and a different set next year.
      line: pick(TET_WISHES, tet.year + day),
    }
  }
  return null
}

export const isOccasionKind = (v: unknown): v is OccasionKind => v === 'ny' || v === 'ny-eve' || v === 'tet' || v === 'tet-eve'

/** Seconds before midnight at which a previewed eve starts, so the flip can be watched. */
export const PREVIEW_EVE_SECONDS = 15

/**
 * A moment at which `occasionOn` gives that occasion — the next one from `now` — for looking at it on any day.
 * Days open at 9:00; eves a few seconds before midnight. Null when the calendar has no such Tết left.
 */
export function previewMoment(kind: OccasionKind, now: Date): Date | null {
  const y = now.getFullYear()
  const newYearToday = now.getMonth() === 0 && now.getDate() === 1
  if (kind === 'ny') return new Date(newYearToday ? y : y + 1, 0, 1, 9)
  if (kind === 'ny-eve') return new Date(y, 11, 31, 23, 59, 60 - PREVIEW_EVE_SECONDS)
  const tet = nextTet(toJd({ d: now.getDate(), m: now.getMonth() + 1, y }))
  if (!tet) return null
  const s = fromJd(tet.jd)
  return kind === 'tet' ? new Date(s.y, s.m - 1, s.d, 9) : new Date(s.y, s.m - 1, s.d - 1, 23, 59, 60 - PREVIEW_EVE_SECONDS)
}
