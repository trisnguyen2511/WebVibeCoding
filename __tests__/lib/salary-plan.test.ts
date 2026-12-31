import { RULES, fromGross, fromNet, type SalaryInput } from '@/lib/salary'
import {
  compare, comparisonSentence, deltaText, keptPercent, parsePercent, percentText, raiseAmount, raiseSentence, raised, rates,
  readSalaryLink, salaryQuery, solve, summaryText, yearPlan, type LinkState,
} from '@/lib/salary-plan'

const input = (over: Partial<SalaryInput> = {}): SalaryInput => ({ rules: RULES[0], region: 0, dependents: 0, insured: null, bonus: 0, ...over })

describe('comparing two amounts', () => {
  it('gives differences exact to the đồng, per month and per year', () => {
    const a = fromGross(30e6, input())
    const b = fromGross(33e6, input())
    const c = compare(a, b)
    expect(c).toMatchObject({ gross: 3_000_000, net: b.net - a.net, tax: b.tax - a.tax, insurance: b.insurance - a.insurance, employerCost: b.employerCost - a.employerCost })
    expect(c.net).toBe(2_416_500) // 28.631.500 − 26.215.000
    expect(c.netYear).toBe(c.net * 12)
    expect(c.grossYear).toBe(36_000_000)
    // The parts always add up: what gross gains is what net, tax and insurance gain together.
    expect(c.net + c.tax + c.insurance).toBe(c.gross)
  })

  it('works downwards and for the same amount', () => {
    const a = fromGross(40e6, input({ dependents: 2 }))
    const down = compare(a, fromGross(25e6, input({ dependents: 2 })))
    expect(down.gross).toBe(-15e6)
    expect(down.net).toBeLessThan(0)
    expect(down.net + down.tax + down.insurance).toBe(down.gross)
    expect(compare(a, a)).toMatchObject({ gross: 0, net: 0, tax: 0, insurance: 0, netYear: 0 })
    expect(keptPercent(compare(a, a))).toBeNull()
  })

  it('compares in the net direction through fromNet', () => {
    const a = solve('net', 25e6, input({ dependents: 1 }))
    const b = solve('net', 30e6, input({ dependents: 1 }))
    expect(a).toEqual(fromNet(25e6, input({ dependents: 1 })))
    const c = compare(a, b)
    expect(c.gross).toBe(b.gross - a.gross)
    expect(c.gross).toBeGreaterThan(5e6) // more gross than net is needed
    expect(Math.abs(c.net - 5e6)).toBeLessThanOrEqual(2)
    expect(comparisonSentence('net', c)).toBe(`Mức so sánh: mỗi tháng cần gross cao hơn ${c.gross.toLocaleString('vi-VN')}đ, cả năm cao hơn ${(c.gross * 12).toLocaleString('vi-VN')}đ.`)
  })

  it('says it in plain words', () => {
    const c = compare(fromGross(30e6, input()), fromGross(33e6, input()))
    expect(comparisonSentence('gross', c, 'Offer mới')).toBe('Offer mới: mỗi tháng thực nhận thêm 2.416.500đ, cả năm thêm 28.998.000đ.')
    const back = compare(c.b, c.a)
    expect(comparisonSentence('gross', back)).toBe('Mức so sánh: mỗi tháng thực nhận ít hơn 2.416.500đ, cả năm ít hơn 28.998.000đ.')
    expect(comparisonSentence('gross', compare(c.a, c.a))).toBe('Mức so sánh: mỗi tháng thực nhận không đổi.')
    expect(deltaText(0)).toBe('không đổi')
  })
})

