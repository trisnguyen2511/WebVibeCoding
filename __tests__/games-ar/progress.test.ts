import { progressOf } from '@/lib/games/ar/progress'
import { arGames } from '@/lib/games/ar/registry'
import { saveRung } from '@/lib/games/ar/duel-ladder'
import { saveBest } from '@/lib/games/ar/golf-round'
import { saveNight } from '@/lib/games/ar/watch'
import { dayOf, saveStars } from '@/lib/games/ar/war-campaign'
import { save } from '@/lib/games/ar/world'

beforeEach(() => localStorage.clear())

test('nothing to say about a game nobody has played', () => {
  for (const g of arGames) expect(progressOf(g.slug)).toBeNull()
  expect(progressOf('khac')).toBeNull()
})
test('every game says how far one has come and what is next', () => {
  save({ size: 0.5, blocks: new Map([[1, 1], [2, 1]]) })
  expect(progressOf('xay-nha')).toEqual({ have: 2, text: 'Nhà của bạn: 2 khối', next: 'Chưa canh đêm nào' })
  saveNight(2)
  saveNight(1)
  expect(progressOf('xay-nha')?.next).toBe('Đêm kế phải canh: đêm 3')
  saveRung('g1', 2)
  expect(progressOf('dau-giay')).toMatchObject({ have: 2, of: 45, next: 'Trận kế: Ếch nhảy' })
  saveBest('v1', 1)
  expect(progressOf('gon')).toMatchObject({ have: 3, of: 72, next: 'Lỗ kế: Góc cua' })
  const now = new Date(2027, 0, 2, 9)
  saveStars('sinh-ton', 1)
  expect(progressOf('chien-tranh', now)).toMatchObject({ have: 0, next: 'Câu đố hôm nay chưa giải' })
  saveStars(`ngay-${dayOf(now)}`, 2)
  expect(progressOf('chien-tranh', now)?.next).toMatch(/^Màn kế: /)
})
