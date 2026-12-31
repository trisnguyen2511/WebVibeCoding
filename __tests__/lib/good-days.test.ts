import {
  MAX_RANGE, PURPOSES, SPIRITS, TRUC, defaultRange, findGoodDays, fitOf, goodDayReminder, goodDaysOfMonth, isNguyetKy, isTamNuong, lunarLabel,
  purposeOf, readDay, reasons, shareLine, spiritOf, termMonthChi, trucOf,
} from '@/lib/good-days'
import { chiName, dayChi, dayName, goodHours, solarTerm, toJd, weekday } from '@/lib/lunar'

const jd = (d: number, m: number, y: number) => toJd({ d, m, y })
const read = (d: number, m: number, y: number) => {
  const r = readDay(jd(d, m, y))
  return [dayName(r.jd), `${r.lunar.d}/${r.lunar.m}`, r.spirit.name, r.spirit.good ? 'hoàng đạo' : 'hắc đạo', TRUC[r.truc], r.tamNuong ? 'tam nương' : r.nguyetKy ? 'nguyệt kỵ' : '']
}

describe('twelve spirits of the day', () => {
  it('gives each lunar month the six hoàng đạo branches almanacs print', () => {
    const good = (month: number) => {
      // Twelve days in a row cover every branch once.
      const days = Array.from({ length: 12 }, (_, i) => 2461000 + i)
      return days.filter((d) => spiritOf(month, d).good).map((d) => dayChi(d)).sort((a, b) => a - b).map(chiName).join(' ')
    }
    expect(good(1)).toBe('Tý Sửu Thìn Tỵ Mùi Tuất')
    expect(good(2)).toBe('Tý Dần Mão Ngọ Mùi Dậu')
    expect(good(3)).toBe('Dần Thìn Tỵ Thân Dậu Hợi')
    expect(good(4)).toBe('Sửu Thìn Ngọ Mùi Tuất Hợi')
    expect(good(5)).toBe('Tý Sửu Mão Ngọ Thân Dậu')
    expect(good(6)).toBe('Dần Mão Tỵ Thân Tuất Hợi')
    for (let m = 1; m <= 6; m++) expect(good(m + 6)).toBe(good(m))
  })

  it('agrees with the hour table the tool already had', () => {
    // Hours follow the same cycle keyed by the day's branch; month 11 is the month of Tý, month 1 of Dần …
    for (let month = 1; month <= 12; month++) {
      const monthBranch = (month + 1) % 12
      const sameBranchDay = Array.from({ length: 12 }, (_, i) => 2461000 + i).find((d) => dayChi(d) === monthBranch)!
      const hours = goodHours(sameBranchDay).map((h) => h.name).sort().join(' ')
      const days = Array.from({ length: 12 }, (_, i) => 2461000 + i).filter((d) => spiritOf(month, d).good).map((d) => chiName(dayChi(d))).sort().join(' ')
      expect(days).toBe(hours)
    }
  })

  it('has six good spirits and six bad ones', () => {
    expect(SPIRITS).toHaveLength(12)
    expect(SPIRITS.filter((s) => s.good).map((s) => s.name)).toEqual(['Thanh Long', 'Minh Đường', 'Kim Quỹ', 'Bảo Quang', 'Ngọc Đường', 'Tư Mệnh'])
  })
})

