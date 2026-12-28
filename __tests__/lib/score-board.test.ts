import { BURST_MS, MAX_PLAYERS, MAX_ROUNDS, PLAYER_COLORS, addEntry, addPlayers, collect, boardText, emptyBoard, knownGroups, movePlayer, newGame, nextStep, niceTicks, payments, placeName, playerStats, progress, rankPoints, readEntry, press, removePlayer, roundNumbers, sanitizeBoard, sanitizeStore, stylePoints, scoresByRank, standings, sumOf, swapPlayers, totalOf, winners, type ScoreBoard } from '@/lib/score-board'

const make = (rounds: number[][], over: Partial<ScoreBoard> = {}): ScoreBoard => {
  const players = ['An', 'Bình', 'Chi'].map((name, color) => ({ id: name, name, color }))
  return { ...emptyBoard(), players, rounds: rounds.map((r, i) => ({ id: String(i), at: 0, scores: Object.fromEntries(players.map((p, k) => [p.id, r[k]])) })), ...over }
}
const table = (b: ScoreBoard) => standings(b).map((r) => `${r.rank} ${r.player.name} ${r.total}`)

it('reads names however they are pasted', () => {
  expect(addPlayers(emptyBoard(), '1. An\n2) Bình\n- Chi, Dũng;\n\n').players.map((p) => p.name)).toEqual(['An', 'Bình', 'Chi', 'Dũng'])
  expect(addPlayers(emptyBoard(), Array(20).fill('x').join(',')).players).toHaveLength(MAX_PLAYERS)
})

it('ranks with shared places, high or low first', () => {
  const rounds = [[5, 5, -10], [1, 1, 0]]
  expect(table(make(rounds))).toEqual(['1 An 6', '1 Bình 6', '3 Chi -10'])
  expect(table(make(rounds, { lowWins: true }))).toEqual(['1 Chi -10', '2 An 6', '2 Bình 6'])
})

it('ends at the target', () => {
  expect(winners(make([[90, 10, 0]], { target: 100 }))).toEqual([])
  expect(winners(make([[100, 10, 0]], { target: 100 })).map((p) => p.name)).toEqual(['An'])
  expect(winners(make([[100, 10, 0]], { target: 100, lowWins: true })).map((p) => p.name)).toEqual(['Chi'])
  expect(winners(make([[100, 10, 0]]))).toEqual([])
})

it('reads a round and fills in the last score', () => {
  const free = make([])
  const zero = make([], { zeroSum: true })
  expect(readEntry(free, { An: '3', Bình: '−2' })).toEqual({ ok: true, scores: { An: 3, Bình: -2, Chi: 0 }, filled: null })
  expect(readEntry(zero, { An: '3', Bình: '-5' })).toEqual({ ok: true, scores: { An: 3, Bình: -5, Chi: 2 }, filled: 'Chi' })
  expect(readEntry(zero, { An: '3', Bình: '-3' })).toEqual({ ok: true, scores: { An: 3, Bình: -3, Chi: 0 }, filled: 'Chi' })
  expect(readEntry(zero, { An: '3' })).toMatchObject({ ok: false })
  expect(readEntry(zero, { An: '3', Bình: '3', Chi: '3' })).toMatchObject({ ok: false, error: 'Tổng đang là +9, cần bằng 0' })
  const wrong: Record<string, string>[] = [{}, { An: '-' }, { An: '3-3' }, { An: '9999999' }, { An: '--2' }]
  for (const bad of wrong) expect(readEntry(free, bad)).toMatchObject({ ok: false })
})

it('turns points into money', () => {
  const b = make([[5, -2, -3]], { pointValue: 5000 })
  expect(payments(b)).toEqual(expect.arrayContaining([{ from: 'Bình', to: 'An', amount: 10_000 }, { from: 'Chi', to: 'An', amount: 15_000 }]))
  expect(payments({ ...b, lowWins: true })).toEqual(expect.arrayContaining([{ from: 'An', to: 'Bình', amount: 10_000 }]))
  expect(payments(make([[5, 0, 0]], { pointValue: 1 }))).toBeNull()
  expect(boardText(b, (n) => `${n}đ`)).toBe('Bàn 1, sau 1 ván\n1. An: 5\n2. Bình: −2\n3. Chi: −3\n\nChi → An: 15000đ\nBình → An: 10000đ')
})

it('removes people and survives damaged storage', () => {
  expect(table(removePlayer(make([[1, 2, 3]]), 'Chi'))).toEqual(['1 Bình 2', '2 An 1'])
  const b = make([[1, 2, 3]], { target: 50, zeroSum: true })
  expect(sanitizeBoard(JSON.parse(JSON.stringify(b)))).toEqual(b)
  for (const bad of [null, 1, 'x', [], {}, { players: 'x', rounds: 5 }, { players: [{ id: 1 }], rounds: [{ id: 'a' }], target: -1 }]) {
    expect(sanitizeBoard(bad)).toEqual({ ...emptyBoard(), id: expect.any(String) })
    expect(sanitizeStore(bad).boards).toHaveLength(1)
  }
})

