import {
  DEFAULT_ROWS, MAX_ENVELOPES, MAX_ROWS, NAME_MAX, WISHES,
  addDenomination, currentName, emptyGame, finish, groupAmounts, isJackpot, manualAmounts, newTray, nextWish, openEnvelope, parseCount, peopleList, planRandom,
  randomSplit, resultText, sanitize, sealedCount, shortMoney, shuffle, startDraw, summarize, turnName, undoLast,
  type LiXi, type Split,
} from '@/lib/li-xi'

/** Small seeded generator so "random" tests give the same answer every run. */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
  }
}
const first = () => 0
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
const amountsOf = (s: Split): number[] => { if (!s.ok) throw new Error(s.error); return s.amounts }
const errorOf = (s: Split): string => { if (s.ok) throw new Error('expected a refusal'); return s.error }

describe('shortMoney / parseCount', () => {
  it('writes amounts the way people say them', () => {
    expect(shortMoney(50_000)).toBe('50k')
    expect(shortMoney(500_000)).toBe('500k')
    expect(shortMoney(1_000_000)).toBe('1tr')
    expect(shortMoney(1_500_000)).toBe('1tr5')
    expect(shortMoney(1_250_000)).toBe('1tr25')
    expect(shortMoney(2_050_000)).toBe('2tr05')
    expect(shortMoney(12_000_000)).toBe('12tr')
    expect(shortMoney(1_234_000)).toBe('1234k')
    expect(shortMoney(1_500)).toBe('1.500đ')
    expect(shortMoney(500)).toBe('500đ')
  })

  it('reads a count only from plain positive numbers', () => {
    expect(parseCount(' 7 ')).toBe(7)
    expect(parseCount('100')).toBe(100)
    expect(parseCount('0')).toBeNull()
    expect(parseCount('')).toBeNull()
    expect(parseCount('2.5')).toBeNull()
    expect(parseCount('-3')).toBeNull()
    expect(parseCount('ba')).toBeNull()
  })
})

describe('peopleList / turnName', () => {
  it('splits on commas and new lines, trims, keeps accents', () => {
    expect(peopleList('Bé Na,  Bin\nChị  Hai ; Cậu Út\r\n')).toEqual(['Bé Na', 'Bin', 'Chị Hai', 'Cậu Út'])
    expect(peopleList('')).toEqual([])
    expect(peopleList(' , \n ,, ')).toEqual([])
  })

  it('numbers repeated names and cuts very long ones', () => {
    expect(peopleList('An, an, AN, Bình')).toEqual(['An', 'an (2)', 'AN (3)', 'Bình'])
    const long = peopleList('x'.repeat(200))[0]
    expect(Array.from(long)).toHaveLength(NAME_MAX)
  })

  it('never returns more names than a tray can hold', () => {
    const many = Array.from({ length: 500 }, (_, i) => `N${i}`).join(',')
    expect(peopleList(many)).toHaveLength(MAX_ENVELOPES)
    expect(peopleList('a,'.repeat(100_000)).length).toBeLessThanOrEqual(MAX_ENVELOPES)
  })

  it('goes round the names, or counts when there are none', () => {
    expect(turnName(['Na', 'Bin'], 0)).toBe('Na')
    expect(turnName(['Na', 'Bin'], 1)).toBe('Bin')
    expect(turnName(['Na', 'Bin'], 2)).toBe('Na')
    expect(turnName([], 0)).toBe('Người thứ 1')
    expect(turnName([], 9)).toBe('Người thứ 10')
  })
})