describe('days worked out by hand', () => {
  // Anchor: mùng 1 Tết Giáp Thìn, 10/02/2024, was a Giáp Thìn day.
  it('10/02/2024, the anchor', () => {
    // Month 1 starts Thanh Long at Tý: Tý TL, Sửu MĐ, Dần TH, Mão CT, Thìn Kim Quỹ.
    // Lập xuân was 04/02/2024, so the term month is Dần: Dần Kiến, Mão Trừ, Thìn Mãn.
    expect(read(10, 2, 2024)).toEqual(['Giáp Thìn', '1/1', 'Kim Quỹ', 'hoàng đạo', 'Mãn', ''])
  })

  it('29/01/2025, Tết Ất Tỵ', () => {
    // 366 − 12 = 354 days after the anchor; 354 mod 12 = 6, Thìn + 6 = Tuất.
    // Month 1: … Mùi Ngọc Đường, Thân Thiên Lao, Dậu Huyền Vũ, Tuất Tư Mệnh.
    // Before Lập xuân (03/02/2025), so still the month of Sửu: Sửu Kiến, then 9 steps to Tuất = Thu.
    expect(read(29, 1, 2025)).toEqual(['Mậu Tuất', '1/1', 'Tư Mệnh', 'hoàng đạo', 'Thu', ''])
  })

  it('06/02/2027, Tết Đinh Mùi', () => {
    // 366 + 365 + 365 − 4 = 1092 days after the anchor = 12 × 91, so Thìn again (and 1092 mod 10 = 2: Giáp → Bính).
    // Same month and branch as the anchor: Kim Quỹ; Lập xuân 04/02/2027, month Dần, Thìn = Mãn.
    expect(read(6, 2, 2027)).toEqual(['Bính Thìn', '1/1', 'Kim Quỹ', 'hoàng đạo', 'Mãn', ''])
  })

  it('31/12/2026, a hoàng đạo day that is also Nguyệt kỵ', () => {
    // 37 days before 06/02/2027: 37 mod 12 = 1, Thìn − 1 = Mão. Lunar 23/11.
    // Month 11 starts at Thân: Thân TL, Dậu MĐ, Tuất TH, Hợi CT, Tý KQ, Sửu BQ, Dần BH, Mão Ngọc Đường.
    // Between Đại tuyết and Tiểu hàn (05/01/2027): month Tý; Tý Kiến, Sửu Trừ, Dần Mãn, Mão Bình. Day 23: Nguyệt kỵ.
    expect(read(31, 12, 2026)).toEqual(['Kỷ Mão', '23/11', 'Ngọc Đường', 'hoàng đạo', 'Bình', 'nguyệt kỵ'])
  })

  it('08/02/2027, mùng 3: hắc đạo and Tam nương', () => {
    // Two days after Thìn: Ngọ. Month 1: Thìn KQ, Tỵ BQ, Ngọ Bạch Hổ. Month Dần: Thìn Mãn, Tỵ Bình, Ngọ Định.
    expect(read(8, 2, 2027)).toEqual(['Mậu Ngọ', '3/1', 'Bạch Hổ', 'hắc đạo', 'Định', 'tam nương'])
  })

  it('10/02/2027, mùng 5: hắc đạo and Nguyệt kỵ', () => {
    // Four days after Thìn: Thân. Month 1: Mùi Ngọc Đường, Thân Thiên Lao. Ngọ Định, Mùi Chấp, Thân Phá.
    expect(read(10, 2, 2027)).toEqual(['Canh Thân', '5/1', 'Thiên Lao', 'hắc đạo', 'Phá', 'nguyệt kỵ'])
  })

  it('02/09/2027, in lunar month 8', () => {
    // 22 + 31 + 30 + 31 + 30 + 31 + 31 + 2 = 208 days after 06/02/2027; 208 mod 12 = 4, Thìn + 4 = Thân.
    // Month 8 starts at Dần: Dần TL, Mão MĐ, Thìn TH, Tỵ CT, Ngọ KQ, Mùi BQ, Thân Bạch Hổ.
    // After Lập thu, before Bạch lộ: month Thân, so a Thân day is Kiến.
    expect(read(2, 9, 2027)).toEqual(['Giáp Thân', '2/8', 'Bạch Hổ', 'hắc đạo', 'Kiến', ''])
  })
})

describe('trực at the turn of a solar-term month', () => {
  it('repeats on the day a tiết starts', () => {
    // 03/02/2027 is Sửu in the month of Sửu (Kiến); 04/02 is Dần and Lập xuân opens the month of Dần (Kiến again).
    expect(solarTerm(jd(4, 2, 2027))).toEqual({ name: 'Lập xuân', starts: true })
    expect([read(3, 2, 2027)[4], read(4, 2, 2027)[4], read(5, 2, 2027)[4]]).toEqual(['Kiến', 'Kiến', 'Trừ'])
    // 05/03/2027 is Mùi in the month of Dần (5 steps: Chấp); 06/03 is Thân and Kinh trập opens the month of Mão (Chấp).
    expect(solarTerm(jd(6, 3, 2027))).toEqual({ name: 'Kinh trập', starts: true })
    expect([read(5, 3, 2027)[4], read(6, 3, 2027)[4], read(7, 3, 2027)[4]]).toEqual(['Chấp', 'Chấp', 'Phá'])
  })

  it('does not move at a trung khí', () => {
    // Vũ thủy (19/02/2027) is in the middle of the month of Dần.
    const start = Array.from({ length: 6 }, (_, i) => jd(16, 2, 2027) + i).find((d) => solarTerm(d).name === 'Vũ thủy' && solarTerm(d).starts)!
    expect(termMonthChi(start)).toBe(termMonthChi(start - 1))
    expect(trucOf(start)).toBe((trucOf(start - 1) + 1) % 12)
  })

  it('names the twelve months from Dần at Lập xuân round to Sửu', () => {
    const mids = [[20, 2], [20, 3], [20, 4], [20, 5], [20, 6], [20, 7], [20, 8], [20, 9], [20, 10], [20, 11], [20, 12], [20, 1]]
    expect(mids.map(([d, m]) => chiName(termMonthChi(jd(d, m, 2027)))).join(' ')).toBe('Dần Mão Thìn Tỵ Ngọ Mùi Thân Dậu Tuất Hợi Tý Sửu')
  })

  it('steps one trực a day, twice on the same one exactly twelve times a year', () => {
    let repeats = 0
    for (let d = jd(1, 1, 2027); d < jd(1, 1, 2028); d++) {
      const step = (trucOf(d + 1) - trucOf(d) + 12) % 12
      expect([0, 1]).toContain(step)
      if (step === 0) repeats++
    }
    expect(repeats).toBe(12)
  })
})

