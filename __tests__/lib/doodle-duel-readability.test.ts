import { ARENAS } from '@/lib/games/doodle-duel/arenas'
import {
  backdropColor,
  contrastRatio,
  flyingShadow,
  groundDotStyle,
  hexToRgb,
  isDarkBackdrop,
  readabilityFor,
  relativeLuminance,
} from '@/lib/games/doodle-duel/arena-readability'

describe('doodle-duel arena readability', () => {
  it('parses hex colours and computes WCAG luminance / contrast', () => {
    expect(hexToRgb('#ff8000')).toEqual([1, 128 / 255, 0])
    expect(hexToRgb('nope')).toEqual([0, 0, 0])
    expect(relativeLuminance('#000000')).toBe(0)
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1)
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrastRatio('#7c3aed', '#7c3aed')).toBe(1)
  })

  it('every arena has a silhouette edge colour that contrasts with its backdrop', () => {
    for (const a of ARENAS) {
      expect(a.rim).toMatch(/^#[0-9a-f]{6}$/i)
      expect(contrastRatio(a.rim, backdropColor(a))).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('dark arenas get a bright edge, bright arenas a dark ink edge', () => {
    for (const a of ARENAS) {
      const edge = relativeLuminance(a.rim)
      const back = relativeLuminance(backdropColor(a))
      if (isDarkBackdrop(a)) expect(edge).toBeGreaterThan(back)
      else expect(edge).toBeLessThan(back)
    }
    expect(isDarkBackdrop(ARENAS.find((a) => a.id === 'rooftop')!)).toBe(true)
    expect(isDarkBackdrop(ARENAS.find((a) => a.id === 'beach')!)).toBe(false)
  })

  it('tuning stays in range for every arena', () => {
    for (const a of ARENAS) {
      const r = readabilityFor(a.id)
      expect(r.dark).toBe(isDarkBackdrop(a))
      for (const v of [r.rimStrength, r.shadowOpacity, r.projectileHalo]) {
        expect(v).toBeGreaterThan(0)
        expect(v).toBeLessThanOrEqual(1)
      }
      for (const c of r.rim) expect(c).toBeGreaterThanOrEqual(0)
    }
  })

  it('the ground dot is a shadow on light floors and a cast glow on dark ones', () => {
    const by = (id: string) => ARENAS.find((a) => a.id === id)!
    expect(groundDotStyle(by('noel'))).toBe('shadow')
    expect(groundDotStyle(by('beach'))).toBe('shadow')
    expect(groundDotStyle(by('rooftop'))).toBe('glow')
    expect(groundDotStyle(by('night-market'))).toBe('glow')
    for (const a of ARENAS) expect(readabilityFor(a.id).groundDot).toBe(groundDotStyle(a))
  })

  it('a flying thing casts a bigger, fainter shadow the higher it is', () => {
    const low = flyingShadow(0.5)
    const high = flyingShadow(2.5)
    expect(high.scale).toBeGreaterThan(low.scale)
    expect(high.opacity).toBeLessThan(low.opacity)
    expect(flyingShadow(-3)).toEqual(flyingShadow(0))
    expect(flyingShadow(99).opacity).toBeGreaterThan(0)
  })
})
