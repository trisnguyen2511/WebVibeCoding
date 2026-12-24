import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { MAT_BEHIND, MAT_BORDER, MAT_FRONT_PAD, MAT_MARGIN, matSize, matSlice, setHalfWidth } from '@/lib/games/doodle-duel/tablet-mat'

describe('rune mat under the stone tablets', () => {
  it('spans the full side-step range plus the stone row, so the stones never leave it', () => {
    const bound = DUEL_CONFIG.dodge.maxX
    const half = setHalfWidth([-0.9, -0.3, 0.3, 0.9], 0.4)
    expect(half).toBeCloseTo(1.1)
    const m = matSize(bound, half, 2)
    // Standing at either edge, the outermost stone's far side is still inside the mat.
    expect(bound + half).toBeLessThan(m.halfW)
    expect(m.halfW - (bound + half)).toBeCloseTo(MAT_MARGIN)
    // In front: past the stones; behind: under the player.
    expect(m.front).toBeCloseTo(2 + MAT_FRONT_PAD)
    expect(m.back).toBe(MAT_BEHIND)
  })

  it('is wider for bots, who strafe further', () => {
    expect(matSize(DUEL_CONFIG.world.opponentStrafe, 1, 1.3).halfW).toBeGreaterThan(matSize(DUEL_CONFIG.dodge.maxX, 1, 1.3).halfW)
  })

  it('keeps the woven border the same width whatever the mat size (9-slice)', () => {
    for (const len of [2, 4, 8]) {
      expect(matSlice(0, len)).toBe(0)
      expect(matSlice(len, len)).toBe(1)
      expect(matSlice(MAT_BORDER, len)).toBeCloseTo(0.125)
      expect(matSlice(len - MAT_BORDER, len)).toBeCloseTo(0.875)
      expect(matSlice(len / 2, len)).toBeCloseTo(0.5)
    }
    // monotonic
    let prev = -1
    for (let a = 0; a <= 3; a += 0.05) {
      const v = matSlice(a, 3)
      expect(v).toBeGreaterThanOrEqual(prev)
      prev = v
    }
  })
})
