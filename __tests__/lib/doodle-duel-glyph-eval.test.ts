// Offline evaluation of the glyph recognizer on synthetic player drawings
// (__tests__/helpers/doodle-strokes.ts): touch at 60/120 Hz and camera at
// 24–30 fps, jitter, 0.5–1.5× scale, ±20° slant, stretch, overshoot, any start
// point / direction, lifted fingers — plus scribbles that are no glyph at all.
// Set GLYPH_REPORT=<file> to also write the full markdown report.

import { writeFileSync } from 'fs'
import { recognize } from '@/lib/games/doodle-duel/recognizer'
import { EvalReport, evaluate, formatReport } from '../helpers/doodle-glyph-eval'

describe('doodle-duel glyph recognition — offline evaluation', () => {
  let r: EvalReport
  beforeAll(() => {
    r = evaluate(recognize)
    if (process.env.GLYPH_REPORT) writeFileSync(process.env.GLYPH_REPORT, formatReport(r, process.env.GLYPH_TITLE ?? 'Glyph evaluation'))
  })

  it('a careful drawing is read as the right card ≥98% of the time, and almost never as the wrong one', () => {
    expect(r.clean.accuracy).toBeGreaterThanOrEqual(0.98)
    expect(r.clean.fizzle).toBeLessThanOrEqual(0.02)
    expect(r.clean.wrong).toBeLessThanOrEqual(0.01)
  })

  it('every glyph is drawable: ≥90% of careful drawings of each one are read correctly', () => {
    for (const [id, g] of Object.entries(r.perGlyph)) {
      const n = g.clean.correct + g.clean.wrong + g.clean.fizzle
      expect({ id, acc: g.clean.correct / n >= 0.9 }).toEqual({ id, acc: true })
    }
  })

  it('still works with only 1–3 cards ready', () => {
    expect(r.smallHand.accuracy).toBeGreaterThanOrEqual(0.98)
  })

  it('a careful drawing reliably scores ≥80%', () => {
    expect(r.clean.shareAbove80).toBeGreaterThanOrEqual(0.9)
    expect(r.clean.meanQ).toBeGreaterThanOrEqual(0.9)
  })

  it('a hurried drawing usually still counts, but scores clearly lower than a careful one', () => {
    expect(r.sloppy.accuracy).toBeGreaterThanOrEqual(0.75)
    expect(r.sloppy.wrong).toBeLessThanOrEqual(0.03)
    expect(r.sloppy.meanQ).toBeLessThan(r.clean.meanQ - 0.15)
  })

  it('anti-degenerate: scribbles are rarely accepted, and never on average as strong as careful input', () => {
    expect(r.scribbleOverall.falseAccept).toBeLessThanOrEqual(0.15)
    expect(r.scribbleOverall.meanAcceptedQ).toBeLessThan(r.clean.meanQ - 0.3)
  })
})
