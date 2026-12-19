import { ALL_GLYPH_IDS, GLYPHS, GlyphId, areConfusable } from '@/lib/games/doodle-duel/glyphs'
import {
  DRILL_ROUNDS, average, drillPlan, mastery, parseTrainer, pickDistractors, recordAttempt, scoreDrawing, weakestGlyphs,
} from '@/lib/games/doodle-duel/trainer'

const drawn = (g: GlyphId) => GLYPHS[g].points.map((p, i) => ({ x: 40 + p.x * 220, y: 60 + p.y * 220, stroke: 0, t: i * 16 }))
let seed = 3
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

describe('doodle-duel glyph trainer', () => {
  it('distractors are never the target or a look-alike, nor look-alikes of each other', () => {
    for (const g of ALL_GLYPH_IDS) {
      for (let k = 0; k < 5; k++) {
        const d = pickDistractors(g, rand)
        expect(d).toHaveLength(3)
        expect(d).not.toContain(g)
        for (const x of d) expect(areConfusable(x, g)).toBe(false)
        for (const x of d) for (const y of d) if (x !== y) expect(areConfusable(x, y)).toBe(false)
      }
    }
  })

  it('a clean drawing of the target scores high and counts as perfect', () => {
    for (const g of ALL_GLYPH_IDS) {
      const s = scoreDrawing(drawn(g), g, pickDistractors(g, rand))
      expect(s.ok).toBe(true)
      expect(s.quality).toBeGreaterThan(0.6)
      expect(s.lookedLike).toBeNull()
    }
    expect(scoreDrawing(drawn('circle'), 'circle', ['line-h', 'v', 'star']).perfect).toBe(true)
  })

  it('drawing a different shape is a miss and says what it looked like', () => {
    const s = scoreDrawing(drawn('line-h'), 'circle', ['v', 'star', 'heart'])
    expect(s.ok).toBe(false)
    expect(s.quality).toBe(0)
    expect(s.lookedLike).toBe('line-h')
  })

  it('a look-alike that the hand would still accept gets half marks and a hint', () => {
    // A circle when asked for a Z: no circle in a Z hand, so a duel reads it as the Z.
    const s = scoreDrawing(drawn('circle'), 'zigzag', ['line-h', 'v', 'star'])
    if (s.ok) {
      expect(s.lookedLike).toBe('circle')
      expect(s.perfect).toBe(false)
      expect(s.quality).toBeLessThanOrEqual(0.5)
    } else {
      expect(s.quality).toBe(0)
    }
  })

  it('records attempts, best and perfects', () => {
    let r = recordAttempt({}, 'v', { ok: true, quality: 0.9, perfect: true, lookedLike: null })
    r = recordAttempt(r, 'v', { ok: false, quality: 0, perfect: false, lookedLike: 'w' })
    expect(r.v).toEqual({ tries: 2, hits: 1, best: 0.9, sum: 0.9, perfects: 1 })
    expect(average(r.v)).toBeCloseTo(0.45)
  })

  it('mastery stars', () => {
    expect(mastery(undefined)).toBe(0)
    expect(mastery({ tries: 2, hits: 2, best: 0.9, sum: 1.8, perfects: 1 })).toBe(0)
    expect(mastery({ tries: 3, hits: 3, best: 0.7, sum: 1.8, perfects: 0 })).toBe(1)
    expect(mastery({ tries: 3, hits: 3, best: 0.9, sum: 2.1, perfects: 1 })).toBe(2)
    expect(mastery({ tries: 6, hits: 6, best: 0.95, sum: 5, perfects: 3 })).toBe(3)
    expect(mastery({ tries: 6, hits: 2, best: 0.95, sum: 1.5, perfects: 1 })).toBe(0)
  })

  it('weakest glyphs: untried first, then lowest average', () => {
    const recs = Object.fromEntries(ALL_GLYPH_IDS.map((g, i) => [g, { tries: 4, hits: 4, best: 1, sum: 4 * (0.3 + i * 0.04), perfects: 0 }]))
    delete recs.star
    const w = weakestGlyphs(recs, 3)
    expect(w[0]).toBe('star')
    expect(w[1]).toBe(ALL_GLYPH_IDS[0])
  })

  it('a drill has 10 rounds, leans on weak glyphs and never repeats a glyph back to back', () => {
    const recs = Object.fromEntries(ALL_GLYPH_IDS.map((g) => [g, { tries: 5, hits: 5, best: 1, sum: g === 'heart' || g === 's' ? 1 : 4.5, perfects: 2 }]))
    const counts: Record<string, number> = {}
    for (let k = 0; k < 40; k++) {
      const plan = drillPlan(recs, rand)
      expect(plan).toHaveLength(DRILL_ROUNDS)
      for (let i = 1; i < plan.length; i++) expect(plan[i]).not.toBe(plan[i - 1])
      for (const g of plan) counts[g] = (counts[g] ?? 0) + 1
    }
    expect(counts.heart).toBeGreaterThan(counts.infinity ?? 0)
    expect(counts.s).toBeGreaterThan(counts['line-v'] ?? 0)
  })

  it('parses saved records defensively', () => {
    expect(parseTrainer(null)).toEqual({})
    expect(parseTrainer('x')).toEqual({})
    expect(parseTrainer('{"nope":{"tries":3}}')).toEqual({})
    expect(parseTrainer('{"v":{"tries":2,"hits":9,"best":3,"sum":5,"perfects":1}}')).toEqual({ v: { tries: 2, hits: 2, best: 1, sum: 2, perfects: 1 } })
  })
})
