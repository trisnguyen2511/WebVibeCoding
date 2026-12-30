import { isRestDay, isoToJd, jdToIso, publicHolidays, span, type Week } from '@/lib/date-time'
import {
  DEFAULT_LEAVE, MAX_BUDGET, PLAN_FROM, PLAN_TO, adviceByPeriod, bestPlan, bridges, dayLabel, dayTags, gainOf, holidayEvents, holidayPeriods, isProvisional,
  leaveLabel, leaveMessage, leaveReminder, lunarNote, makeupNote, nextHoliday, planMessage, rangeLabel, ratioOf, runs, sanitizeLeave, type Bridge, type HolidayPeriod,
} from '@/lib/leave-planner'
import { fromJd } from '@/lib/lunar'
import { buildIcs, nextOccurrences, sanitizeReminders } from '@/lib/lunar-events'

const jd = (iso: string) => isoToJd(iso)!
const iso = (days: number[]) => days.map(jdToIso)
const WEEKS: Week[] = ['sat-sun', 'sun']
/** "2027-02-04…2027-02-10" */
const stretch = (x: { from: number; to: number }) => `${jdToIso(x.from)}…${jdToIso(x.to)}`
const row = (p: HolidayPeriod) => [p.title, stretch(p), p.days.map((d) => jdToIso(d.jd).slice(5) + (d.makeUp ? '*' : '')).join(' ')]
/** "2 → 11" plus the leave days. */
const deal = (b: Bridge) => [iso(b.leave).join(' '), b.length, stretch(b)]

describe('holidays of a year', () => {
  it('lists 2027 the way people take it, weekends and days given back included', () => {
    expect(holidayPeriods(2027, 'sat-sun').map(row)).toEqual([
      ['Tết Dương lịch', '2027-01-01…2027-01-03', '01-01'],
      ['Tết Nguyên đán', '2027-02-04…2027-02-10', '02-04 02-05 02-06 02-07 02-08 02-09* 02-10*'],
      ['Giỗ Tổ Hùng Vương', '2027-04-16…2027-04-18', '04-16'],
      ['Lễ 30/4 – 1/5', '2027-04-30…2027-05-03', '04-30 05-01 05-03*'],
      ['Ngày Thương binh Liệt sĩ 27/7', '2027-07-27…2027-07-27', '07-27'],
      ['Quốc khánh 2/9', '2027-09-02…2027-09-05', '09-02 09-03'],
      ['Ngày Văn hóa Việt Nam 24/11', '2027-11-24…2027-11-24', '11-24'],
    ])
  })

  it('lists 2026: a 9-day Tết and Giỗ Tổ given back on Monday', () => {
    expect(holidayPeriods(2026, 'sat-sun').map(row)).toEqual([
      ['Tết Dương lịch', '2026-01-01…2026-01-01', '01-01'],
      ['Tết Nguyên đán', '2026-02-14…2026-02-22', '02-16 02-17 02-18 02-19 02-20'],
      ['Giỗ Tổ Hùng Vương', '2026-04-25…2026-04-27', '04-26 04-27*'],
      ['Lễ 30/4 – 1/5', '2026-04-30…2026-05-03', '04-30 05-01'],
      ['Quốc khánh 2/9', '2026-09-01…2026-09-02', '09-01 09-02'],
      ['Ngày Văn hóa Việt Nam 24/11', '2026-11-24…2026-11-24', '11-24'],
    ])
  })

  it('counts Saturday as a working day for a six-day week', () => {
    const tet = holidayPeriods(2027, 'sun')[1]
    // Only Sunday 7/2 is given back, and the Saturday after is worked.
    expect(row(tet)).toEqual(['Tết Nguyên đán', '2027-02-04…2027-02-09', '02-04 02-05 02-06 02-07 02-08 02-09*'])
    expect(row(holidayPeriods(2027, 'sun')[0])).toEqual(['Tết Dương lịch', '2027-01-01…2027-01-01', '01-01'])
  })

  it('joins two holidays that touch into one row', () => {
    // 2023: Giỗ Tổ on Saturday 29/4, then 30/4 and 1/5, with two days given back.
    const rows = holidayPeriods(2023, 'sat-sun').map(row)
    expect(rows).toContainEqual(['Giỗ Tổ Hùng Vương + Lễ 30/4 – 1/5', '2023-04-29…2023-05-03', '04-29 04-30 05-01 05-02* 05-03*'])
    // 2029: January 1st is a Monday, so its rest starts in the year before.
    expect(row(holidayPeriods(2029, 'sat-sun')[0])).toEqual(['Tết Dương lịch', '2028-12-30…2029-01-01', '01-01'])
  })

  it('has every paid day of publicHolidays exactly once, in every year it knows', () => {
    for (const week of WEEKS) {
      for (let y = PLAN_FROM; y <= PLAN_TO; y++) {
        const periods = holidayPeriods(y, week)
        expect(periods.flatMap((p) => p.days.map((d) => d.jd))).toEqual(publicHolidays(y, week).map((h) => h.jd))
        for (const p of periods) {
          // The rest is unbroken and cannot be longer: the days around it are worked.
          expect(span(p.from, p.to, week).workdays).toBe(0)
          expect([span(p.from - 1, p.from - 1, week).workdays, span(p.to + 1, p.to + 1, week).workdays]).toEqual([1, 1])
        }
      }
    }
  })

  it('knows nothing outside its years', () => {
    expect([holidayPeriods(2020, 'sat-sun'), holidayPeriods(2051, 'sun'), holidayPeriods(2027.5, 'sun'), holidayPeriods(NaN, 'sun')]).toEqual([[], [], [], []])
  })

  it('marks Tết and Quốc khánh as expected only after the last announced year', () => {
    const names = (y: number) => holidayPeriods(y, 'sat-sun').filter((p) => isProvisional(p, y)).map((p) => p.title)
    expect(names(2027)).toEqual([])
    expect(names(2028)).toEqual(['Tết Nguyên đán', 'Quốc khánh 2/9'])
  })

  it('finds the holiday going on or the next one, across New Year', () => {
    expect(nextHoliday(jd('2026-12-30'), 'sat-sun')?.title).toBe('Tết Dương lịch')
    expect(stretch(nextHoliday(jd('2026-12-30'), 'sat-sun')!)).toBe('2027-01-01…2027-01-03')
    expect(nextHoliday(jd('2027-01-02'), 'sat-sun')?.title).toBe('Tết Nguyên đán')
    expect(nextHoliday(jd('2027-02-10'), 'sat-sun')?.title).toBe('Tết Nguyên đán')
    expect(nextHoliday(jd('2027-02-11'), 'sat-sun')?.title).toBe('Giỗ Tổ Hùng Vương')
    expect(nextHoliday(jd('2050-12-01'), 'sat-sun')).toBeNull()
  })
})

