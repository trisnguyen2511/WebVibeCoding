import {
  MAX_YEAR, MIN_YEAR, fromJd, isRealDate, lunarMonthDays, lunarMonthLabel, toJd, toLunar, toSolar,
  type LunarDate, type SolarDate,
} from '@/lib/lunar'

export interface Holiday { name: string; big?: boolean }

const SOLAR: Record<string, Holiday> = {
  '1/1': { name: 'Tết Dương lịch', big: true },
  '14/2': { name: 'Valentine' },
  '27/2': { name: 'Ngày Thầy thuốc Việt Nam' },
  '8/3': { name: 'Quốc tế Phụ nữ' },
  '30/4': { name: 'Ngày Thống nhất', big: true },
  '1/5': { name: 'Quốc tế Lao động', big: true },
  '1/6': { name: 'Quốc tế Thiếu nhi' },
  '27/7': { name: 'Ngày Thương binh Liệt sĩ', big: true },
  '2/9': { name: 'Quốc khánh', big: true },
  '20/10': { name: 'Phụ nữ Việt Nam' },
  '20/11': { name: 'Nhà giáo Việt Nam' },
  '24/11': { name: 'Ngày Văn hóa Việt Nam', big: true },
  '24/12': { name: 'Đêm Giáng sinh' },
  '25/12': { name: 'Giáng sinh' },
}

const LUNAR: Record<string, Holiday> = {
  '1/1': { name: 'Mùng 1 Tết', big: true },
  '2/1': { name: 'Mùng 2 Tết', big: true },
  '3/1': { name: 'Mùng 3 Tết', big: true },
  '15/1': { name: 'Rằm tháng Giêng' },
  '3/3': { name: 'Tết Hàn thực' },
  '10/3': { name: 'Giỗ Tổ Hùng Vương', big: true },
  '15/4': { name: 'Lễ Phật Đản' },
  '5/5': { name: 'Tết Đoan Ngọ' },
  '15/7': { name: 'Lễ Vu Lan' },
  '15/8': { name: 'Tết Trung thu' },
  '23/12': { name: 'Ông Công Ông Táo' },
}

export function holidaysOn(s: SolarDate, l: LunarDate = toLunar(s)): Holiday[] {
  const out: Holiday[] = []
  if (!l.leap) {
    const lunar = LUNAR[`${l.d}/${l.m}`]
    if (lunar) out.push(lunar)
    if (l.m === 12 && l.d === lunarMonthDays(12, l.y)) out.push({ name: 'Giao thừa', big: true })
  }
  const solar = SOLAR[`${s.d}/${s.m}`]
  if (solar) out.push(solar)
  return out
}

/** Tết on or after `jd`, with the lunar year it opens. */
export function nextTet(jd: number): { jd: number; year: number } | null {
  for (let y = fromJd(jd).y; y <= MAX_YEAR; y++) {
    const s = toSolar({ d: 1, m: 1, y, leap: false })
    if (s && toJd(s) >= jd) return { jd: toJd(s), year: y }
  }
  return null
}

export interface Reminder {
  id: string
  name: string
  d: number
  m: number
  lunar: boolean
  /** Only that year (the lunar year when lunar); every year when absent. */
  y?: number
}

export const MAX_REMINDERS = 60
export const NAME_MAX = 60

/** Rebuilds saved data field by field; anything unusable is dropped. */
export function sanitizeReminders(raw: unknown): Reminder[] {
  if (!Array.isArray(raw)) return []
  const out: Reminder[] = []
  for (const item of raw as unknown[]) {
    if (typeof item !== 'object' || item === null) continue
    const { id, name, d, m, lunar, y } = item as Record<string, unknown>
    if (typeof id !== 'string' || !id || out.some((r) => r.id === id)) continue
    if (typeof name !== 'string' || !name.trim() || typeof lunar !== 'boolean') continue
    if (!validDayMonth(d, m, lunar)) continue
    const once = typeof y === 'number' && Number.isInteger(y) && y >= MIN_YEAR && y <= MAX_YEAR ? { y } : {}
    out.push({ id, name: name.trim().slice(0, NAME_MAX), d: d as number, m: m as number, lunar, ...once })
    if (out.length === MAX_REMINDERS) break
  }
  return out
}

export function validDayMonth(d: unknown, m: unknown, lunar: boolean): boolean {
  if (!Number.isInteger(d) || !Number.isInteger(m)) return false
  const [day, month] = [d as number, m as number]
  if (month < 1 || month > 12 || day < 1) return false
  // 2028 is a leap year, so 29/2 stays allowed.
  return lunar ? day <= 30 : isRealDate({ d: day, m: month, y: 2028 })
}

