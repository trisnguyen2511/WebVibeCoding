import { bestKey, GAMES } from '@/lib/games/real-action/games'
import { tipsOf } from '@/lib/games/real-action/tips'

it('the waiting room has something to tell before and after the first record', () => {
  expect(tipsOf({})).toHaveLength(13)
  const tips = tipsOf({ [bestKey('quan-giay', 0)]: { ms: 12300, name: 'Tí' } })
  expect(tips).toHaveLength(26)
  expect(tips[1]).toMatch(/^Kỷ lục Quấn Giấy, cuộn nhỏ: 12.3.* giây, Tí$/)
  const best = Object.fromEntries(GAMES.flatMap((g) => [0, 1, 2].map((s) => [bestKey(g.id, s as 0), { ms: 5000, name: 'Sửu' }])))
  const all = tipsOf(best)
  expect(new Set(all).size).toBe(13 + GAMES.length * 3)
  expect(all.every((t) => t.length < 70)).toBe(true)
})