describe('where to put leave', () => {
  it('2027: two days after Tết make eleven, three days before make twelve, both make sixteen', () => {
    const tet = adviceByPeriod(2027, 'sat-sun', 5).find((a) => a.period.title === 'Tết Nguyên đán')!
    expect(tet.options.map(deal)).toEqual([
      ['2027-02-11 2027-02-12', 11, '2027-02-04…2027-02-14'],
      ['2027-02-01 2027-02-02 2027-02-03 2027-02-11 2027-02-12', 16, '2027-01-30…2027-02-14'],
      ['2027-02-01 2027-02-02 2027-02-03', 12, '2027-01-30…2027-02-10'],
    ])
    // Days gained for each day of leave: 4/2, 9/5, 5/3 over the 7 days of Tết itself.
    expect(tet.options.map((b) => [b.base, gainOf(b), Number(ratioOf(b).toFixed(2))])).toEqual([[7, 4, 2], [7, 9, 1.8], [7, 5, 1.67]])
    expect(tet.need).toBeNull()
  })

  it('2027: one Monday before 27/7 makes four days, and the best deals of the year come first', () => {
    const advice = adviceByPeriod(2027, 'sat-sun', 2)
    expect(advice.map((a) => [a.period.title, a.options.map(deal), a.need])).toEqual([
      ['Tết Nguyên đán', [['2027-02-11 2027-02-12', 11, '2027-02-04…2027-02-14']], null],
      ['Ngày Thương binh Liệt sĩ 27/7', [['2027-07-26', 4, '2027-07-24…2027-07-27']], null],
      ['Ngày Văn hóa Việt Nam 24/11', [['2027-11-22 2027-11-23', 5, '2027-11-20…2027-11-24'], ['2027-11-25 2027-11-26', 5, '2027-11-24…2027-11-28']], null],
      // Already next to a weekend: nothing to gain until a whole week is bridged.
      ['Tết Dương lịch', [], 5],
      ['Giỗ Tổ Hùng Vương', [], 4],
      ['Lễ 30/4 – 1/5', [], 4],
      ['Quốc khánh 2/9', [], 3],
      ['Tết Dương lịch 2028', [], 5],
    ])
  })

  it('2026: two days between Giỗ Tổ and 30/4 make nine, one day before Quốc khánh makes five', () => {
    const advice = adviceByPeriod(2026, 'sat-sun', 2)
    expect(advice[0].options.map(deal)[0]).toEqual(['2026-08-31', 5, '2026-08-29…2026-09-02'])
    const april = advice.find((a) => a.period.title === 'Giỗ Tổ Hùng Vương')!.options[0]
    expect(deal(april)).toEqual(['2026-04-28 2026-04-29', 9, '2026-04-25…2026-05-03'])
    expect(april.periods.map((p) => p.title)).toEqual(['Giỗ Tổ Hùng Vương', 'Lễ 30/4 – 1/5'])
    // The same bridge is the best one for 30/4 too; 9 days against the 4 of the longer half.
    expect(advice.find((a) => a.period.title === 'Lễ 30/4 – 1/5')!.options[0]).toEqual(april)
    expect([april.base, gainOf(april)]).toEqual([4, 5])
    // Tết 2026 already runs from Saturday to Sunday: a whole week is the cheapest way to make it longer.
    expect(advice.find((a) => a.period.title === 'Tết Nguyên đán')).toMatchObject({ options: [], need: 5 })
  })

  it('a six-day week bridges to Sunday only', () => {
    const advice = adviceByPeriod(2027, 'sun', 3)
    const of = (title: string) => advice.find((a) => a.period.title === title)!.options.map(deal)
    // Thursday and Friday off for Quốc khánh, Saturday on leave, Sunday.
    expect(of('Quốc khánh 2/9')[0]).toEqual(['2027-09-04', 4, '2027-09-02…2027-09-05'])
    expect(of('Giỗ Tổ Hùng Vương')).toEqual([['2027-04-17', 3, '2027-04-16…2027-04-18']])
    expect(of('Tết Nguyên đán')).toEqual([['2027-02-01 2027-02-02 2027-02-03', 10, '2027-01-31…2027-02-09']])
  })

  it('plans the whole budget over the year', () => {
    const plan = (y: number, week: Week, budget: number) => { const p = bestPlan(y, week, budget); return [p.breaks.map((b) => `${iso(b.leave).join(' ')} → ${b.length}`), p.used, p.spare, p.daysOff, p.gained] }
    expect(plan(2027, 'sat-sun', 1)).toEqual([['2027-07-26 → 4'], 1, 0, 4, 2])
    expect(plan(2027, 'sat-sun', 2)).toEqual([['2027-02-11 2027-02-12 → 11'], 2, 0, 11, 4])
    expect(plan(2027, 'sat-sun', 3)).toEqual([['2027-02-11 2027-02-12 → 11', '2027-07-26 → 4'], 3, 0, 15, 6])
    expect(plan(2027, 'sat-sun', 5)).toEqual([['2027-02-11 2027-02-12 → 11', '2027-07-26 → 4', '2027-11-22 2027-11-23 → 5'], 5, 0, 20, 9])
    expect(plan(2026, 'sat-sun', 3)).toEqual([['2026-04-28 2026-04-29 → 9', '2026-08-31 → 5'], 3, 0, 14, 8])
    expect(plan(2026, 'sat-sun', 5)).toEqual([['2026-01-02 → 4', '2026-04-28 2026-04-29 → 9', '2026-08-31 → 5', '2026-11-23 → 4'], 5, 0, 22, 12])
    expect(plan(2027, 'sun', 2)).toEqual([['2027-01-02 → 3', '2027-09-04 → 4'], 2, 0, 7, 4])
  })

  it('offers nothing for no budget, and takes a broken budget as the whole days in it', () => {
    for (const budget of [0, -3, NaN, 0.9]) {
      expect(bestPlan(2027, 'sat-sun', budget)).toEqual({ breaks: [], used: 0, spare: 0, daysOff: 0, gained: 0 })
      expect(bridges(2027, 'sat-sun', budget)).toEqual([])
      const advice = adviceByPeriod(2027, 'sat-sun', budget)
      expect(advice.every((a) => a.options.length === 0 && a.need !== null)).toBe(true)
      expect(advice.find((a) => a.period.title === 'Ngày Thương binh Liệt sĩ 27/7')?.need).toBe(1)
    }
    expect(bestPlan(2027, 'sat-sun', 2.7)).toEqual(bestPlan(2027, 'sat-sun', 2))
    expect(bestPlan(2027, 'sat-sun', 99)).toEqual(bestPlan(2027, 'sat-sun', MAX_BUDGET))
    expect([bestPlan(2020, 'sat-sun', 5).breaks, bestPlan(2051, 'sat-sun', 5).breaks, adviceByPeriod(1999, 'sun', 5)]).toEqual([[], [], []])
  })

  it('leaves days over when the budget is more than the year can still use', () => {
    // From 20/12/2027 only the week before New Year 2028 is left to bridge.
    const late = bestPlan(2027, 'sat-sun', 15, jd('2027-12-20'))
    expect(late.breaks.map(deal)).toEqual([['2027-12-27 2027-12-28 2027-12-29 2027-12-30 2027-12-31', 10, '2027-12-25…2028-01-03']])
    expect([late.used, late.spare]).toEqual([5, 10])
    // On 30/12/2026 nothing of 2026 is left: 31/12 alone would hang before the holiday.
    expect(bestPlan(2026, 'sat-sun', 15, jd('2026-12-30'))).toMatchObject({ breaks: [], used: 0, spare: 15 })
    expect(adviceByPeriod(2026, 'sat-sun', 15, jd('2026-12-30'))).toEqual([])
    // A year that is over has nothing to plan.
    expect(bestPlan(2025, 'sat-sun', 5, jd('2026-12-30')).breaks).toEqual([])
  })

  it('never asks for a day that is gone', () => {
    const today = jd('2027-02-11')
    const all = bridges(2027, 'sat-sun', 15, today)
    expect(all.length).toBeGreaterThan(20)
    expect(all.every((b) => b.leave[0] > today)).toBe(true)
    // Thursday 11/2 is today, so the two days after Tết are no longer on offer.
    expect(adviceByPeriod(2027, 'sat-sun', 5, today).some((a) => a.period.title === 'Tết Nguyên đán')).toBe(false)
  })

  it('runs a break from December into January without leaving the year for leave', () => {
    const newYear = adviceByPeriod(2027, 'sat-sun', 5).find((a) => a.period.title === 'Tết Dương lịch 2028')!
    // 1/1/2028 is a Saturday, given back on Monday 3/1.
    expect(newYear.options.map(deal)).toEqual([['2027-12-27 2027-12-28 2027-12-29 2027-12-30 2027-12-31', 10, '2027-12-25…2028-01-03']])
    // 1/1/2027 can only be stretched forwards: the days before it belong to 2026.
    const first = adviceByPeriod(2027, 'sat-sun', 5).find((a) => a.period.title === 'Tết Dương lịch')!
    expect(first.options.map(deal)).toEqual([['2027-01-04 2027-01-05 2027-01-06 2027-01-07 2027-01-08', 10, '2027-01-01…2027-01-10']])
    for (const week of WEEKS) {
      for (const y of [PLAN_FROM, 2029, PLAN_TO]) {
        const all = bridges(y, week, MAX_BUDGET)
        expect(all.length).toBeGreaterThan(0)
        expect(all.every((b) => b.leave.every((d) => fromJd(d).y === y))).toBe(true)
      }
    }
    // The last year the app knows has no January after it to reach.
    expect(adviceByPeriod(PLAN_TO, 'sat-sun', MAX_BUDGET).some((a) => a.period.title.includes(String(PLAN_TO + 1)))).toBe(false)
  })

  it('only ever claims what span and isRestDay count', () => {
    for (const week of WEEKS) {
      for (let y = PLAN_FROM; y <= PLAN_TO; y++) {
        const paid = new Set([y, y + 1].flatMap((year) => publicHolidays(year, week).map((h) => h.jd)))
        const all = bridges(y, week, MAX_BUDGET)
        const plans = [1, 4, MAX_BUDGET].map((budget) => bestPlan(y, week, budget))
        for (const b of [...all, ...plans.flatMap((p) => p.breaks)]) {
          const where = `${y} ${week} ${stretch(b)}`
          // Every leave day is a working day inside the break, in order, never twice.
          expect([where, b.leave.every((d) => !isRestDay(d, week) && !paid.has(d) && d > b.from && d < b.to)]).toEqual([where, true])
          expect([where, b.leave.every((d, i) => i === 0 || d > b.leave[i - 1])]).toEqual([where, true])
          // The working days of the stretch are exactly the leave days, so every other day is off.
          const s = span(b.from, b.to, week)
          expect([where, s.workdays, s.days + 1]).toEqual([where, b.leave.length, b.length])
          // It cannot be longer: the day before and the day after are worked.
          expect([where, span(b.from - 1, b.from - 1, week).workdays, span(b.to + 1, b.to + 1, week).workdays]).toEqual([where, 1, 1])
          // `base` is the longest run of days off inside it when no leave is taken.
          let longest = 0
          for (let d = b.from, run = 0; d <= b.to; d++) { run = b.leave.includes(d) ? 0 : run + 1; longest = Math.max(longest, run) }
          expect([where, b.base]).toEqual([where, longest])
          expect(b.periods.length).toBeGreaterThan(0)
          expect(gainOf(b)).toBeGreaterThan(b.leave.length)
        }
        for (const p of plans) {
          expect(p.used).toBe(p.breaks.reduce((n, b) => n + b.leave.length, 0))
          expect(p.daysOff).toBe(p.breaks.reduce((n, b) => n + b.length, 0))
          expect(p.gained).toBe(p.breaks.reduce((n, b) => n + gainOf(b), 0))
          // Breaks never touch: a working day stays between two of them.
          p.breaks.forEach((b, i) => { if (i > 0) expect(b.from).toBeGreaterThan(p.breaks[i - 1].to + 1) })
        }
      }
    }
  })

  it('finds no better plan by trying every combination', () => {
    for (const [y, week, budget] of [[2026, 'sat-sun', 4], [2027, 'sat-sun', 6], [2027, 'sun', 5], [2031, 'sat-sun', 7]] as const) {
      const all = bridges(y, week, budget).sort((a, b) => a.from - b.from)
      let best = 0
      const walk = (at: number, left: number, gained: number, lastEnd: number) => {
        best = Math.max(best, gained)
        for (let i = at; i < all.length; i++) {
          if (all[i].from > lastEnd && all[i].leave.length <= left) walk(i + 1, left - all[i].leave.length, gained + gainOf(all[i]), all[i].to)
        }
      }
      walk(0, budget, 0, 0)
      expect([y, week, bestPlan(y, week, budget).gained]).toEqual([y, week, best])
    }
  })

  it('gains at least as much with a bigger budget', () => {
    let last = 0
    for (let budget = 0; budget <= MAX_BUDGET; budget++) {
      const gained = bestPlan(2027, 'sat-sun', budget).gained
      expect(gained).toBeGreaterThanOrEqual(last)
      last = gained
    }
  })
})

