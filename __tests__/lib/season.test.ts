import { EVE_FROM_HOUR, PREVIEW_EVE_SECONDS, isOccasionKind, occasionOn, previewMoment, timeLeft, type OccasionKind } from '@/lib/season'
import { toSolar } from '@/lib/lunar'

// Every date here is built with the local constructor: the page reads the visitor's own clock.
const at = (y: number, m: number, d: number, h = 12, min = 0, s = 0, ms = 0) => new Date(y, m - 1, d, h, min, s, ms)

/** Mùng 1 of that lunar year, straight from the calendar code. */
function tet(y: number) {
  const s = toSolar({ d: 1, m: 1, y, leap: false })
  if (!s) throw new Error(`no Tết for ${y}`)
  return s
}

describe('solar New Year', () => {
  it.each([2027, 2028, 2030])('greets all of 1/1/%i and nothing after', (y) => {
    const first = occasionOn(at(y, 1, 1, 0, 0, 0))
    expect(first).toMatchObject({ kind: 'ny', id: `ny-${y}`, title: `Chúc mừng năm mới ${y}`, label: 'Tết Dương lịch' })
    expect(first?.line.length).toBeGreaterThan(10)
    expect(first?.until).toBeUndefined()
    expect(occasionOn(at(y, 1, 1, 23, 59, 59, 999))).toEqual(first)
    expect(occasionOn(at(y, 1, 2, 0, 0, 0))).toBeNull()
  })

  it.each([2026, 2027, 2029])('counts down on 31/12/%i from 18:00 and flips at midnight', (y) => {
    expect(occasionOn(at(y, 12, 31, 17, 59, 59, 999))).toBeNull()
    const start = occasionOn(at(y, 12, 31, EVE_FROM_HOUR, 0, 0))
    expect(start).toMatchObject({ kind: 'ny-eve', id: `ny-${y + 1}`, line: `Còn 6 giờ 0 phút nữa là sang năm ${y + 1}`, ahead: `sang năm ${y + 1}` })
    expect(start?.until).toBe(at(y + 1, 1, 1, 0, 0, 0).getTime())
    expect(occasionOn(at(y, 12, 31, 20, 48, 0))?.line).toBe(`Còn 3 giờ 12 phút nữa là sang năm ${y + 1}`)
    expect(occasionOn(at(y, 12, 31, 23, 48, 0))?.line).toBe(`Còn 12 phút nữa là sang năm ${y + 1}`)
    const last = occasionOn(at(y, 12, 31, 23, 59, 59))
    expect(last).toMatchObject({ kind: 'ny-eve', id: `ny-${y + 1}`, line: `Còn 1 giây nữa là sang năm ${y + 1}` })
    // One tick later it is the day itself, under the same id, so the fireworks belong to one celebration.
    expect(occasionOn(at(y + 1, 1, 1, 0, 0, 0))).toMatchObject({ kind: 'ny', id: `ny-${y + 1}` })
  })

  it('says something different next year', () => {
    const lines = [2027, 2028, 2029, 2030, 2031, 2032].map((y) => occasionOn(at(y, 1, 1))?.line)
    expect(new Set(lines).size).toBe(lines.length)
  })
})

describe('Tết', () => {
  it('knows the dates from the lunar calendar', () => {
    expect(tet(2027)).toEqual({ d: 6, m: 2, y: 2027 })
    expect(tet(2028)).toEqual({ d: 26, m: 1, y: 2028 })
    // A day before China's that year: the new moon falls at 23:07 on 2/2 Hà Nội time.
    expect(tet(2030)).toEqual({ d: 2, m: 2, y: 2030 })
  })

  it.each([
    [2027, 'Đinh Mùi', '🐐'],
    [2028, 'Mậu Thân', '🐵'],
    [2030, 'Canh Tuất', '🐶'],
  ])('greets mùng 1, 2, 3 of %i and stops at mùng 4', (y, name, animal) => {
    const s = tet(y)
    const days = [0, 1, 2].map((i) => occasionOn(at(s.y, s.m, s.d + i, i === 0 ? 0 : 9, 0, 0)))
    days.forEach((o, i) => {
      expect(o).toMatchObject({ kind: 'tet', id: `tet-${y}`, label: `Mùng ${i + 1} Tết`, title: `Chúc mừng năm mới ${name} ${animal}` })
      expect(o?.until).toBeUndefined()
    })
    expect(new Set(days.map((o) => o?.line)).size).toBe(3)
    expect(occasionOn(at(s.y, s.m, s.d + 2, 23, 59, 59, 999))).toMatchObject({ kind: 'tet', label: 'Mùng 3 Tết' })
    expect(occasionOn(at(s.y, s.m, s.d + 3, 0, 0, 0))).toBeNull()
  })

  it.each([
    [2027, 'Đinh Mùi'],
    [2028, 'Mậu Thân'],
    [2030, 'Canh Tuất'],
  ])('counts down on giao thừa of %i from 18:00 and flips at midnight', (y, name) => {
    const s = tet(y)
    expect(occasionOn(at(s.y, s.m, s.d - 1, 17, 59, 59, 999))).toBeNull()
    expect(occasionOn(at(s.y, s.m, s.d - 2, 22, 0, 0))).toBeNull()
    const start = occasionOn(at(s.y, s.m, s.d - 1, 18, 0, 0))
    expect(start).toMatchObject({ kind: 'tet-eve', id: `tet-${y}`, label: 'Đêm giao thừa', line: `Còn 6 giờ 0 phút nữa là Tết ${name}`, ahead: `Tết ${name}` })
    expect(start?.until).toBe(at(s.y, s.m, s.d, 0, 0, 0).getTime())
    expect(occasionOn(at(s.y, s.m, s.d - 1, 23, 59, 59))).toMatchObject({ kind: 'tet-eve', line: `Còn 1 giây nữa là Tết ${name}` })
    expect(occasionOn(at(s.y, s.m, s.d, 0, 0, 0))).toMatchObject({ kind: 'tet', id: `tet-${y}`, label: 'Mùng 1 Tết' })
  })

  it('is 06/02/2027 this time, with giao thừa on 05/02', () => {
    expect(occasionOn(at(2027, 2, 5, 19, 30))).toMatchObject({ kind: 'tet-eve', line: 'Còn 4 giờ 30 phút nữa là Tết Đinh Mùi' })
    expect(occasionOn(at(2027, 2, 6))).toMatchObject({ kind: 'tet', title: 'Chúc mừng năm mới Đinh Mùi 🐐' })
    expect(occasionOn(at(2027, 2, 8))?.label).toBe('Mùng 3 Tết')
    expect(occasionOn(at(2027, 2, 9))).toBeNull()
  })
})

