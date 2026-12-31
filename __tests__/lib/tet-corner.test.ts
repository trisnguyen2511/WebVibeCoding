import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { TET_LINKS, TET_SEASON_DAYS_BEFORE, tetSeason, tetSeasonLabel, tetSeasonOn } from '@/lib/season'
import { fromJd, toJd, toSolar } from '@/lib/lunar'

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min)
/** A local date `offset` days from mùng 1 of that lunar year. */
function fromTet(year: number, offset: number, h = 12, min = 0) {
  const s = toSolar({ d: 1, m: 1, y: year, leap: false })
  if (!s) throw new Error(`no Tết for ${year}`)
  const day = fromJd(toJd(s) + offset)
  return at(day.y, day.m, day.d, h, min)
}

describe('tetSeasonOn', () => {
  it('knows the real dates of Tết 2027 and 2028', () => {
    expect(toSolar({ d: 1, m: 1, y: 2027, leap: false })).toEqual({ d: 6, m: 2, y: 2027 })
    expect(toSolar({ d: 1, m: 1, y: 2028, leap: false })).toEqual({ d: 26, m: 1, y: 2028 })
  })

  it('Tết 2027: opens 23/12/2026, closes after rằm tháng Giêng 20/2/2027', () => {
    expect(tetSeasonOn(at(2026, 12, 22, 23, 59))).toBe(false)
    expect(tetSeasonOn(at(2026, 12, 23, 0, 0))).toBe(true)
    expect(tetSeasonOn(at(2026, 12, 31))).toBe(true)
    expect(tetSeasonOn(at(2027, 2, 6))).toBe(true)
    expect(tetSeasonOn(at(2027, 2, 20, 23, 59))).toBe(true)
    expect(tetSeasonOn(at(2027, 2, 21, 0, 0))).toBe(false)
  })

  it('Tết 2028: opens 12/12/2027, closes after rằm tháng Giêng 9/2/2028', () => {
    expect(tetSeasonOn(at(2027, 12, 11, 23, 59))).toBe(false)
    expect(tetSeasonOn(at(2027, 12, 12, 0, 0))).toBe(true)
    expect(tetSeasonOn(at(2028, 1, 26))).toBe(true)
    expect(tetSeasonOn(at(2028, 2, 9, 23, 59))).toBe(true)
    expect(tetSeasonOn(at(2028, 2, 10, 0, 0))).toBe(false)
  })

  it.each([1901, 1985, 2025, 2027, 2028, 2033, 2050])('holds the same window for Tết %i, straight from the lunar code', (y) => {
    expect(tetSeasonOn(fromTet(y, -TET_SEASON_DAYS_BEFORE - 1))).toBe(false)
    expect(tetSeason(fromTet(y, -TET_SEASON_DAYS_BEFORE))).toEqual({ year: y, daysToTet: TET_SEASON_DAYS_BEFORE })
    expect(tetSeason(fromTet(y, 0))).toEqual({ year: y, daysToTet: 0 })
    expect(tetSeason(fromTet(y, 14))).toEqual({ year: y, daysToTet: -14 })
    expect(tetSeasonOn(fromTet(y, 15))).toBe(false)
    // The closing day really is 15/1 âm.
    const full = toSolar({ d: 15, m: 1, y, leap: false })
    const last = fromTet(y, 14)
    expect(full).toEqual({ d: last.getDate(), m: last.getMonth() + 1, y: last.getFullYear() })
  })

  it('is off on an ordinary day, and on a date that is not one', () => {
    expect(tetSeasonOn(at(2027, 7, 1))).toBe(false)
    expect(tetSeasonOn(at(2026, 9, 15))).toBe(false)
    expect(tetSeasonOn(at(2027, 11, 30))).toBe(false)
    expect(tetSeasonOn(new Date(NaN))).toBe(false)
    expect(tetSeason(new Date(NaN))).toBeNull()
  })

  it('is simply off past the last Tết the calendar code knows (2050)', () => {
    expect(tetSeasonOn(at(2050, 12, 31))).toBe(false)
    expect(tetSeasonOn(at(2051, 2, 11))).toBe(false)
    expect(tetSeasonOn(at(2300, 1, 1))).toBe(false)
  })

  it('belongs to the Tết ahead before mùng 1 and to the one just past after it', () => {
    expect(tetSeason(at(2026, 12, 31))).toEqual({ year: 2027, daysToTet: 37 })
    expect(tetSeason(at(2027, 2, 7))).toEqual({ year: 2027, daysToTet: -1 })
    expect(tetSeason(at(2027, 12, 31))).toEqual({ year: 2028, daysToTet: 26 })
  })
})

describe('tetSeasonLabel', () => {
  it.each([
    [37, 'còn 37 ngày'], [2, 'còn 2 ngày'], [1, 'mai là Tết'], [0, 'Mùng 1 Tết'], [-1, 'Mùng 2 Tết'],
    [-9, 'Mùng 10 Tết'], [-10, '11 tháng Giêng'], [-13, '14 tháng Giêng'], [-14, 'Rằm tháng Giêng'],
  ])('%i days to Tết → %s', (daysToTet, label) => {
    expect(tetSeasonLabel({ year: 2027, daysToTet })).toBe(label)
  })
})

describe('Góc Tết links', () => {
  const root = join(__dirname, '..', '..')
  const lunarPage = readFileSync(join(root, 'app/tools/lunar-calendar/page.tsx'), 'utf8')
  // The address names of the tabs, as the page declares them: ['holidays', 'nghi-le', …]
  const tabs = Array.from(lunarPage.matchAll(/\['[a-z]+', '([a-z-]+)', '/g)).map((m) => m[1])

  it('reads the tab names off the Lịch Âm page', () => {
    expect(tabs).toEqual(expect.arrayContaining(['nghi-le', 'nghi-phep', 'chon-ngay']))
  })

  it('offers the seven Tết things, each once', () => {
    expect(TET_LINKS.map((l) => l.name)).toEqual(['Bầu Cua', 'Lô Tô', 'Bốc Lì Xì', 'Chọn ngày tốt', 'Lịch nghỉ Tết', 'Xin nghỉ phép', 'Chia Tiền tất niên'])
    expect(new Set(TET_LINKS.map((l) => l.href)).size).toBe(TET_LINKS.length)
  })

  it.each(TET_LINKS.map((l) => [l.name, l] as const))('%s points at a page that exists', (_name, link) => {
    const [path, query = ''] = link.href.split('?')
    expect(path).toMatch(/^\/tools\/[a-z-]+$/)
    expect(existsSync(join(root, 'app', path.slice(1), 'page.tsx'))).toBe(true)
    const params = new URLSearchParams(query)
    expect(Array.from(params.keys()).filter((k) => k !== 'tab')).toEqual([])
    const tab = params.get('tab')
    if (tab !== null) {
      expect(path).toBe('/tools/lunar-calendar')
      expect(tabs).toContain(tab)
    }
    expect(link.icon.length).toBeGreaterThan(0)
    expect(link.note.split(/\s+/).length).toBeLessThanOrEqual(8)
  })
})