describe('manualAmounts', () => {
  it('expands rows of count × amount', () => {
    const amounts = amountsOf(manualAmounts(DEFAULT_ROWS))
    expect(amounts).toEqual([500_000, 200_000, 200_000, 50_000, 50_000, 50_000, 50_000, 50_000, 50_000, 50_000])
    expect(sum(amounts)).toBe(1_250_000)
  })

  it('understands the money shorthands of Chia Tiền', () => {
    expect(amountsOf(manualAmounts([{ count: '1', amount: '2tr' }, { count: '1', amount: '1tr5' }, { count: '1', amount: '20.000' }, { count: '1', amount: '50' }])))
      .toEqual([2_000_000, 1_500_000, 20_000, 50_000])
  })

  it('skips rows left empty but refuses half-filled or unreadable ones', () => {
    expect(amountsOf(manualAmounts([{ count: '', amount: '' }, { count: '2', amount: '10k' }]))).toEqual([10_000, 10_000])
    expect(errorOf(manualAmounts([{ count: '2', amount: '' }]))).toMatch(/Dòng 1.*mệnh giá/)
    expect(errorOf(manualAmounts([{ count: '1', amount: '10k' }, { count: '', amount: '50k' }]))).toMatch(/Dòng 2.*số bao/)
    expect(errorOf(manualAmounts([{ count: '0', amount: '50k' }]))).toMatch(/số bao/)
    expect(errorOf(manualAmounts([{ count: '1', amount: 'năm chục' }]))).toMatch(/mệnh giá/)
    expect(errorOf(manualAmounts([{ count: '1', amount: '0' }]))).toMatch(/mệnh giá/)
  })

  it('refuses an empty tray and one that is too big', () => {
    expect(errorOf(manualAmounts([]))).toMatch(/trống/)
    expect(errorOf(manualAmounts([{ count: ' ', amount: ' ' }]))).toMatch(/trống/)
    expect(amountsOf(manualAmounts([{ count: '100', amount: '10k' }]))).toHaveLength(100)
    expect(errorOf(manualAmounts([{ count: '60', amount: '10k' }, { count: '41', amount: '20k' }]))).toMatch(/tối đa 100/)
  })
})

describe('addDenomination', () => {
  it('grows the row that already has that amount, however it was typed', () => {
    expect(addDenomination(DEFAULT_ROWS, 50_000)[2]).toEqual({ count: '8', amount: '50k' })
    expect(addDenomination([{ count: '2', amount: '50.000' }], 50_000)).toEqual([{ count: '3', amount: '50.000' }])
    expect(addDenomination([{ count: '', amount: '50' }], 50_000)).toEqual([{ count: '1', amount: '50' }])
    expect(addDenomination([{ count: '100', amount: '10k' }], 10_000)).toEqual([{ count: '100', amount: '10k' }])
  })

  it('fills an empty row first, then adds a new one, up to the row limit', () => {
    expect(addDenomination([{ count: '1', amount: '' }], 20_000)).toEqual([{ count: '1', amount: '20k' }])
    expect(addDenomination(DEFAULT_ROWS, 100_000)).toEqual([...DEFAULT_ROWS, { count: '1', amount: '100k' }])
    expect(addDenomination([], 10_000)).toEqual([{ count: '1', amount: '10k' }])
    const full = Array.from({ length: MAX_ROWS }, (_, i) => ({ count: '1', amount: `${i + 1}tr` }))
    expect(addDenomination(full, 10_000)).toBe(full)
  })

  it('does not change the rows it was given', () => {
    const rows = DEFAULT_ROWS.map((r) => ({ ...r }))
    addDenomination(rows, 50_000)
    expect(rows).toEqual(DEFAULT_ROWS)
  })
})

