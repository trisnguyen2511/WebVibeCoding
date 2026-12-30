import { MAX_YEAR, fromJd, isRealDate, toJd, toSolar, weekday, type SolarDate } from '@/lib/lunar'
import { pad2 } from '@/lib/lunar-events'

// Days are Julian day numbers (lib/lunar), so there are no time zones to get wrong here.

export const FIRST_YEAR = 1900
/** The second Quốc khánh day exists since 2021; earlier years had other rules. */
export const HOLIDAYS_FROM = 2021

export function isoToJd(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const s = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
  return s.y >= FIRST_YEAR && s.y <= MAX_YEAR && isRealDate(s) ? toJd(s) : null
}

export function jdToIso(jd: number): string {
  const s = fromJd(jd)
  return `${s.y}-${pad2(s.m)}-${pad2(s.d)}`
}

// ── Public holidays ──────────────────────────────────────────────

export interface DayOff { jd: number; name: string }

/** Weekdays off every week: 5 = Saturday, 6 = Sunday. */
export type Week = 'sat-sun' | 'sun'
export const isRestDay = (jd: number, week: Week): boolean => weekday(jd) === 6 || (week === 'sat-sun' && weekday(jd) === 5)

/**
 * Paid public holidays of a year (Labor Code art. 112, with 24/11 from 2026 and 27/7 from 2027), plus the working
 * days given back for those that fall on a weekly rest day. Which days surround Tết and 2/9 is announced yearly;
 * the choice below reproduces every announcement from 2021 to 2027.
 */
export function publicHolidays(year: number, week: Week): DayOff[] {
  if (year < HOLIDAYS_FROM || year > MAX_YEAR) return []
  const at = (d: number, m: number) => toJd({ d, m, y: year })
  const lunar = (d: number, m: number) => { const s = toSolar({ d, m, y: year, leap: false }); return s && toJd(s) }
  const list: DayOff[] = [{ jd: at(1, 1), name: 'Tết Dương lịch' }]
  const tet = lunar(1, 1)
  if (tet) {
    // Two days before Tết when it falls from Friday to Sunday, and on a Wednesday (2025: Monday to Friday off).
    const before = weekday(tet) >= 4 || weekday(tet) === 2 ? 2 : 1
    for (let i = 0; i < 5; i++) list.push({ jd: tet - before + i, name: 'Tết Nguyên đán' })
  }
  const kings = lunar(10, 3)
  if (kings) list.push({ jd: kings, name: 'Giỗ Tổ Hùng Vương' })
  list.push({ jd: at(30, 4), name: 'Ngày Thống nhất 30/4' }, { jd: at(1, 5), name: 'Quốc tế Lao động 1/5' })
  if (year >= 2027) list.push({ jd: at(27, 7), name: 'Thương binh Liệt sĩ 27/7' })
  const national = at(2, 9)
  list.push({ jd: national, name: 'Quốc khánh' }, { jd: national + ([0, 3, 6].includes(weekday(national)) ? 1 : -1), name: 'Quốc khánh' })
  if (year >= 2026) list.push({ jd: at(24, 11), name: 'Ngày Văn hóa Việt Nam 24/11' })
  list.sort((a, b) => a.jd - b.jd)

  const taken = new Set(list.map((h) => h.jd))
  const extra: DayOff[] = []
  for (const h of list) {
    if (!isRestDay(h.jd, week)) continue
    let jd = h.jd + 1
    while (taken.has(jd) || isRestDay(jd, week)) jd++
    taken.add(jd)
    extra.push({ jd, name: `Nghỉ bù ${h.name}` })
  }
  return [...list, ...extra].sort((a, b) => a.jd - b.jd)
}

function holidayMap(fromYear: number, toYear: number, week: Week): Map<number, string> {
  const map = new Map<number, string>()
  for (let y = fromYear; y <= toYear; y++) for (const h of publicHolidays(y, week)) if (!map.has(h.jd)) map.set(h.jd, h.name)
  return map
}

// ── Between two days ─────────────────────────────────────────────

const monthDays = (y: number, m: number) => (m === 12 ? 31 : toJd({ d: 1, m: m + 1, y }) - toJd({ d: 1, m, y }))

/** Same day `months` later, or the last day of that month when it is shorter (31/1 + 1 month = 28/2). */
export function addMonths(jd: number, months: number): number {
  const s = fromJd(jd)
  const index = s.y * 12 + s.m - 1 + months
  const y = Math.floor(index / 12)
  const m = index - y * 12 + 1
  return toJd({ d: Math.min(s.d, monthDays(y, m)), m, y })
}

export interface Span {
  days: number
  years: number
  months: number
  restDays: number
  /** Working days, both ends included. */
  workdays: number
  /** Holidays that would otherwise have been working days. */
  holidays: DayOff[]
  /** Days left over after whole years and months. */
  extraDays: number
}

