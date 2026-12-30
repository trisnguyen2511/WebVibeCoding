/**
 * @jest-environment node
 */
import {
  applyExtras, billText, decodeBill, emptyBill, encodeBill, expenseParts, extrasFormula, parseMoney, parsePercent, reminderText, sanitizeBill,
  settle, splitByShares, splitEqually, splitExact, summarize, totalSpent, type Bill, type Transfer,
} from '@/lib/split-bill'

const bill: Bill = {
  ...emptyBill('Đà Lạt'),
  members: [{ id: 'a', name: 'An', bin: '970436', account: '0123456789' }, { id: 'b', name: 'Bình' }, { id: 'c', name: 'Chi' }],
  expenses: [
    { id: '1', title: 'Lẩu', amount: 600_000, payerId: 'a', sharedBy: ['a', 'b', 'c'] },
    { id: '2', title: 'Grab', amount: 100_000, payerId: 'b', sharedBy: ['b', 'c'] },
  ],
  paid: [],
}

const apply = (balances: { id: string; balance: number }[], transfers: Transfer[]) => {
  const m = new Map(balances.map((b) => [b.id, b.balance]))
  for (const t of transfers) {
    m.set(t.from, m.get(t.from)! + t.amount)
    m.set(t.to, m.get(t.to)! - t.amount)
  }
  return Array.from(m.values())
}

describe('parseMoney', () => {
  it.each([
    ['150k', 150_000], ['150', 150_000], ['1.250.000', 1_250_000], ['1,250,000đ', 1_250_000], ['35000', 35_000],
    ['1tr', 1_000_000], ['1tr2', 1_200_000], ['1tr25', 1_250_000], ['1.5tr', 1_500_000], ['2,5k', 2_500],
    ['120k + 35k', 155_000], ['2 củ', 2_000_000], ['500đ', 500], ['1000', 1_000],
  ])('%s → %d', (input, want) => expect(parseMoney(input)).toBe(want))
  it.each(['', '0', 'abc', '-5k', '1k2', '1.2.3k', '12+', '99999999999'])('rejects %p', (input) => expect(parseMoney(input)).toBeNull())
})

describe('balances', () => {
  it('splits without losing a đồng', () => {
    const s = splitEqually(100_000, ['a', 'b', 'c'])
    expect(s).toEqual({ a: 33_334, b: 33_333, c: 33_333 })
  })

  it('works out who owes what', () => {
    const rows = summarize(bill)
    expect(rows.map((r) => r.balance)).toEqual([400_000, -150_000, -250_000])
    expect(settle(rows)).toHaveLength(2)
  })

  it('a recorded transfer closes the debt, and new expenses reopen it', () => {
    const [first] = settle(summarize(bill))
    const after = { ...bill, paid: [first] }
    expect(settle(summarize(after))).toHaveLength(1)
    const all = { ...bill, paid: settle(summarize(bill)) }
    expect(settle(summarize(all))).toEqual([])
    expect(billText(all)).toContain('không ai nợ ai')
  })
})

describe('settle', () => {
  it('finds the plan greedy misses (two separate groups → 3 transfers, not 4)', () => {
    const b = [['a', 10], ['b', -10], ['c', 7], ['d', 5], ['e', -12]].map(([id, v]) => ({ id: id as string, balance: v as number }))
    const t = settle(b)
    expect(t).toHaveLength(3)
    expect(apply(b, t).every((v) => v === 0)).toBe(true)
  })

  it('always settles everyone with at most n − 1 positive transfers', () => {
    let seed = 7
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let round = 0; round < 60; round++) {
      const n = 2 + rnd(round % 10 === 0 ? 25 : 11)
      const vals = Array.from({ length: n - 1 }, () => rnd(9) - 4)
      vals.push(-vals.reduce((a, b) => a + b, 0))
      const b = vals.map((v, i) => ({ id: `p${i}`, balance: v * 1000 }))
      const t = settle(b)
      const open = b.filter((x) => x.balance !== 0).length
      expect(t.length).toBeLessThanOrEqual(Math.max(0, open - 1))
      expect(t.every((x) => x.amount > 0 && x.from !== x.to)).toBe(true)
      expect(apply(b, t).every((v) => v === 0)).toBe(true)
    }
  })
})