describe('randomSplit', () => {
  const base = { budget: 1_000_000, count: 10, min: 20_000, step: 10_000 }

  it('adds up to exactly the budget, in steps, never under the minimum', () => {
    const amounts = amountsOf(randomSplit(base, seeded(1)))
    expect(amounts).toHaveLength(10)
    expect(sum(amounts)).toBe(1_000_000)
    for (const a of amounts) {
      expect(a % 10_000).toBe(0)
      expect(a).toBeGreaterThanOrEqual(20_000)
    }
  })

  it('holds for hundreds of seeded runs with every kind of setting', () => {
    const pick = seeded(2027)
    const steps = [1000, 10_000, 50_000]
    for (let run = 0; run < 400; run++) {
      const step = steps[pick(3)]
      const count = 1 + pick(40)
      const min = pick(6) * step + (pick(2) ? pick(step) : 0)
      const floor = Math.max(step, Math.ceil(min / step) * step)
      const budget = count * floor + pick(500) * step
      const special = count >= 2 && pick(3) === 0 ? [20, 30, 50][pick(3)] : undefined
      const result = randomSplit({ budget, count, min, step, special }, seeded(run))
      if (!result.ok) {
        // Only a special envelope can make a payable budget impossible.
        expect(special).toBeDefined()
        expect(result.error).toMatch(/đặc biệt/)
        continue
      }
      expect(result.amounts).toHaveLength(count)
      expect(sum(result.amounts)).toBe(budget)
      for (const a of result.amounts) {
        expect(a % step).toBe(0)
        expect(a).toBeGreaterThanOrEqual(floor)
        expect(Number.isSafeInteger(a)).toBe(true)
      }
      if (special !== undefined) expect(Math.max(...result.amounts)).toBe(result.amounts[0])
    }
  })

  it('gives the whole budget to a single envelope', () => {
    expect(amountsOf(randomSplit({ budget: 500_000, count: 1, min: 0, step: 50_000 }, seeded(3)))).toEqual([500_000])
  })

  it('gives everyone the minimum when the budget is exactly count × minimum', () => {
    expect(amountsOf(randomSplit({ budget: 200_000, count: 10, min: 20_000, step: 10_000 }, seeded(4)))).toEqual(Array(10).fill(20_000))
  })

  it('handles 100 envelopes and very large budgets', () => {
    const hundred = amountsOf(randomSplit({ budget: 5_000_000, count: 100, min: 10_000, step: 10_000 }, seeded(5)))
    expect(hundred).toHaveLength(100)
    expect(sum(hundred)).toBe(5_000_000)
    expect(Math.min(...hundred)).toBeGreaterThanOrEqual(10_000)

    const huge = amountsOf(randomSplit({ budget: 9_999_999_000, count: 100, min: 1000, step: 1000 }, seeded(6)))
    expect(sum(huge)).toBe(9_999_999_000)
    expect(huge.every((a) => a % 1000 === 0 && a >= 1000)).toBe(true)
  })

  it('rounds the minimum up to the step and never hands out an empty envelope', () => {
    const amounts = amountsOf(randomSplit({ budget: 500_000, count: 5, min: 20_000, step: 50_000 }, seeded(7)))
    expect(amounts.every((a) => a >= 50_000 && a % 50_000 === 0)).toBe(true)
    const noMin = amountsOf(randomSplit({ budget: 50_000, count: 5, min: 0, step: 10_000 }, seeded(8)))
    expect(noMin).toEqual(Array(5).fill(10_000))
  })

  it('is really random: different pickers give different trays', () => {
    const a = amountsOf(randomSplit(base, seeded(10)))
    const b = amountsOf(randomSplit(base, seeded(11)))
    expect(a).not.toEqual(b)
    expect(new Set(a).size).toBeGreaterThan(1)
  })

  it('refuses what cannot be done, and says why in Vietnamese', () => {
    expect(errorOf(randomSplit({ ...base, budget: 150_000 }, first))).toBe('10 bao, mỗi bao ít nhất 20.000đ thì cần tối thiểu 200.000đ — còn thiếu 50.000đ.')
    expect(errorOf(randomSplit({ ...base, budget: 1_005_000 }, first))).toMatch(/chia hết cho 10\.000đ/)
    expect(errorOf(randomSplit({ ...base, count: 0 }, first))).toMatch(/từ 1 đến 100/)
    expect(errorOf(randomSplit({ ...base, count: 101 }, first))).toMatch(/từ 1 đến 100/)
    expect(errorOf(randomSplit({ ...base, count: 2.5 }, first))).toMatch(/từ 1 đến 100/)
    expect(errorOf(randomSplit({ ...base, budget: 0 }, first))).toMatch(/tổng tiền/)
    expect(errorOf(randomSplit({ ...base, budget: NaN }, first))).toMatch(/tổng tiền/)
    expect(errorOf(randomSplit({ ...base, min: -1 }, first))).toMatch(/nhỏ nhất/)
    expect(errorOf(randomSplit({ ...base, step: 0 }, first))).toMatch(/làm tròn/)
  })

  describe('with a special envelope', () => {
    it('puts the chosen share in the first envelope and keeps the sum exact', () => {
      const amounts = amountsOf(randomSplit({ ...base, special: 50 }, seeded(12)))
      expect(amounts[0]).toBe(500_000)
      expect(amounts).toHaveLength(10)
      expect(sum(amounts)).toBe(1_000_000)
      expect(amounts.slice(1).every((a) => a >= 20_000 && a % 10_000 === 0 && a <= 500_000)).toBe(true)
    })

    it('rounds the share to the step', () => {
      const amounts = amountsOf(randomSplit({ budget: 1_000_000, count: 5, min: 50_000, step: 50_000, special: 33 }, seeded(13)))
      expect(amounts[0]).toBe(350_000)
      expect(sum(amounts)).toBe(1_000_000)
    })

    it('never lets another envelope beat it, even when the picker is greedy', () => {
      // A picker that always answers "the most" would hand one ordinary envelope everything.
      const greedy = (n: number) => n - 1
      const amounts = amountsOf(randomSplit({ budget: 1_000_000, count: 4, min: 10_000, step: 10_000, special: 30 }, greedy))
      expect(amounts[0]).toBe(300_000)
      expect(Math.max(...amounts)).toBe(300_000)
      expect(sum(amounts)).toBe(1_000_000)
    })

    it('refuses a special envelope that could not be the biggest', () => {
      expect(errorOf(randomSplit({ budget: 1_000_000, count: 3, min: 10_000, step: 10_000, special: 20 }, first))).toMatch(/chưa phải bao lớn nhất.*340\.000đ/)
    })

    it('refuses when the others would fall under the minimum, or there is only one envelope', () => {
      expect(errorOf(randomSplit({ budget: 300_000, count: 10, min: 20_000, step: 10_000, special: 50 }, first))).toMatch(/9 bao còn lại không đủ/)
      expect(errorOf(randomSplit({ ...base, count: 1, min: 0, special: 50 }, first))).toMatch(/ít nhất 2 bao/)
      expect(errorOf(randomSplit({ ...base, special: 0 }, first))).toMatch(/1% đến 99%/)
      expect(errorOf(randomSplit({ ...base, special: 100 }, first))).toMatch(/1% đến 99%/)
    })
  })
})