describe('ordinary days', () => {
  it('say nothing', () => {
    const quiet = [at(2026, 12, 30, 23), at(2026, 12, 31, 9), at(2027, 1, 2), at(2027, 2, 4, 23), at(2027, 2, 5, 12), at(2027, 6, 15), at(2027, 9, 2), at(2028, 2, 29)]
    quiet.forEach((d) => expect([d.toString(), occasionOn(d)]).toEqual([d.toString(), null]))
  })

  it('a whole year has exactly the expected days', () => {
    const on: string[] = []
    for (let i = 0; i < 365; i++) {
      const noon = at(2027, 1, 1 + i)
      const night = at(2027, 1, 1 + i, 21)
      const [a, b] = [occasionOn(noon), occasionOn(night)]
      if (a || b) on.push(`${noon.getDate()}/${noon.getMonth() + 1} ${a?.kind ?? '-'} ${b?.kind ?? '-'}`)
    }
    expect(on).toEqual(['1/1 ny ny', '5/2 - tet-eve', '6/2 tet tet', '7/2 tet tet', '8/2 tet tet', '31/12 - ny-eve'])
  })

  it('survives a broken clock and the end of the lunar tables', () => {
    expect(occasionOn(new Date(NaN))).toBeNull()
    expect(occasionOn(at(2090, 2, 10))).toBeNull()
    // The solar New Year needs no tables.
    expect(occasionOn(at(2090, 1, 1))).toMatchObject({ kind: 'ny', id: 'ny-2090' })
  })
})

describe('timeLeft', () => {
  it('rounds up to the second and never goes below zero', () => {
    expect(timeLeft(3 * 3600e3 + 12 * 60e3 + 45e3)).toEqual({ h: 3, m: 12, s: 45 })
    expect(timeLeft(999)).toEqual({ h: 0, m: 0, s: 1 })
    expect(timeLeft(1)).toEqual({ h: 0, m: 0, s: 1 })
    expect(timeLeft(0)).toEqual({ h: 0, m: 0, s: 0 })
    expect(timeLeft(-5000)).toEqual({ h: 0, m: 0, s: 0 })
  })
})

describe('preview', () => {
  const kinds: OccasionKind[] = ['ny', 'ny-eve', 'tet', 'tet-eve']

  it('accepts only the four names', () => {
    kinds.forEach((k) => expect(isOccasionKind(k)).toBe(true))
    ;['', 'NY', 'tet ', 'xmas', null, undefined, 1, {}, '<script>'].forEach((v) => expect(isOccasionKind(v)).toBe(false))
  })

  it.each([at(2026, 12, 31, 11), at(2027, 1, 1, 8), at(2027, 2, 6, 10), at(2027, 7, 1), at(2028, 1, 26, 23)])('from %s every kind lands on its own occasion', (now) => {
    for (const kind of kinds) {
      const when = previewMoment(kind, now)
      expect(when).not.toBeNull()
      expect([kind, occasionOn(when as Date)?.kind]).toEqual([kind, kind])
    }
  })

  it('shows the coming celebrations when asked today', () => {
    const now = at(2026, 12, 31, 11)
    expect(occasionOn(previewMoment('ny', now) as Date)?.id).toBe('ny-2027')
    expect(occasionOn(previewMoment('tet', now) as Date)?.id).toBe('tet-2027')
    const eve = occasionOn(previewMoment('ny-eve', now) as Date)
    expect(eve).toMatchObject({ id: 'ny-2027', line: `Còn ${PREVIEW_EVE_SECONDS} giây nữa là sang năm 2027` })
    expect(occasionOn(previewMoment('tet-eve', now) as Date)).toMatchObject({ id: 'tet-2027', line: `Còn ${PREVIEW_EVE_SECONDS} giây nữa là Tết Đinh Mùi` })
  })

  it('has no Tết to show past the lunar tables', () => {
    expect(previewMoment('tet', at(2090, 3, 1))).toBeNull()
    expect(previewMoment('ny', at(2090, 3, 1))).not.toBeNull()
  })
})
