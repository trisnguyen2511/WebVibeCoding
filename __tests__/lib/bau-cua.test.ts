import {
  CHIPS, FACES, HISTORY_MAX, LOAN, MAX_PLAYERS,
  addPlayer, anyBet, applyRoll, available, betTotal, bettors, cleanName, emptyGame, faceShare, initials, matches, newRound,
  payout, placeBet, removePlayer, renamePlayer, resetGame, rollDice, rotateBanker, sanitize, setBanker, setStartXu, settle,
  signed, takeBack, tileTotal, topUp,
  type BauCua, type Face, type Roll,
} from '@/lib/bau-cua'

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

function table(...names: string[]): BauCua {
  return names.reduce((g, name) => addPlayer(g, name, name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()), emptyGame())
}
function bet(g: BauCua, id: string, face: Face, amount: number): BauCua {
  const { game, refused } = placeBet(g, id, face, amount)
  expect(refused).toBeNull()
  return game
}
const balance = (g: BauCua, id: string) => g.players.find((p) => p.id === id)?.balance
const NAI: Face = 0, BAU: Face = 1, GA: Face = 2, CA: Face = 3, CUA: Face = 4, TOM: Face = 5

describe('payout', () => {
  it('pays the bet once per matching die and takes it when nothing matches', () => {
    expect(payout(10, 0)).toBe(-10)
    expect(payout(10, 1)).toBe(10)
    expect(payout(10, 2)).toBe(20)
    expect(payout(10, 3)).toBe(30)
  })
  it('ignores an empty or broken bet', () => {
    expect(payout(0, 3)).toBe(0)
    expect(payout(-5, 0)).toBe(0)
    expect(payout(NaN, 1)).toBe(0)
  })
  it('counts how many dice show a face', () => {
    const roll: Roll = [CUA, CUA, BAU]
    expect(matches(roll, CUA)).toBe(2)
    expect(matches(roll, BAU)).toBe(1)
    expect(matches(roll, NAI)).toBe(0)
  })
})

describe('settle', () => {
  it('adds up every tile a player bet on', () => {
    // 20 on Cua (×2 → +40), 10 on Bầu (×1 → +10), 30 on Nai (miss → −30)
    const deltas = settle({ an: [30, 10, 0, 0, 20, 0] }, [CUA, CUA, BAU])
    expect(deltas).toEqual({ an: 20 })
  })
  it('pays several players on the same tile independently', () => {
    const deltas = settle({ an: [0, 0, 0, 0, 10, 0], binh: [0, 0, 0, 0, 50, 0], chi: [0, 0, 5, 0, 0, 0] }, [CUA, TOM, CUA])
    expect(deltas).toEqual({ an: 20, binh: 100, chi: -5 })
  })
  it('gives the banker exactly the opposite of the players, to the xu', () => {
    const rand = seeded(7)
    for (let round = 0; round < 500; round++) {
      const bets = { a: FACES.map(() => rand(4) * 5), b: FACES.map(() => rand(3) * 10), c: FACES.map(() => rand(2) * 50) }
      const deltas = settle(bets, rollDice(rand), 'cai')
      expect(deltas.a + deltas.b + deltas.c + deltas.cai).toBe(0)
      expect(Object.is(deltas.cai, -0)).toBe(false)
    }
  })
  it('leaves the banker at zero when nobody bet, and skips a bet filed under the banker', () => {
    expect(settle({}, [NAI, NAI, NAI], 'cai')).toEqual({ cai: 0 })
    expect(settle({ cai: [10, 0, 0, 0, 0, 0] }, [NAI, NAI, NAI], 'cai')).toEqual({ cai: 0 })
  })
})

describe('players', () => {
  it('adds up to eight people, each with the starting xu and a colour of their own', () => {
    let g = emptyGame()
    for (let i = 0; i < 12; i++) g = addPlayer(g, `Người ${i}`)
    expect(g.players).toHaveLength(MAX_PLAYERS)
    expect(new Set(g.players.map((p) => p.color)).size).toBe(MAX_PLAYERS)
    expect(g.players.every((p) => p.balance === 100)).toBe(true)
    expect(g.turn).toBe(g.players[0].id)
  })
  it('trims names, keeps Vietnamese accents and refuses empty ones', () => {
    expect(cleanName('  Bà   Nội  ')).toBe('Bà Nội')
    expect(cleanName('x'.repeat(40))).toHaveLength(16)
    expect(addPlayer(emptyGame(), '   ').players).toHaveLength(0)
    expect(initials('đức')).toBe('Đ')
    expect(initials('')).toBe('?')
    const g = renamePlayer(table('An'), 'an', ' Ánh ')
    expect(g.players[0].name).toBe('Ánh')
    expect(renamePlayer(g, 'an', '  ').players[0].name).toBe('Ánh')
  })
  it('uses the changed starting xu for people who join later', () => {
    const g = addPlayer(setStartXu(table('An'), 250), 'Bình', 'binh')
    expect(balance(g, 'an')).toBe(100)
    expect(balance(g, 'binh')).toBe(250)
    expect(setStartXu(g, 1e9).startXu).toBe(10_000)
    expect(setStartXu(g, -4).startXu).toBe(10)
    expect(setStartXu(g, NaN).startXu).toBe(250)
  })
  it('removing a player takes their bets, their turn and their banker seat with them', () => {
    let g = bet(table('An', 'Bình', 'Chi'), 'an', CUA, 10)
    g = removePlayer(g, 'an')
    expect(g.bets).toEqual({})
    expect(g.turn).toBe('binh')
    g = removePlayer(setBanker(g, 'chi'), 'chi')
    expect(g.bankerId).toBeNull()
  })
})

