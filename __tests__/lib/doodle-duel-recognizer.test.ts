import { ALL_GLYPH_IDS, GLYPHS, GlyphId, areConfusable } from '@/lib/games/doodle-duel/glyphs'
import { recognize, StrokePoint, drawingSize } from '@/lib/games/doodle-duel/recognizer'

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
})