describe('raises', () => {
  it('reads a percent with at most one decimal', () => {
    expect(['10', '+10%', '7,5', '7.5', ' 12 ', '500', '0,1'].map(parsePercent)).toEqual([10, 10, 7.5, 7.5, 12, 500, 0.1])
    expect(['', '0', '0,0', '-5', '500,1', '1000', '7,55', 'abc', '1e2', '10%%', '٣'].map(parsePercent)).toEqual(Array(11).fill(null))
  })

  it('rounds the raise to the nearest đồng, half up', () => {
    expect(raiseAmount(30e6, 10)).toBe(3_000_000)
    expect(raised(30e6, 10)).toBe(33_000_000)
    expect(raiseAmount(18_500_000, 7.5)).toBe(1_387_500)
    expect(raiseAmount(12_345_678, 7.5)).toBe(925_926) // 925.925,85
    expect(raiseAmount(1_000_005, 0.1)).toBe(1_000) // 1.000,005
    expect(raiseAmount(1_000_500, 0.1)).toBe(1_001) // 1.000,5 rounds up
    expect(raiseAmount(0, 10)).toBe(0)
    expect(raised(9_999_999_999, 500)).toBe(59_999_999_994)
    for (const p of [0.1, 0.3, 0.7, 1.1, 2.3, 33.3]) expect(raiseAmount(1_000_000, p)).toBe(p * 10 * 1000) // no float dust
  })

  it('says how much of a gross raise reaches the pocket', () => {
    const c = compare(fromGross(30e6, input()), fromGross(raised(30e6, 10), input()))
    expect(keptPercent(c)).toBe(80.6) // 2.416.500 / 3.000.000 = 80,55%
    expect(raiseSentence('gross', 10, c)).toBe('Tăng 10% gross là 3.000.000đ, thực nhận tăng 2.416.500đ, tức 80,6% phần tăng.')
    // Below the tax threshold only insurance is taken: 89,5% is kept.
    const low = compare(fromGross(10e6, input()), fromGross(raised(10e6, 7.5), input()))
    expect(keptPercent(low)).toBe(89.5)
    expect(raiseSentence('gross', 7.5, low)).toBe('Tăng 7,5% gross là 750.000đ, thực nhận tăng 671.250đ, tức 89,5% phần tăng.')
    expect(percentText(80)).toBe('80%')
  })

  it('in the net direction, tells how much more gross a net raise needs', () => {
    const a = solve('net', 20e6, input())
    const b = solve('net', raised(20e6, 10), input())
    const c = compare(a, b)
    expect(raiseSentence('net', 10, c)).toBe(`Tăng 10% net là ${c.net.toLocaleString('vi-VN')}đ, gross phải tăng ${c.gross.toLocaleString('vi-VN')}đ: ${percentText(keptPercent(c) ?? 0)} phần tăng gross về túi.`)
  })
})

describe('a year', () => {
  it('is twelve ordinary months without a bonus', () => {
    const m = fromGross(30e6, input({ dependents: 1 }))
    const y = yearPlan(30e6, input({ dependents: 1 }), 0)
    expect(y.month).toEqual(m)
    expect(y.bonusMonth).toBeNull()
    expect(y).toMatchObject({ bonusNet: 0, gross: 360e6, net: m.net * 12, tax: m.tax * 12, insurance: m.insurance * 12, employerCost: m.employerCost * 12 })
  })

  it('pays the bonus in one month, taxed exactly as fromGross taxes it', () => {
    const base = input({ dependents: 1, region: 2, insured: 10e6 })
    const m = fromGross(30e6, base)
    const withBonus = fromGross(30e6, { ...base, bonus: 45e6 })
    const y = yearPlan(30e6, base, 45e6)
    expect(y.bonusMonth).toEqual(withBonus)
    expect(y.bonusNet).toBe(withBonus.net - m.net)
    expect(y.net).toBe(m.net * 11 + withBonus.net)
    expect(y.tax).toBe(m.tax * 11 + withBonus.tax)
    expect(y.insurance).toBe(m.insurance * 12) // no insurance on a bonus
    expect(y.gross).toBe(30e6 * 12 + 45e6)
    expect(y.employerCost).toBe(m.employerCost * 11 + withBonus.employerCost)
    expect(y.net + y.tax + y.insurance).toBe(y.gross)
  })

  it('ignores a bonus already sitting in the input: the months are ordinary', () => {
    const y = yearPlan(30e6, input({ bonus: 99e6 }), 10e6)
    expect(y.month).toEqual(fromGross(30e6, input()))
    expect(y.bonusMonth).toEqual(fromGross(30e6, input({ bonus: 10e6 })))
  })

  it('survives zero and huge salaries', () => {
    expect(yearPlan(0, input(), 0)).toMatchObject({ gross: 0, net: 0, tax: 0, insurance: 0, employerCost: 0 })
    const y = yearPlan(9_999_999_999, input(), 9_999_999_999)
    expect(Number.isSafeInteger(y.net)).toBe(true)
    expect(y.net + y.tax + y.insurance).toBe(y.gross)
  })
})

