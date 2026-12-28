import { MAX_PLAYERS, addPlayers, boardText, emptyBoard, payments, readEntry, removePlayer, sanitizeBoard, standings, winners, type ScoreBoard } from '@/lib/score-board'

const make = (rounds: number[][], over: Partial<ScoreBoard> = {}): ScoreBoard => {
  const players = ['An', 'Bình', 'Chi'].map((name) => ({ id: name, name }))
  return { ...emptyBoard(), players, rounds: rounds.map((r, i) => ({ id: String(i), scores: Object.fromEntries(players.map((p, k) => [p.id, r[k]])) })), ...over }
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
  expect(boardText(b, (n) => `${n}đ`)).toBe('Điểm sau 1 ván\n1. An: 5\n2. Bình: −2\n3. Chi: −3\n\nChi → An: 15000đ\nBình → An: 10000đ')
})

it('removes people and survives damaged storage', () => {
  expect(table(removePlayer(make([[1, 2, 3]]), 'Chi'))).toEqual(['1 Bình 2', '2 An 1'])
  const b = make([[1, 2, 3]], { target: 50, zeroSum: true })
  expect(sanitizeBoard(JSON.parse(JSON.stringify(b)))).toEqual(b)
  for (const bad of [null, 1, 'x', [], {}, { players: 'x', rounds: 5 }, { players: [{ id: 1 }], rounds: [{ id: 'a' }], target: -1 }]) expect(sanitizeBoard(bad)).toEqual(emptyBoard())
})
