import { COLORS, MOST } from '@/lib/games/ar/domino'
import { fromCode, isOpen, loadFell, loadLayout, loadStars, nextLevel, saveFell, saveLayout, saveStars, toCode } from '@/lib/games/ar/domino-keep'
import { LEVELS } from '@/lib/games/ar/domino-levels'
import { Melody, scoreOf, TUNES, tuneOf } from '@/lib/games/ar/domino-tunes'
import { SHAPES, Yard } from '@/lib/games/ar/domino-yard'

const play = (y: Yard) => { y.push(); for (let i = 0; i < 60 * 90 && y.stage === 'run'; i++) y.advance(1 / 60); return y.result }
const stroke = (y: Yard, ...p: [number, number][]) => { y.down(...p[0]); p.forEach((q) => y.move(...q)); return y.up() }

describe('puzzles', () => {
  test.each(LEVELS.map((l) => [l.name, l] as const))('%s can be done with three stars', (_, level) => {
    const y = new Yard(level)
    y.showWay()
    // By one's own hand, it would have been worth three.
    expect(y.shownHow).toBe(true)
    y.shownHow = false
    const r = play(y)
    expect({ used: y.used, ...r }).toMatchObject({ stars: 3, broken: 0, left: 0 })
    expect(y.used).toBeGreaterThan(level.par[0] - 6)
    expect(level.stock).toBeGreaterThan(level.par[1])
  })
  test('nothing is won by pushing alone', () => {
    for (const level of LEVELS) expect(play(new Yard(level))?.stars).toBe(0)
  })
  test('more pieces, fewer stars; an empty box says so', () => {
    const y = new Yard(LEVELS[0])
    stroke(y, [-3, 0], [-1, 2], [1, 2], [2.6, 0.4])
    expect(play(y)?.stars).toBeGreaterThan(0)
    y.again()
    expect(stroke(y, [-3, 3], [6, 3], [6, 5], [-3, 5])).toBe('Hết domino rồi')
    expect(y.used).toBe(LEVELS[0].stock)
  })
})

test.each(SHAPES.map((s) => [s.name, s.id] as const))('%s falls to the last piece', (_, id) => {
  const y = new Yard()
  y.tool = id
  expect(y.down(0, 0)).toBeNull()
  expect(y.dominoes).toBeGreaterThan(20)
  expect(play(y)).toMatchObject({ left: 0 })
})
test('taking back: a line, something rubbed out, everything', () => {
  const y = new Yard()
  stroke(y, [0, 0], [6, 0])
  const n = y.dominoes
  expect(n).toBeGreaterThan(10)
  y.tool = 'xoa'
  stroke(y, [3, 0], [3.2, 0])
  expect(y.dominoes).toBeLessThan(n)
  y.undo()
  expect(y.dominoes).toBe(n)
  y.clear()
  expect(y.dominoes).toBe(0)
  expect(y.push()).toBe(false)
  y.undo()
  expect(y.dominoes).toBe(n)
  expect(y.first?.id).toBe(Math.min(...y.pieces.map((p) => p.id)))
  y.undo()
  expect(y.canUndo).toBe(false)
  expect(y.dominoes).toBe(0)
})
test('after the fall everything stands up again where it was', () => {
  const y = new Yard()
  stroke(y, [0, 0], [6, 0])
  const before = JSON.stringify(y.pieces)
  expect(play(y)).toMatchObject({ left: 0 })
  stroke(y, [0, 3], [6, 3])
  y.again()
  expect(JSON.stringify(y.pieces)).toBe(before)
  expect([y.stage, y.result]).toEqual(['build', null])
})
test('no more than there is room for, and every colour of the rainbow', () => {
  const y = new Yard()
  for (let i = 0; i < 20; i++) stroke(y, [-15, i * 2], [15, i * 2])
  expect(y.pieces.length).toBe(MOST)
  expect(new Set(y.pieces.map((p) => p.color)).size).toBe(COLORS.length - 1)
})
test('what the machine has laid earns nothing, until one starts over', () => {
  const y = new Yard(LEVELS[0])
  y.showWay()
  expect(play(y)).toMatchObject({ rung: 1, stars: 0 })
  y.clear()
  stroke(y, [-3, 0], [2.6, 0])
  expect(play(y)?.stars).toBe(3)
})
describe('what is kept and sent', () => {
  beforeEach(() => localStorage.clear())
  const y = new Yard()
  y.tool = 'hoa'
  y.down(3, -2)
  y.tool = 'bong'
  y.down(-7, 5)
  test('a layout falls the same after the trip', () => {
    const got = fromCode(toCode(y.pieces))!
    expect(got).toHaveLength(y.pieces.length)
    got.forEach((p, i) => { expect(p.x).toBeCloseTo(y.pieces[i].x, 1); expect([p.kind, p.color]).toEqual([y.pieces[i].kind, y.pieces[i].color]) })
    const fell = play(y)
    expect(play(new Yard(null, got))).toMatchObject({ fell: fell!.fell, left: 0 })
    saveLayout(y.pieces)
    expect(loadLayout()).toHaveLength(y.pieces.length)
    saveLayout([])
    expect(loadLayout()).toEqual([])
  })
  test('nonsense is nothing', () => {
    for (const bad of [null, '', 'abc', 'AAAAA!', 'AAAAA_', 'A'.repeat(6 * 401)]) expect(fromCode(bad)).toBeNull()
    localStorage.setItem('wv-ar-domino-sao', '{"d1":9,"zz":2,"d2":2}')
    expect(loadStars()).toEqual({ d2: 2 })
  })
  test('stars open the next one, and only go up', () => {
    expect([isOpen(0, {}), isOpen(1, {})]).toEqual([true, false])
    saveStars('d1', 2)
    saveStars('d1', 1)
    expect(loadStars()).toEqual({ d1: 2 })
    expect(nextLevel(loadStars()).id).toBe('d2')
    saveStars('ngay-2027-01-02', 3)
    saveStars('d2', 1)
    expect(loadStars()).toEqual({ d1: 2, d2: 1 })
    expect(loadStars(true)['ngay-2027-01-02']).toBe(3)
    expect([saveFell(5), saveFell(40), saveFell(40), saveFell(41), loadFell()]).toEqual([false, true, false, true, 41])
  })
})
test('tunes: whole bars, and two lines at once do not hurry it', () => {
  for (const t of TUNES) expect(t.score.replace(/ /g, '').length % 16).toBe(0)
  expect(scoreOf(tuneOf('buom-vang')).filter((n) => n !== null).slice(0, 4)).toEqual([0, 2, 4, 0])
  const m = new Melody(tuneOf('ngoi-sao'))
  expect([m.next(0), m.next(0.01), m.next(0.1), m.next(0.2), m.next(0.3), m.next(0.4)]).toEqual([0, null, null, null, null, 0])
  expect(new Melody(TUNES[0], () => 0).next(0)).toBe(0)
})