describe('sharing', () => {
  it('survives the round trip through a link', () => {
    const back = decodeBill(encodeBill({ ...bill, paid: [{ from: 'c', to: 'a', amount: 50_000 }] }))!
    expect(back.title).toBe('Đà Lạt')
    expect(back.members.map((m) => m.name)).toEqual(['An', 'Bình', 'Chi'])
    expect(back.members[0]).toMatchObject({ bin: '970436', account: '0123456789' })
    expect(summarize(back).map((r) => r.balance)).toEqual([350_000, -150_000, -200_000])
  })

  it('rejects junk and drops invalid parts', () => {
    expect(decodeBill('%%%')).toBeNull()
    expect(decodeBill(btoa('{"a":1}'))).toBeNull()
    expect(sanitizeBill(null)).toBeNull()
    const s = sanitizeBill({
      members: [{ id: 'a', name: 'A', bin: '111111', account: '1' }, { id: 'a', name: 'dup' }, 5],
      expenses: [{ amount: -1, payerId: 'a', sharedBy: ['a'] }, { amount: 10, payerId: 'zz', sharedBy: ['a'] }, { amount: 10, payerId: 'a', sharedBy: ['zz'] }],
      paid: [{ from: 'a', to: 'a', amount: 5 }],
    })!
    expect(s.members).toEqual([{ id: 'a', name: 'A' }])
    expect(s.expenses).toEqual([])
    expect(s.paid).toEqual([])
  })
})

const sum = (parts: Record<string, number> | null) => Object.values(parts ?? {}).reduce((a, b) => a + b, 0)

describe('chia theo phần', () => {
  it('pays in proportion to the parts', () => {
    expect(splitByShares(300_000, [['a', 2], ['b', 1]])).toEqual({ a: 200_000, b: 100_000 })
  })

  it('hands the leftover đồng to the first people listed, one each, like splitEqually', () => {
    expect(splitByShares(100_000, [['a', 1], ['b', 1], ['c', 1]])).toEqual(splitEqually(100_000, ['a', 'b', 'c']))
    // 100.000 over 2+1+1+3 = 7 parts → 28.571,4 / 14.285,7 / 14.285,7 / 42.857,1: two đồng left over
    expect(splitByShares(100_000, [['a', 2], ['b', 1], ['c', 1], ['d', 3]])).toEqual({ a: 28_572, b: 14_286, c: 14_285, d: 42_857 })
  })

  it('someone with zero parts pays nothing and never gets a leftover đồng', () => {
    expect(splitByShares(100_000, [['a', 0], ['b', 1], ['c', 2]])).toEqual({ a: 0, b: 33_334, c: 66_666 })
    expect(splitByShares(10, [['a', 0], ['b', 0], ['c', 3]])).toEqual({ a: 0, b: 0, c: 10 })
  })

  it('one person takes it all; a 1đ expense stays 1đ', () => {
    expect(splitByShares(123_457, [['a', 5]])).toEqual({ a: 123_457 })
    expect(splitByShares(1, [['a', 1], ['b', 2], ['c', 3]])).toEqual({ a: 1, b: 0, c: 0 })
    expect(splitEqually(1, ['a', 'b', 'c'])).toEqual({ a: 1, b: 0, c: 0 })
  })

  it('refuses when nobody has a part, or a part is not a whole number', () => {
    expect(splitByShares(100, [['a', 0], ['b', 0]])).toBeNull()
    expect(splitByShares(100, [])).toBeNull()
    expect(splitByShares(100, [['a', 1.5], ['b', 1]])).toBeNull()
    expect(splitByShares(100, [['a', -1], ['b', 3]])).toBeNull()
  })

  it('always adds up to the đồng, even at the largest amount', () => {
    let seed = 11
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let round = 0; round < 300; round++) {
      const amount = round % 7 === 0 ? 9_999_999_999 - rnd(1000) : 1 + rnd(5_000_000)
      const shares = Array.from({ length: 1 + rnd(30) }, (_, i): [string, number] => [`p${i}`, rnd(100)])
      const parts = splitByShares(amount, shares)
      if (shares.every(([, w]) => w === 0)) { expect(parts).toBeNull(); continue }
      expect(sum(parts)).toBe(amount)
      expect(Object.values(parts!).every((v) => Number.isInteger(v) && v >= 0)).toBe(true)
      shares.forEach(([id, w]) => { if (w === 0) expect(parts![id]).toBe(0) })
    }
  })
})

