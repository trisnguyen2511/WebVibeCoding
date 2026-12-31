import { PRESETS, SEARCH_YEARS, buildDaily, cleanExpr, describeCron, describeField, nextRuns, nextWalls, parseCron, usesOrRule, weekdayField, type Cron, type CronWall } from '@/lib/cron'

function cron(expr: string): Cron {
  const r = parseCron(expr)
  if (!r.ok) throw new Error(`${expr}: ${r.error.message}`)
  return r.cron
}
function refusal(expr: string) {
  const r = parseCron(expr)
  if (r.ok) throw new Error(`${expr} should be refused`)
  return r.error
}
const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0): CronWall => ({ y, m, d, h, min, s })
const show = (w: CronWall) => `${w.y}-${String(w.m).padStart(2, '0')}-${String(w.d).padStart(2, '0')} ${String(w.h).padStart(2, '0')}:${String(w.min).padStart(2, '0')}${w.s ? `:${String(w.s).padStart(2, '0')}` : ''}`
const walls = (expr: string, after: CronWall, n: number) => nextWalls(cron(expr), after, n).map(show)

describe('parseCron — what it reads', () => {
  it('reads the five standard fields', () => {
    const c = cron('30 8 * * 1-5')
    expect(c.hasSeconds).toBe(false)
    expect(c.min.values).toEqual([30])
    expect(c.hour.values).toEqual([8])
    expect(c.dom.values).toHaveLength(31)
    expect(c.month.values).toHaveLength(12)
    expect(c.dow.values).toEqual([1, 2, 3, 4, 5])
  })
  it('reads lists, ranges, steps and steps over ranges', () => {
    expect(cron('0,15,45 * * * *').min.values).toEqual([0, 15, 45])
    expect(cron('* 9-12 * * *').hour.values).toEqual([9, 10, 11, 12])
    expect(cron('*/15 * * * *').min.values).toEqual([0, 15, 30, 45])
    expect(cron('10-40/10 * * * *').min.values).toEqual([10, 20, 30, 40])
    expect(cron('5/20 * * * *').min.values).toEqual([5, 25, 45])
    expect(cron('1-5,10,20-22 * * * *').min.values).toEqual([1, 2, 3, 4, 5, 10, 20, 21, 22])
    expect(cron('5,5,1-5 * * * *').min.values).toEqual([1, 2, 3, 4, 5])
  })
  it('reads month and weekday names in any case', () => {
    expect(cron('0 0 1 JAN,jul *').month.values).toEqual([1, 7])
    expect(cron('0 0 * mar-MAY *').month.values).toEqual([3, 4, 5])
    expect(cron('0 0 * * MON-FRI').dow.values).toEqual([1, 2, 3, 4, 5])
    expect(cron('0 0 * * wed,SAT').dow.values).toEqual([3, 6])
  })
  it('takes both 0 and 7 as Sunday', () => {
    expect(cron('0 0 * * 0').dow.values).toEqual([0])
    expect(cron('0 0 * * 7').dow.values).toEqual([0])
    expect(cron('0 0 * * SUN').dow.values).toEqual([0])
    expect(cron('0 0 * * 5-7').dow.values).toEqual([0, 5, 6])
    expect(cron('0 0 * * 0,7').dow.values).toEqual([0])
  })
  it('takes six fields as seconds first', () => {
    const c = cron('*/20 30 8 * * MON')
    expect(c.hasSeconds).toBe(true)
    expect(c.sec.values).toEqual([0, 20, 40])
    expect(c.min.values).toEqual([30])
    expect(c.hour.values).toEqual([8])
    expect(c.dow.values).toEqual([1])
  })
  it('reads Quartz “?” in the day fields as no restriction', () => {
    const c = cron('0 0 12 ? * MON-FRI')
    expect(c.dom.star).toBe(true)
    expect(c.dom.values).toHaveLength(31)
    expect(cron('0 0 12 1 * ?').dow.values).toHaveLength(7)
  })
  it('expands the shortcuts', () => {
    expect(cron('@hourly').text).toBe('0 * * * *')
    expect(cron('@daily').text).toBe('0 0 * * *')
    expect(cron('@weekly').text).toBe('0 0 * * 0')
    expect(cron('@monthly').text).toBe('0 0 1 * *')
    expect(cron('@yearly').text).toBe('0 0 1 1 *')
    expect(cron('@ANNUALLY').text).toBe('0 0 1 1 *')
  })
  it('does not mind extra spaces, tabs or new lines', () => {
    expect(cron('  30\t8  *  * \n 1-5 ').text).toBe('30 8 * * 1-5')
  })
})

