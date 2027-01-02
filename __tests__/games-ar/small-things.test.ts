import { thingOf, thingShape } from '@/components/games/ar/small-things'
import { THING_STAMPS } from '@/lib/games/ar/build'
import { houseCode, houseFrom } from '@/lib/games/ar/house-link'
import { BLOCKS, isSmall, keyOf, kind, pack, unpack } from '@/lib/games/ar/world'

const small = BLOCKS.map((_, type) => type).filter(isSmall)

test('món nào cũng có hình, nằm gọn trong một ô, đứng sát đất và không nặng', () => {
  expect(small.length).toBe(11)
  expect(Array.from(thingOf.keys()).sort((a, b) => a - b)).toEqual(small)
  for (const type of small) {
    const g = thingShape(thingOf.get(type)!)
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    for (const v of [min.x, min.y, min.z]) expect(v).toBeGreaterThanOrEqual(-0.501)
    for (const v of [max.x, max.y, max.z]) expect(v).toBeLessThanOrEqual(0.501)
    expect(min.y).toBeLessThan(-0.49)
    expect(g.getIndex()!.count / 3).toBeLessThan(900)
    // Drawn with the same list of materials as a block.
    expect(g.groups).toHaveLength(1)
  }
})

test('nhìn từ bốn phía như nhau: không phải nhớ nó quay về đâu', () => {
  const sign = (list: readonly (readonly (string | number | undefined)[])[]) => list.map((b) => b.map((v) => (typeof v === 'number' ? (Math.round(v * 1000) || 0) : v)).join()).sort().join('|')
  // The candle has one drop of wax.
  for (const type of small.filter((t) => t !== kind('candle'))) {
    const list = thingOf.get(type)!
    expect(sign(list.map(([w, h, d, x, y, z, c, f]) => [d, h, w, z, y, -x, c, f]))).toBe(sign(list.map(([w, h, d, x, y, z, c, f]) => [w, h, d, x, y, z, c, f])))
  }
})

test('đặt được từng món, lưu được, gửi được bằng link', () => {
  expect(THING_STAMPS.map((s) => s.blocks[0][1])).toEqual(small)
  const all = new Map(BLOCKS.map((_, i) => [keyOf([i - 16, 0, 0]), i]))
  expect(unpack(pack(all))).toEqual(all)
  const code = houseCode('Nhà', 0.5, all)
  expect(houseFrom(code)?.blocks).toEqual(all)
})

test('link gửi từ bản trước vẫn mở ra đúng nhà', () => {
  const g = houseFrom('Nh%C3%A0~50~0.0.0.3.1.1~BAV')
  expect(Array.from(g?.blocks ?? [])).toEqual([[keyOf([0, 0, 0]), 0], [keyOf([2, 0, 0]), 20]])
})