describe('planRandom', () => {
  const settings = { budget: '1tr', count: '10', min: '20k', step: 10_000 as const, special: false, share: 30 }

  it('reads what the host typed', () => {
    const amounts = amountsOf(planRandom(settings, seeded(20)))
    expect(sum(amounts)).toBe(1_000_000)
    expect(amountsOf(planRandom({ ...settings, budget: '2tr5', special: true, share: 20 }, seeded(21)))[0]).toBe(500_000)
    expect(sum(amountsOf(planRandom({ ...settings, min: '' }, seeded(22))))).toBe(1_000_000)
  })

  it('explains unreadable input', () => {
    expect(errorOf(planRandom({ ...settings, budget: '' }, first))).toMatch(/tổng tiền/)
    expect(errorOf(planRandom({ ...settings, budget: 'một triệu' }, first))).toMatch(/tổng tiền/)
    expect(errorOf(planRandom({ ...settings, count: '' }, first))).toMatch(/Số bao/)
    expect(errorOf(planRandom({ ...settings, count: '500' }, first))).toMatch(/từ 1 đến 100/)
    expect(errorOf(planRandom({ ...settings, min: 'abc' }, first))).toMatch(/nhỏ nhất/)
    expect(errorOf(planRandom({ ...settings, budget: '1.234.500', step: 10_000 }, first))).toMatch(/chia hết/)
  })
})

