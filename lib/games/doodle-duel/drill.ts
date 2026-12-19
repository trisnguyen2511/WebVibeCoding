// Tập Đỡ Đòn — a 60-second shield drill. The thrower only attacks, you only
// get shields; score = blocks (+2 for every reflect / catch). Pure data +
// functions; the lobby keeps the record in localStorage.

import { WEAPONS } from './weapons'

export const DRILL_MS = 60000
export const DRILL_KEY = 'doodle-duel-drill-v1'
/** Plenty of HP: the drill ends on time, not on a knockout. */
export const DRILL_PLAYER_HP = 500
export const DRILL_BOT_HP = 9999
/** After this share of the time the thrower speeds up (normal → hard brain). */
export const DRILL_RAMP_AT = 0.5

/** What the thrower may use: everything you can see coming and put a shield in front of. */
const THROWER_USES = ['throw', 'bow', 'gun', 'slash', 'slam']

/** Your deck: shields only. */
export function playerDrillDeck(): Record<string, number> {
  return Object.fromEntries(WEAPONS.map((w) => [w.id, w.category === 'defense' ? 1 : 0]))
}

/** The thrower's deck: plain attacks only (no beams, summons, food or shields). */
export function botDrillDeck(): Record<string, number> {
  return Object.fromEntries(WEAPONS.map((w) => [w.id, w.category === 'attack' && THROWER_USES.includes(w.use) ? 1 : 0]))
}

export interface DrillScore {
  blocks: number
  reflects: number
  hits: number
}

export function drillPoints(s: DrillScore): number {
  return s.blocks + 2 * s.reflects
}

/** Share of the attacks that reached you which you stopped (0..1). */
export function drillAccuracy(s: DrillScore): number {
  const stopped = s.blocks + s.reflects
  const total = stopped + s.hits
  return total ? stopped / total : 0
}

/** 0-3 stars: needs a few attempts, then by accuracy. */
export function drillStars(s: DrillScore): number {
  const total = s.blocks + s.reflects + s.hits
  if (total < 6) return 0
  const a = drillAccuracy(s)
  return a >= 0.85 ? 3 : a >= 0.65 ? 2 : a >= 0.4 ? 1 : 0
}

export interface DrillRecord {
  tries: number
  bestPoints: number
  bestStars: number
}

export function emptyDrillRecord(): DrillRecord {
  return { tries: 0, bestPoints: 0, bestStars: 0 }
}

export function parseDrillRecord(raw: string | null): DrillRecord {
  if (!raw) return emptyDrillRecord()
  try {
    const r = JSON.parse(raw) as Partial<DrillRecord>
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
    return { tries: n(r.tries), bestPoints: n(r.bestPoints), bestStars: Math.min(3, n(r.bestStars)) }
  } catch {
    return emptyDrillRecord()
  }
}

export function recordDrill(r: DrillRecord, s: DrillScore): { record: DrillRecord; newBest: boolean } {
  const points = drillPoints(s)
  const newBest = points > r.bestPoints
  return {
    record: { tries: r.tries + 1, bestPoints: Math.max(r.bestPoints, points), bestStars: Math.max(r.bestStars, drillStars(s)) },
    newBest,
  }
}
