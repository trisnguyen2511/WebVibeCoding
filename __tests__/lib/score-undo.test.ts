import { addEntry, addPlayers, emptyStore, newGame, press, removePlayer, totalOf, type ScoreBoard } from '@/lib/score-board'
import { boardOf, canUndo, changeBoard, changeStore, fresh, moved, redo, undo, type ScoreState } from '@/lib/score-undo'

const start = () => changeBoard(fresh(emptyStore()), (b) => addPlayers(b, 'An, Bình, Chi, Dũng'))
const id = (s: ScoreState, i: number) => boardOf(s.store).players[i].id
const totals = (s: ScoreState) => boardOf(s.store).players.map((p) => totalOf(boardOf(s.store), p.id))
const tap = (s: ScoreState, i: number, d: number, at: number) => changeBoard(s, (b) => press(b, id(s, i), d, at))

it('takes back and brings back every kind of change', () => {
  let s = start()
  s = changeBoard(s, (b) => addEntry(b, { [id(s, 0)]: 5 }, 1))
  s = changeBoard(s, (b) => ({ ...b, rounds: b.rounds.map((r) => ({ ...r, scores: { [id(s, 0)]: 9 } })) }))
  s = changeBoard(s, (b) => removePlayer(b, id(s, 0)))
  expect(boardOf(s.store).players).toHaveLength(3)
  s = undo(s)
  expect(totals(s)).toEqual([9, 0, 0, 0])
  s = undo(s)
  expect(totals(s)).toEqual([5, 0, 0, 0])
  s = redo(redo(s))
  expect(boardOf(s.store).players).toHaveLength(3)
  s = undo(undo(undo(undo(s))))
  expect(boardOf(s.store).players).toHaveLength(0)
  expect(canUndo(s)).toBe(false)
  expect(undo(s)).toBe(s)
  // Something new drops what could be brought back
  s = changeBoard(redo(s), (b) => addEntry(b, { [b.players[1].id]: 1 }, 3))
  expect(redo(s)).toBe(s)
})

it('counts quick presses as one step, and a new game can be taken back', () => {
  let s = start()
  s = tap(tap(tap(s, 0, 1, 1000), 0, 1, 1200), 0, 1, 1400)
  expect(totals(s)[0]).toBe(3)
  expect(totals(undo(s))[0]).toBe(0)
  s = tap(s, 0, 1, 9000)
  expect(totals(undo(s))[0]).toBe(3)
  // + then − at once leaves nothing behind, and undo still steps back sensibly
  let z = tap(tap(start(), 1, 1, 1000), 1, -1, 1100)
  expect(totals(z)[1]).toBe(0)
  z = undo(z)
  expect(totals(z)[1]).toBe(1)
  s = changeBoard(changeBoard(s, (b) => ({ ...b, target: 4 })), newGame)
  expect(boardOf(s.store).players[0].wins).toBe(1)
  s = undo(s)
  expect(totals(s)[0]).toBe(4)
  expect(boardOf(s.store).players[0].wins).toBeUndefined()
  expect(boardOf(s.store).target).toBe(4) // rules aren't steps
})

it('falls back to the last entry after a reload and forgets steps of another table', () => {
  let s = start()
  s = changeBoard(s, (b) => addEntry(addEntry(b, { [b.players[0].id]: 5 }, 1), { [b.players[1].id]: 7 }, 2))
  const reopened = undo(fresh(s.store))
  expect(totals(reopened)).toEqual([5, 0, 0, 0])
  expect(totals(redo(reopened))).toEqual([5, 7, 0, 0])
  expect(changeStore(s, { ...s.store, full: true }).past).toBe(s.past)
  const other: ScoreBoard = { ...boardOf(s.store), id: 'other' }
  expect(changeStore(s, { ...s.store, boards: [...s.store.boards, other], current: 'other' }).past).toEqual([])
})

it('says what moved', () => {
  const s = start()
  const b = boardOf(s.store)
  const p = b.players.map((x) => x.id)
  expect(moved(b, addEntry(b, { [p[0]]: 5, [p[1]]: -5 }, 1))).toBe('An +5, Bình −5')
  expect(moved(b, addEntry(b, { [p[0]]: 5, [p[1]]: -5, [p[2]]: 1, [p[3]]: -1 }, 1))).toBe('An +5, Bình −5 và 2 người khác')
  expect(moved(b, b)).toBe('')
})

it('keeps two people pressing at the same time apart, each as one step', () => {
  let s = start()
  for (let i = 0; i < 5; i++) s = tap(tap(s, 0, 1, 1000 + i * 200), 2, 5, 1100 + i * 200)
  expect(totals(s)).toEqual([5, 0, 25, 0])
  expect(boardOf(s.store).rounds).toHaveLength(2)
  s = undo(s)
  expect(totals(s)).toEqual([5, 0, 0, 0])
  expect(totals(redo(s))).toEqual([5, 0, 25, 0])
  expect(totals(undo(s))).toEqual([0, 0, 0, 0])
  // After a pause it is a new step
  expect(boardOf(tap(s, 0, 1, 9000).store).rounds).toHaveLength(2)
})
