import { FALL, falling, growth } from '@/lib/games/ar/grow'
import { cellOf, keyOf, roofless, type World } from '@/lib/games/ar/world'

test('every block comes, lower layers first, and all lie at the end', () => {
  const world = roofless()
  const { at, total } = growth(world)
  expect(at.size).toBe(world.size)
  const byLayer = new Map<number, number[]>()
  at.forEach((t, key) => { const y = cellOf(key)[1]; byLayer.set(y, [...(byLayer.get(y) ?? []), t]) })
  const layers = Array.from(byLayer).sort((a, b) => a[0] - b[0])
  for (let i = 1; i < layers.length; i++) expect(Math.min(...layers[i][1])).toBeGreaterThan(Math.max(...layers[i - 1][1]))
  at.forEach((t) => expect(falling(total, t)).toEqual({ size: 1, up: 0 }))
})

test('a hut takes a moment, a castle does not take forever, nothing at all is no trouble', () => {
  const made = (n: number): World => new Map(Array.from({ length: n }, (_, i) => [keyOf([i % 20, Math.floor(i / 400), Math.floor(i / 20) % 20]), 1]))
  expect(growth(made(4)).total).toBeGreaterThan(2.5)
  // A film is 30 seconds at most.
  expect(growth(made(4000)).total).toBeLessThan(20)
  expect(growth(new Map()).at.size).toBe(0)
})

test('a block is not there, then falls, then lies', () => {
  expect(falling(0.9, 1).size).toBe(0)
  const half = falling(1 + FALL.takes / 2, 1)
  expect(half.size).toBe(1)
  expect(half.up).toBeGreaterThan(0)
  expect(half.up).toBeLessThan(FALL.from)
  expect(falling(3, 1)).toEqual({ size: 1, up: 0 })
})