describe('per day and per hour', () => {
  it('divides a month and rounds to the đồng', () => {
    const m = fromGross(30e6, input()) // net 26.215.000
    expect(rates(m, 22)).toEqual({ days: 22, hours: 176, grossDay: 1_363_636, netDay: 1_191_591, grossHour: 170_455, netHour: 148_949 })
    expect(rates(m, 26)).toEqual({ days: 26, hours: 208, grossDay: 1_153_846, netDay: 1_008_269, grossHour: 144_231, netHour: 126_034 })
    expect(rates({ gross: 11, net: 33 }, 22)).toMatchObject({ grossDay: 1, netDay: 2 }) // 0,5 rounds up
  })

  it('handles zero pay, zero days and huge pay', () => {
    expect(rates({ gross: 0, net: 0 }, 22)).toMatchObject({ grossDay: 0, netDay: 0, grossHour: 0, netHour: 0 })
    expect(rates({ gross: 30e6, net: 26e6 }, 0)).toMatchObject({ grossDay: 0, netHour: 0 })
    expect(rates({ gross: 9_999_999_999, net: 6_500_000_000 }, 26).grossHour).toBe(48_076_923)
  })
})

describe('text summary', () => {
  it('lists the month and the settings', () => {
    const result = fromGross(30e6, input({ dependents: 1 }))
    expect(summaryText({ direction: 'gross', result, input: input({ dependents: 1 }) })).toBe([
      'Lương gross: 30.000.000đ/tháng',
      'Bảo hiểm: −3.150.000đ (BHXH 2.400.000đ, BHYT 450.000đ, BHTN 300.000đ)',
      'Thuế TNCN: −257.500đ',
      'Thực nhận (net): 26.592.500đ',
      'Người phụ thuộc: 1 · Vùng I · Quy định: Từ 2027',
      '',
      'Số tham khảo, tính theo từng tháng, chưa phải quyết toán thuế cuối năm.',
    ].join('\n'))
  })

  it('adds the bonus, the insured salary and the comparison', () => {
    const settings = input({ region: 3, rules: RULES[1], insured: 6e6, bonus: 10e6 })
    const result = fromGross(30e6, settings)
    const month = fromGross(30e6, { ...settings, bonus: 0 })
    const comparison = compare(month, fromGross(33e6, { ...settings, bonus: 0 }))
    const text = summaryText({ direction: 'gross', result, input: settings, versus: { comparison, raise: 10 } })
    expect(text).toContain('Thưởng trong tháng: 10.000.000đ')
    expect(text).toContain('Người phụ thuộc: 0 · Vùng IV · Quy định: Nửa cuối 2026')
    expect(text).toContain('Lương đóng bảo hiểm: 6.000.000đ')
    expect(text).toContain(`Tăng 10%: gross 33.000.000đ, net ${comparison.b.net.toLocaleString('vi-VN')}đ (không tính thưởng)`)
    expect(text).toContain(`So với hiện tại: mỗi tháng thực nhận thêm ${comparison.net.toLocaleString('vi-VN')}đ`)
    expect(text).toContain('Tăng 10% gross là 3.000.000đ')
    expect(summaryText({ direction: 'gross', result: month, input: settings, versus: { comparison, raise: null } })).toContain('Mức so sánh: gross 33.000.000đ')
  })
})