/** `a` and `b` in either order. */
export function span(a: number, b: number, week: Week): Span {
  const [from, to] = a <= b ? [a, b] : [b, a]
  const [s, e] = [fromJd(from), fromJd(to)]
  let total = (e.y - s.y) * 12 + e.m - s.m
  if (addMonths(from, total) > to) total--
  const off = holidayMap(s.y, e.y, week)
  const holidays: DayOff[] = []
  let restDays = 0
  for (let jd = from; jd <= to; jd++) {
    if (isRestDay(jd, week)) restDays++
    else if (off.has(jd)) holidays.push({ jd, name: off.get(jd)! })
  }
  return {
    days: to - from, years: Math.floor(total / 12), months: total % 12, extraDays: to - addMonths(from, total),
    restDays, holidays, workdays: to - from + 1 - restDays - holidays.length,
  }
}

/** The day `count` working days after `jd` (before, when negative), not counting `jd` itself. */
export function addWorkdays(jd: number, count: number, week: Week): number {
  const step = count < 0 ? -1 : 1
  let left = Math.abs(count)
  let year = NaN
  let off = new Map<number, string>()
  while (left > 0) {
    jd += step
    const y = fromJd(jd).y
    if (y < FIRST_YEAR || y > MAX_YEAR) return jd
    // The year before may give back days in January.
    if (y !== year) { year = y; off = holidayMap(y - 1, y, week) }
    if (!isRestDay(jd, week) && !off.has(jd)) left--
  }
  return jd
}

/** "2 năm 3 tháng 5 ngày" */
export function spanText({ years, months, extraDays }: Pick<Span, 'years' | 'months' | 'extraDays'>): string {
  const parts = [years && `${years} năm`, months && `${months} tháng`, extraDays && `${extraDays} ngày`].filter(Boolean)
  return parts.join(' ') || '0 ngày'
}

// ── Moments ──────────────────────────────────────────────────────

export interface Moment { ms: number; read: string }

const MAX_MS = 8.64e15
const UNITS: [number, number, string][] = [[11, 1000, 'giây'], [14, 1, 'mili giây'], [17, 1e-3, 'micro giây'], [20, 1e-6, 'nano giây']]

/** A Unix timestamp of any precision, an ISO date, or 31/12/2026 23:59 (this device's time zone unless one is written). */
export function parseMoment(input: string): Moment | null {
  const t = input.trim().replace(/^["']|["',]+$/g, '')
  const num = /^(-?)(\d{1,20})(\.\d+)?$/.exec(t)
  if (num) {
    const unit = UNITS.find(([digits]) => num[2].length <= digits)!
    if (num[3] && unit[1] !== 1000) return null
    const ms = Math.round(Number(t) * unit[1])
    return Math.abs(ms) <= MAX_MS ? { ms, read: `Unix timestamp, ${unit[2]}` } : null
  }
  const vn = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[\sT,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(t)
  const iso = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|UTC|[+-]\d{2}:?\d{2})?$/i.exec(t)
  if (!vn && !iso) return null
  const s: SolarDate = vn ? { d: +vn[1], m: +vn[2], y: +vn[3] } : { y: +iso![1], m: +iso![2], d: +iso![3] }
  const [h, min, sec] = (vn ? vn.slice(4, 7) : iso!.slice(4, 7)).map((x) => Number(x ?? 0))
  if (!isRealDate(s) || h > 23 || min > 59 || sec > 59) return null
  const milli = iso?.[7] ? Number(iso[7].slice(0, 3).padEnd(3, '0')) : 0
  const zone = iso?.[8]?.toUpperCase()
  if (!zone) {
    const local = new Date(s.y, s.m - 1, s.d, h, min, sec, milli)
    if (s.y < 100) local.setFullYear(s.y)
    return { ms: local.getTime(), read: 'Giờ trên máy này' }
  }
  const offset = /^[ZU]/.test(zone) ? 0 : (zone[0] === '-' ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(-2)))
  return { ms: Date.UTC(s.y, s.m - 1, s.d, h, min, sec, milli) - offset * 60_000, read: offset === 0 ? 'Giờ UTC' : `Múi giờ ${zone}` }
}

export const ZONES: { zone: string; name: string }[] = [
  { zone: 'Asia/Ho_Chi_Minh', name: 'Việt Nam' },
  { zone: 'UTC', name: 'UTC' },
  { zone: 'Asia/Singapore', name: 'Singapore' },
  { zone: 'Asia/Tokyo', name: 'Tokyo' },
  { zone: 'Europe/London', name: 'London' },
  { zone: 'America/New_York', name: 'New York' },
  { zone: 'America/Los_Angeles', name: 'San Francisco' },
]

/** 28/12/2026 19:05:09 in a time zone. */
export function inZone(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ms)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`
}

const STEPS: [number, string][] = [[31_556_952, 'năm'], [2_629_746, 'tháng'], [86_400, 'ngày'], [3600, 'giờ'], [60, 'phút'], [1, 'giây']]

/** "3 giờ trước", "2 ngày nữa" */
export function relative(ms: number, now: number): string {
  const seconds = Math.round(Math.abs(ms - now) / 1000)
  if (seconds < 1) return 'ngay lúc này'
  const [size, name] = STEPS.find(([s]) => seconds >= s)!
  return `${Math.floor(seconds / size)} ${name} ${ms < now ? 'trước' : 'nữa'}`
}
