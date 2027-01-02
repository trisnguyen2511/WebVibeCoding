import { sheetFor } from '@/components/games/ar/paper'

describe('tờ giấy trên màn hình máy khác', () => {
  // [máy, rộng, cao phần trống, điện thoại, tờ nào, ít nhất bao nhiêu phần cỡ thật]
  const screens: [string, number, number, boolean, number, number][] = [
    ['iPhone SE', 351, 470, true, 1, 0.85],
    ['iPhone', 366, 650, true, 1, 0.99],
    ['Android nhỏ', 336, 560, true, 1, 0.9],
    ['iPad', 744, 860, false, 2, 0.9],
    ['laptop', 1400, 640, false, 1, 0.99],
  ]
  it.each(screens)('%s: chọn đúng tờ, vừa màn hình và gần đúng cỡ', (_, w, h, phone, sheet, least) => {
    const fit = sheetFor(w, h, phone)
    expect(fit.sheet).toBe(sheet)
    expect(fit.part).toBeGreaterThanOrEqual(least)
    expect(fit.width).toBeLessThanOrEqual(w + 0.01)
  })

  it('điện thoại nằm ngang thì tờ giấy quá nhỏ, phải nhắc xoay máy', () => {
    expect(sheetFor(560, 366, true).part).toBeLessThan(0.7)
  })
})