describe('share link', () => {
  const state = (over: Partial<LinkState> = {}): LinkState => ({
    direction: 'gross', amount: 30e6, dependents: 0, region: 0, rulesFrom: null, insured: null, bonus: null, versus: null, raise: null, yearBonus: null, days: 22, ...over,
  })

  it('reads the old links exactly as before', () => {
    expect(readSalaryLink('?gross=30000000')).toEqual(state())
    expect(readSalaryLink('?net=25000000&npt=2')).toEqual(state({ direction: 'net', amount: 25e6, dependents: 2 }))
    expect(readSalaryLink('?net=25000000&gross=30000000')?.direction).toBe('net')
    expect(readSalaryLink('?gross=30000000&npt=21')?.dependents).toBe(0)
    expect(readSalaryLink('?gross=30000000&npt=1.5')?.dependents).toBe(0)
    for (const bad of ['', '?', '?gross=', '?gross=30tr', '?gross=12345', '?gross=123456789012', '?gross=-30000000', '?gross=3e7', '?gross=30000000.5', '?net=&gross=30000000', '?npt=2', '?gross=%3Cscript%3E']) {
      expect(readSalaryLink(bad)).toBeNull()
    }
  })

  it('round-trips a whole state', () => {
    const full = state({ dependents: 3, region: 2, rulesFrom: RULES[1].from, insured: 6e6, bonus: 10e6, versus: 35e6, yearBonus: 30e6, days: 26 })
    const query = salaryQuery(full)
    expect(query).toBe('gross=30000000&npt=3&vung=3&ky=2026-07-01&bh=6000000&thuong=10000000&vs=35000000&t13=30000000&ngay=26')
    expect(readSalaryLink(`?${query}`)).toEqual(full)
    const raise = state({ direction: 'net', amount: 25e6, raise: 7.5, rulesFrom: RULES[0].from })
    expect(salaryQuery(raise)).toBe('net=25000000&ky=2027-01-01&tang=7.5')
    expect(readSalaryLink(`?${salaryQuery(raise)}`)).toEqual(raise)
    expect(salaryQuery(state())).toBe('gross=30000000')
  })

  it('a raise wins over a typed second amount, and a net link carries no bonus', () => {
    expect(readSalaryLink('?gross=30000000&tang=10&vs=99000000')).toMatchObject({ raise: 10, versus: null })
    expect(salaryQuery(state({ raise: 10, versus: 99e6 }))).toBe('gross=30000000&tang=10')
    expect(readSalaryLink('?net=25000000&thuong=5000000')?.bonus).toBeNull()
    expect(salaryQuery(state({ direction: 'net', bonus: 5e6 }))).toBe('net=30000000')
  })

  it('drops every hostile or malformed extra and keeps the rest', () => {
    const q = '?gross=30000000&vung=9&ky=2027-01-01%27--&bh=<img src=x>&thuong=-1&vs=1e9&tang=9999&t13=999999999999&ngay=0&npt=abc&__proto__=1'
    expect(readSalaryLink(q)).toEqual(state())
    expect(readSalaryLink('?gross=30000000&vung=0')?.region).toBe(0)
    expect(readSalaryLink('?gross=30000000&vung=4')?.region).toBe(3)
    expect(readSalaryLink('?gross=30000000&vung=12')?.region).toBe(0)
    expect(readSalaryLink('?gross=30000000&ky=1999-01-01')?.rulesFrom).toBeNull()
    expect(readSalaryLink('?gross=30000000&tang=0')?.raise).toBeNull()
    expect(readSalaryLink('?gross=30000000&tang=7,5')?.raise).toBeNull()
    expect(readSalaryLink('?gross=30000000&tang=%2B10%25')?.raise).toBeNull()
    expect(readSalaryLink('?gross=30000000&vs=0&bh=00000&t13=')).toEqual(state())
    expect(readSalaryLink('?gross=30000000&ngay=26abc')?.days).toBe(22)
  })

  it('makes no link for an amount a link cannot carry', () => {
    expect(salaryQuery(state({ amount: 50_000 }))).toBeNull()
    expect(salaryQuery(state({ amount: 1e12 }))).toBeNull()
    expect(salaryQuery(state({ amount: 30e6 + 0.5 }))).toBeNull()
    expect(salaryQuery(state({ insured: 0.5, versus: -1, yearBonus: 1e13 }))).toBe('gross=30000000')
  })
})
