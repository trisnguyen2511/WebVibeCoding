import {
  CHECK_GESTURES,
  CHECK_HOLD_MS,
  DARK_LUMA,
  GLARE_LUMA,
  GOOD_DEPTH,
  checklistComplete,
  checklistProgress,
  distanceHint,
  emptyChecklist,
  frameBrightness,
  handStatusText,
  lightingHint,
  readinessText,
  updateChecklist,
} from '@/lib/games/doodle-duel/camera-check'
import { depthFromPalm } from '@/lib/games/doodle-duel/hand-model'

describe('doodle-duel camera check — distance', () => {
  it('asks for a hand when none is seen', () => {
    expect(distanceHint(0).level).toBe('none')
    expect(distanceHint(Number.NaN).level).toBe('none')
  })

  it('small palm → come closer, big palm → move back, middle → good', () => {
    expect(distanceHint(0.08).level).toBe('far')
    expect(distanceHint(0.08).text).toMatch(/lại gần/)
    expect(distanceHint(0.25).level).toBe('near')
    expect(distanceHint(0.25).text).toMatch(/ra xa/)
    const mid = distanceHint(0.165)
    expect(mid.level).toBe('good')
    expect(mid.depth).toBeGreaterThanOrEqual(GOOD_DEPTH.min)
    expect(mid.depth).toBeLessThanOrEqual(GOOD_DEPTH.max)
  })

  it('uses the same depth scale as the duel', () => {
    expect(distanceHint(0.15).depth).toBeCloseTo(depthFromPalm(0.15, 1))
  })

  it('on the 0.5× lens the same palm size reads as closer', () => {
    expect(distanceHint(0.07, 'normal').level).toBe('far')
    expect(distanceHint(0.07, 'ultra').level).toBe('good')
  })
})

describe('doodle-duel camera check — lighting', () => {
  const px = (r: number, g: number, b: number, n = 4) => Array.from({ length: n }, () => [r, g, b, 255]).flat()

  it('averages luma over RGBA pixels', () => {
    expect(frameBrightness([])).toBe(0)
    expect(frameBrightness(px(0, 0, 0))).toBe(0)
    expect(frameBrightness(px(255, 255, 255))).toBeCloseTo(255)
    expect(frameBrightness([...px(0, 0, 0, 1), ...px(200, 200, 200, 1)])).toBeCloseTo(100)
  })

  it('flags a dark or washed-out frame, stays quiet otherwise', () => {
    expect(lightingHint(DARK_LUMA - 1).level).toBe('dark')
    expect(lightingHint(DARK_LUMA - 1).text).toMatch(/tối/)
    expect(lightingHint(GLARE_LUMA + 1).level).toBe('glare')
    expect(lightingHint(120)).toEqual({ level: 'ok', text: null })
  })
})

describe('doodle-duel camera check — gesture checklist', () => {
  it('lists ☝️ vẽ, ✊ xong, ✌️ xoá', () => {
    expect(CHECK_GESTURES.map((g) => `${g.emoji} ${g.action}`)).toEqual(['☝️ vẽ', '✊ xong', '✌️ xoá'])
  })

  it('ticks a gesture only after it is held', () => {
    let s = emptyChecklist()
    s = updateChecklist(s, 'point', 1000)
    expect(s.done).toEqual([])
    s = updateChecklist(s, 'point', 1000 + CHECK_HOLD_MS - 1)
    expect(s.done).toEqual([])
    expect(checklistProgress(s, 'point', 1000 + CHECK_HOLD_MS / 2)).toBeCloseTo(0.5)
    s = updateChecklist(s, 'point', 1000 + CHECK_HOLD_MS)
    expect(s.done).toEqual(['point'])
    expect(checklistProgress(s, 'point', 0)).toBe(1)
  })

  it('a flicker into another pose restarts the hold', () => {
    let s = updateChecklist(emptyChecklist(), 'grab', 0)
    s = updateChecklist(s, 'open', 200)
    s = updateChecklist(s, 'grab', 300)
    s = updateChecklist(s, 'grab', 300 + CHECK_HOLD_MS - 1)
    expect(s.done).toEqual([])
    expect(checklistProgress(s, 'peace', 400)).toBe(0)
  })

  it('ignores poses that are not on the list and returns the same state when nothing changes', () => {
    let s = updateChecklist(emptyChecklist(), 'open', 0)
    const same = updateChecklist(s, 'open', 5000)
    expect(same).toBe(s)
    s = updateChecklist(s, 'pinch', 6000)
    s = updateChecklist(s, 'pinch', 9000)
    expect(s.done).toEqual([])
  })

  it('is complete after all three, and the verdict follows', () => {
    let s = emptyChecklist()
    let t = 0
    for (const g of CHECK_GESTURES) {
      s = updateChecklist(s, g.pose, t)
      t += CHECK_HOLD_MS
      s = updateChecklist(s, g.pose, t)
      t += 10
    }
    expect(checklistComplete(s)).toBe(true)
    expect(readinessText(s, true)).toMatch(/sẵn sàng/)
    expect(readinessText(s, false)).toMatch(/khoảng cách/)
    expect(readinessText(emptyChecklist(), false)).toBe('Làm thêm 3 cử chỉ để kiểm tra')
  })

  it('status line', () => {
    expect(handStatusText(true, true)).toBe('Thấy tay ✓')
    expect(handStatusText(false, true)).toBe('Chưa thấy tay')
    expect(handStatusText(false, false)).toMatch(/Đang tải/)
  })
})
