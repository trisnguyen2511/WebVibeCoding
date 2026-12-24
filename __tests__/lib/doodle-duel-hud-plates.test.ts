import { HAND_NEAR_M } from '@/lib/games/doodle-duel/interaction'
import { HUD_PLATES, createHpTrail, hintBox, rectToView, trailStep, wrapText } from '@/lib/games/doodle-duel/hud-plates'

const measure = (s: string) => s.length * 7

describe('Đồ hoạ Mới: smoke hint & HP bar live in the scene, behind your hand', () => {
  it('the plates hang farther away than the hand ever comes, so the glove always draws in front', () => {
    expect(HUD_PLATES.dist).toBeGreaterThan(HAND_NEAR_M)
    expect(HUD_PLATES.dist - HUD_PLATES.textLead).toBeGreaterThan(HAND_NEAR_M)
  })

  it('a screen rect maps to a plate covering exactly that rect', () => {
    const fov = 60
    const v = rectToView({ x: 0, y: 0, w: 390, h: 844 }, 390, 844, fov, 1)
    const hM = 2 * Math.tan(Math.PI / 6)
    expect(v.x).toBeCloseTo(0)
    expect(v.y).toBeCloseTo(0)
    expect(v.h).toBeCloseTo(hM)
    expect(v.w).toBeCloseTo((hM * 390) / 844)
    // top-right corner box: right of centre, above centre
    const c = rectToView({ x: 250, y: 120, w: 130, h: 60 }, 390, 844, fov, 1)
    expect(c.x).toBeGreaterThan(0)
    expect(c.y).toBeGreaterThan(0)
  })

  it('wraps hint text to the box and sizes the box from it', () => {
    const lines = wrapText('Vẽ hình trên lá bài để triệu hồi · rồi chạm-kéo để dùng món đồ', 150, measure)
    expect(lines.length).toBeGreaterThan(1)
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(150)
    expect(lines.join(' ')).toBe('Vẽ hình trên lá bài để triệu hồi · rồi chạm-kéo để dùng món đồ')
    const box = hintBox(lines, measure)
    expect(box.h).toBe(lines.length * HUD_PLATES.lineH + HUD_PLATES.hintPadY * 2)
    expect(wrapText('siêu-dài-không-có-khoảng-trắng', 20, measure)).toHaveLength(1)
  })

  it('the lost HP lingers, then drains; a heal jumps straight up', () => {
    const t = createHpTrail(100)
    expect(trailStep(t, 100, 0)).toBe(100)
    expect(trailStep(t, 70, 1000)).toBe(100)
    expect(trailStep(t, 70, 1000 + HUD_PLATES.trailHoldMs - 10)).toBe(100)
    const mid = trailStep(t, 70, 1000 + HUD_PLATES.trailHoldMs + HUD_PLATES.trailDrainMs / 2)
    expect(mid).toBeGreaterThan(70)
    expect(mid).toBeLessThan(100)
    expect(trailStep(t, 70, 1000 + HUD_PLATES.trailHoldMs + HUD_PLATES.trailDrainMs + 1)).toBe(70)
    expect(trailStep(t, 90, 5000)).toBe(90)
  })

  it('a second hit mid-drain keeps the trail where it was and restarts the hold', () => {
    const t = createHpTrail(100)
    trailStep(t, 80, 0)
    const at = HUD_PLATES.trailHoldMs + HUD_PLATES.trailDrainMs / 2
    const before = trailStep(t, 80, at)
    expect(trailStep(t, 60, at + 1)).toBeCloseTo(before)
  })
})