describe('words', () => {
  const days = (...list: string[]) => list.map(jd)

  it('writes ranges of days', () => {
    expect([rangeLabel(jd('2027-07-26'), jd('2027-07-26')), rangeLabel(jd('2027-02-11'), jd('2027-02-12')), rangeLabel(jd('2027-08-30'), jd('2027-09-01'))]).toEqual(['26/07', '11–12/02', '30/08–01/09'])
    expect(runs(days('2027-02-12', '2027-02-01', '2027-02-11', '2027-02-02', '2027-02-03')).map(([a, b]) => [jdToIso(a), jdToIso(b)])).toEqual([['2027-02-01', '2027-02-03'], ['2027-02-11', '2027-02-12']])
    expect(leaveLabel(days('2027-02-01', '2027-02-02', '2027-02-03', '2027-02-11', '2027-02-12'))).toBe('01–03/02 và 11–12/02')
    expect([leaveLabel([]), runs([])]).toEqual(['', []])
    expect(dayLabel(jd('2027-02-04'))).toBe('Thứ Năm 04/02')
  })

  it('writes the line for a manager, with the day back at work', () => {
    expect(leaveMessage(days('2027-02-11', '2027-02-12'), 'sat-sun')).toBe('Em xin nghỉ phép 2 ngày 11/02 và 12/02/2027, Thứ Hai 15/02 em đi làm lại ạ.')
    expect(leaveMessage(days('2027-07-26'), 'sat-sun')).toBe('Em xin nghỉ phép 1 ngày 26/07/2027, Thứ Tư 28/07 em đi làm lại ạ.')
    expect(leaveMessage(days('2027-02-01', '2027-02-02', '2027-02-03'), 'sat-sun')).toBe('Em xin nghỉ phép 3 ngày từ 01/02 đến 03/02/2027, Thứ Năm 11/02 em đi làm lại ạ.')
    expect(leaveMessage(days('2027-02-01', '2027-02-02', '2027-02-03', '2027-02-11', '2027-02-12'), 'sat-sun'))
      .toBe('Em xin nghỉ phép 5 ngày: 01/02–03/02 và 11/02–12/02/2027, Thứ Hai 15/02 em đi làm lại ạ.')
    // Back at work in the next year, and on Saturday for a six-day week.
    expect(leaveMessage(days('2027-12-27', '2027-12-28', '2027-12-29', '2027-12-30', '2027-12-31'), 'sat-sun'))
      .toBe('Em xin nghỉ phép 5 ngày từ 27/12 đến 31/12/2027, Thứ Ba 04/01/2028 em đi làm lại ạ.')
    expect(leaveMessage(days('2027-02-11', '2027-02-12'), 'sun')).toBe('Em xin nghỉ phép 2 ngày 11/02 và 12/02/2027, Thứ Bảy 13/02 em đi làm lại ạ.')
    expect(leaveMessage(days('2027-12-31', '2028-01-04'), 'sat-sun')).toBe('Em xin nghỉ phép 2 ngày: 31/12/2027 và 04/01/2028, Thứ Tư 05/01/2028 em đi làm lại ạ.')
    expect(leaveMessage([], 'sat-sun')).toBe('')
  })

  it('writes the whole plan, one line for each break', () => {
    expect(planMessage(bestPlan(2027, 'sat-sun', 3), 2027, 'sat-sun')).toBe([
      'Em xin đăng ký nghỉ phép năm 2027, tổng 3 ngày:',
      '- 11–12/02 (2 ngày), đi làm lại Thứ Hai 15/02',
      '- 26/07 (1 ngày), đi làm lại Thứ Tư 28/07',
      'Em cảm ơn ạ.',
    ].join('\n'))
    expect(planMessage(bestPlan(2027, 'sat-sun', 2), 2027, 'sat-sun')).toBe('Em xin nghỉ phép 2 ngày 11/02 và 12/02/2027, Thứ Hai 15/02 em đi làm lại ạ.')
    expect(planMessage(bestPlan(2027, 'sat-sun', 0), 2027, 'sat-sun')).toBe('')
  })

  it('turns a break into a day to remember that happens once', () => {
    const [tet] = bestPlan(2027, 'sat-sun', 2).breaks
    const reminder = { id: 'x', ...leaveReminder(tet) }
    expect(reminder).toEqual({ id: 'x', name: 'Nghỉ phép 11–12/02 · nghỉ liền 11 ngày', d: 11, m: 2, y: 2027, lunar: false })
    expect(sanitizeReminders([reminder])).toEqual([reminder])
    expect(nextOccurrences(reminder, jd('2026-12-30'), 5)).toEqual([jd('2027-02-11')])
    expect(nextOccurrences(reminder, jd('2027-02-12'), 5)).toEqual([])
    for (const b of bridges(2027, 'sat-sun', MAX_BUDGET)) expect(leaveReminder(b).name.length).toBeLessThanOrEqual(60)
  })
})