describe('betting', () => {
  it('stacks chips and tracks what is left to bet', () => {
    let g = table('An', 'Bình')
    g = bet(bet(bet(g, 'an', CUA, 20), 'an', CUA, 20), 'an', GA, 50)
    expect(g.bets.an).toEqual([0, 0, 50, 0, 40, 0])
    expect(betTotal(g, 'an')).toBe(90)
    expect(available(g, 'an')).toBe(10)
    expect(balance(g, 'an')).toBe(100)
    g = bet(g, 'binh', CUA, 5)
    expect(tileTotal(g, CUA)).toBe(45)
  })
  it('refuses a bet larger than what the player has left', () => {
    const g = bet(table('An', 'Bình'), 'an', CUA, 60)
    const tooMuch = placeBet(g, 'an', TOM, 50)
    expect(tooMuch.refused).toBe('balance')
    expect(tooMuch.game).toBe(g)
    expect(placeBet(g, 'an', TOM, 40).refused).toBeNull()
    expect(placeBet(table('An'), 'an', NAI, 101).refused).toBe('balance')
  })
  it('refuses nonsense amounts, unknown players, the banker and bets after the roll', () => {
    const g = table('An', 'Bình')
    expect(placeBet(g, 'an', CUA, 0).refused).toBe('amount')
    expect(placeBet(g, 'an', CUA, -10).refused).toBe('amount')
    expect(placeBet(g, 'an', CUA, 2.5).refused).toBe('amount')
    expect(placeBet(g, 'an', 9 as Face, 10).refused).toBe('amount')
    expect(placeBet(g, 'ma', CUA, 10).refused).toBe('player')
    expect(placeBet(setBanker(g, 'an'), 'an', CUA, 10).refused).toBe('banker')
    const rolled = applyRoll(bet(g, 'an', CUA, 10), [NAI, NAI, NAI])
    expect(placeBet(rolled, 'binh', CUA, 10).refused).toBe('phase')
  })
  it('takes chips back, never below zero', () => {
    let g = bet(table('An', 'Bình'), 'an', CUA, 30)
    g = takeBack(g, 'an', CUA, 10)
    expect(g.bets.an[CUA]).toBe(20)
    g = takeBack(g, 'an', CUA, 50)
    expect(g.bets.an).toBeUndefined()
    expect(anyBet(g)).toBe(false)
    expect(takeBack(g, 'an', CUA, 10)).toBe(g)
  })
})

describe('a round', () => {
  it('moves balances by the payout and remembers the roll', () => {
    let g = table('An', 'Bình', 'Chi')
    g = bet(bet(bet(g, 'an', CUA, 20), 'an', BAU, 10), 'binh', NAI, 50)
    g = applyRoll(g, [CUA, CUA, BAU])
    expect(g.phase).toBe('result')
    expect(g.deltas).toEqual({ an: 50, binh: -50 })
    expect(balance(g, 'an')).toBe(150)
    expect(balance(g, 'binh')).toBe(50)
    expect(balance(g, 'chi')).toBe(100)
    expect(g.history).toEqual([[CUA, CUA, BAU]])
    expect(g.counts).toEqual([0, 1, 0, 0, 2, 0])
    expect(applyRoll(g, [NAI, NAI, NAI])).toBe(g)
  })
  it('with a banker the whole table still holds the same xu', () => {
    let g = setBanker(table('An', 'Bình', 'Chi'), 'chi')
    expect(bettors(g).map((p) => p.id)).toEqual(['an', 'binh'])
    g = bet(bet(g, 'an', TOM, 100), 'binh', CA, 20)
    g = applyRoll(g, [TOM, TOM, TOM])
    expect(balance(g, 'an')).toBe(400)
    expect(balance(g, 'binh')).toBe(80)
    expect(balance(g, 'chi')).toBe(-180)
    expect(g.players.reduce((a, p) => a + p.balance, 0)).toBe(300)
  })
  it('making someone the banker takes their bets off the mat and passes the turn on', () => {
    let g = bet(table('An', 'Bình'), 'an', CUA, 10)
    g = setBanker(g, 'an')
    expect(g.bets).toEqual({})
    expect(g.turn).toBe('binh')
    expect(rotateBanker(g).bankerId).toBe('binh')
    expect(rotateBanker(rotateBanker(g)).bankerId).toBe('an')
    expect(setBanker(g, 'nobody')).toBe(g)
    expect(setBanker(g, null).bankerId).toBeNull()
  })
  it('keeps only the last 20 rolls but counts every die', () => {
    let g = table('An', 'Bình')
    for (let i = 0; i < 25; i++) g = newRound(applyRoll(bet(g, 'binh', GA, 5), [GA, CA, CA])).game
    expect(g.history).toHaveLength(HISTORY_MAX)
    expect(g.counts).toEqual([0, 0, 25, 50, 0, 0])
    expect(faceShare(g.counts)[CA]).toBeCloseTo(2 / 3)
    expect(faceShare([0, 0, 0, 0, 0, 0])).toEqual([0, 0, 0, 0, 0, 0])
  })
})