describe('số tiền riêng', () => {
  it('fixed amounts first, the others share the rest equally', () => {
    expect(splitExact(500_000, ['a', 'b', 'c'], { a: 200_000 })).toEqual({ a: 200_000, b: 150_000, c: 150_000 })
    expect(splitExact(100_000, ['a', 'b', 'c', 'd'], { b: 1 })).toEqual({ a: 33_333, b: 1, c: 33_333, d: 33_333 })
    // leftover đồng go to the first of the people who share
    expect(splitExact(100_001, ['a', 'b', 'c'], { a: 0 })).toEqual({ a: 0, b: 50_001, c: 50_000 })
  })

  it('exact amounts that add up to the total leave nothing for the others', () => {
    expect(splitExact(300_000, ['a', 'b', 'c'], { a: 100_000, b: 200_000 })).toEqual({ a: 100_000, b: 200_000, c: 0 })
    expect(splitExact(300_000, ['a', 'b'], { a: 100_000, b: 200_000 })).toEqual({ a: 100_000, b: 200_000 })
    expect(splitExact(1, ['a', 'b'], { b: 1 })).toEqual({ a: 0, b: 1 })
    expect(splitExact(1, ['a'], { a: 1 })).toEqual({ a: 1 })
  })

  it('refuses amounts that exceed the expense, or that leave money nobody pays', () => {
    expect(splitExact(300_000, ['a', 'b', 'c'], { a: 300_001 })).toBeNull()
    expect(splitExact(300_000, ['a', 'b', 'c'], { a: 200_000, b: 100_001 })).toBeNull()
    expect(splitExact(300_000, ['a', 'b'], { a: 100_000, b: 100_000 })).toBeNull()
    expect(splitExact(300_000, ['a', 'b'], { a: -1 })).toBeNull()
    expect(splitExact(300_000, ['a', 'b'], { a: 0.5 })).toBeNull()
  })

  it('ignores amounts for people who are not sharing', () => {
    expect(splitExact(100, ['a', 'b'], { zz: 999 })).toEqual({ a: 50, b: 50 })
  })
})

describe('expenseParts & balances with uneven splits', () => {
  it('picks the right rule and always adds up', () => {
    expect(expenseParts({ amount: 90, sharedBy: ['a', 'b'] })).toEqual({ a: 45, b: 45 })
    expect(expenseParts({ amount: 90, sharedBy: ['a', 'b'], shares: { a: 2, b: 1 } })).toEqual({ a: 60, b: 30 })
    expect(expenseParts({ amount: 90, sharedBy: ['a', 'b'], exact: { a: 80 } })).toEqual({ a: 80, b: 10 })
    // broken data falls back to an equal split rather than losing money
    expect(expenseParts({ amount: 90, sharedBy: ['a', 'b'], exact: { a: 100 } })).toEqual({ a: 45, b: 45 })
    expect(expenseParts({ amount: 90, sharedBy: ['a', 'b'], shares: { a: 0, b: 0 } })).toEqual({ a: 45, b: 45 })
  })

  it('balances still cancel out to zero', () => {
    const b: Bill = {
      ...bill,
      expenses: [
        { id: '1', title: 'Lẩu', amount: 1_000_001, payerId: 'a', sharedBy: ['a', 'b', 'c'], shares: { a: 2, b: 1, c: 4 } },
        { id: '2', title: 'Bia', amount: 350_000, payerId: 'b', sharedBy: ['a', 'b', 'c'], exact: { a: 0, c: 99_999 } },
      ],
    }
    const rows = summarize(b)
    expect(rows.reduce((s, r) => s + r.balance, 0)).toBe(0)
    expect(rows.reduce((s, r) => s + r.share, 0)).toBe(totalSpent(b))
    expect(rows.map((r) => r.share)).toEqual([285_715, 142_857 + 250_001, 571_429 + 99_999])
    const t = settle(rows)
    expect(apply(rows, t).every((v) => v === 0)).toBe(true)
  })
})