describe('what the list and the month grid write', () => {
  const period = (y: number, week: Week, title: string) => holidayPeriods(y, week).find((p) => p.title === title)!

  it('gives the lunar days of Tết and Giỗ Tổ, and nothing for solar holidays', () => {
    // Chạp of the year before has 29 days in 2027: 4/2 is the 28th, 8/2 is mùng 3.
    expect(lunarNote(period(2027, 'sat-sun', 'Tết Nguyên đán'))).toBe('28 tháng Chạp – mùng 3 tháng Giêng')
    expect(lunarNote(period(2026, 'sat-sun', 'Tết Nguyên đán'))).toBe('29 tháng Chạp – mùng 4 tháng Giêng')
    expect(lunarNote(period(2027, 'sat-sun', 'Giỗ Tổ Hùng Vương'))).toBe('mùng 10 tháng 3')
    expect(lunarNote(period(2023, 'sat-sun', 'Giỗ Tổ Hùng Vương + Lễ 30/4 – 1/5'))).toBe('mùng 10 tháng 3')
    expect([lunarNote(period(2027, 'sat-sun', 'Quốc khánh 2/9')), lunarNote(period(2027, 'sat-sun', 'Tết Dương lịch'))]).toEqual(['', ''])
  })

  it('says what a holiday is made of', () => {
    expect(makeupNote(period(2027, 'sat-sun', 'Tết Nguyên đán'))).toBe('Lễ 04–08/02 · nghỉ bù 09/02, 10/02')
    expect(makeupNote(period(2026, 'sat-sun', 'Tết Nguyên đán'))).toBe('Lễ 16–20/02 · 4 ngày nghỉ hằng tuần')
    expect(makeupNote(period(2027, 'sat-sun', 'Lễ 30/4 – 1/5'))).toBe('Lễ 30/04–01/05 · nghỉ bù 03/05 · 1 ngày nghỉ hằng tuần')
    expect(makeupNote(period(2027, 'sat-sun', 'Ngày Thương binh Liệt sĩ 27/7'))).toBe('Lễ 27/07')
    // Every day of the rest is in exactly one of the three parts.
    for (const week of WEEKS) for (const p of holidayPeriods(2029, week)) {
      const weekly = Number(/(\d+) ngày nghỉ hằng tuần/.exec(makeupNote(p))?.[1] ?? 0)
      expect(weekly + p.days.length).toBe(p.to - p.from + 1)
    }
  })

  it('tags paid days, days given back and picked leave for the grid', () => {
    const tags = dayTags(2027, 'sat-sun', ['2027-02-11', '2027-02-12', '2027-02-13', '2027-02-10', 'rubbish'])
    const at = (day: string) => tags.get(jd(day))
    expect(at('2027-02-06')).toEqual({ text: 'Lễ', name: 'Nghỉ lễ', leave: false })
    expect(at('2027-02-09')).toEqual({ text: 'Bù', name: 'Nghỉ bù Tết Nguyên đán', leave: false })
    expect(at('2027-02-11')).toEqual({ text: 'Phép', name: 'Ngày phép gợi ý', leave: true })
    // A picked Saturday or holiday is not leave; other days have nothing.
    expect([at('2027-02-13'), at('2027-02-10')?.text, at('2027-02-03')]).toEqual([undefined, 'Bù', undefined])
    // The grid shows days of the months around: the years on both sides are there.
    expect([at('2026-11-24')?.text, at('2028-01-03')?.text]).toEqual(['Lễ', 'Bù'])
    // For a six-day week Saturday 13/2 is a working day, and 10/2 is not given back.
    const six = dayTags(2027, 'sun', ['2027-02-13', '2027-02-10'])
    expect([six.get(jd('2027-02-13'))?.text, six.get(jd('2027-02-10'))?.text]).toEqual(['Phép', 'Phép'])
    expect(Array.from(dayTags(2027, 'sat-sun', []).keys()).filter((d) => fromJd(d).y === 2027)).toEqual(publicHolidays(2027, 'sat-sun').map((h) => h.jd))
    expect(dayTags(1990, 'sat-sun', []).size).toBe(0)
  })
})