describe('the draw', () => {
  const amounts = [500_000, 200_000, 100_000, 50_000]
  const game = (people = 'Na, Bin'): LiXi => startDraw({ ...emptyGame(), people }, amounts, seeded(30))

  it('shuffles the amounts into a sealed tray without losing any', () => {
    const g = game()
    expect(g.phase).toBe('draw')
    expect(g.tray.map((e) => e.amount).sort((a, b) => a - b)).toEqual([50_000, 100_000, 200_000, 500_000])
    expect(g.tray.every((e) => e.by === null && e.wish === -1)).toBe(true)
    expect(sealedCount(g)).toBe(4)
    expect(shuffle([1, 2, 3, 4, 5], seeded(1)).sort()).toEqual([1, 2, 3, 4, 5])
    const orders = new Set(Array.from({ length: 30 }, (_, s) => shuffle([1, 2, 3, 4], seeded(s)).join('')))
    expect(orders.size).toBeGreaterThan(5)
  })

  it('does not start with nothing to draw', () => {
    const g = emptyGame()
    expect(startDraw(g, [], first)).toBe(g)
    expect(startDraw(g, [0, -5, 1.5, NaN], first)).toBe(g)
  })

  it('gives each envelope to whoever is next, one per turn', () => {
    let g = game()
    expect(currentName(g)).toBe('Na')
    g = openEnvelope(g, 2, seeded(1))
    expect(g.tray[2].by).toBe('Na')
    expect(g.tray[2].wish).toBeGreaterThanOrEqual(0)
    expect(currentName(g)).toBe('Bin')
    g = openEnvelope(g, 0, seeded(2))
    expect(g.tray[0].by).toBe('Bin')
    expect(currentName(g)).toBe('Na')
    expect(g.opened).toEqual([2, 0])
    expect(sealedCount(g)).toBe(2)
  })

  it('refuses an opened envelope, a missing one, and anything outside the draw', () => {
    const g = openEnvelope(game(), 1, first)
    expect(openEnvelope(g, 1, first)).toBe(g)
    expect(openEnvelope(g, 99, first)).toBe(g)
    expect(openEnvelope(g, -1, first)).toBe(g)
    const done = finish(g)
    expect(done.phase).toBe('done')
    expect(openEnvelope(done, 0, first)).toBe(done)
    const setup = emptyGame()
    expect(openEnvelope(setup, 0, first)).toBe(setup)
  })

  it('counts people when no names were given', () => {
    let g = game('')
    expect(currentName(g)).toBe('Người thứ 1')
    g = openEnvelope(g, 0, first)
    expect(g.tray[0].by).toBe('Người thứ 1')
    expect(currentName(g)).toBe('Người thứ 2')
  })

  it('undo reseals the last envelope, gives the turn back and reshuffles only what is sealed', () => {
    let g = game()
    g = openEnvelope(g, 3, first)
    const kept = g.tray[3]
    g = openEnvelope(g, 1, first)
    const back = undoLast(g, seeded(5))
    expect(back.opened).toEqual([3])
    expect(back.tray[3]).toEqual(kept)
    expect(back.tray[1]).toMatchObject({ by: null, wish: -1 })
    expect(currentName(back)).toBe('Bin')
    expect(back.tray.map((e) => e.amount).sort((a, b) => a - b)).toEqual([50_000, 100_000, 200_000, 500_000])
    // Some picker moves the peeked amount somewhere else.
    const moved = Array.from({ length: 20 }, (_, s) => undoLast(g, seeded(s)).tray[1].amount)
    expect(new Set(moved).size).toBeGreaterThan(1)
  })

  it('undo does nothing on a fresh tray, and reopens a finished one', () => {
    const fresh = game()
    expect(undoLast(fresh, first)).toBe(fresh)
    let g = fresh
    for (let i = 0; i < 4; i++) g = openEnvelope(g, i, first)
    const back = undoLast(finish(g), first)
    expect(back.phase).toBe('draw')
    expect(sealedCount(back)).toBe(1)
  })

  it('a new tray keeps the people and the settings', () => {
    const g = newTray(finish(openEnvelope(game(), 0, first)))
    expect(g).toMatchObject({ phase: 'setup', tray: [], opened: [], people: 'Na, Bin' })
    expect(g.rows).toEqual(DEFAULT_ROWS)
  })
})

