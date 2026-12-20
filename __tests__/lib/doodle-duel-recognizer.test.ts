import { ALL_GLYPH_IDS, GLYPHS, GlyphId, areConfusable } from '@/lib/games/doodle-duel/glyphs'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { bridgeGaps, glyphDistance, qualityFromDistance, recognize, StrokePoint, drawingSize } from '@/lib/games/doodle-duel/recognizer'
import { drawGlyph, makeRng as seeded, scribble } from '../helpers/doodle-strokes'

// Deterministic RNG so the accuracy numbers are stable.
function makeRng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const CLOSED = new Set<GlyphId>(['circle', 'triangle', 'heart', 'infinity', 'star'])

/** A shaky, hand-drawn-looking copy of a glyph: random size, slant, stretch, wobble, direction, start point. */
function shakyDrawing(id: GlyphId, rnd: () => number): StrokePoint[] {
  const src = GLYPHS[id].points
  let pts: { x: number; y: number }[] = []
  for (let i = 0; i < src.length - 1; i++) {
    const steps = Math.max(1, Math.round(120 / src.length))
    for (let j = 0; j < steps; j++) {
      const t = j / steps
      pts.push({ x: src[i].x + (src[i + 1].x - src[i].x) * t, y: src[i].y + (src[i + 1].y - src[i].y) * t })
    }
  }
  pts.push(src[src.length - 1])
  if (CLOSED.has(id)) {
    const k = Math.floor(rnd() * pts.length)
    pts = [...pts.slice(k), ...pts.slice(0, k)]
  }
  if (rnd() < 0.5) pts.reverse()
  const rot = (rnd() - 0.5) * 0.3
  const sx = 0.85 + rnd() * 0.3
  const sy = 0.85 + rnd() * 0.3
  const size = 150 + rnd() * 150
  const ph = rnd() * 6
  return pts.map((p, i) => {
    const x = (p.x - 0.5) * sx
    const y = (p.y - 0.5) * sy
    const t = i / pts.length
    const wob = 0.04 * Math.sin(t * 9 + ph)
    return {
      x: (x * Math.cos(rot) - y * Math.sin(rot) + wob) * size + 200,
      y: (x * Math.sin(rot) + y * Math.cos(rot) + wob) * size + 300,
      stroke: 0,
    }
  })
}

function randomHand(rnd: () => number): GlyphId[] {
  const hand: GlyphId[] = []
  while (hand.length < 4) {
    const g = ALL_GLYPH_IDS[Math.floor(rnd() * ALL_GLYPH_IDS.length)]
    if (!hand.includes(g) && !hand.some((h) => areConfusable(h, g))) hand.push(g)
  }
  return hand
}

