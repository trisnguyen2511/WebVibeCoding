// Luyện Vẽ — practise each glyph outside a match. Scoring uses the same
// recognizer as a duel: the drawing is compared against the target plus
// three distractors, like a real hand of four cards. Pure functions; the
// UI keeps the records in localStorage.

import { DUEL_CONFIG } from './config'
import { ALL_GLYPH_IDS, GlyphId, areConfusable } from './glyphs'
import { StrokePoint, recognize } from './recognizer'

export const TRAINER_KEY = 'doodle-duel-trainer-v1'
export const DRILL_ROUNDS = 10

export interface GlyphStats {
  tries: number
  /** Accepted drawings (recognised as the target). */
  hits: number
  best: number
  /** Sum of quality over all tries (misses count as 0). */
  sum: number
  perfects: number
}

export type TrainerRecords = Partial<Record<GlyphId, GlyphStats>>

export interface DrawingScore {
  /** Recognised as the target among the four cards. */
  ok: boolean
  /** 0..1 power it would have in a duel (0 when not recognised). */
  quality: number
  perfect: boolean
  /** When it was read as something else (or nothing): the closest other glyph overall. */
  lookedLike: GlyphId | null
}

/**
 * Three glyphs to stand in for the rest of the hand: never the target, never
 * a look-alike of it or of each other (the dealer guarantees the same in a duel).
 */
export function pickDistractors(target: GlyphId, rand: () => number): GlyphId[] {
  const out: GlyphId[] = []
  const pool = ALL_GLYPH_IDS.filter((g) => g !== target && !areConfusable(g, target))
  while (out.length < 3 && pool.length) {
    const i = Math.floor(rand() * pool.length)
    const g = pool.splice(i, 1)[0]
    if (out.some((o) => areConfusable(o, g))) continue
    out.push(g)
  }
  return out
}

/** Accepted in the hand but closer to another shape overall: the score is cut by this. */
export const UNCLEAR_PENALTY = 0.5

export function scoreDrawing(points: StrokePoint[], target: GlyphId, distractors: GlyphId[]): DrawingScore {
  const res = recognize(points, [target, ...distractors])
  const ok = res.glyph === target
  let quality = ok ? res.quality : 0
  let lookedLike: GlyphId | null = null
  if (points.length >= 2) {
    // Against every glyph: which other shape is it closest to, if any beats the target?
    const best = recognize(points, ALL_GLYPH_IDS).ranking[0]?.glyph ?? null
    if (best && best !== target) lookedLike = best
  }
  // The duel would still read it (look-alikes never share a hand), but it's a habit worth fixing.
  if (ok && lookedLike) quality *= UNCLEAR_PENALTY
  return { ok, quality, perfect: ok && !lookedLike && quality >= DUEL_CONFIG.perfect.quality, lookedLike }
}

export function recordAttempt(recs: TrainerRecords, glyph: GlyphId, s: DrawingScore): TrainerRecords {
  const prev = recs[glyph] ?? { tries: 0, hits: 0, best: 0, sum: 0, perfects: 0 }
  return {
    ...recs,
    [glyph]: {
      tries: prev.tries + 1,
      hits: prev.hits + (s.ok ? 1 : 0),
      best: Math.max(prev.best, s.quality),
      sum: prev.sum + s.quality,
      perfects: prev.perfects + (s.perfect ? 1 : 0),
    },
  }
}

export function average(st: GlyphStats | undefined): number {
  return st && st.tries ? st.sum / st.tries : 0
}

/**
 * 0-3 stars: ★ you can draw it (3+ tries, avg ≥ 55%), ★★ you've drawn it
 * perfectly, ★★★ consistently strong (5+ tries, avg ≥ 75%).
 */
export function mastery(st: GlyphStats | undefined): number {
  if (!st || st.tries < 3) return 0
  const avg = average(st)
  if (avg < 0.55) return 0
  if (st.perfects === 0) return 1
  if (st.tries >= 5 && avg >= 0.75) return 3
  return 2
}

/** Glyphs most worth practising: never tried first, then the lowest average. */
export function weakestGlyphs(recs: TrainerRecords, n: number): GlyphId[] {
  return [...ALL_GLYPH_IDS]
    .sort((a, b) => {
      const ta = recs[a]?.tries ?? 0
      const tb = recs[b]?.tries ?? 0
      if ((ta === 0) !== (tb === 0)) return ta === 0 ? -1 : 1
      return average(recs[a]) - average(recs[b]) || ALL_GLYPH_IDS.indexOf(a) - ALL_GLYPH_IDS.indexOf(b)
    })
    .slice(0, n)
}

/**
 * A drill of DRILL_ROUNDS glyphs, leaning on the weak ones: the five weakest
 * appear twice, then the rest of the list fills up; no glyph twice in a row.
 */
export function drillPlan(recs: TrainerRecords, rand: () => number): GlyphId[] {
  const weak = weakestGlyphs(recs, 5)
  const pool = [...weak, ...weak, ...ALL_GLYPH_IDS.filter((g) => !weak.includes(g))]
  const out: GlyphId[] = []
  while (out.length < DRILL_ROUNDS && pool.length) {
    const options = pool.map((g, i) => ({ g, i })).filter(({ g }) => g !== out[out.length - 1])
    if (!options.length) break
    const pick = options[Math.floor(rand() * Math.min(options.length, 6))]
    out.push(pick.g)
    pool.splice(pick.i, 1)
  }
  return out
}

export function parseTrainer(raw: string | null): TrainerRecords {
  if (!raw) return {}
  try {
    const d: unknown = JSON.parse(raw)
    if (!d || typeof d !== 'object') return {}
    const out: TrainerRecords = {}
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0)
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
      if (!(ALL_GLYPH_IDS as string[]).includes(k) || !v || typeof v !== 'object') continue
      const r = v as Record<string, unknown>
      const tries = Math.floor(num(r.tries))
      out[k as GlyphId] = {
        tries,
        hits: Math.min(tries, Math.floor(num(r.hits))),
        best: Math.min(1, num(r.best)),
        sum: Math.min(tries, num(r.sum)),
        perfects: Math.min(tries, Math.floor(num(r.perfects))),
      }
    }
    return out
  } catch {
    return {}
  }
}