describe('parseCron — what it refuses', () => {
  it('says which field is wrong and what is allowed', () => {
    expect(refusal('60 * * * *')).toMatchObject({ field: 'min' })
    expect(refusal('60 * * * *').message).toContain('0–59')
    expect(refusal('* 24 * * *')).toMatchObject({ field: 'hour' })
    expect(refusal('* 24 * * *').message).toContain('0–23')
    expect(refusal('* * 0 * *')).toMatchObject({ field: 'dom' })
    expect(refusal('* * 32 * *').message).toContain('1–31')
    expect(refusal('* * * 13 *')).toMatchObject({ field: 'month' })
    expect(refusal('* * * * 8')).toMatchObject({ field: 'dow' })
    expect(refusal('61 * * * * *')).toMatchObject({ field: 'sec' })
  })
  it('names the Quartz tokens it does not support instead of misreading them', () => {
    expect(refusal('0 0 L * *')).toMatchObject({ field: 'dom' })
    expect(refusal('0 0 L * *').message).toContain('“L”')
    expect(refusal('0 0 15W * *').message).toContain('“W”')
    expect(refusal('0 0 LW * *').message).toContain('“L”')
    expect(refusal('0 0 * * 6#3')).toMatchObject({ field: 'dow' })
    expect(refusal('0 0 * * 6#3').message).toContain('“#”')
    expect(refusal('0 0 * * 5L').message).toContain('“L”')
    expect(refusal('0 0 12 ? * FRI#2').message).toContain('“#”')
  })
  it('still reads WED, which has a W in it', () => {
    expect(cron('0 0 * * WED').dow.values).toEqual([3])
  })
  it('refuses a wrong number of fields', () => {
    expect(refusal('* * * *').message).toContain('4 ô')
    expect(refusal('0 0 12 * * ? 2027').message).toContain('năm')
    expect(refusal('* * * * * * * *').field).toBeNull()
    expect(refusal('').field).toBeNull()
    expect(refusal('   ').field).toBeNull()
  })
  it('refuses malformed pieces', () => {
    expect(refusal('*/0 * * * *').message).toContain('Bước nhảy')
    expect(refusal('*/x * * * *').message).toContain('Bước nhảy')
    expect(refusal('1/2/3 * * * *').message).toContain('/')
    expect(refusal('30-10 * * * *').message).toContain('ngược')
    expect(refusal('1,,2 * * * *').message).toContain('phẩy')
    expect(refusal('abc * * * *').message).toContain('abc')
    expect(refusal('-5 * * * *').field).toBe('min')
    expect(refusal('1.5 * * * *').field).toBe('min')
    expect(refusal('? * * * *').message).toContain('?')
    expect(refusal('*,5 * * * *').field).toBe('min')
    expect(refusal('* * * MON *').field).toBe('month')
    expect(refusal('* * * * JAN').field).toBe('dow')
    expect(refusal('giờ phút ngày tháng thứ').field).toBe('min')
  })
  it('refuses unknown shortcuts and @reboot with a reason', () => {
    expect(refusal('@reboot').message).toContain('khởi động')
    expect(refusal('@fortnightly').message).toContain('@daily')
    expect(refusal('@daily 5').field).toBeNull()
  })
})