describe('Tam nương and Nguyệt kỵ', () => {
  it('are fixed days of the lunar month', () => {
    const days = Array.from({ length: 30 }, (_, i) => i + 1)
    expect(days.filter(isTamNuong)).toEqual([3, 7, 13, 18, 22, 27])
    expect(days.filter(isNguyetKy)).toEqual([5, 14, 23])
    expect(isTamNuong(0) || isNguyetKy(31)).toBe(false)
  })
})

describe('finding days', () => {
  const today = jd(31, 12, 2026)

  it('defaults to today … thirty days after Tết', () => {
    expect(defaultRange(today)).toEqual({ from: today, to: jd(8, 3, 2027) })
    // On Tết itself the range still starts today.
    expect(defaultRange(jd(6, 2, 2027))).toEqual({ from: jd(6, 2, 2027), to: jd(8, 3, 2027) })
    expect(defaultRange(jd(31, 12, 2050)).to).toBe(jd(31, 12, 2050))
  })

  it('lists only hoàng đạo days, both ends included, oldest first', () => {
    const { from, to } = defaultRange(today)
    const all = findGoodDays(from, to)
    expect(all).toHaveLength(34)
    expect(all[0].jd).toBe(today)
    expect(all.every((d) => d.spirit.good && d.jd >= from && d.jd <= to)).toBe(true)
    expect(all.map((d) => d.jd)).toEqual(all.map((d) => d.jd).sort((a, b) => a - b))
    expect(findGoodDays(jd(6, 2, 2027), jd(6, 2, 2027)).map((d) => d.spirit.name)).toEqual(['Kim Quỹ'])
    expect(findGoodDays(jd(8, 2, 2027), jd(8, 2, 2027))).toEqual([])
  })

  it('applies each filter', () => {
    const { from, to } = defaultRange(today)
    const kept = findGoodDays(from, to, { skipAvoided: true })
    expect(kept).toHaveLength(25)
    expect(kept.some((d) => d.tamNuong || d.nguyetKy)).toBe(false)
    expect(kept.some((d) => d.jd === today)).toBe(false)
    const weekend = findGoodDays(from, to, { weekendOnly: true })
    expect(weekend.length).toBeGreaterThan(0)
    expect(weekend.every((d) => weekday(d.jd) >= 5)).toBe(true)
    const opening = findGoodDays(from, to, { favouredOnly: true, purpose: 'opening' })
    expect(opening.length).toBeGreaterThan(0)
    expect(opening.every((d) => ['Bình', 'Thành', 'Khai'].includes(TRUC[d.truc]))).toBe(true)
    const all = findGoodDays(from, to, { weekendOnly: true, skipAvoided: true, favouredOnly: true, purpose: 'groundbreaking' })
    expect(all.every((d) => weekday(d.jd) >= 5 && !d.tamNuong && !d.nguyetKy && ['Bình', 'Chấp'].includes(TRUC[d.truc]))).toBe(true)
  })

  it('gives nothing for a range that cannot be', () => {
    expect(findGoodDays(today, today - 1)).toEqual([])
    expect(findGoodDays(NaN, today)).toEqual([])
    expect(findGoodDays(today + 0.5, today + 3)).toEqual([])
    expect(findGoodDays(jd(1, 1, 2060), jd(1, 2, 2060))).toEqual([])
    expect(findGoodDays(jd(1, 1, 1800), jd(1, 2, 1800))).toEqual([])
  })

  it('stays inside the calendar and the longest range', () => {
    expect(findGoodDays(jd(25, 12, 2050), jd(1, 3, 2051)).every((d) => d.solar.y === 2050)).toBe(true)
    const long = findGoodDays(jd(1, 1, 2020), jd(1, 1, 2040))
    expect(long[long.length - 1].jd).toBeLessThan(jd(1, 1, 2020) + MAX_RANGE)
  })

  it('searches two years quickly, half the days being hoàng đạo', () => {
    const started = Date.now()
    const two = findGoodDays(jd(1, 1, 2027), jd(31, 12, 2028))
    expect(Date.now() - started).toBeLessThan(1500)
    expect(two.length).toBeGreaterThan(340)
    expect(two.length).toBeLessThan(390)
  })

  it('answers "ngày tốt tháng 2"', () => {
    const feb = goodDaysOfMonth(2, 2027, { skipAvoided: true })
    expect(feb.every((d) => d.solar.m === 2 && d.solar.y === 2027)).toBe(true)
    expect(feb.map((d) => d.solar.d)).toContain(6)
    expect(goodDaysOfMonth(12, 2027).every((d) => d.solar.m === 12)).toBe(true)
    expect(goodDaysOfMonth(13, 2027)).toEqual([])
    expect(goodDaysOfMonth(2, 1899)).toEqual([])
    expect(goodDaysOfMonth(2.5, 2027)).toEqual([])
  })
})

