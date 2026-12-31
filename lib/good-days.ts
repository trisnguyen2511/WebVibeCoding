/**
 * "Chọn ngày": the few rules of the folk almanac (lịch vạn niên) that depend on the calendar alone.
 * Nothing here knows a person's birth year, a direction or a star; those rules are left out on purpose.
 */
import { MAX_YEAR, MIN_YEAR, dayChi, dayName, fromJd, goodHours, lunarMonthLabel, solarTermIndex, toJd, toLunar, weekday, type LunarDate, type SolarDate } from '@/lib/lunar'
import { WEEKDAYS, formatSolar, nextTet, type Reminder } from '@/lib/lunar-events'

export interface Spirit { name: string; good: boolean }

/**
 * Twelve spirits of the day, in the order they follow each other. Six are hoàng đạo: Thanh Long, Minh Đường,
 * Kim Quỹ, Bảo Quang (also written Kim Đường or Thiên Đức), Ngọc Đường, Tư Mệnh; the other six are hắc đạo.
 */
export const SPIRITS: Spirit[] = [
  { name: 'Thanh Long', good: true }, { name: 'Minh Đường', good: true }, { name: 'Thiên Hình', good: false },
  { name: 'Chu Tước', good: false }, { name: 'Kim Quỹ', good: true }, { name: 'Bảo Quang', good: true },
  { name: 'Bạch Hổ', good: false }, { name: 'Ngọc Đường', good: true }, { name: 'Thiên Lao', good: false },
  { name: 'Huyền Vũ', good: false }, { name: 'Tư Mệnh', good: true }, { name: 'Câu Trận', good: false },
]

/**
 * Rule: Thanh Long sits on the day whose branch is Tý in lunar months 1 and 7, Dần in 2 and 8, Thìn in 3 and 9,
 * Ngọ in 4 and 10, Thân in 5 and 11, Tuất in 6 and 12; the other spirits follow branch by branch.
 * A leap month counts as the month it repeats.
 */
export function spiritOf(lunarMonth: number, jd: number): Spirit {
  const start = ((lunarMonth - 1) % 6) * 2
  return SPIRITS[(dayChi(jd) - start + 12) % 12]
}

/** Rule: Tam nương are days 3, 7, 13, 18, 22 and 27 of any lunar month. */
export const isTamNuong = (lunarDay: number): boolean => [3, 7, 13, 18, 22, 27].includes(lunarDay)
/** Rule: Nguyệt kỵ are days 5, 14 and 23 of any lunar month. */
export const isNguyetKy = (lunarDay: number): boolean => [5, 14, 23].includes(lunarDay)

export const TRUC = ['Kiến', 'Trừ', 'Mãn', 'Bình', 'Định', 'Chấp', 'Phá', 'Nguy', 'Thành', 'Thu', 'Khai', 'Bế']

/**
 * Branch of the solar-term month: Dần from Lập xuân, Mão from Kinh trập, Thìn from Thanh minh … Sửu from Tiểu hàn.
 * A month opens on the day its "tiết" starts (the terms at 315°, 345°, 15° …), the same day `solarTerm` reports.
 */
export const termMonthChi = (jd: number): number => (Math.floor(((solarTermIndex(jd) + 1) % 24) / 2) + 3) % 12

/**
 * Rule (thập nhị trực): inside a solar-term month the day whose branch equals the month's branch is Kiến, the next
 * day Trừ, and so on through the twelve. Because the month's branch moves on with the day's at a tiết, the day a
 * tiết starts repeats the trực of the day before, as almanacs print it.
 */
export const trucOf = (jd: number): number => (dayChi(jd) - termMonthChi(jd) + 12) % 12

export type Purpose = 'general' | 'opening' | 'wedding' | 'groundbreaking' | 'moving' | 'travel'

/**
 * What each purpose changes: the wording, and which trực count for or against it. The associations are the ones
 * almanacs commonly print: Bình suits everything; Thành suits opening a shop, weddings, moving in and setting out;
 * Khai suits everything except breaking ground and burials; Kiến suits setting out and weddings but not breaking
 * ground; Chấp suits starting construction but not opening, moving or travelling; Thu does not suit opening or
 * setting out; Phá, Nguy and Bế are avoided for anything important.
 */
export const PURPOSES: { id: Purpose; label: string; noun: string; favoured: number[]; against: number[] }[] = [
  { id: 'general', label: 'Việc chung', noun: 'việc lớn', favoured: [3, 8, 10], against: [6, 7, 11] },
  { id: 'opening', label: 'Khai trương', noun: 'khai trương', favoured: [3, 8, 10], against: [5, 6, 7, 9, 11] },
  { id: 'wedding', label: 'Cưới hỏi', noun: 'cưới hỏi', favoured: [0, 3, 8, 10], against: [6, 7, 11] },
  { id: 'groundbreaking', label: 'Động thổ', noun: 'động thổ', favoured: [3, 5], against: [0, 6, 7, 10, 11] },
  { id: 'moving', label: 'Chuyển nhà', noun: 'chuyển nhà', favoured: [3, 8, 10], against: [5, 6, 7, 11] },
  { id: 'travel', label: 'Xuất hành', noun: 'xuất hành', favoured: [0, 3, 8, 10], against: [5, 6, 7, 9, 11] },
]

export const purposeOf = (id: string | null | undefined) => PURPOSES.find((p) => p.id === id) ?? PURPOSES[0]

export type Fit = 'favoured' | 'neutral' | 'against'

export interface DayReading {
  jd: number
  solar: SolarDate
  lunar: LunarDate
  spirit: Spirit
  /** Index into TRUC. */
  truc: number
  tamNuong: boolean
  nguyetKy: boolean
}

