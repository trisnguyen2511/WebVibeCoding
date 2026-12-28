import {
  MAX_YEAR, MIN_YEAR, dayName, fromJd, goodHours, leapMonthOf, lunarMonthDays, monthName, solarTerm, toJd, toLunar, toSolar, weekday, yearName,
} from '@/lib/lunar'
import { buildIcs, holidaysOn, nextOccurrences, nextTet, sanitizeReminders, validDayMonth, type Reminder } from '@/lib/lunar-events'

const jd = (d: number, m: number, y: number) => toJd({ d, m, y })
const giỗ: Reminder = { id: 'a', name: 'Giỗ ông', d: 30, m: 12, lunar: true }

describe('lunar calendar', () => {
  // Published Tết dates, including years where Vietnam and China differ (1968, 1985, 2007, 2030).
  it.each([
    [1945, 13, 2], [1954, 3, 2], [1968, 29, 1], [1975, 11, 2], [1985, 21, 1], [2000, 5, 2], [2007, 17, 2],
    [2023, 22, 1], [2024, 10, 2], [2025, 29, 1], [2026, 17, 2], [2027, 6, 2], [2030, 2, 2],
  ])('Tết %i is %i/%i', (y, d, m) => {
    expect(toSolar({ d: 1, m: 1, y, leap: false })).toEqual({ d, m, y })
  })

  it('knows leap months', () => {
    expect([1917, 1922, 1985, 2020, 2023, 2025, 2026, 2028].map(leapMonthOf)).toEqual([2, 5, 2, 4, 2, 6, 0, 5])
    expect(toLunar({ d: 25, m: 7, y: 2025 })).toEqual({ d: 1, m: 6, y: 2025, leap: true })
    expect(toSolar({ d: 1, m: 5, y: 2025, leap: true })).toBeNull()
  })

  it('round-trips every day it offers, with months of 29 or 30 days', () => {
    let prev = toLunar(fromJd(jd(1, 1, MIN_YEAR) - 1))
    for (let j = jd(1, 1, MIN_YEAR); j <= jd(31, 12, MAX_YEAR); j++) {
      const l = toLunar(fromJd(j))
      const s = toSolar(l)
      if (!s || toJd(s) !== j) throw new Error(`no round trip at ${j}`)
      if (l.d !== 1 ? l.d !== prev.d + 1 : prev.d !== 29 && prev.d !== 30) throw new Error(`gap at ${j}`)
      prev = l
    }
  })

  it('names days, months, years, hours and terms', () => {
    const j = jd(28, 12, 2026)
    expect(weekday(j)).toBe(0)
    expect(yearName(2026)).toBe('Bính Ngọ')
    expect(yearName(1900)).toBe('Canh Tý')
    expect(dayName(jd(1, 1, 2000))).toBe('Mậu Ngọ')
    expect(monthName(1, 2024)).toBe('Bính Dần')
    expect(goodHours(j)).toHaveLength(6)
    expect(solarTerm(jd(22, 12, 2026))).toEqual({ name: 'Đông chí', starts: true })
  })
})

describe('holidays and reminders', () => {
  it('finds holidays from both calendars and the real New Year eve', () => {
    expect(holidaysOn({ d: 5, m: 2, y: 2027 }).map((h) => h.name)).toEqual(['Giao thừa'])
    expect(holidaysOn({ d: 6, m: 2, y: 2027 }).map((h) => h.name)).toEqual(['Mùng 1 Tết'])
    expect(holidaysOn({ d: 2, m: 9, y: 2026 })[0].name).toBe('Quốc khánh')
    // A leap 7th month has no second Vu Lan.
    expect(holidaysOn(toSolar({ d: 15, m: 6, y: 2025, leap: true })!)).toEqual([])
    expect(nextTet(jd(28, 12, 2026))).toEqual({ jd: jd(6, 2, 2027), year: 2027 })
    expect(nextTet(jd(6, 2, 2027))?.year).toBe(2027)
  })

  it('moves day 30 to the 29th in short months and never skips a year', () => {
    const days = nextOccurrences(giỗ, jd(1, 1, 2025), 10)
    expect(days).toHaveLength(10)
    days.forEach((j) => {
      const l = toLunar(fromJd(j))
      expect([l.m, l.d]).toEqual([12, lunarMonthDays(12, l.y)])
    })
    expect(nextOccurrences({ ...giỗ, d: 29, m: 2, lunar: false }, jd(1, 1, 2027), 2)).toEqual([jd(28, 2, 2027), jd(29, 2, 2028)])
  })

  it('counts today as an occurrence', () => {
    expect(nextOccurrences({ ...giỗ, d: 28, m: 12, lunar: false }, jd(28, 12, 2026), 1)).toEqual([jd(28, 12, 2026)])
  })

  it('drops broken saved data', () => {
    expect(sanitizeReminders([giỗ, giỗ, null, 5, { ...giỗ, id: 'b', d: 31 }, { ...giỗ, id: 'c', name: ' ' }])).toEqual([giỗ])
    expect(sanitizeReminders({})).toEqual([])
    expect([validDayMonth(29, 2, false), validDayMonth(30, 2, false), validDayMonth(NaN, 2, true)]).toEqual([true, false, false])
  })

  it('writes a valid calendar file', () => {
    const ics = buildIcs([{ ...giỗ, name: 'Giỗ bà, ngoại; ' + 'ờ'.repeat(40) }], jd(28, 12, 2026), 3, new Date('2026-12-28T10:00:00.000Z'))
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(10)
    expect(new Set(ics.match(/UID:.*/g)).size).toBe(10)
    expect(ics).toContain('DTSTART;VALUE=DATE:20270205\r\nDTEND;VALUE=DATE:20270206')
    expect(ics).toContain('TRIGGER:-PT64H')
    expect(ics).toContain('DTSTAMP:20261228T100000Z')
    expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:Giỗ bà\\, ngoại\\; ờờ')
    ics.split('\r\n').forEach((line) => expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75))
  })
})
