// Integration fixes for the PlayCanvas renderer (QA pass): pure helpers only.
import { LABEL_GAP, labelBand, labelBottom } from '@/lib/games/doodle-duel/tablet-layout'

describe('doodle-duel tablet name labels stay in the card strip', () => {
  // Measured on a 390×844 portrait battle: card strip 653–814, hint line from 818, your HP bar ends at 645.
  const band = labelBand(653, 161, 844)

  it('never runs into the hint line under the strip (outer slabs stand lower on screen)', () => {
    // Outer slab foot at 805: the old rule put the label's bottom at 827, over the hint (818–834).
    expect(labelBottom(805, 20, band)).toBe(814)
    expect(labelBottom(805, 20, band)).toBeLessThan(818)
  })

  it('hangs right under a slab whose foot is inside the strip', () => {
    expect(labelBottom(780, 20, band)).toBe(780 + LABEL_GAP + 20)
  })

  it('never climbs above the strip onto your HP bar, even when a slab is lifted out of view', () => {
    const b = labelBottom(300, 20, band)
    expect(b - 20).toBeGreaterThanOrEqual(653)
    expect(b - 20).toBeGreaterThan(645)
  })

  it('never goes into the upper half of a short landscape view or off its bottom edge', () => {
    // 667×375 landscape: strip 277–365.
    const l = labelBand(277, 88, 375)
    expect(l.top).toBeGreaterThanOrEqual(375 * 0.55)
    expect(labelBottom(500, 20, l)).toBeLessThanOrEqual(373)
    expect(labelBottom(-50, 20, l) - 20).toBeGreaterThanOrEqual(l.top)
  })

  it('a strip too short for a label pins it to the strip bottom', () => {
    const tiny = labelBand(700, 10, 844)
    expect(labelBottom(600, 20, tiny)).toBe(710)
  })
})