export function readDay(jd: number, lunar: LunarDate = toLunar(fromJd(jd))): DayReading {
  return {
    jd, solar: fromJd(jd), lunar, spirit: spiritOf(lunar.m, jd), truc: trucOf(jd),
    tamNuong: isTamNuong(lunar.d), nguyetKy: isNguyetKy(lunar.d),
  }
}

export const fitOf = (day: DayReading, purpose: Purpose): Fit => {
  const p = purposeOf(purpose)
  return p.favoured.includes(day.truc) ? 'favoured' : p.against.includes(day.truc) ? 'against' : 'neutral'
}

export interface FindOptions {
  /** Saturdays and Sundays only. */
  weekendOnly?: boolean
  /** Leave out Tam nương and Nguyệt kỵ days. */
  skipAvoided?: boolean
  /** Keep only the days whose trực suits the purpose. */
  favouredOnly?: boolean
  purpose?: Purpose
}

const FIRST = toJd({ d: 1, m: 1, y: MIN_YEAR })
const LAST = toJd({ d: 31, m: 12, y: MAX_YEAR })

/** The longest stretch searched at once: three years. */
export const MAX_RANGE = 1096

/**
 * Hoàng đạo days from `from` to `to`, both included, oldest first. A range the wrong way round or outside the
 * calendar gives nothing; one longer than MAX_RANGE is cut there.
 */
export function findGoodDays(from: number, to: number, options: FindOptions = {}): DayReading[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || to < from) return []
  const lo = Math.max(from, FIRST)
  const hi = Math.min(to, LAST, lo + MAX_RANGE - 1)
  const out: DayReading[] = []
  for (let jd = lo; jd <= hi; jd++) {
    if (options.weekendOnly && weekday(jd) < 5) continue
    const day = readDay(jd)
    if (!day.spirit.good) continue
    if (options.skipAvoided && (day.tamNuong || day.nguyetKy)) continue
    if (options.favouredOnly && fitOf(day, options.purpose ?? 'general') !== 'favoured') continue
    out.push(day)
  }
  return out
}

/** Hoàng đạo days of one solar month — the answer to "ngày tốt tháng 2". Empty for a month that does not exist. */
export function goodDaysOfMonth(month: number, year: number, options: FindOptions = {}): DayReading[] {
  if (!Number.isInteger(month) || !Number.isInteger(year) || month < 1 || month > 12 || year < MIN_YEAR || year > MAX_YEAR) return []
  const from = toJd({ d: 1, m: month, y: year })
  const to = (month === 12 ? toJd({ d: 1, m: 1, y: year + 1 }) : toJd({ d: 1, m: month + 1, y: year })) - 1
  return findGoodDays(from, to, options)
}

/** From today to thirty days after the coming Tết: the weeks people pick a day for. */
export function defaultRange(today: number): { from: number; to: number } {
  const tet = nextTet(today)
  return { from: today, to: Math.min((tet ? tet.jd : today) + 30, LAST) }
}

export const lunarLabel = (l: LunarDate): string => `${l.d <= 10 ? `mùng ${l.d}` : l.d} ${lunarMonthLabel(l.m, l.leap).toLowerCase().replace('tháng giêng', 'tháng Giêng').replace('tháng chạp', 'tháng Chạp')}`

/** Why a day is in the list, and what the almanac holds against it. */
export function reasons(day: DayReading, purpose: Purpose = 'general'): { why: string; fit: Fit; caution: string } {
  const fit = fitOf(day, purpose)
  const p = purposeOf(purpose)
  const marks = [day.tamNuong ? 'Tam nương' : '', day.nguyetKy ? 'Nguyệt kỵ' : ''].filter(Boolean)
  const caution = [
    marks.length > 0 ? `Trùng ngày ${marks.join(', ')}` : '',
    fit === 'against' ? `Trực ${TRUC[day.truc]} thường tránh ${p.noun}` : '',
  ].filter(Boolean).join('. ')
  return { why: `Hoàng đạo ${day.spirit.name} · Trực ${TRUC[day.truc]}`, fit, caution }
}

export const hoursLabel = (jd: number): string => goodHours(jd).map((h) => `${h.name} ${h.from}–${h.to}h`).join(', ')

/** One line for the family chat. */
export function shareLine(day: DayReading, purpose: Purpose = 'general'): string {
  const p = purposeOf(purpose)
  const { fit, caution } = reasons(day, purpose)
  return [
    `${p.id === 'general' ? 'Ngày hoàng đạo' : `Ngày ${p.noun}`}: ${WEEKDAYS[weekday(day.jd)]} ${formatSolar(day.solar)} (${lunarLabel(day.lunar)} âm lịch, ngày ${dayName(day.jd)}).`,
    `Hoàng đạo ${day.spirit.name}, trực ${TRUC[day.truc]}${fit === 'favoured' ? ` (hợp ${p.noun})` : ''}.`,
    caution ? `${caution}.` : '',
    `Giờ hoàng đạo: ${hoursLabel(day.jd)}.`,
  ].filter(Boolean).join(' ')
}

/** The day as a one-off entry for "Ngày cần nhớ". */
export function goodDayReminder(day: DayReading, purpose: Purpose = 'general'): Omit<Reminder, 'id'> {
  const p = purposeOf(purpose)
  const name = p.id === 'general' ? `Ngày hoàng đạo ${day.spirit.name}` : `${p.label} (ngày ${day.spirit.name})`
  return { name, d: day.solar.d, m: day.solar.m, lunar: false, y: day.solar.y }
}