describe('phí dịch vụ, VAT, giảm giá', () => {
  it('adds service charge then VAT on top, rounded once at the end', () => {
    expect(applyExtras({ subtotal: 450_000, servicePct: 5, vatPct: 8 })).toBe(510_300)
    expect(extrasFormula({ subtotal: 450_000, servicePct: 5, vatPct: 8 })).toBe('450.000 + 5% phục vụ + 8% VAT')
    expect(applyExtras({ subtotal: 333_333, servicePct: 5, vatPct: 8 })).toBe(378_000) // 377.999,622
    expect(applyExtras({ subtotal: 10, servicePct: 5, vatPct: 10 })).toBe(12) // 11,55
    // 190 × 1,05 = 199,5 → ×1,1 = 219,45 → 219, where rounding each step gives 200 × 1,1 = 220
    expect(applyExtras({ subtotal: 190, servicePct: 5, vatPct: 10 })).toBe(219)
  })

  it('a half đồng rounds up, exactly', () => {
    expect(applyExtras({ subtotal: 450_010, servicePct: 5 })).toBe(472_511) // 472.510,5
    expect(applyExtras({ subtotal: 9_000_000_010, servicePct: 5 })).toBe(9_450_000_011) // …010,5 — beyond what a float keeps
  })

  it('discount percent comes off first, discount in đồng at the very end', () => {
    expect(applyExtras({ subtotal: 1_000_000, discountPct: 10, servicePct: 5, vatPct: 8 })).toBe(1_020_600)
    expect(applyExtras({ subtotal: 1_000_000, vatPct: 8, discountAmount: 50_000 })).toBe(1_030_000)
    expect(extrasFormula({ subtotal: 1_000_000, discountPct: 7.5, servicePct: 5, vatPct: 8, discountAmount: 50_000 })).toBe('1.000.000 − 7,5% + 5% phục vụ + 8% VAT − 50.000')
    expect(applyExtras({ subtotal: 200_000, discountPct: 7.5 })).toBe(185_000)
  })

  it('refuses a result that is not a payable amount', () => {
    expect(applyExtras({ subtotal: 100_000, discountPct: 100 })).toBeNull()
    expect(applyExtras({ subtotal: 100_000, discountAmount: 100_000 })).toBeNull()
    expect(applyExtras({ subtotal: 100_000, discountAmount: 150_000 })).toBeNull()
    expect(applyExtras({ subtotal: 9_999_999_999, vatPct: 10 })).toBeNull()
    expect(applyExtras({ subtotal: 100_000 })).toBe(100_000)
  })

  it('reads percents the way people type them', () => {
    expect(parsePercent('5')).toBe(5)
    expect(parsePercent(' 7,5 % ')).toBe(7.5)
    expect(parsePercent('8.25')).toBe(8.25)
    expect(parsePercent('')).toBe(0)
    expect(parsePercent('100')).toBe(100)
    for (const bad of ['101', '-5', 'abc', '5.123', '1e2', '5%%']) expect(parsePercent(bad)).toBeNull()
  })
})

describe('nhắc nợ', () => {
  const t: Transfer = { from: 'b', to: 'a', amount: 185_000 }
  it('one transfer, with the receiver’s account when it is known', () => {
    expect(reminderText({ ...bill, title: 'Tất niên 30/12' }, t)).toBe('Bình ơi, tiền Tất niên 30/12 bạn chuyển An 185.000đ nha.\nSTK An: Vietcombank 0123456789\nCảm ơn bạn!')
  })
  it('no account, no title', () => {
    expect(reminderText({ ...bill, title: '' }, { from: 'c', to: 'b', amount: 1 })).toBe('Chi ơi, bạn chuyển Bình 1đ nha.\nCảm ơn bạn!')
  })
  it('the whole settlement lists each receiving account once', () => {
    const text = billText(bill)
    expect(text.split('\n')).toEqual([
      'Đà Lạt: tổng 700.000đ, 3 người',
      '• Chi trả An 250.000đ',
      '• Bình trả An 150.000đ',
      '',
      'Tài khoản nhận:',
      '• An: Vietcombank 0123456789',
      '',
      'Mọi người chuyển giúp nha, cảm ơn cả nhà!',
    ])
    const noAccount = billText({ ...bill, members: bill.members.map(({ id, name }) => ({ id, name })) })
    expect(noAccount).not.toContain('Tài khoản nhận')
    expect(noAccount).toContain('• Chi trả An 250.000đ')
  })
})