describe('public holidays in the calendar file', () => {
  it('makes one event for each run of paid days', () => {
    expect(holidayEvents(2027, 'sat-sun').map((e) => [jdToIso(e.from), jdToIso(e.to), e.name])).toEqual([
      ['2027-01-01', '2027-01-01', 'Nghỉ lễ Tết Dương lịch'],
      ['2027-02-04', '2027-02-10', 'Nghỉ lễ Tết Nguyên đán'],
      ['2027-04-16', '2027-04-16', 'Nghỉ lễ Giỗ Tổ Hùng Vương'],
      ['2027-04-30', '2027-05-01', 'Nghỉ lễ Ngày Thống nhất 30/4, Quốc tế Lao động 1/5'],
      ['2027-05-03', '2027-05-03', 'Nghỉ bù Quốc tế Lao động 1/5'],
      ['2027-07-27', '2027-07-27', 'Nghỉ lễ Thương binh Liệt sĩ 27/7'],
      ['2027-09-02', '2027-09-03', 'Nghỉ lễ Quốc khánh'],
      ['2027-11-24', '2027-11-24', 'Nghỉ lễ Ngày Văn hóa Việt Nam 24/11'],
    ])
    expect(holidayEvents(2020, 'sat-sun')).toEqual([])
  })

  it('writes them as all-day events, escaped and folded like the reminders', () => {
    const stamp = new Date('2026-12-30T03:00:00.000Z')
    const ics = buildIcs([], jd('2026-12-30'), 1, stamp, holidayEvents(2027, 'sat-sun'))
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(8)
    expect(new Set(ics.match(/UID:.*/g)).size).toBe(8)
    // Tết: seven days, so the event ends on the morning of the eighth.
    expect(ics).toContain('UID:le-20270204-7@webvibecoding\r\nDTSTAMP:20261230T030000Z\r\nDTSTART;VALUE=DATE:20270204\r\nDTEND;VALUE=DATE:20270211\r\nSUMMARY:Nghỉ lễ Tết Nguyên đán\r\n')
    expect(ics).toContain('DTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102')
    expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:Nghỉ lễ Ngày Thống nhất 30/4\\, Quốc tế Lao động 1/5')
    expect(ics).not.toContain('VALARM')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    ics.split('\r\n').forEach((line) => expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75))
  })

  it('escapes and folds any name, and keeps the reminders before the holidays', () => {
    const name = 'Nghỉ; lễ, \\ dài\nhai dòng ' + 'ễ'.repeat(40)
    const giỗ = { id: 'a', name: 'Giỗ ông', d: 30, m: 12, lunar: true }
    const ics = buildIcs([giỗ], jd('2026-12-30'), 0, new Date('2026-12-30T03:00:00.000Z'), [{ from: jd('2027-12-31'), to: jd('2028-01-01'), name }, { from: 5, to: 4, name: 'ngược' }])
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(11)
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(10)
    expect(ics.indexOf('SUMMARY:Giỗ ông')).toBeLessThan(ics.indexOf('UID:le-20271231-2@'))
    expect(ics).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280102')
    expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:Nghỉ\\; lễ\\, \\\\ dài\\nhai dòng ễễ')
    expect(ics).not.toContain('ngược')
    ics.split('\r\n').forEach((line) => expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75))
    // Without holidays the file is what it always was.
    expect(buildIcs([giỗ], jd('2026-12-30'), 0, new Date(0), [])).toBe(buildIcs([giỗ], jd('2026-12-30'), 0, new Date(0)))
  })
})