describe('wording', () => {
  const tet = readDay(jd(6, 2, 2027))

  it('says why a day is listed and what is held against it', () => {
    expect(reasons(tet)).toEqual({ why: 'Hoàng đạo Kim Quỹ · Trực Mãn', fit: 'neutral', caution: '' })
    const eve = readDay(jd(31, 12, 2026))
    expect(reasons(eve, 'opening')).toEqual({ why: 'Hoàng đạo Ngọc Đường · Trực Bình', fit: 'favoured', caution: 'Trùng ngày Nguyệt kỵ' })
    // 04/02/2027 is trực Kiến: for breaking ground almanacs advise against it, for a wedding they favour it.
    const kien = readDay(jd(4, 2, 2027))
    expect(reasons(kien, 'groundbreaking').caution).toBe('Trực Kiến thường tránh động thổ')
    expect(fitOf(kien, 'wedding')).toBe('favoured')
  })

  it('writes a line for the family chat', () => {
    expect(shareLine(tet, 'opening')).toBe(
      'Ngày khai trương: Thứ Bảy 06/02/2027 (mùng 1 tháng Giêng âm lịch, ngày Bính Thìn). Hoàng đạo Kim Quỹ, trực Mãn. Giờ hoàng đạo: Dần 3–5h, Thìn 7–9h, Tỵ 9–11h, Thân 15–17h, Dậu 17–19h, Hợi 21–23h.',
    )
    expect(shareLine(readDay(jd(31, 12, 2026)))).toContain('Ngày hoàng đạo: Thứ Năm 31/12/2026 (23 tháng 11 âm lịch, ngày Kỷ Mão). Hoàng đạo Ngọc Đường, trực Bình (hợp việc lớn). Trùng ngày Nguyệt kỵ.')
  })

  it('names lunar days the way people say them', () => {
    expect(lunarLabel({ d: 1, m: 1, y: 2027, leap: false })).toBe('mùng 1 tháng Giêng')
    expect(lunarLabel({ d: 15, m: 12, y: 2026, leap: false })).toBe('15 tháng Chạp')
    expect(lunarLabel({ d: 10, m: 6, y: 2025, leap: true })).toBe('mùng 10 tháng 6 nhuận')
  })

  it('saves a one-off solar reminder', () => {
    expect(goodDayReminder(tet, 'opening')).toEqual({ name: 'Khai trương (ngày Kim Quỹ)', d: 6, m: 2, lunar: false, y: 2027 })
    expect(goodDayReminder(tet)).toEqual({ name: 'Ngày hoàng đạo Kim Quỹ', d: 6, m: 2, lunar: false, y: 2027 })
  })

  it('falls back to "việc chung" for an unknown purpose', () => {
    expect(purposeOf('nonsense').id).toBe('general')
    expect(purposeOf(null).id).toBe('general')
    expect(PURPOSES.every((p) => p.favoured.every((t) => !p.against.includes(t)))).toBe(true)
  })
})