// Written by the app BEFORE uneven splits and fees existed. These must keep opening exactly the same.
const OLD_LINK = 'WzEsIlThuqV0IG5pw6puIDMwLzEyIixbWyJBbiIsIjk3MDQzNiIsIjAxMjM0NTY3ODkiXSxbIkLDrG5oIl0sWyJDaGkiXSxbIkTFqW5nIE5ndXnhu4VuIl1dLFtbIkzhuql1IG7GsOG7m25nIiwxMDAwMDAxLDAsMF0sWyJCaWEiLDM1MDAwMCwxLFsxLDIsM11dLFsiIiwxMDAwMDAsMyxbMCwzXV1dLFtbMiwwLDUwMDAwXV1d'
const OLD_STORE = '{"bills":[{"id":"tatnien1","title":"Tất niên 30/12","updatedAt":1798600000000,"members":[{"id":"a","name":"An","bin":"970436","account":"0123456789"},{"id":"b","name":"Bình"},{"id":"c","name":"Chi"},{"id":"d","name":"Dũng Nguyễn"}],"expenses":[{"id":"e1","title":"Lẩu nướng","amount":1000001,"payerId":"a","sharedBy":["a","b","c","d"]},{"id":"e2","title":"Bia","amount":350000,"payerId":"b","sharedBy":["b","c","d"]},{"id":"e3","title":"","amount":100000,"payerId":"d","sharedBy":["a","d"]}],"paid":[{"from":"c","to":"a","amount":50000}]}],"currentId":"tatnien1"}'

describe('data from before uneven splits', () => {
  it('a stored session comes back byte for byte', () => {
    const stored = JSON.parse(OLD_STORE) as { bills: unknown[] }
    const back = sanitizeBill(stored.bills[0])!
    expect(JSON.stringify({ bills: [back], currentId: 'tatnien1' })).toBe(OLD_STORE)
    expect(summarize(back)).toEqual([
      { id: 'a', spent: 1_000_001, share: 250_001 + 50_000, balance: 1_000_001 - 300_001 - 50_000 },
      { id: 'b', spent: 350_000, share: 250_000 + 116_667, balance: 350_000 - 366_667 },
      { id: 'c', spent: 0, share: 250_000 + 116_667, balance: -366_667 + 50_000 },
      { id: 'd', spent: 100_000, share: 250_000 + 116_666 + 50_000, balance: 100_000 - 416_666 },
    ])
  })

  it('an old link opens with the same people, expenses and balances', () => {
    const back = decodeBill(OLD_LINK)!
    expect(back.title).toBe('Tất niên 30/12')
    expect(back.members).toEqual([{ id: 'm0', name: 'An', bin: '970436', account: '0123456789' }, { id: 'm1', name: 'Bình' }, { id: 'm2', name: 'Chi' }, { id: 'm3', name: 'Dũng Nguyễn' }])
    expect(back.expenses.map(({ title, amount, payerId, sharedBy }) => ({ title, amount, payerId, sharedBy }))).toEqual([
      { title: 'Lẩu nướng', amount: 1_000_001, payerId: 'm0', sharedBy: ['m0', 'm1', 'm2', 'm3'] },
      { title: 'Bia', amount: 350_000, payerId: 'm1', sharedBy: ['m1', 'm2', 'm3'] },
      { title: '', amount: 100_000, payerId: 'm3', sharedBy: ['m0', 'm3'] },
    ])
    expect(back.expenses.every((e) => !('shares' in e) && !('exact' in e) && !('extras' in e))).toBe(true)
    expect(back.paid).toEqual([{ from: 'm2', to: 'm0', amount: 50_000 }])
    expect(summarize(back).map((r) => r.balance)).toEqual([650_000, -16_667, -316_667, -316_666])
  })

  it('a bill that uses nothing new still produces the very same link', () => {
    const stored = JSON.parse(OLD_STORE) as { bills: unknown[] }
    expect(encodeBill(sanitizeBill(stored.bills[0])!)).toBe(OLD_LINK)
  })
})

