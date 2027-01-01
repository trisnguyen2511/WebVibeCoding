import { aim, keyOf, type World } from '@/lib/games/ar/world'
import { FAR, Shrink, TOY } from '@/lib/games/ar/mini'

const run = (s: Shrink, mini: boolean, seconds: number, size = 0.25) => { for (let t = 0; t < seconds; t += 1 / 60) s.step(mini, size, 1000 / 60) }

test('a block becomes as small as a toy, and back again to exactly its size', () => {
  const s = new Shrink()
  run(s, true, 0.4)
  expect(s.times).toBeGreaterThan(1.5)
  expect(s.times).toBeLessThan(0.25 / TOY)
  run(s, true, 2.5)
  expect(0.25 / s.times).toBeCloseTo(TOY, 6)
  run(s, false, 2.5)
  expect(s.times).toBe(1)
  expect(s.step(true, 1, 16, true)).toBeCloseTo(1 / TOY, 6)
})
test('seen through the phone, the model stands where the house stands', () => {
  const s = new Shrink()
  s.step(true, 0.25, 16, true)
  const eye = { p: [0.1, 0.4, 0.5] as [number, number, number], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }
  const far = s.look(eye)
  // A corner of a block, one metre up in life, seen at the same angle as its toy.
  const [x, y, z] = [0.25, 1, -0.5]
  const n = s.times
  const angle = (p: readonly number[], q: readonly number[]) => [(q[0] - p[0]) / (q[2] - p[2]), (q[1] - p[1]) / (q[2] - p[2])]
  expect(angle(far.p, [x, y, z])[0]).toBeCloseTo(angle(eye.p, [x / n, y / n, z / n])[0], 9)
  expect(angle(far.p, [x, y, z])[1]).toBeCloseTo(angle(eye.p, [x / n, y / n, z / n])[1], 9)
  expect(new Shrink().look(eye)).toBe(eye)
})
test('from a chair one reaches every part of the model', () => {
  const s = new Shrink()
  s.step(true, 0.25, 16, true)
  const world: World = new Map([[keyOf([3, 0, -4]), 1]])
  const p = s.look({ p: [0, 0.9, 0.9], R: [] }).p.map((v) => v / 0.25) as [number, number, number]
  const to = [3 - p[0], 0.5 - p[1], -4 - p[2]] as [number, number, number]
  expect(aim(world, p, to, FAR)?.hit).toEqual([3, 0, -4])
  expect(aim(world, p, to, 30)).toBeNull()
})
