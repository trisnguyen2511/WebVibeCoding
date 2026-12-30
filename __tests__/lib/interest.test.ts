import { MAX_MONEY, loan, loanTable, monthsText, readAmount, readRate, realRate, savings, type LoanInput } from '@/lib/interest'

describe('reading what people type', () => {
  it('reads amounts the way they are said', () => {
    const cases: [string, number | null][] = [
      ['500', 500_000_000], ['500tr', 500_000_000], ['1,5', 1_500_000], ['22tr5', 22_500_000], ['500 triệu', 500_000_000], ['1.250.000.000', 1_250_000_000],
      ['2 tỷ', 2_000_000_000], ['2tỷ', 2_000_000_000], ['1 tỷ 2', 1_200_000_000], ['1 tỷ 250', 1_250_000_000], ['1,25 tỷ', 1_250_000_000], ['3 ty', 3_000_000_000], ['1000 tỷ', MAX_MONEY],
      ['', null], ['abc', null], ['0', null], ['-5tr', null], ['1,5 tỷ 2', null], ['1001 tỷ', null], ['0 tỷ', null],
    ]
    for (const [text, want] of cases) expect([text, readAmount(text)]).toEqual([text, want])
  })

  it('reads a yearly rate with a comma or a dot', () => {
    const cases: [string, number | null][] = [['7,5', 7.5], ['7.5', 7.5], ['12', 12], ['0', 0], ['6.25%', 6.25], ['8 %/năm', 8], ['100', 100], ['101', null], ['', null], ['abc', null], ['-1', null], ['1e2', null]]
    for (const [text, want] of cases) expect([text, readRate(text)]).toEqual([text, want])
  })
})

describe('savings', () => {
  const base = { principal: 100_000_000, monthly: 0, rate: 6, months: 12, every: 0 }

  it('pays plain interest when it is collected at the end', () => {
    expect(savings(base)).toMatchObject({ deposited: 100_000_000, interest: 6_000_000, final: 106_000_000 })
    expect(savings({ ...base, months: 6 }).interest).toBe(3_000_000)
  })

  it('compounds when interest joins the balance', () => {
    expect(savings({ ...base, every: 1 }).final).toBe(Math.round(100_000_000 * 1.005 ** 12))
    expect(savings({ ...base, every: 6 }).final).toBe(Math.round(100_000_000 * 1.03 ** 2))
    // Rolling a 12-month term over for three years.
    expect(savings({ ...base, months: 36, every: 12 }).final).toBe(Math.round(100_000_000 * 1.06 ** 3))
  })

  it('adds the monthly deposit from the second month on', () => {
    const s = savings({ principal: 1_000_000, monthly: 1_000_000, rate: 0, months: 12, every: 1 })
    expect(s).toMatchObject({ deposited: 12_000_000, interest: 0, final: 12_000_000 })
    const grown = savings({ principal: 1_000_000, monthly: 1_000_000, rate: 6, months: 12, every: 1 })
    // An annuity-due of 12 payments at 0.5% a month.
    expect(grown.final).toBe(Math.round((1_000_000 * (1.005 ** 12 - 1)) / 0.005 * 1.005))
  })

  it('keeps a row per month that always adds up', () => {
    const s = savings({ principal: 50_000_000, monthly: 2_000_000, rate: 5.5, months: 30, every: 3 })
    expect(s.rows).toHaveLength(30)
    for (const r of s.rows) expect(Math.abs(r.balance - r.deposited - r.interest)).toBeLessThanOrEqual(1)
    expect(s.rows[29]).toMatchObject({ balance: s.final, deposited: s.deposited })
    for (let k = 1; k < s.rows.length; k++) expect(s.rows[k].balance).toBeGreaterThan(s.rows[k - 1].balance)
  })
})

