import { ARCH_SHOULDER, RUNES, archTop, runeBand } from '@/components/games/doodle-duel/pc/tablets/runes'

const CW = 256
const CH = 360
const GLYPH = { x: 60, y: 50, s: 136 }

describe('doodle-duel rune-stone tablets', () => {
  it('the crown rises from the shoulders to a single peak and never past the full height', () => {
    expect(archTop(0)).toBeCloseTo(ARCH_SHOULDER[0])
    expect(archTop(1)).toBeCloseTo(ARCH_SHOULDER[1])
    let peak = 0
    for (let i = 0; i <= 100; i++) {
      const h = archTop(i / 100)
      expect(h).toBeGreaterThan(0.6)
      expect(h).toBeLessThanOrEqual(1)
      peak = Math.max(peak, h)
    }
    expect(peak).toBeCloseTo(1, 2)
  })

  it('every rune is drawn inside its own box', () => {
    expect(RUNES.length).toBeGreaterThanOrEqual(12)
    for (const r of RUNES) for (const seg of r) for (const v of seg) expect(Math.abs(v)).toBeLessThanOrEqual(0.5)
  })

  it('the rune ribbon stays on the face and clear of the glyph, and is the same for the same seed', () => {
    const band = runeBand(CW, CH, 15, 20, 7)
    expect(band.places.length).toBeGreaterThan(20)
    for (const p of band.places) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(CW)
      expect(p.y).toBeGreaterThanOrEqual(CH * (1 - archTop(p.x / CW)))
      expect(p.y).toBeLessThanOrEqual(CH)
      const inGlyph = p.x > GLYPH.x && p.x < GLYPH.x + GLYPH.s && p.y > GLYPH.y && p.y < GLYPH.y + GLYPH.s
      expect(inGlyph).toBe(false)
    }
    expect(runeBand(CW, CH, 15, 20, 7)).toEqual(band)
    expect(runeBand(CW, CH, 15, 20, 8).places.map((p) => p.rune)).not.toEqual(band.places.map((p) => p.rune))
  })
})