describe('uneven splits and fees in storage and links', () => {
  const rich: Bill = {
    ...bill,
    members: [...bill.members, { id: 'd', name: 'Dũng' }],
    expenses: [
      { id: '1', title: 'Lẩu', amount: 510_300, payerId: 'a', sharedBy: ['a', 'b', 'c', 'd'], shares: { a: 2, b: 1, c: 1, d: 3 }, extras: { subtotal: 450_000, servicePct: 5, vatPct: 8 } },
      { id: '2', title: 'Bia', amount: 350_000, payerId: 'b', sharedBy: ['b', 'c', 'd'], exact: { d: 0, c: 200_000 } },
      { id: '3', title: 'Karaoke', amount: 185_000, payerId: 'c', sharedBy: ['a', 'c'], shares: { a: 3, c: 1 }, extras: { subtotal: 200_000, discountPct: 7.5 } },
      { id: '4', title: 'Grab', amount: 100_000, payerId: 'd', sharedBy: ['a', 'b', 'c', 'd'] },
    ],
  }

  it('survives storage untouched', () => {
    const back = sanitizeBill(JSON.parse(JSON.stringify(rich)))!
    expect(back.expenses).toEqual(rich.expenses)
  })

  it('survives a link, with the same balances', () => {
    const back = decodeBill(encodeBill(rich))!
    expect(back.expenses.map((e) => e.amount)).toEqual([510_300, 350_000, 185_000, 100_000])
    expect(back.expenses[0]).toMatchObject({ shares: { m0: 2, m1: 1, m2: 1, m3: 3 }, extras: { subtotal: 450_000, servicePct: 5, vatPct: 8 } })
    expect(back.expenses[1]).toMatchObject({ sharedBy: ['m1', 'm2', 'm3'], exact: { m3: 0, m2: 200_000 } })
    expect(back.expenses[2]).toMatchObject({ shares: { m0: 3, m2: 1 }, extras: { subtotal: 200_000, discountPct: 7.5 } })
    expect('shares' in back.expenses[3] || 'exact' in back.expenses[3] || 'extras' in back.expenses[3]).toBe(false)
    expect(summarize(back).map((r) => [r.spent, r.share, r.balance])).toEqual(summarize(rich).map((r) => [r.spent, r.share, r.balance]))
    expect(summarize(back).reduce((s, r) => s + r.balance, 0)).toBe(0)
  })

  it('drops uneven parts that are not valid, keeping the expense as an equal split', () => {
    const s = sanitizeBill({
      members: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
      expenses: [
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], shares: { a: 2 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], shares: { a: 2, b: 0 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], shares: { a: 2, b: 1.5 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], shares: 'x', exact: { a: 101 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], exact: { a: 40, b: 40 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], exact: { a: '40' } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], exact: { zz: 40 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], extras: { subtotal: 90, vatPct: 8 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], extras: { subtotal: 100 } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], extras: { subtotal: 80, vatPct: 'x' } },
        { amount: 100, payerId: 'a', sharedBy: ['a', 'b'], shares: { a: 2, b: 1 }, exact: { a: 40 }, extras: { subtotal: 80, vatPct: 25 } },
      ],
    })!
    expect(s.expenses).toHaveLength(11)
    for (const e of s.expenses.slice(0, 10)) expect(Object.keys(e).sort()).toEqual(['amount', 'id', 'payerId', 'sharedBy', 'title'])
    expect(s.expenses[10]).toMatchObject({ shares: { a: 2, b: 1 }, extras: { subtotal: 80, vatPct: 25 } })
    expect('exact' in s.expenses[10]).toBe(false)
    expect(summarize(s).reduce((sum, r) => sum + r.balance, 0)).toBe(0)
  })
})