/**
 * The reminder's day in calendar year `y` (lunar year when lunar). Day 30 of a short lunar month falls on
 * the 29th, and 29/2 on 28/2 — the last day of the month, as families usually keep it.
 */
export function occurrence(r: Reminder, y: number): number | null {
  if (r.y !== undefined && r.y !== y) return null
  if (r.lunar) {
    const days = lunarMonthDays(r.m, y)
    const s = days ? toSolar({ d: Math.min(r.d, days), m: r.m, y, leap: false }) : null
    return s && toJd(s)
  }
  const s = { d: r.d, m: r.m, y }
  return toJd(isRealDate(s) ? s : { ...s, d: r.d - 1 })
}

/** The next `count` occurrences on or after `from`. */
export function nextOccurrences(r: Reminder, from: number, count: number): number[] {
  const out: number[] = []
  for (let y = fromJd(from).y - 1; y <= MAX_YEAR && out.length < count; y++) {
    if (y < MIN_YEAR) continue
    const jd = occurrence(r, y)
    if (jd !== null && jd >= from) out.push(jd)
  }
  return out
}

export const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']

export const pad2 = (n: number) => String(n).padStart(2, '0')
export const formatSolar = (s: SolarDate) => `${pad2(s.d)}/${pad2(s.m)}/${s.y}`
export const formatDayMonth = (r: Reminder) => {
  const year = r.y === undefined ? '' : r.lunar ? ` ${r.y}` : `/${r.y}`
  return r.lunar ? `${r.d} ${lunarMonthLabel(r.m, false).toLowerCase()} âm${year}` : `${pad2(r.d)}/${pad2(r.m)}${year || ' dương'}`
}

export function countdown(days: number): string {
  if (days === 0) return 'Hôm nay'
  if (days === 1) return 'Ngày mai'
  return `còn ${days} ngày`
}

const icsDate = (jd: number) => { const s = fromJd(jd); return `${s.y}${pad2(s.m)}${pad2(s.d)}` }
const icsText = (t: string) => t.replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n')

/** RFC 5545 line folding: at most 75 bytes per line, never inside a character. */
function fold(line: string): string {
  let out = ''
  let size = 0
  for (const ch of Array.from(line)) {
    const code = ch.codePointAt(0) ?? 0
    const bytes = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
    if (size + bytes > 75) { out += '\r\n '; size = 1 }
    out += ch
    size += bytes
  }
  return out
}

export const ICS_YEARS = 10

/** Days off in a row as one all-day event, first and last day included. */
export interface IcsSpan { from: number; to: number; name: string }

/**
 * A calendar file with each reminder's next ten years written out one by one, since phones cannot repeat an
 * event by lunar date. UIDs are stable, so importing again updates instead of duplicating. `spans` (public
 * holidays) come after the reminders, without an alarm.
 */
export function buildIcs(reminders: Reminder[], from: number, daysBefore: number, stamp: Date, spans: IcsSpan[] = []): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WebVibeCoding//Lich Am//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  const dtstamp = stamp.toISOString().replace(/[-:]|\.\d+/g, '')
  // 8:00 on the chosen day, counted from midnight of the event.
  const trigger = daysBefore === 0 ? 'PT8H' : `-PT${daysBefore * 24 - 8}H`
  for (const r of reminders) {
    for (const jd of nextOccurrences(r, from, ICS_YEARS)) {
      const l = toLunar(fromJd(jd))
      lines.push(
        'BEGIN:VEVENT',
        `UID:${r.id}-${r.lunar ? l.y : fromJd(jd).y}@webvibecoding`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${icsDate(jd)}`,
        `DTEND;VALUE=DATE:${icsDate(jd + 1)}`,
        `SUMMARY:${icsText(r.name)}`,
        `DESCRIPTION:${icsText(`Âm lịch: ${l.d} ${lunarMonthLabel(l.m, l.leap).toLowerCase()}`)}`,
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(r.name)}`, `TRIGGER:${trigger}`, 'END:VALARM',
        'END:VEVENT',
      )
    }
  }
  for (const s of spans) {
    if (s.to < s.from) continue
    lines.push(
      'BEGIN:VEVENT',
      `UID:le-${icsDate(s.from)}-${s.to - s.from + 1}@webvibecoding`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${icsDate(s.from)}`,
      `DTEND;VALUE=DATE:${icsDate(s.to + 1)}`,
      `SUMMARY:${icsText(s.name)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export const REMINDERS_KEY = 'wv-lunar-reminders'

export function loadReminders(): Reminder[] {
  try { return sanitizeReminders(JSON.parse(localStorage.getItem(REMINDERS_KEY) ?? '[]')) } catch { return [] }
}

/** Today by the device clock. */
export function todayJd(): number {
  const now = new Date()
  return toJd({ d: now.getDate(), m: now.getMonth() + 1, y: now.getFullYear() })
}
