import { cellsOf, clearing, dropHouse, facing, filling, lit, loadHouses, LONGEST, MOST_HOUSES, placed, STAMPS, storeHouse, sweep, sweepTo } from '@/lib/games/ar/build'
import { cellOf, keyOf, kind, MAX_BLOCKS, roofless, type Cell } from '@/lib/games/ar/world'

beforeEach(() => localStorage.clear())
const AWAY = [99, 99, 99]

describe('sweeping', () => {
  test('a wall rises where one looks, facing the player, one block thick', () => {
    // Two blocks above the floor, looking along -z at a spot four blocks away.
    const s = sweep('tuong', [0, 0, -4], [0, -0.4, -1])
    s.end = sweepTo(s, [0, 2, 0], [0.5, 0.25, -1], 30)
    expect(s.end).toEqual([2, 3, -4])
    expect(cellsOf(s)).toHaveLength(3 * 4)
    expect(new Set(cellsOf(s).map((c) => c[2]))).toEqual(new Set([-4]))
  })
  test('a floor spreads at its own height, a ceiling as well', () => {
    const floor = sweep('san', [0, 0, -2], [0, -1, -1])
    expect(sweepTo(floor, [0, 3, 0], [1, -0.5, -1], 30)).toEqual([5, 0, -5])
    const ceiling = sweep('san', [0, 5, 0], [0, 1, 0])
    expect(sweepTo(ceiling, [0, 2, 0], [-1, 1, 0], 30)).toEqual([-3, 5, 0])
  })
  test('looking past the plane keeps the last end; too far is cut off; never below the ground', () => {
    const s = sweep('san', [0, 0, 0], [0, -1, 0])
    s.end = [3, 0, 2]
    expect(sweepTo(s, [0, 3, 0], [1, 0.1, 0], 30)).toEqual([3, 0, 2])
    expect(sweepTo(s, [0, 3, 0], [1, -0.06, 0], 999)[0]).toBe(LONGEST - 1)
    const wall = sweep('tuong', [0, 1, -4], [0, 0, -1])
    expect(sweepTo(wall, [0, 2, 0], [0, -3, -1], 30)[1]).toBe(0)
  })
  test('fills only what is empty, not the player, and never too much', () => {
    const world = new Map([[keyOf([1, 0, 0]), 2]])
    const cells: [Cell, number][] = [[[0, 0, 0], 4], [[1, 0, 0], 4], [[2, 0, 0], 4]]
    expect(filling(world, cells, AWAY).map((c) => cellOf(c.key)[0])).toEqual([0, 2])
    expect(filling(world, cells, [2, 0.5, 0]).map((c) => cellOf(c.key)[0])).toEqual([0])
    const full = new Map(Array.from({ length: MAX_BLOCKS - 1 }, (_, i) => [i, 0]))
    expect(filling(full, [[[0, 40, 0], 1], [[1, 40, 0], 1]], AWAY)).toHaveLength(1)
    expect(clearing(world, [[0, 0, 0], [1, 0, 0]])).toEqual([{ key: keyOf([1, 0, 0]), from: 2, to: -1 }])
  })
})

describe('ready-made things', () => {
  test.each(STAMPS.map((s) => [s.name, s] as const))('%s stands on the floor, whole blocks, each once, whichever way it looks', (_, s) => {
    expect(s.blocks.length).toBeGreaterThan(3)
    for (const turn of [0, 1, 2, 3]) {
      const cells = placed(s, turn, [5, 2, -3]).map(([c]) => c)
      expect(Math.min(...cells.map((c) => c[1]))).toBe(2)
      expect(cells.every((c) => c.every(Number.isInteger))).toBe(true)
      expect(new Set(cells.map((c) => c.join())).size).toBe(s.blocks.length)
    }
  })
  test('the front looks at the player, the rest lies behind', () => {
    const stairs = STAMPS.find((s) => s.id === 'cau-thang')!
    const top = (dir: number[]) => placed(stairs, facing(dir)).filter(([c]) => c[1] === 3).map(([c]) => c)
    expect(top([0, 0, -1]).every((c) => c[2] === -3)).toBe(true)
    expect(top([0, 0, 1]).every((c) => c[2] === 3)).toBe(true)
    expect(top([1, 0, 0]).every((c) => c[0] === 3)).toBe(true)
    expect(top([-1, 0, 0]).every((c) => c[0] === -3)).toBe(true)
  })
})

describe('houses side by side', () => {
  test('kept, listed newest first, thrown away', () => {
    expect(storeHouse('Trống', 0.5, new Map())).toBeNull()
    storeHouse('Nhà sàn', 0.25, roofless(), 1000)
    storeHouse('', 0.5, new Map([[7, 1]]), 2000)
    expect(loadHouses().map((h) => [h.name, h.size, h.blocks.size])).toEqual([['Nhà 2', 0.5, 1], ['Nhà sàn', 0.25, roofless().size]])
    expect(dropHouse(loadHouses()[0].id).map((h) => h.name)).toEqual(['Nhà sàn'])
  })
  test('so many and no more; damaged storage is empty storage', () => {
    for (let i = 0; i < MOST_HOUSES; i++) storeHouse(`${i}`, 0.5, new Map([[1, 1]]), i + 1)
    expect(storeHouse('một nữa', 0.5, new Map([[1, 1]]))).toBeNull()
    localStorage.setItem('wv-ar-xay-nha-kho', '[{"id":3},null,{"id":"a","name":"b","size":9}]')
    expect(loadHouses()).toEqual([])
  })
})

test('lamps light up what is near them', () => {
  const world = new Map<number, number>([[keyOf([0, 2, 0]), kind('lamp')], [keyOf([1, 2, 0]), 2], [keyOf([20, 2, 0]), 2]])
  const at = lit(world)
  expect(at(keyOf([0, 2, 0]))).toBe(1)
  expect(at(keyOf([1, 2, 0]))).toBeGreaterThan(0.8)
  expect(at(keyOf([20, 2, 0]))).toBe(0)
})