describe('describeCron', () => {
  const say = (expr: string) => describeCron(cron(expr))
  it('says the schedules people actually write', () => {
    expect(say('30 8 * * 1-5')).toBe('Lúc 08:30, từ thứ Hai đến thứ Sáu')
    expect(say('*/5 * * * *')).toBe('Mỗi 5 phút')
    expect(say('0 0 1 * *')).toBe('Lúc 00:00, ngày 1 hàng tháng')
    expect(say('* * * * *')).toBe('Mỗi phút')
    expect(say('0 * * * *')).toBe('Mỗi giờ, đúng phút 00')
    expect(say('15 * * * *')).toBe('Mỗi giờ, vào phút 15')
    expect(say('0 0 * * *')).toBe('Lúc 00:00 mỗi ngày')
    expect(say('0 2 * * 0')).toBe('Lúc 02:00, mỗi Chủ nhật')
    expect(say('0 2 * * 7')).toBe('Lúc 02:00, mỗi Chủ nhật')
    expect(say('0 8,12,18 * * *')).toBe('Lúc 08:00, 12:00 và 18:00 mỗi ngày')
    expect(say('0 */2 * * *')).toBe('Mỗi 2 giờ, đúng phút 00')
    expect(say('*/5 9-17 * * 1-5')).toBe('Mỗi 5 phút, trong khoảng 09:00–17:59, từ thứ Hai đến thứ Sáu')
    expect(say('0 9-17 * * MON-FRI')).toBe('Mỗi giờ, từ 09:00 đến 17:00, từ thứ Hai đến thứ Sáu')
    expect(say('0 0 29 2 *')).toBe('Lúc 00:00, ngày 29 tháng 2')
    expect(say('0 0 1 1,4,7,10 *')).toBe('Lúc 00:00, ngày 1 tháng 1, 4, 7 và 10')
    expect(say('0 0 1,15 * *')).toBe('Lúc 00:00, ngày 1 và 15 hàng tháng')
    expect(say('0 6 * * 1,3,5')).toBe('Lúc 06:00, thứ Hai, thứ Tư và thứ Sáu')
    expect(say('10-40/10 9 * * *')).toBe('Vào các phút 10, 20, 30 và 40, trong khoảng 09:00–09:59')
    expect(say('0 0 * 6-8 *')).toBe('Lúc 00:00, mỗi ngày trong từ tháng 6 đến tháng 8')
  })
  it('says “hoặc” when both day fields are restricted', () => {
    expect(say('0 0 13 * 5')).toBe('Lúc 00:00, ngày 13 hàng tháng, hoặc mỗi thứ Sáu')
    expect(usesOrRule(cron('0 0 13 * 5'))).toBe(true)
    expect(usesOrRule(cron('0 0 13 * *'))).toBe(false)
    expect(usesOrRule(cron('0 0 ? * 5'))).toBe(false)
    // A field that starts with * does not count as restricted (Vixie cron): both must hold.
    expect(usesOrRule(cron('0 0 */2 * 1'))).toBe(false)
    expect(say('0 0 */2 * 1')).toContain('chỉ khi ngày đó là thứ Hai')
  })
  it('says the six-field form', () => {
    expect(say('*/10 * * * * *')).toBe('Mỗi 10 giây')
    expect(say('* * * * * *')).toBe('Mỗi giây')
    expect(say('0 30 8 * * MON-FRI')).toBe('Lúc 08:30, từ thứ Hai đến thứ Sáu')
    expect(say('15 30 8 * * *')).toBe('Lúc 08:30:15 mỗi ngày')
    expect(say('0 0 12 ? * MON-FRI')).toBe('Lúc 12:00, từ thứ Hai đến thứ Sáu')
  })
  it('shortcuts read like what they expand to', () => {
    expect(say('@daily')).toBe('Lúc 00:00 mỗi ngày')
    expect(say('@weekly')).toBe('Lúc 00:00, mỗi Chủ nhật')
    expect(say('@yearly')).toBe('Lúc 00:00, ngày 1 tháng 1')
  })
  it('explains each field', () => {
    const c = cron('*/15 9-17 1,15 * MON-FRI')
    expect(describeField(c.min)).toBe('cứ 15 phút một lần (0, 15, 30, 45)')
    expect(describeField(c.hour)).toBe('từ 9 giờ đến 17 giờ')
    expect(describeField(c.dom)).toBe('ngày 1 và ngày 15')
    expect(describeField(c.month)).toBe('mọi tháng')
    expect(describeField(c.dow)).toBe('từ thứ Hai đến thứ Sáu')
    expect(describeField(cron('10-40/10 * * * *').min)).toBe('từ phút 10 đến phút 40, cách nhau 10 phút (10, 20, 30, 40)')
  })
  it('every preset parses and has a sentence', () => {
    for (const p of PRESETS) expect(describeCron(cron(p.expr)).length).toBeGreaterThan(5)
  })
})

