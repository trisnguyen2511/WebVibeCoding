// Offline evaluation of the Doodle Duel recognizer on synthetic player drawings
// (see doodle-strokes.ts). Used by __tests__/lib/doodle-duel-glyph-eval.test.ts
// to hold the recognizer to minimum accuracy / fizzle / false-accept numbers.

import { ALL_GLYPH_IDS, GlyphId, areConfusable } from '@/lib/games/doodle-duel/glyphs'
import { RecognitionResult, StrokePoint } from '@/lib/games/doodle-duel/recognizer'
import { DrawStyle, Rng, SCRIBBLE_KINDS, drawGlyph, makeRng, scribble } from './doodle-strokes'

export type Recognize = (points: StrokePoint[], candidates: GlyphId[]) => RecognitionResult

/** A hand like the dealer deals: `size` glyphs, no two look-alikes, containing `must` if given. */
export function dealHand(rnd: Rng, size: number, must?: GlyphId): GlyphId[] {
  for (;;) {
    const hand: GlyphId[] = must ? [must] : []
    let guard = 0
    while (hand.length < size && guard++ < 200) {
      const g = ALL_GLYPH_IDS[Math.floor(rnd() * ALL_GLYPH_IDS.length)]
      if (!hand.includes(g) && !hand.some((h) => areConfusable(h, g))) hand.push(g)
    }
    if (hand.length === size) return hand
  }
}

export interface GlyphStats {
  correct: number
  wrong: number
  fizzle: number
  qualities: number[]
}

export interface EvalReport {
  perGlyph: Record<string, { clean: GlyphStats; sloppy: GlyphStats }>
  /** Against ALL glyphs: target → most common wrong pick, with counts. */
  confusion: { target: GlyphId; picked: GlyphId; count: number }[]
  clean: { accuracy: number; fizzle: number; wrong: number; meanQ: number; p10Q: number; shareAbove80: number }
  sloppy: { accuracy: number; fizzle: number; wrong: number; meanQ: number }
  /** Ready-card subsets of 1–3 (other cards still spinning). */
  smallHand: { accuracy: number; fizzle: number }
  scribble: Record<string, { falseAccept: number; meanQ: number; maxQ: number }>
  scribbleOverall: { falseAccept: number; meanAcceptedQ: number; maxQ: number }
}

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0)
const pct = (a: number[], p: number) => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]
}

export function evaluate(recognize: Recognize, opts: { trials?: number; seed?: number } = {}): EvalReport {
  const trials = opts.trials ?? 40
  const rnd = makeRng(opts.seed ?? 20261220)
  const perGlyph: EvalReport['perGlyph'] = {}
  const conf = new Map<string, number>()
  const styles: DrawStyle[] = ['clean', 'sloppy']
  let smallOk = 0, smallFizz = 0, smallN = 0
  for (const id of ALL_GLYPH_IDS) {
    const entry = { clean: { correct: 0, wrong: 0, fizzle: 0, qualities: [] as number[] }, sloppy: { correct: 0, wrong: 0, fizzle: 0, qualities: [] as number[] } }
    for (const style of styles) {
      for (let i = 0; i < trials; i++) {
        const pts = drawGlyph(id, rnd, { style })
        const hand = dealHand(rnd, 4, id)
        const res = recognize(pts, hand)
        const s = entry[style]
        if (res.glyph === id) {
          s.correct++
          s.qualities.push(res.quality)
        } else if (res.glyph) s.wrong++
        else s.fizzle++
        if (style === 'clean') {
          const all = recognize(pts, ALL_GLYPH_IDS).ranking[0]?.glyph
          if (all && all !== id) conf.set(`${id}>${all}`, (conf.get(`${id}>${all}`) ?? 0) + 1)
          const size = 1 + Math.floor(rnd() * 3)
          const small = dealHand(rnd, size, id)
          const r2 = recognize(pts, small)
          smallN++
          if (r2.glyph === id) smallOk++
          else if (!r2.glyph) smallFizz++
        }
      }
    }
    perGlyph[id] = entry
  }
  const sum = (style: DrawStyle) => {
    const all = Object.values(perGlyph).map((g) => g[style])
    const n = all.reduce((s, g) => s + g.correct + g.wrong + g.fizzle, 0)
    const qs = all.flatMap((g) => g.qualities)
    return {
      accuracy: all.reduce((s, g) => s + g.correct, 0) / n,
      fizzle: all.reduce((s, g) => s + g.fizzle, 0) / n,
      wrong: all.reduce((s, g) => s + g.wrong, 0) / n,
      meanQ: mean(qs),
      p10Q: pct(qs, 0.1),
      shareAbove80: qs.filter((q) => q >= 0.8).length / Math.max(1, qs.length),
    }
  }
  const scrib: EvalReport['scribble'] = {}
  let sAcc = 0, sN = 0
  const acceptedQ: number[] = []
  for (const kind of SCRIBBLE_KINDS) {
    let acc = 0
    const qs: number[] = []
    for (let i = 0; i < trials * 3; i++) {
      const size = [1, 2, 4][i % 3]
      const res = recognize(scribble(kind, rnd), dealHand(rnd, size))
      if (res.glyph) {
        acc++
        qs.push(res.quality)
      }
    }
    sAcc += acc
    sN += trials * 3
    acceptedQ.push(...qs)
    scrib[kind] = { falseAccept: acc / (trials * 3), meanQ: mean(qs), maxQ: qs.length ? Math.max(...qs) : 0 }
  }
  const clean = sum('clean')
  const sloppy = sum('sloppy')
  return {
    perGlyph,
    confusion: Array.from(conf.entries())
      .map(([k, count]) => {
        const [target, picked] = k.split('>') as [GlyphId, GlyphId]
        return { target, picked, count }
      })
      .sort((a, b) => b.count - a.count),
    clean,
    sloppy: { accuracy: sloppy.accuracy, fizzle: sloppy.fizzle, wrong: sloppy.wrong, meanQ: sloppy.meanQ },
    smallHand: { accuracy: smallOk / smallN, fizzle: smallFizz / smallN },
    scribble: scrib,
    scribbleOverall: { falseAccept: sAcc / sN, meanAcceptedQ: mean(acceptedQ), maxQ: acceptedQ.length ? Math.max(...acceptedQ) : 0 },
  }
}

