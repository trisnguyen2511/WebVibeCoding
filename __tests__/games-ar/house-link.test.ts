import { houseCode, houseFrom, LONGEST_LINK } from '@/lib/games/ar/house-link'
import { BLOCKS, keyOf, MAX_BLOCKS, roofless, type World } from '@/lib/games/ar/world'

const sorted = (w: World) => Array.from(w).sort((a, b) => a[0] - b[0])

test('a house arrives as it was sent, in a short link', () => {
  const code = houseCode('Nhà ~ của Tí', 0.25, roofless())!
  expect(code.length).toBeLessThan(600)
  const got = houseFrom(new URLSearchParams(`nha=${code}`).get('nha'))!
  expect(got).toMatchObject({ name: 'Nhà của Tí', size: 0.25 })
  expect(sorted(got.blocks)).toEqual(sorted(roofless()))
})
test('every kind of block, far out and high up', () => {
  const world = new Map(BLOCKS.map((_, i) => [keyOf([i - 64, i * 3, 63 - i]), i]))
  const got = houseFrom(houseCode('x', 1, world))!
  expect(sorted(got.blocks)).toEqual(sorted(world))
})
test('nothing, or too much, has no link', () => {
  expect(houseCode('x', 1, new Map())).toBeNull()
  const noise = new Map<number, number>()
  for (let i = 0; noise.size < MAX_BLOCKS; i++) noise.set(keyOf([(i * 7) % 60, i % 50, (i * 13) % 61]), i % BLOCKS.length)
  expect(houseCode('x', 1, noise)).toBeNull()
})
test('nonsense opens nothing', () => {
  const ok = 'A~50~0.0.0.2.1.1~BC'
  expect(houseFrom(ok)?.blocks.size).toBe(2)
  for (const bad of [null, '', 'A~50', 'A~33~0.0.0.2.1.1~BC', 'A~50~0.0.0.3.1.1~BC', 'A~50~0.0.0.1.1.1~BC', 'A~50~0.-1.0.2.1.1~BC', 'A~50~63.0.0.2.1.1~BC', 'A~50~0.0.0.2.1.1~BZ', 'A~50~0.0.0.2.1.1~A2', 'A~50~0.0.0.2.1.1~BC~', 'A~50~-64.0.-64.128.64.128~B1048576', `A~50~0.0.0.2.1.1~${'B'.repeat(LONGEST_LINK + 1)}`]) expect(houseFrom(bad)).toBeNull()
})