describe('wishes', () => {
  it('has twenty different wishes, all short', () => {
    expect(WISHES).toHaveLength(20)
    expect(new Set(WISHES).size).toBe(20)
    for (const w of WISHES) expect(w.length).toBeLessThanOrEqual(70)
  })

  it('does not repeat until all twenty were used, then starts over', () => {
    const pick = seeded(40)
    const used: number[] = []
    for (let i = 0; i < 20; i++) used.push(nextWish(used, pick))
    expect(new Set(used).size).toBe(20)
    for (let i = 0; i < 20; i++) used.push(nextWish(used, pick))
    expect(new Set(used.slice(20)).size).toBe(20)
  })

  it('a tray of 45 envelopes gets a wish on every one', () => {
    let g = startDraw(emptyGame(), Array(45).fill(10_000), seeded(41))
    for (let i = 0; i < 45; i++) g = openEnvelope(g, i, seeded(i))
    const wishes = g.opened.map((i) => g.tray[i].wish)
    expect(wishes.every((w) => w >= 0 && w < 20)).toBe(true)
    expect(new Set(wishes.slice(0, 20)).size).toBe(20)
    expect(new Set(wishes.slice(20, 40)).size).toBe(20)
  })
})

describe('summary', () => {
  function played(): LiXi {
    // An unshuffled tray so the test can say who gets what.
    let g: LiXi = { ...emptyGame(), people: 'Na, Bin, Út', phase: 'draw', opened: [], tray: [500_000, 50_000, 200_000, 50_000, 100_000].map((amount) => ({ amount, by: null, wish: -1 })) }
    g = openEnvelope(g, 1, first) // Na 50k
    g = openEnvelope(g, 0, first) // Bin 500k
    g = openEnvelope(g, 2, first) // Út 200k
    g = openEnvelope(g, 4, first) // Na 100k
    return g
  }

  it('adds up per person, biggest first, with the crown on top', () => {
    const s = summarize(played())
    expect(s.rows.map((r) => [r.name, r.total, r.top])).toEqual([['Bin', 500_000, true], ['Út', 200_000, false], ['Na', 150_000, false]])
    expect(s.rows[2].amounts).toEqual([50_000, 100_000])
    expect(s.handed).toBe(850_000)
    expect(s.leftCount).toBe(1)
    expect(s.leftTotal).toBe(50_000)
  })

  it('crowns everyone who ties for the top, in the order they drew', () => {
    let g: LiXi = { ...emptyGame(), people: 'A, B, C', phase: 'draw', opened: [], tray: [100_000, 100_000, 50_000].map((amount) => ({ amount, by: null, wish: -1 })) }
    for (let i = 0; i < 3; i++) g = openEnvelope(g, i, first)
    expect(summarize(g).rows.map((r) => [r.name, r.top])).toEqual([['A', true], ['B', true], ['C', false]])
  })

  it('is empty before anyone draws', () => {
    const s = summarize(emptyGame())
    expect(s).toEqual({ rows: [], handed: 0, leftCount: 0, leftTotal: 0 })
    expect(resultText(emptyGame())).toMatch(/chưa ai bốc/)
  })

  it('groups what is left, biggest first', () => {
    expect(groupAmounts([50_000, 500_000, 50_000, 200_000, 50_000, 1_500_000])).toBe('1 × 1tr5, 1 × 500k, 1 × 200k, 3 × 50k')
    expect(groupAmounts([])).toBe('')
  })

  it('knows the one biggest envelope of the tray', () => {
    const g = played()
    expect(isJackpot(g, 0)).toBe(true)
    expect(isJackpot(g, 1)).toBe(false)
    expect(isJackpot(g, 99)).toBe(false)
    const tie: LiXi = { ...g, tray: [100_000, 100_000, 50_000].map((amount) => ({ amount, by: null, wish: -1 })), opened: [] }
    expect(isJackpot(tie, 0)).toBe(false)
    const single: LiXi = { ...g, tray: [{ amount: 100_000, by: null, wish: -1 }], opened: [] }
    expect(isJackpot(single, 0)).toBe(false)
  })

  it('writes plain text for the family chat', () => {
    expect(resultText(played())).toBe([
      '🧧 Kết quả bốc lì xì',
      '1. Bin: 500.000đ 👑',
      '2. Út: 200.000đ',
      '3. Na: 150.000đ (50k + 100k)',
      'Tổng đã phát: 850.000đ · 4 bao',
      'Còn lại trong khay: 1 bao · 50.000đ',
    ].join('\n'))
  })
})