describe('saved choices', () => {
  it('keeps what is usable and falls back for the rest', () => {
    expect(sanitizeLeave({ budget: 7, week: 'sun', picked: ['2027-02-12', '2027-02-11', '2027-02-11', 'x', 5, '2027-02-30'], holidaysInFile: false }))
      .toEqual({ budget: 7, week: 'sun', picked: ['2027-02-11', '2027-02-12'], holidaysInFile: false })
    for (const raw of [null, undefined, 'abc', 5, [], {}, { budget: 0, week: 'mon', picked: 'no', holidaysInFile: 'yes' }, { budget: 2.5 }, { budget: 16 }]) {
      expect(sanitizeLeave(raw)).toEqual(DEFAULT_LEAVE)
    }
    expect(sanitizeLeave({ picked: Array.from({ length: 40 }, (_, i) => jdToIso(jd('2027-01-01') + i)) }).picked).toHaveLength(MAX_BUDGET)
    expect(sanitizeLeave(null)).not.toBe(DEFAULT_LEAVE)
  })
})

describe('reminders that happen once', () => {
  it('keeps a year only when it is one, and shows up in that year alone', () => {
    const once = { id: 'a', name: 'Nghỉ phép', d: 26, m: 7, lunar: false, y: 2027 }
    expect(sanitizeReminders([once, { ...once, id: 'b', y: 'x' }, { ...once, id: 'c', y: 1800 }, { ...once, id: 'd', y: 2027.5 }]))
      .toEqual([once, { id: 'b', name: 'Nghỉ phép', d: 26, m: 7, lunar: false }, { id: 'c', name: 'Nghỉ phép', d: 26, m: 7, lunar: false }, { id: 'd', name: 'Nghỉ phép', d: 26, m: 7, lunar: false }])
    expect(buildIcs([once], jd('2026-12-30'), 1, new Date(0)).match(/BEGIN:VEVENT/g)).toHaveLength(1)
    expect(buildIcs([once], jd('2027-07-27'), 1, new Date(0)).match(/BEGIN:VEVENT/g)).toBeNull()
    // A lunar one-off follows the lunar year: 10/3 of 2027 is 16/4/2027.
    expect(nextOccurrences({ id: 'e', name: 'x', d: 10, m: 3, lunar: true, y: 2027 }, jd('2026-01-01'), 5)).toEqual([jd('2027-04-16')])
  })
})
