import { addMonths, addWorkdays, inZone, isoToJd, jdToIso, parseMoment, publicHolidays, relative, span, spanText, type Week } from '@/lib/date-time'

const jd = (iso: string) => isoToJd(iso)!
const off = (y: number, week: Week = 'sat-sun') => publicHolidays(y, week).map((h) => jdToIso(h.jd).slice(5))

describe('public holidays', () => {
  it('gives the published 2027 calendar', () => {
    expect(off(2027)).toEqual(['01-01', '02-04', '02-05', '02-06', '02-07', '02-08', '02-09', '02-10', '04-16', '04-30', '05-01', '05-03', '07-27', '09-02', '09-03', '11-24'])
  })
  it('gives the published Tết and Quốc khánh of earlier years', () => {
    const tet = (y: number) => { const t = publicHolidays(y, 'sat-sun').filter((h) => h.name.includes('Nguyên đán')).map((h) => jdToIso(h.jd).slice(5)); return `${t[0]}…${t[t.length - 1]}` }
    expect([2021, 2022, 2023, 2024, 2025, 2026, 2027].map(tet)).toEqual(['02-10…02-16', '01-31…02-04', '01-20…01-26', '02-08…02-14', '01-27…01-31', '02-16…02-20', '02-04…02-10'])
    const sept = (y: number) => off(y).filter((d) => d.startsWith('09')).join()
    expect([2021, 2022, 2023, 2024, 2025, 2026, 2027].map(sept)).toEqual(['09-02,09-03', '09-01,09-02', '09-01,09-02,09-04', '09-02,09-03', '09-01,09-02', '09-01,09-02', '09-02,09-03'])
  })
  it('moves two holidays in a row to two different days', () => {
    expect(off(2023).filter((d) => /^0[45]/.test(d))).toEqual(['04-29', '04-30', '05-01', '05-02', '05-03'])
  })
  it('takes the right number of working days every year, for both kinds of week', () => {
    for (const week of ['sat-sun', 'sun'] as Week[]) {
      for (let y = 2028; y <= 2050; y++) {
        const list = publicHolidays(y, week)
        const days = new Set(list.map((h) => h.jd))
        expect(days.size).toBe(list.filter((h, i) => i === 0 || h.jd !== list[i - 1].jd).length)
        expect(span(jd(`${y}-01-01`), jd(`${y}-12-31`), week).holidays.length).toBeGreaterThanOrEqual(12)
        expect(span(jd(`${y}-01-01`), jd(`${y}-12-31`), week).holidays.length).toBeLessThanOrEqual(13)
      }
    }
    expect(span(jd('2027-01-01'), jd('2027-12-31'), 'sat-sun')).toMatchObject({ days: 364, restDays: 104, workdays: 248 })
  })
  it('knows none before 2021', () => expect(publicHolidays(2020, 'sun')).toEqual([]))
})

describe('span', () => {
  it('counts days, months and working days', () => {
    const s = span(jd('2026-12-28'), jd('2027-02-06'), 'sat-sun')
    expect([s.days, spanText(s), s.workdays]).toEqual([40, '1 tháng 9 ngày', 27])
    expect(span(jd('2027-02-06'), jd('2026-12-28'), 'sat-sun')).toEqual(s)
    expect(spanText(span(jd('2020-02-29'), jd('2027-02-28'), 'sun'))).toBe('7 năm')
    expect(spanText(span(jd('2026-01-31'), jd('2026-03-01'), 'sun'))).toBe('1 tháng 1 ngày')
    expect(spanText(span(jd('2026-01-31'), jd('2026-01-31'), 'sun'))).toBe('0 ngày')
  })
})

it('adds months, keeping to the end of short ones', () => {
  expect(jdToIso(addMonths(jd('2027-01-31'), 1))).toBe('2027-02-28')
  expect(jdToIso(addMonths(jd('2027-01-31'), -2))).toBe('2026-11-30')
  expect(jdToIso(addMonths(jd('2028-02-29'), 12))).toBe('2029-02-28')
  expect(jdToIso(addMonths(jd('2026-12-15'), 1))).toBe('2027-01-15')
})

it('adds working days the way span counts them', () => {
  expect(jdToIso(addWorkdays(jd('2026-12-31'), 1, 'sat-sun'))).toBe('2027-01-04')
  expect(jdToIso(addWorkdays(jd('2027-02-03'), 1, 'sat-sun'))).toBe('2027-02-11')
  expect(jdToIso(addWorkdays(jd('2027-02-11'), -1, 'sat-sun'))).toBe('2027-02-03')
  for (const n of [1, 7, 30, 260, 700]) {
    const from = jd('2026-12-28')
    expect(span(from + 1, addWorkdays(from, n, 'sun'), 'sun').workdays).toBe(n)
    expect(span(from - 1, addWorkdays(from, -n, 'sat-sun'), 'sat-sun').workdays).toBe(n)
  }
})

it('refuses dates that do not exist', () => {
  expect(['2027-02-29', '1899-12-31', '2051-01-01', '', '2027-1-1'].map(isoToJd)).toEqual([null, null, null, null, null])
})

describe('parseMoment', () => {
  const at = (s: string) => parseMoment(s)?.ms ?? null
  const want = Date.UTC(2026, 11, 28, 12, 5, 9)
  it('reads timestamps of any precision and dates with a zone', () => {
    for (const s of [String(want / 1000), String(want), `${want}000`, `${want}000000`, '2026-12-28T12:05:09Z', '2026-12-28 19:05:09 +07:00', '2026-12-28T19:05:09.000+0700', ` "${want}", `]) {
      expect([s, at(s)]).toEqual([s, want])
    }
    expect([at('0'), at('-1'), at('1.5'), at('2026-12-28T12:05:09.123456Z')]).toEqual([0, -1000, 1500, want + 123])
  })
  it('reads dates without a zone as local time', () => {
    const local = new Date(2026, 11, 28, 19, 5).getTime()
    expect([at('28/12/2026 19:05'), at('2026-12-28 19:05'), at('28-12-2026, 19:05:00')]).toEqual([local, local, local])
    expect(at('2026-12-28')).toBe(new Date(2026, 11, 28).getTime())
  })
  it('refuses the rest', () => {
    for (const s of ['', 'abc', '31/02/2026', '2026-13-01', '2026-01-01 25:00', '1.2.3', '123456789012345678901', '1735.5.5']) expect([s, at(s)]).toEqual([s, null])
  })
})

it('writes moments', () => {
  const ms = Date.UTC(2026, 11, 28, 17, 0, 0)
  expect([inZone(ms, 'Asia/Ho_Chi_Minh'), inZone(ms, 'UTC'), inZone(ms, 'America/New_York')]).toEqual(['29/12/2026 00:00:00', '28/12/2026 17:00:00', '28/12/2026 12:00:00'])
  expect([relative(ms, ms), relative(ms - 90_000, ms), relative(ms + 3 * 86400_000, ms), relative(0, ms)]).toEqual(['ngay lúc này', '1 phút trước', '3 ngày nữa', '56 năm trước'])
})