describe('the next round', () => {
  const played = () => {
    let g = table('An', 'Bình', 'Chi')
    g = bet(bet(bet(g, 'an', CUA, 20), 'binh', NAI, 60), 'chi', GA, 50)
    return applyRoll(g, [CUA, GA, TOM]) // An 120, Bình 40, Chi 150
  }
  it('clears the mat', () => {
    const { game, dropped } = newRound(played())
    expect(game.phase).toBe('bet')
    expect(game.bets).toEqual({})
    expect(game.roll).toBeNull()
    expect(game.deltas).toEqual({})
    expect(dropped).toEqual([])
  })
  it('repeats the same bets, except for whoever can no longer afford theirs', () => {
    const { game, dropped } = newRound(played(), true)
    expect(game.bets).toEqual({ an: [0, 0, 0, 0, 20, 0], chi: [0, 0, 50, 0, 0, 0] })
    expect(dropped).toEqual(['binh'])
    expect(available(game, 'an')).toBe(100)
    expect(available(game, 'binh')).toBe(40)
  })
  it('does not repeat a bet for someone who became the banker', () => {
    const { game } = newRound(setBanker(played(), 'an'), true)
    expect(game.bets.an).toBeUndefined()
    expect(game.turn).toBe('binh')
  })
  it('lends xu to a player who ran out and remembers the loan', () => {
    let g = applyRoll(bet(table('An', 'Bình'), 'an', NAI, 100), [CUA, CUA, CUA])
    expect(balance(g, 'an')).toBe(0)
    g = newRound(g, true).game
    expect(placeBet(g, 'an', NAI, CHIPS[0]).refused).toBe('balance')
    g = topUp(topUp(g, 'an'), 'an')
    expect(balance(g, 'an')).toBe(2 * LOAN)
    expect(g.players[0].loan).toBe(2 * LOAN)
    expect(topUp(g, 'an', -5)).toBe(g)
  })
  it('starts over with the same people and settings', () => {
    let g = { ...setStartXu(setBanker(played(), 'chi'), 200), muted: true, chip: 50 }
    g = resetGame(topUp(g, 'an'))
    expect(g.players.map((p) => [p.name, p.balance, p.loan])).toEqual([['An', 200, 0], ['Bình', 200, 0], ['Chi', 200, 0]])
    expect(g.history).toEqual([])
    expect(g.counts).toEqual([0, 0, 0, 0, 0, 0])
    expect(g.bets).toEqual({})
    expect(g.phase).toBe('bet')
    expect([g.bankerId, g.muted, g.chip, g.startXu]).toEqual(['chi', true, 50, 200])
  })
})

describe('dice', () => {
  it('always gives three faces from 0 to 5, even from a sloppy source', () => {
    expect(rollDice(() => 4)).toEqual([4, 4, 4])
    expect(rollDice(() => 13)).toEqual([1, 1, 1])
    expect(rollDice(() => -1)).toEqual([5, 5, 5])
  })
  it('is fair: over many rolls every face comes up about one sixth of the time', () => {
    const rand = seeded(20270206)
    const counts = [0, 0, 0, 0, 0, 0]
    const rolls = 20_000
    for (let i = 0; i < rolls; i++) for (const f of rollDice(rand)) counts[f]++
    for (const c of counts) expect(Math.abs(c / (rolls * 3) - 1 / 6)).toBeLessThan(0.01)
    expect(counts.reduce((a, b) => a + b, 0)).toBe(rolls * 3)
  })
  it('a single-tile bet loses a little on average, as on a real mat (about −7.9%)', () => {
    const rand = seeded(99)
    let net = 0
    const rolls = 60_000
    for (let i = 0; i < rolls; i++) net += payout(1, matches(rollDice(rand), CUA))
    expect(net / rolls).toBeGreaterThan(-0.11)
    expect(net / rolls).toBeLessThan(-0.05)
  })
})