describe('sanitize', () => {
  it('turns garbage into a fresh game', () => {
    for (const junk of [null, undefined, 42, 'x', [], [1, 2], { tray: 'no' }, { phase: 'draw' }, { tray: [{ amount: 'a' }], phase: 'draw' }]) {
      const g = sanitize(junk)
      expect(g.phase).toBe('setup')
      expect(g.tray).toEqual([])
      expect(g.rows.length).toBeGreaterThan(0)
    }
    expect(sanitize(null)).toEqual(emptyGame())
  })

  it('keeps a game in progress through JSON and back', () => {
    let g = startDraw({ ...emptyGame(), mode: 'random', people: 'Na\nBin', muted: true }, [100_000, 50_000, 20_000], seeded(50))
    g = openEnvelope(g, 1, seeded(51))
    expect(sanitize(JSON.parse(JSON.stringify(g)))).toEqual(g)
    expect(sanitize(JSON.parse(JSON.stringify(finish(g))))).toEqual(finish(g))
  })

  it('repairs fields that do not make sense', () => {
    const g = sanitize({
      mode: 'weird', muted: 'yes', phase: 'draw', people: 12,
      rows: [{ count: 5, amount: null }, 'x', { count: '3', amount: '20k' }],
      random: { budget: 7, count: '12', min: '5k', step: 123, special: 'true', share: 500 },
      tray: [{ amount: 50_000, by: 'Na', wish: 99 }, { amount: -1 }, { amount: 20_000, by: '', wish: 3 }, { amount: 1.5 }, null, { amount: 10_000, by: 'Bin', wish: 2 }],
      opened: [5, 5, 'a', 99, 1],
    })
    expect(g.mode).toBe('manual')
    expect(g.muted).toBe(false)
    expect(g.people).toBe('')
    expect(g.rows).toEqual([{ count: '', amount: '' }, { count: '3', amount: '20k' }])
    expect(g.random).toEqual({ budget: '1tr', count: '12', min: '5k', step: 10_000, special: false, share: 30 })
    expect(g.tray).toEqual([{ amount: 50_000, by: 'Na', wish: 0 }, { amount: 20_000, by: null, wish: -1 }, { amount: 10_000, by: 'Bin', wish: 2 }])
    // Index 5 no longer exists after the bad envelopes were dropped; both opened envelopes are still listed once.
    expect(g.opened.slice().sort()).toEqual([0, 2])
    expect(summarize(g).handed).toBe(60_000)
  })

  it('cuts a tray that is too long and text that is too big', () => {
    const g = sanitize({ phase: 'draw', tray: Array(500).fill({ amount: 1000, by: null, wish: -1 }), people: 'a'.repeat(100_000) })
    expect(g.tray).toHaveLength(MAX_ENVELOPES)
    expect(g.people.length).toBeLessThanOrEqual(4000)
  })
})