it('opens what the first version saved, with a colour for everyone', () => {
  const old = { players: [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bình' }], rounds: [{ id: 'r', scores: { a: 3, b: -3 } }], lowWins: false, zeroSum: true, target: 0, pointValue: 5000 }
  const { boards, current } = sanitizeStore(old)
  expect(boards).toHaveLength(1)
  expect(current).toBe(boards[0].id)
  expect(boards[0]).toMatchObject({ name: 'Bàn 1', step: 1, zeroSum: true, pointValue: 5000 })
  expect(boards[0].players.map((p) => p.color)).toEqual([0, 1])
  expect(totalOf(boards[0], 'a')).toBe(3)
  const store = { boards, current, full: true }
  expect(sanitizeStore(JSON.parse(JSON.stringify(store)))).toEqual(store)
  expect(sanitizeStore({ boards, current: 'gone' }).current).toBe(boards[0].id)
})

it('joins quick presses into one entry', () => {
  let b = make([])
  for (const at of [1000, 1300, 1600]) b = press(b, 'An', 5, at)
  expect(b.rounds).toHaveLength(1)
  expect(totalOf(b, 'An')).toBe(15)
  b = press(b, 'Bình', -5, 1700)
  b = press(b, 'Bình', -5, 1700 + BURST_MS + 1)
  expect(b.rounds.map((r) => r.scores)).toEqual([{ An: 15 }, { Bình: -5 }, { Bình: -5 }])
  // plus then minus leaves nothing behind
  b = press(b, 'Bình', 5, 1700 + BURST_MS + 2)
  expect(b.rounds).toHaveLength(2)
  // never grows into a round of the game or into a collection
  const r = press(addEntry(make([]), { An: 1 }, 1000), 'An', 1, 1001)
  expect(r.rounds).toHaveLength(2)
})

it('takes from everybody else, and keeps the sum at 0', () => {
  const b = make([])
  expect(collect(b, 'An', 5)).toEqual({ An: 10, Bình: -5, Chi: -5 })
  expect(collect(b, 'An', -5)).toEqual({ An: -10, Bình: 5, Chi: 5 })
  expect(sumOf(addEntry(b, collect(b, 'Chi', 7), 1))).toBe(0)
})

it('numbers rounds only, and never loses points when the list is full', () => {
  let b = make([[1, -1, 0]])
  b = press(b, 'An', 1, 10)
  b = addEntry(b, { An: 2 }, 20)
  expect(Array.from(roundNumbers(b).values())).toEqual([1, 2])
  for (let i = 0; i < MAX_ROUNDS + 5; i++) b = addEntry(b, { An: 1 }, i, true)
  expect(b.rounds).toHaveLength(MAX_ROUNDS)
  expect(totalOf(b, 'An')).toBe(4 + MAX_ROUNDS + 5)
  expect(totalOf(b, 'Bình')).toBe(-1)
})

it('gives everyone a different, readable colour', () => {
  const b = addPlayers(emptyBoard(), Array.from({ length: 12 }, (_, i) => `P${i}`).join(','))
  expect(new Set(b.players.map((p) => p.color)).size).toBe(12)
  expect(addPlayers(removePlayer(b, b.players[3].id), 'X').players[11].color).toBe(3)
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  for (const { bg, dark } of PLAYER_COLORS) expect(dark ? (lum(bg) + 0.05) / 0.05 : 1.05 / (lum(bg) + 0.05)).toBeGreaterThan(4.5)
})

it('cycles the step and changes seats', () => {
  expect([1, 5, 10].map((s) => nextStep(s, 1))).toEqual([5, 10, 1])
  expect([1, 3, 5, 10].map((s) => nextStep(s, 3))).toEqual([3, 5, 10, 1])
  expect(nextStep(10, 25)).toBe(25)
  const b = make([])
  const names = (x: ScoreBoard) => x.players.map((p) => p.name).join()
  expect(names(movePlayer(b, 'Chi', -1))).toBe('An,Chi,Bình')
  expect(movePlayer(b, 'An', -1)).toBe(b)
  expect(movePlayer(b, 'Chi', 1)).toBe(b)
})

it('scores a finishing order', () => {
  const n = (count: number) => addPlayers(emptyBoard(), Array.from({ length: count }, (_, i) => `P${i}`).join(','))
  expect(rankPoints(n(2))).toEqual([1, -1])
  expect(rankPoints(n(3))).toEqual([1, 0, -1])
  expect(rankPoints(n(4))).toEqual([2, 1, -1, -2])
  expect(rankPoints(n(5))).toEqual([2, 1, 0, -1, -2])
  for (let i = 2; i <= 12; i++) expect(rankPoints(n(i)).reduce((a, b) => a + b, 0)).toBe(0)
  expect([0, 1, 2, 3].map((i) => placeName(i, 4))).toEqual(['Nhất', 'Nhì', 'Ba', 'Bét'])
  expect(rankPoints({ ...n(3), lowWins: true })).toEqual([-1, 0, 1])
  const b = make([])
  expect(scoresByRank(b, ['Chi'])).toBeNull()
  expect(scoresByRank(b, ['Chi', 'An'])).toEqual({ Chi: 1, An: 0, Bình: -1 })
  expect(scoresByRank({ ...b, rankPoints: [10, -3, -7] }, ['An', 'Bình', 'Chi'])).toEqual({ An: 10, Bình: -3, Chi: -7 })
  // Set for another number of players: back to the usual ones
  expect(rankPoints({ ...b, rankPoints: [5, -5] })).toEqual([1, 0, -1])
  expect(sanitizeBoard({ ...b, rankPoints: [1, 'x', 2] }).rankPoints).toEqual([])
})

it('gives running totals and round axis values', () => {
  const b = addEntry(addEntry(make([]), { An: 5, Chi: -5 }, 1), { An: -2 }, 2, true)
  expect(progress(b)).toEqual([
    { label: 'Bắt đầu', totals: { An: 0, Bình: 0, Chi: 0 } },
    { label: 'Sau ván 1', totals: { An: 5, Bình: 0, Chi: -5 } },
    { label: 'Lần ghi 2', totals: { An: 3, Bình: 0, Chi: -5 } },
  ])
  expect(niceTicks(-130, 125)).toEqual([-200, -100, 0, 100, 200])
  expect(niceTicks(0, 0)).toEqual([0, 1, 2])
  for (const [a, z] of [[0, 1], [-3, 0], [-99999, 99999], [-7, 13], [0, 47]]) {
    const t = niceTicks(a, z)
    expect(t[0] <= a && t[t.length - 1] >= z && t.includes(0) && t.length >= 3 && t.length <= 6).toBe(true)
  }
})

it('starts a new game and keeps who won, and counts rounds won', () => {
  const b = { ...addEntry(addEntry(addEntry(make([]), { An: 10, Bình: 3 }, 1), { An: 4, Bình: 4 }, 2), { Chi: 50 }, 3, true), target: 50 }
  expect(playerStats(b).map((s) => [s.player.name, s.firsts, s.best, s.worst])).toEqual([['An', 2, 10, 4], ['Bình', 1, 4, 3], ['Chi', 0, 0, 0]])
  expect(playerStats({ ...b, lowWins: true }).map((s) => s.firsts)).toEqual([0, 0, 2])
  const next = newGame(b)
  expect(next.rounds).toEqual([])
  expect(next.players.map((p) => p.wins ?? 0)).toEqual([0, 0, 1])
  expect(sanitizeBoard(JSON.parse(JSON.stringify(next))).players.map((p) => p.wins ?? 0)).toEqual([0, 0, 1])
  expect(newGame(newGame({ ...next, rounds: b.rounds })).players[2].wins).toBe(2)
})

it('has ready-made points by place', () => {
  expect(stylePoints('ladder', 4, false)).toEqual([6, -1, -2, -3])
  expect(stylePoints('winner', 4, false)).toEqual([3, -1, -1, -1])
  expect(stylePoints('winner', 3, true)).toEqual([-2, 1, 1])
  for (const style of ['even', 'ladder', 'winner'] as const) for (let n = 2; n <= 12; n++) expect(stylePoints(style, n, false).reduce((a, b) => a + b, 0)).toBe(0)
  expect(scoresByRank(make([]), ['Chi', 'An'], 3)).toEqual({ Chi: 3, An: 0, Bình: -3 })
})

it('offers groups from other tables once each', () => {
  const t = (id: string, names: string) => ({ ...addPlayers(emptyBoard(), names), id })
  const boards = [t('1', 'An, Bình'), t('2', 'Chi, Dũng, Hà'), t('3', 'bình, an'), t('4', 'Người 1, Người 2'), t('5', 'Một'), t('6', '')]
  const names = knownGroups({ boards, current: '6', full: false }).map((g) => g.map((p) => p.name).join())
  expect(names).toEqual(['bình,an', 'Chi,Dũng,Hà'])
  expect(knownGroups({ boards, current: '2', full: false })).toHaveLength(1)
})

it('swaps two seats and keeps the scores with the people', () => {
  const b = addEntry(make([]), { An: 5, Chi: -5 }, 1)
  const s = swapPlayers(b, 'An', 'Chi')
  expect(s.players.map((p) => p.name)).toEqual(['Chi', 'Bình', 'An'])
  expect(totalOf(s, 'An')).toBe(5)
  expect(swapPlayers(b, 'An', 'An')).toBe(b)
  expect(swapPlayers(b, 'An', 'x')).toBe(b)
})