describe('loan', () => {
  const base: LoanInput = { principal: 100_000_000, months: 12, rate: 12, method: 'annuity', introMonths: 0, laterRate: 0 }
  const settled = (input: LoanInput) => {
    const l = loan(input)
    expect(l.rows).toHaveLength(input.months)
    expect(l.rows[input.months - 1].balance).toBe(0)
    expect(l.rows.reduce((sum, r) => sum + r.principal, 0)).toBe(input.principal)
    expect(l.totalPaid).toBe(l.rows.reduce((sum, r) => sum + r.payment, 0))
    for (const r of l.rows) expect(r.principal >= 0 && r.interest >= 0 && r.balance >= 0 && r.payment === r.principal + r.interest).toBe(true)
    return l
  }

  it('equal payments: the textbook figure, the same every month', () => {
    const l = settled(base)
    expect(l.rows[0].payment).toBe(8_884_879)
    for (const r of l.rows.slice(0, 11)) expect(r.payment).toBe(8_884_879)
    expect(Math.abs(l.rows[11].payment - 8_884_879)).toBeLessThan(20)
    expect(Math.abs(l.totalInterest - 6_618_546)).toBeLessThan(20)
    expect(l.realRate).toBeCloseTo(12, 3)
  })

  it('equal principal: interest falls with the balance', () => {
    const l = settled({ ...base, method: 'declining' })
    expect(l.rows[0]).toMatchObject({ principal: 8_333_333, interest: 1_000_000, payment: 9_333_333 })
    expect(Math.abs(l.totalInterest - 6_500_000)).toBeLessThan(12)
    for (let k = 1; k < 12; k++) expect(l.rows[k].interest).toBeLessThan(l.rows[k - 1].interest)
    expect(l.realRate).toBeCloseTo(12, 2)
  })

  it('flat rate: nearly twice as dear as it sounds', () => {
    const l = settled({ ...base, method: 'flat' })
    expect(l.totalInterest).toBe(12_000_000)
    for (const r of l.rows) expect(r.interest).toBe(1_000_000)
    expect(l.realRate).toBeGreaterThan(21)
    expect(l.realRate).toBeLessThan(22)
  })

  it('resets the payment when the opening rate ends', () => {
    const l = settled({ principal: 1_000_000_000, months: 240, rate: 6, method: 'annuity', introMonths: 12, laterRate: 11 })
    expect(l.rows[0].payment).toBe(l.rows[11].payment)
    expect(l.rows[12].payment).toBeGreaterThan(l.rows[11].payment * 1.3)
    expect(l.rows[12].payment).toBe(l.rows[200].payment)
    // Interest the month after the change is on the balance then, at the new rate.
    expect(l.rows[12].interest).toBe(Math.round((l.rows[11].balance * 11) / 100 / 12))
    const same = settled({ principal: 1_000_000_000, months: 240, rate: 6, method: 'annuity', introMonths: 12, laterRate: 6 })
    expect(Math.abs(same.rows[12].payment - same.rows[0].payment)).toBeLessThan(5)
  })

  it('handles the edges: no interest, one month, a tiny loan, forty years', () => {
    expect(settled({ ...base, rate: 0 }).totalInterest).toBe(0)
    expect(settled({ ...base, rate: 0 }).rows[0].payment).toBe(8_333_333)
    expect(settled({ ...base, months: 1 }).rows[0]).toMatchObject({ principal: 100_000_000, interest: 1_000_000 })
    settled({ ...base, principal: 7, months: 12 })
    settled({ ...base, principal: 1, months: 24, method: 'declining' })
    settled({ ...base, principal: 5_000_000_000, months: 480, rate: 9.5 })
    settled({ ...base, months: 36, method: 'flat', introMonths: 6, laterRate: 30 })
    settled({ ...base, months: 12, introMonths: 30, laterRate: 20 })
  })
})

it('finds the yearly rate a stream of payments really costs', () => {
  expect(realRate(100, [110])).toBeCloseTo(120, 6)
  expect(realRate(1200, Array.from({ length: 12 }, () => 100))).toBe(0)
  expect(realRate(1200, Array.from({ length: 12 }, () => 90))).toBe(0)
})

it('writes the schedule for a spreadsheet and says months as years', () => {
  const table = loanTable(loan({ principal: 12_000_000, months: 2, rate: 12, method: 'declining', introMonths: 0, laterRate: 0 }).rows)
  expect(table).toBe('Tháng\tTrả trong tháng\tGốc\tLãi\tCòn nợ\n1\t6120000\t6000000\t120000\t6000000\n2\t6060000\t6000000\t60000\t0')
  expect([6, 12, 18, 60, 0].map(monthsText)).toEqual(['6 tháng', '1 năm', '1 năm 6 tháng', '5 năm', '0 tháng'])
})
