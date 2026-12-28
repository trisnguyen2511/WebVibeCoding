/** @jest-environment node */
import { addEntry, addPlayers, emptyBoard, emptyStore, press, totalOf, type ScoreBoard } from '@/lib/score-board'
import { MAX_CODE, decodeResult, encodeResult, keepResult } from '@/lib/score-share'

const AT = 1_798_466_400_000
const people = (names: string): ScoreBoard => addPlayers(emptyBoard('Tiến lên 🎉 thứ 7'), names)
const totals = (b: ScoreBoard) => b.players.map((p) => totalOf(b, p.id))
const rows = (b: ScoreBoard) => b.rounds.map((r) => [!!r.tap, b.players.map((p) => r.scores[p.id])])

it('brings back the whole result', () => {
  let b: ScoreBoard = { ...people('Vĩnh, Linh, Đạt'), zeroSum: true, target: 500, pointValue: 5000, step: 5 }
  const [v, l, d] = b.players.map((p) => p.id)
  b.players[1] = { ...b.players[1], wins: 3, color: 9 }
  b = addEntry(b, { [v]: -85, [l]: 80, [d]: 5 }, 1)
  b = addEntry(b, { [v]: 99_999, [d]: 0 }, 2)
  b = press(b, l, -3, 3)
  const code = encodeResult(b, AT)
  expect(code).toMatch(/^[\w-]+$/)
  const back = decodeResult(code)!
  expect(rows(back.board)).toEqual(rows(b))
  expect(back.board).toMatchObject({ name: b.name, zeroSum: true, lowWins: false, target: 500, pointValue: 5000, step: 5 })
  expect(back.board.players.map((p) => [p.name, p.color, p.wins ?? 0])).toEqual(b.players.map((p) => [p.name, p.color, p.wins ?? 0]))
  expect([back.at, back.skipped]).toEqual([AT, 0])
})

it('keeps a normal evening short', () => {
  let b = people('Vĩnh, Linh, Đạt, Trí')
  for (let i = 0; i < 30; i++) b = addEntry(b, Object.fromEntries(b.players.map((p, k) => [p.id, (k - 1) * 5])), i)
  expect(encodeResult(b, AT).length).toBeLessThan(300)
})

it('stays under the limit with exact totals for very long games', () => {
  let b = people('Một, Hai, Ba, Bốn, Năm, Sáu, Bảy, Tám, Chín, Mười, Mười Một, Mười Hai')
  for (let i = 0; i < 600; i++) b = addEntry(b, Object.fromEntries(b.players.map((p, k) => [p.id, ((i * 37 + k * 91) % 400) - 200])), i, i % 4 === 0)
  const code = encodeResult(b, AT)
  expect(code.length).toBeLessThanOrEqual(MAX_CODE)
  const back = decodeResult(code)!
  expect(totals(back.board)).toEqual(totals(b))
  expect(back.skipped + back.board.rounds.filter((r) => !r.tap).length).toBe(450)
  expect(back.board.rounds.length).toBeGreaterThan(40)
})

it('refuses links that were cut or changed', () => {
  let b = people('An, Bình')
  b = addEntry(b, { [b.players[0].id]: 5 }, 1)
  const code = encodeResult(b, AT)
  for (let n = 0; n < code.length; n++) expect(decodeResult(code.slice(0, n))).toBeNull()
  for (let n = 0; n < code.length - 1; n++) expect(decodeResult(code.slice(0, n) + (code[n] === 'A' ? 'B' : 'A') + code.slice(n + 1))).toBeNull()
  expect(decodeResult('không phải')).toBeNull()
})

it('joins the own tables once', () => {
  let b = people('An, Bình')
  b = addEntry(b, { [b.players[0].id]: 5 }, 1)
  const { board } = decodeResult(encodeResult(b, AT))!
  const first = keepResult(emptyStore(), board)
  expect(first.boards).toHaveLength(1) // the blank table made way
  const played = { ...first, boards: [addEntry(first.boards[0], { p1: 9 }, 2)] }
  const again = keepResult(played, decodeResult(encodeResult(b, AT))!.board)
  expect(again.boards).toEqual(played.boards) // and what was played on stays
  const other = keepResult({ ...first, boards: [b], current: b.id }, board)
  expect(other.boards.map((x) => x.name)).toEqual([b.name, `${b.name.slice(0, 20)} 2`])
  expect(other.current).toBe(board.id)
})