describe('nextWalls — checked by hand', () => {
  it('weekdays at 08:30, across New Year (31/12/2026 is a Thursday)', () => {
    expect(walls('30 8 * * 1-5', at(2026, 12, 31, 9, 0), 4)).toEqual(['2027-01-01 08:30', '2027-01-04 08:30', '2027-01-05 08:30', '2027-01-06 08:30'])
  })
  it('is strictly after the starting minute', () => {
    expect(walls('30 8 * * *', at(2026, 12, 31, 8, 30), 1)).toEqual(['2027-01-01 08:30'])
    expect(walls('30 8 * * *', at(2026, 12, 31, 8, 29), 1)).toEqual(['2026-12-31 08:30'])
    expect(walls('30 8 * * *', at(2026, 12, 31, 8, 29, 59), 1)).toEqual(['2026-12-31 08:30'])
  })
  it('the 31st skips the short months', () => {
    expect(walls('0 0 31 * *', at(2027, 1, 31), 5)).toEqual(['2027-03-31 00:00', '2027-05-31 00:00', '2027-07-31 00:00', '2027-08-31 00:00', '2027-10-31 00:00'])
  })
  it('month ends: the 28th to 31st around February', () => {
    expect(walls('0 12 28-31 * *', at(2027, 2, 27), 5)).toEqual(['2027-02-28 12:00', '2027-03-28 12:00', '2027-03-29 12:00', '2027-03-30 12:00', '2027-03-31 12:00'])
  })
  it('29 February waits for the leap year', () => {
    expect(walls('0 0 29 2 *', at(2026, 12, 31, 12), 3)).toEqual(['2028-02-29 00:00', '2032-02-29 00:00', '2036-02-29 00:00'])
  })
  it('rolls over the year', () => {
    expect(walls('59 23 31 12 *', at(2026, 12, 31, 23, 59), 2)).toEqual(['2027-12-31 23:59', '2028-12-31 23:59'])
    expect(walls('0 0 1 1 *', at(2026, 12, 31, 23, 59), 1)).toEqual(['2027-01-01 00:00'])
  })
  it('day-of-month OR day-of-week: the 13th or any Friday (1/1/2027 is a Friday)', () => {
    expect(walls('0 0 13 * 5', at(2027, 1, 1), 5)).toEqual(['2027-01-08 00:00', '2027-01-13 00:00', '2027-01-15 00:00', '2027-01-22 00:00', '2027-01-29 00:00'])
  })
  it('*/2 in the day field is not a restriction: odd days that are Mondays', () => {
    expect(walls('0 0 */2 * 1', at(2027, 1, 1), 4)).toEqual(['2027-01-11 00:00', '2027-01-25 00:00', '2027-02-01 00:00', '2027-02-15 00:00'])
  })
  it('steps over a range', () => {
    expect(walls('10-40/10 9 * * *', at(2026, 12, 31, 9, 15), 4)).toEqual(['2026-12-31 09:20', '2026-12-31 09:30', '2026-12-31 09:40', '2027-01-01 09:10'])
    expect(walls('0 8-18/5 * * *', at(2026, 12, 31, 0, 0), 4)).toEqual(['2026-12-31 08:00', '2026-12-31 13:00', '2026-12-31 18:00', '2027-01-01 08:00'])
  })
  it('every 5 minutes crosses the hour and midnight', () => {
    expect(walls('*/5 * * * *', at(2026, 12, 31, 23, 48), 4)).toEqual(['2026-12-31 23:50', '2026-12-31 23:55', '2027-01-01 00:00', '2027-01-01 00:05'])
  })
  it('six fields: seconds tick inside the minute', () => {
    expect(walls('*/20 * * * * *', at(2026, 12, 31, 12, 0, 5), 4)).toEqual(['2026-12-31 12:00:20', '2026-12-31 12:00:40', '2026-12-31 12:01', '2026-12-31 12:01:20'])
    expect(walls('0 30 8 * * MON-FRI', at(2026, 12, 31, 8, 30, 0), 2)).toEqual(['2027-01-01 08:30', '2027-01-04 08:30'])
    expect(walls('30 59 23 31 12 *', at(2026, 12, 31, 23, 59, 59), 1)).toEqual(['2027-12-31 23:59:30'])
  })
  it('Sunday written as 0, 7 or SUN gives the same days', () => {
    const expected = ['2027-01-03 00:00', '2027-01-10 00:00']
    expect(walls('0 0 * * 0', at(2026, 12, 31), 2)).toEqual(expected)
    expect(walls('0 0 * * 7', at(2026, 12, 31), 2)).toEqual(expected)
    expect(walls('0 0 * * SUN', at(2026, 12, 31), 2)).toEqual(expected)
    expect(walls('0 0 * * 5-7', at(2026, 12, 31), 3)).toEqual(['2027-01-01 00:00', '2027-01-02 00:00', '2027-01-03 00:00'])
  })
  it('month names and Quartz “?”', () => {
    expect(walls('0 0 12 ? JAN,JUL MON', at(2026, 12, 31), 3)).toEqual(['2027-01-04 12:00', '2027-01-11 12:00', '2027-01-18 12:00'])
  })
  it('a schedule that never fires comes back empty, fast', () => {
    const started = Date.now()
    expect(walls('0 0 31 2 *', at(2026, 12, 31), 10)).toEqual([])
    expect(walls('0 0 30 2 *', at(2026, 12, 31), 10)).toEqual([])
    expect(walls('0 0 31 4,6,9,11 *', at(2026, 12, 31), 10)).toEqual([])
    expect(walls('* * * * * *', at(2026, 12, 31), 0)).toEqual([])
    expect(Date.now() - started).toBeLessThan(500)
  })
  it('stops at the search horizon instead of running on', () => {
    const far = nextWalls(cron('0 0 29 2 *'), at(2026, 12, 31), 50)
    expect(far.length).toBeLessThan(5)
    expect(far[far.length - 1].y).toBeLessThanOrEqual(2026 + SEARCH_YEARS)
  })
})