const p = (v: number) => `${(v * 100).toFixed(1)}%`

/** Markdown table of an evaluation, for the report. */
export function formatReport(r: EvalReport, title: string): string {
  const lines = [`## ${title}`, '', '| | accuracy | wrong glyph | fizzle | mean quality |', '|---|---|---|---|---|']
  lines.push(`| clean (4-card hand) | ${p(r.clean.accuracy)} | ${p(r.clean.wrong)} | ${p(r.clean.fizzle)} | ${p(r.clean.meanQ)} (p10 ${p(r.clean.p10Q)}, ≥80%: ${p(r.clean.shareAbove80)}) |`)
  lines.push(`| sloppy (4-card hand) | ${p(r.sloppy.accuracy)} | ${p(r.sloppy.wrong)} | ${p(r.sloppy.fizzle)} | ${p(r.sloppy.meanQ)} |`)
  lines.push(`| clean, 1–3 ready cards | ${p(r.smallHand.accuracy)} | | ${p(r.smallHand.fizzle)} | |`)
  lines.push('', '| scribble | false accept | mean q (accepted) | max q |', '|---|---|---|---|')
  for (const [k, v] of Object.entries(r.scribble)) lines.push(`| ${k} | ${p(v.falseAccept)} | ${p(v.meanQ)} | ${p(v.maxQ)} |`)
  lines.push(`| **all** | ${p(r.scribbleOverall.falseAccept)} | ${p(r.scribbleOverall.meanAcceptedQ)} | ${p(r.scribbleOverall.maxQ)} |`)
  lines.push('', '| glyph | clean acc | clean fizzle | clean wrong | clean mean q | sloppy acc | sloppy mean q |', '|---|---|---|---|---|---|---|')
  for (const [id, g] of Object.entries(r.perGlyph)) {
    const n = (s: GlyphStats) => s.correct + s.wrong + s.fizzle
    lines.push(`| ${id} | ${p(g.clean.correct / n(g.clean))} | ${p(g.clean.fizzle / n(g.clean))} | ${p(g.clean.wrong / n(g.clean))} | ${p(mean(g.clean.qualities))} | ${p(g.sloppy.correct / n(g.sloppy))} | ${p(mean(g.sloppy.qualities))} |`)
  }
  lines.push('', 'Top confusions against all 15 glyphs (clean strokes):', '')
  for (const c of r.confusion.slice(0, 10)) lines.push(`- ${c.target} → ${c.picked}: ${c.count}`)
  return lines.join('\n')
}