describe('doodle-duel recognizer', () => {
  it('recognises every clean template among all glyphs', () => {
    for (const id of ALL_GLYPH_IDS) {
      const pts = GLYPHS[id].points.map((p) => ({ x: p.x * 200, y: p.y * 200, stroke: 0 }))
      const res = recognize(pts, ALL_GLYPH_IDS)
      expect(res.glyph).toBe(id)
      expect(res.quality).toBeGreaterThan(0.8)
    }
  })

  it('is direction-invariant (drawing the stroke backwards still works)', () => {
    const pts = GLYPHS.v.points.map((p) => ({ x: p.x * 200, y: p.y * 200, stroke: 0 })).reverse()
    expect(recognize(pts, ['v', 'caret', 'circle', 'line-h']).glyph).toBe('v')
  })

  it('tells V from ^ (not rotation-invariant)', () => {
    const caret = GLYPHS.caret.points.map((p) => ({ x: p.x * 200, y: p.y * 200, stroke: 0 }))
    expect(recognize(caret, ['v', 'caret']).glyph).toBe('caret')
  })

  it('picks the right card from a 4-card hand for >95% of shaky drawings', () => {
    const rnd = makeRng(1234)
    let correct = 0
    const trials = 600
    for (let i = 0; i < trials; i++) {
      const hand = randomHand(rnd)
      const target = hand[Math.floor(rnd() * hand.length)]
      if (recognize(shakyDrawing(target, rnd), hand).glyph === target) correct++
    }
    expect(correct / trials).toBeGreaterThan(0.95)
  })

  it('rejects tiny input and empty candidate lists', () => {
    expect(recognize([{ x: 0, y: 0, stroke: 0 }], ['circle']).glyph).toBeNull()
    expect(recognize(shakyDrawing('circle', makeRng(1)), []).glyph).toBeNull()
  })

  it('measures drawing size as the bounding-box diagonal', () => {
    expect(drawingSize([{ x: 0, y: 0, stroke: 0 }, { x: 30, y: 40, stroke: 0 }])).toBe(50)
  })

  it('never lists a glyph as confusable with itself', () => {
    for (const id of ALL_GLYPH_IDS) expect(areConfusable(id, id)).toBe(false)
  })

  // ── glyph-feel fixes (see doodle-duel-glyph-eval.test.ts for the full numbers) ──

  const R = DUEL_CONFIG.recognizer
  const placed = (id: GlyphId, deg = 0, sx = 1, sy = 1): StrokePoint[] => {
    const r = (deg * Math.PI) / 180
    return GLYPHS[id].points.map((p) => {
      const x = (p.x - 0.5) * sx, y = (p.y - 0.5) * sy
      return { x: (x * Math.cos(r) - y * Math.sin(r)) * 200 + 200, y: (x * Math.sin(r) + y * Math.cos(r)) * 200 + 300, stroke: 0 }
    })
  }

  it('a careful drawing slanted 20° still scores ≥80% (plain $P used to read it like a scribble)', () => {
    for (const id of ALL_GLYPH_IDS) {
      for (const deg of [-20, 20]) {
        const res = recognize(placed(id, deg), ALL_GLYPH_IDS)
        expect({ id, deg, glyph: res.glyph }).toEqual({ id, deg, glyph: id })
        expect(res.quality).toBeGreaterThanOrEqual(0.8)
      }
    }
  })

  it('rotation tolerance is capped: — and | stay apart, V and ^ stay apart', () => {
    expect(recognize(placed('line-h', 90), ['line-h', 'line-v']).glyph).toBe('line-v')
    expect(recognize(placed('v', 180), ['v', 'caret']).glyph).toBe('caret')
    expect(R.maxRotationDeg).toBeLessThan(45)
  })

  it('an oval circle or a squat heart (25% wider/taller) still counts', () => {
    expect(recognize(placed('circle', 0, 1.25, 1), ['circle', 'v', 'star', 'line-h']).glyph).toBe('circle')
    expect(recognize(placed('heart', 0, 1, 0.8), ['heart', 'v', 'zigzag', 'line-v']).glyph).toBe('heart')
  })

  it('a stretched drawing scores a little lower than the same drawing in proportion', () => {
    expect(glyphDistance(placed('circle', 0, 1.25, 1), 'circle')).toBeGreaterThan(glyphDistance(placed('circle'), 'circle'))
  })

  it('a spiral wound either way counts (left- or right-handed)', () => {
    const ccw = placed('spiral').map((p) => ({ ...p, x: 400 - p.x }))
    const res = recognize(ccw, ['spiral', 'v', 'star', 'line-h'])
    expect(res.glyph).toBe('spiral')
    expect(res.quality).toBeGreaterThanOrEqual(0.8)
  })

  it('the same drawing gets the same % whatever else is in the hand', () => {
    const pts = drawGlyph('triangle', seeded(5), { style: 'clean' })
    const a = recognize(pts, ['triangle', 'v', 'line-h', 'infinity'])
    const b = recognize(pts, ['triangle', 's', 'arc', 'line-v'])
    const c = recognize(pts, ['triangle'])
    expect(a.glyph).toBe('triangle')
    expect(b.quality).toBeCloseTo(a.quality, 10)
    expect(c.quality).toBeCloseTo(a.quality, 10)
  })

  it('anti-degenerate: a scribble is rejected even when only one card is ready', () => {
    const rnd = seeded(11)
    let accepted = 0
    for (let i = 0; i < 20; i++) if (recognize(scribble('blob', rnd), ['circle']).glyph) accepted++
    for (let i = 0; i < 20; i++) if (recognize(scribble('scrub', rnd), ['zigzag']).glyph) accepted++
    expect(accepted).toBeLessThanOrEqual(4)
  })

  it('quality curve: 100% when flawless, goodQuality at goodDistance, edgeQuality at the edge, 0 beyond', () => {
    expect(qualityFromDistance(0)).toBe(1)
    expect(qualityFromDistance(R.perfectDistance)).toBe(1)
    expect(qualityFromDistance(R.goodDistance)).toBeCloseTo(R.goodQuality)
    expect(qualityFromDistance(R.rejectDistance - 1e-9)).toBeCloseTo(R.edgeQuality)
    expect(qualityFromDistance(R.rejectDistance)).toBe(0)
    expect(qualityFromDistance(Infinity)).toBe(0)
    expect(qualityFromDistance(NaN)).toBe(0)
    let prev = 1
    for (let d = 0; d < R.rejectDistance; d += 0.05) {
      const q = qualityFromDistance(d)
      expect(q).toBeLessThanOrEqual(prev)
      prev = q
    }
  })

  it('a short pen-up gap is bridged; a stroke that restarts far away stays separate', () => {
    const pts: StrokePoint[] = [
      { x: 0, y: 0, stroke: 0 }, { x: 100, y: 0, stroke: 0 },
      { x: 110, y: 0, stroke: 1 }, { x: 200, y: 0, stroke: 1 },
      { x: 0, y: 150, stroke: 2 }, { x: 200, y: 150, stroke: 2 },
    ]
    expect(bridgeGaps(pts, R.bridgeGap).map((p) => p.stroke)).toEqual([0, 0, 0, 0, 1, 1])
    expect(bridgeGaps(pts, 0).map((p) => p.stroke)).toEqual([0, 0, 1, 1, 2, 2])
  })

  it('a circle drawn with the finger lifted for a moment is as clean as one without', () => {
    const whole = placed('circle')
    const lifted = whole.filter((_, i) => i !== 20 && i !== 21).map((p, i) => ({ ...p, stroke: i < 20 ? 0 : 1 }))
    const res = recognize(lifted, ['circle', 'v', 'star', 'line-h'])
    expect(res.glyph).toBe('circle')
    expect(res.quality).toBeGreaterThanOrEqual(0.85)
  })

  it('equal distances keep the hand order (a tie never flips between frames)', () => {
    const pts = placed('line-h')
    const a = recognize(pts, ['line-h', 'line-h'])
    expect(a.ranking.map((r) => r.glyph)).toEqual(['line-h', 'line-h'])
    const b = recognize(placed('circle'), ['v', 'circle', 'line-h'])
    expect(b.ranking.map((r) => r.glyph)).toEqual(recognize(placed('circle'), ['v', 'circle', 'line-h']).ranking.map((r) => r.glyph))
  })
})