describe('nextRuns — as instants in a time zone', () => {
  it('reads the schedule on the Việt Nam clock (UTC+7, no daylight saving)', () => {
    // 07:00 in Việt Nam on 31/12/2026 is 00:00 UTC.
    const runs = nextRuns(cron('30 8 * * *'), Date.UTC(2026, 11, 31, 0, 0), 3, 'Asia/Ho_Chi_Minh')
    expect(runs).toEqual([Date.UTC(2026, 11, 31, 1, 30), Date.UTC(2027, 0, 1, 1, 30), Date.UTC(2027, 0, 2, 1, 30)])
  })
  it('midnight in Việt Nam is 17:00 UTC the day before', () => {
    const runs = nextRuns(cron('0 0 1 * *'), Date.UTC(2026, 11, 31, 12, 0), 2, 'Asia/Ho_Chi_Minh')
    expect(runs).toEqual([Date.UTC(2026, 11, 31, 17, 0), Date.UTC(2027, 0, 31, 17, 0)])
  })
  it('the same schedule on the UTC clock', () => {
    expect(nextRuns(cron('30 8 * * *'), Date.UTC(2026, 11, 31, 0, 0), 1, 'UTC')).toEqual([Date.UTC(2026, 11, 31, 8, 30)])
  })
  it('keeps seconds', () => {
    const from = Date.UTC(2026, 11, 31, 5, 0, 7)
    expect(nextRuns(cron('*/15 * * * * *'), from, 3, 'Asia/Ho_Chi_Minh')).toEqual([from + 8000, from + 23000, from + 38000])
  })
  it('a whole year of daily runs in Việt Nam is exactly 24 hours apart', () => {
    const runs = nextRuns(cron('0 9 * * *'), Date.UTC(2026, 11, 31, 0, 0), 400, 'Asia/Ho_Chi_Minh')
    expect(runs).toHaveLength(400)
    for (let i = 1; i < runs.length; i++) expect(runs[i] - runs[i - 1]).toBe(86_400_000)
  })
  it('never goes backwards or repeats across a clock change (New York, March and November 2027)', () => {
    for (const from of [Date.UTC(2027, 2, 13, 0, 0), Date.UTC(2027, 10, 6, 0, 0)]) {
      const runs = nextRuns(cron('*/30 1-3 * * *'), from, 20, 'America/New_York')
      expect(runs.length).toBeGreaterThan(10)
      for (let i = 1; i < runs.length; i++) expect(runs[i]).toBeGreaterThan(runs[i - 1])
      expect(runs[0]).toBeGreaterThan(from)
    }
  })
  it('returns nothing for a schedule that never fires', () => {
    expect(nextRuns(cron('0 0 31 2 *'), Date.UTC(2026, 11, 31), 10, 'Asia/Ho_Chi_Minh')).toEqual([])
  })
})

