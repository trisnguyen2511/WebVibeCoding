import { bestKey, GAMES, MOST_STARS } from '@/lib/games/real-action/games'
import { tipsOf } from '@/lib/games/real-action/tips'

it('the waiting room has something to tell before and after the first record', () => {
  expect(tipsOf({})).toHaveLength(29)
  const tips = tipsOf({ [bestKey('quan-giay', 0)]: { ms: 12300, name: 'Tí' } })
  expect(tips).toHaveLength(58)
  expect(tips[1]).toMatch(/^Kỷ lục Quấn Giấy, cuộn nhỏ: 12.3.* giây, Tí$/)
  const best = Object.fromEntries(GAMES.flatMap((g) => [0, 1, 2].map((s) => [bestKey(g.id, s as 0), { ms: 5000, name: 'Sửu' }])))
  const all = tipsOf(best)
  expect(new Set(all).size).toBe(29 + GAMES.length * 3)
  expect(all.every((t) => t.length < 70)).toBe(true)
  expect(tipsOf({}, { 'tang-bong-0': 3 })).toContain(`Sổ sao đồng đội: cả nhà gom được 3/${MOST_STARS} sao`)
})
