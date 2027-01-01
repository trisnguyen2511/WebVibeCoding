import { hatBoxes } from '@/components/games/ar/hat-figures'
import { ANIMALS } from '@/lib/games/ar/duel'
import { asHat, HATS, nextHat } from '@/lib/games/ar/hats'
import { allStars } from '@/lib/games/ar/progress'

test('hats open one after the other, and the last one is within reach', () => {
  const needs = HATS.map((h) => h.stars)
  expect(needs).toEqual([...needs].sort((a, b) => a - b))
  expect(nextHat(0)?.id).toBe('non-la')
  expect(nextHat(1000)).toBeUndefined()
  expect(asHat('no')).toBe('khong')
})
test('every hat fits on every animal: on the head, not over the whole of it', () => {
  for (const a of ANIMALS) for (const h of HATS) for (const [, tall, , , y] of hatBoxes(a, h.id)) {
    expect(y - tall / 2).toBeGreaterThan(1.9)
    expect(y).toBeLessThan(5)
  }
})
test('stars of all the games are counted together', () => {
  localStorage.clear()
  expect(allStars()).toBe(0)
  localStorage.setItem('wv-ar-san-ma-sao', '{"d1":3}')
  localStorage.setItem('wv-ar-dau-giay-sao', '{"g1":2}')
  expect(allStars()).toBe(5)
})