describe('building an expression', () => {
  it('writes weekdays the short way', () => {
    expect(weekdayField([1, 2, 3, 4, 5])).toBe('1-5')
    expect(weekdayField([5, 1, 3])).toBe('1,3,5')
    expect(weekdayField([0, 6])).toBe('0,6')
    expect(weekdayField([0, 1, 2, 4])).toBe('0-2,4')
    expect(weekdayField([])).toBe('*')
    expect(weekdayField([0, 1, 2, 3, 4, 5, 6])).toBe('*')
    expect(weekdayField([1, 1, 9, -1, 2.5])).toBe('1')
  })
  it('builds from a time and weekdays, and what it builds parses back', () => {
    expect(buildDaily('08:30', [1, 2, 3, 4, 5])).toBe('30 8 * * 1-5')
    expect(buildDaily('00:00', [])).toBe('0 0 * * *')
    expect(buildDaily('23:59', [0])).toBe('59 23 * * 0')
    expect(buildDaily('', [0])).toBe('0 0 * * 0')
    expect(buildDaily('99:99', [])).toBe('59 23 * * *')
    expect(describeCron(cron(buildDaily('17:05', [6, 0])))).toBe('Lúc 17:05, Chủ nhật và thứ Bảy')
  })
})

describe('cleanExpr', () => {
  it('keeps a sane expression and drops garbage', () => {
    expect(cleanExpr('  */5 * * * *  ')).toBe('*/5 * * * *')
    expect(cleanExpr('0 0\n* * *')).toBe('0 0 * * *')
    expect(cleanExpr('')).toBeNull()
    expect(cleanExpr(null)).toBeNull()
    expect(cleanExpr(42)).toBeNull()
    expect(cleanExpr({})).toBeNull()
    expect(cleanExpr('x'.repeat(5000))).toBeNull()
  })
})
