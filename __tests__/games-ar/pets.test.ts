import { loadPets, MOST_PETS, nextCells, PETS, Pets, savePets } from '@/lib/games/ar/pets'
import { keyOf, kind, type Cell } from '@/lib/games/ar/world'

const worldOf = (...cells: Cell[]) => new Map(cells.map((c) => [keyOf(c), kind('stone')]))
const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
beforeEach(() => localStorage.clear())

test('steps one block up or down, not through walls or ceilings', () => {
  expect(nextCells(new Map(), [0, 0, 0])).toHaveLength(4)
  expect(nextCells(worldOf([1, 0, 0]), [0, 0, 0])).toContainEqual([1, 1, 0])
  expect(nextCells(worldOf([1, 0, 0], [1, 1, 0]), [0, 0, 0]).some((c) => c[0] === 1)).toBe(false)
  expect(nextCells(worldOf([1, 0, 0], [0, 1, 0]), [0, 0, 0]).some((c) => c[0] === 1)).toBe(false)
  expect(nextCells(worldOf([0, 0, 0]), [0, 1, 0])).toContainEqual([1, 0, 0])
  expect(nextCells(worldOf([0, 0, 0], [0, 1, 0]), [0, 2, 0])).toEqual([])
})

test('put down far out it can still walk, and come back', () => {
  const out = nextCells(new Map(), [14, 0, -12])
  expect(out).toContainEqual([13, 0, -12])
  expect(out).toContainEqual([14, 0, -11])
  expect(out).not.toContainEqual([15, 0, -12])
})

test('walks about for minutes and is never inside a block', () => {
  const walls: Cell[] = []
  for (let i = -3; i <= 3; i++) walls.push([i, 0, -3], [i, 1, -3], [i, 0, 3], [-3, 0, i], [3, 0, i], [3, 1, i])
  const world = worldOf(...walls, [0, 0, 0], [1, 0, 0], [1, 1, 0])
  const pets = new Pets(seeded(5))
  PETS.forEach((k, i) => pets.add(k, [i - 1, 0, -1]))
  const seen = new Set<string>()
  for (let t = 0; t < 60 * 120; t++) {
    pets.step(world, 1 / 60, null)
    for (const p of pets.list) {
      const at: Cell = [Math.round(p.x), Math.round(p.y + 0.2), Math.round(p.z)]
      seen.add(`${at[0]},${at[2]}`)
      if (!p.moving) expect(world.has(keyOf(at))).toBe(false)
    }
  }
  expect(seen.size).toBeGreaterThan(15)
})

test('falls when the floor goes, climbs out when built over', () => {
  const pets = new Pets(() => 0.01)
  pets.add('meo', [0, 3, 0])
  for (let i = 0; i < 90; i++) pets.step(new Map(), 1 / 60, null)
  expect(pets.list[0].y).toBe(0)
  const over = worldOf([0, 0, 0])
  for (let i = 0; i < 20; i++) pets.step(over, 1 / 60, null)
  expect(pets.list[0].y).toBeGreaterThanOrEqual(1)
})

test('looks at whoever comes near, and is glad to be looked at', () => {
  const pets = new Pets(() => 0.01)
  pets.add('cho', [0, 0, 0])
  Object.assign(pets.list[0], { wait: 9, happy: 0, face: 2 })
  for (let i = 0; i < 60; i++) pets.step(new Map(), 1 / 60, [2, 1, 0])
  expect(pets.list[0].face).toBeCloseTo(0, 1)
  expect(pets.pat([2, 1, 0], [-2, -0.65, 0])).toBe(pets.list[0])
  expect(pets.list[0].happy).toBe(1)
  expect(pets.pat([2, 1, 0], [2, 0, 0])).toBeNull()
})

test('only so many, and remembered', () => {
  const pets = new Pets()
  for (let i = 0; i < MOST_PETS; i++) expect(pets.add('ga', [i, 0, 0])).toBe(true)
  expect(pets.add('ga', [0, 0, 1])).toBe(false)
  savePets(pets.list.slice(0, 2))
  expect(loadPets()).toEqual([['ga', [0, 0, 0]], ['ga', [1, 0, 0]]])
  localStorage.setItem('wv-ar-xay-nha-thu', '[["voi",[0,0,0]],["ga",[0.5,0,0]],null,["tho",[2,0,1]]]')
  expect(loadPets()).toEqual([['tho', [2, 0, 1]]])
})
