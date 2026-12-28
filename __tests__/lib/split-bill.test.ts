/**
 * @jest-environment node
 */
import {
  billText, decodeBill, emptyBill, encodeBill, parseMoney, sanitizeBill, settle, splitEqually, summarize, type Bill, type Transfer,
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