describe('signed', () => {
  it('writes wins and losses the way the result line shows them', () => {
    expect(signed(30)).toBe('+30')
    expect(signed(-10)).toBe('−10')
    expect(signed(0)).toBe('0')
  })
})

describe('sanitize', () => {
  it('turns garbage into an empty, playable game', () => {
    for (const junk of [null, undefined, 42, 'bầu cua', [], [1, 2], { players: 'x' }, { players: [null, 3, {}, { id: 'a' }, { id: '', name: 'A' }] }]) {
      const g = sanitize(junk)
      expect(g.players).toEqual([])
      expect(g.phase).toBe('bet')
      expect(g.counts).toEqual([0, 0, 0, 0, 0, 0])
      expect(g.chip).toBe(10)
    }
  })
  it('round-trips a game in the middle of betting and after a roll', () => {
    let g = bet(setBanker(table('An', 'Bình', 'Chi'), 'chi'), 'an', CUA, 20)
    expect(sanitize(JSON.parse(JSON.stringify(g)))).toEqual(g)
    g = applyRoll(g, [CUA, NAI, NAI])
    expect(sanitize(JSON.parse(JSON.stringify(g)))).toEqual(g)
  })
  it('repairs what it can and drops the rest', () => {
    const g = sanitize({
      players: [
        { id: 'a', name: '  An  ', color: 99, balance: 80.4, loan: -3 },
        { id: 'a', name: 'Trùng id' },
        { id: 'b', name: 'Bình', color: 1, balance: 'nhiều', loan: 50 },
        { id: 'c', name: 'Chi', color: 2, balance: 1e12 },
      ],
      bankerId: 'zzz',
      startXu: 5,
      chip: 7,
      phase: 'result',
      roll: [1, 2, 9],
      bets: { a: [10, 0, 0, 0, 0, 500], b: [0, 0, -5, 'x', 20, 0], c: [1, 2, 3], ghost: [5, 0, 0, 0, 0, 0] },
      deltas: { a: 999 },
      history: [[0, 1, 2], [0, 1], 'x', [6, 0, 0], [5, 5, 5]],
      counts: [1, 2, 'x', -4, 5, 6.6],
      muted: 'yes',
      turn: 'ghost',
    })
    expect(g.players).toEqual([
      { id: 'a', name: 'An', color: 11, balance: 80, loan: 0 },
      { id: 'b', name: 'Bình', color: 1, balance: 10, loan: 50 },
      { id: 'c', name: 'Chi', color: 2, balance: 999_999, loan: 0 },
    ])
    expect(g.bankerId).toBeNull()
    expect(g.startXu).toBe(10)
    expect(g.chip).toBe(10)
    // A broken roll cannot be a result: back to betting, and nobody keeps a win from it.
    expect(g.phase).toBe('bet')
    expect(g.roll).toBeNull()
    expect(g.deltas).toEqual({})
    // An's bet is larger than the balance → dropped whole; Bình's has junk cells → 20 on Cua is more than 10 → dropped.
    expect(g.bets).toEqual({})
    expect(g.history).toEqual([[0, 1, 2], [5, 5, 5]])
    expect(g.counts).toEqual([1, 2, 0, 0, 5, 7])
    expect(g.muted).toBe(false)
    expect(g.turn).toBe('a')
  })
  it('keeps an affordable saved bet and never lets the banker hold one', () => {
    const g = sanitize({
      players: [{ id: 'a', name: 'An', color: 0, balance: 100, loan: 0 }, { id: 'b', name: 'Bình', color: 1, balance: 100, loan: 0 }],
      bankerId: 'b',
      bets: { a: [0, 0, 0, 0, 100, 0], b: [10, 0, 0, 0, 0, 0] },
      turn: 'b',
    })
    expect(g.bets).toEqual({ a: [0, 0, 0, 0, 100, 0] })
    expect(g.turn).toBe('a')
    expect(available(g, 'a')).toBe(0)
  })
  it('caps the table at eight players and the history at twenty rolls', () => {
    const g = sanitize({
      players: Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: i, balance: 100, loan: 0 })),
      history: Array.from({ length: 50 }, () => [0, 0, 0]),
    })
    expect(g.players).toHaveLength(MAX_PLAYERS)
    expect(g.history).toHaveLength(HISTORY_MAX)
  })
})
