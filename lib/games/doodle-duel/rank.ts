// Hạng — a simple ladder: win ranked matches for points, climb tiers.
// Pure data + functions (localStorage I/O lives in the UI).

import { Difficulty } from './bot'

export type RankedMode = Difficulty | 'online'

export interface RankTier {
  id: string
  name: string
  emoji: string
  /** Points needed to reach this tier. */
  min: number
}

export const RANK_TIERS: RankTier[] = [
  { id: 'dong', name: 'Đồng', emoji: '🥉', min: 0 },
  { id: 'bac', name: 'Bạc', emoji: '🥈', min: 100 },
  { id: 'vang', name: 'Vàng', emoji: '🥇', min: 250 },
  { id: 'bach-kim', name: 'Bạch Kim', emoji: '💠', min: 450 },
  { id: 'kim-cuong', name: 'Kim Cương', emoji: '💎', min: 700 },
  { id: 'huyen-thoai', name: 'Huyền Thoại', emoji: '👑', min: 1000 },
]

/** Base points for a win / lost for a loss, per opponent. */
export const RANK_WIN: Record<RankedMode, number> = { easy: 8, normal: 15, hard: 24, nightmare: 34, online: 26 }
export const RANK_LOSS: Record<RankedMode, number> = { easy: 16, normal: 12, hard: 8, nightmare: 4, online: 12 }
/**
 * Highest tier index at which a win still pays full points; every tier above
 * halves them (min 1) — farming Dễ won't carry you to Kim Cương.
 */
export const RANK_COMFORT: Record<RankedMode, number> = { easy: 1, normal: 2, hard: 3, nightmare: 5, online: 5 }
/** A win on full HP pays this share of the win's points on top. */
export const RANK_HP_BONUS = 0.25
/** Each previous win in the streak adds this share, counting up to RANK_STREAK_MAX wins. */
export const RANK_STREAK_PER = 0.12
export const RANK_STREAK_MAX = 3

export const RANK_KEY = 'doodle-duel-rank-v1'

export interface RankState {
  v: 1
  points: number
  best: number
  /** Consecutive ranked wins. */
  streak: number
  played: number
  won: number
}

export interface RankResult {
  state: RankState
  delta: number
  /** Set when this match moved you up into a new tier. */
  promoted: RankTier | null
}

export function emptyRank(): RankState {
  return { v: 1, points: 0, best: 0, streak: 0, played: 0, won: 0 }
}

export function parseRank(raw: string | null): RankState {
  if (!raw) return emptyRank()
  try {
    const d: unknown = JSON.parse(raw)
    if (!d || typeof d !== 'object') return emptyRank()
    const o = d as Record<string, unknown>
    const num = (k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k]) && (o[k] as number) >= 0 ? Math.floor(o[k] as number) : 0)
    if (o.v !== 1) return emptyRank()
    const points = num('points')
    return { v: 1, points, best: Math.max(points, num('best')), streak: num('streak'), played: num('played'), won: num('won') }
  } catch {
    return emptyRank()
  }
}

export function isRankedMode(mode: string): mode is RankedMode {
  return mode === 'easy' || mode === 'normal' || mode === 'hard' || mode === 'nightmare' || mode === 'online'
}

export function tierIndex(points: number): number {
  let i = 0
  for (let k = 0; k < RANK_TIERS.length; k++) if (points >= RANK_TIERS[k].min) i = k
  return i
}

export function tierFor(points: number): RankTier {
  return RANK_TIERS[tierIndex(points)]
}

/** Where you stand: current tier, the next one (null at the top) and progress 0..1 towards it. */
export function rankProgress(points: number): { tier: RankTier; next: RankTier | null; frac: number; toNext: number } {
  const i = tierIndex(points)
  const tier = RANK_TIERS[i]
  const next = RANK_TIERS[i + 1] ?? null
  if (!next) return { tier, next, frac: 1, toNext: 0 }
  return { tier, next, frac: (points - tier.min) / (next.min - tier.min), toNext: next.min - points }
}

/** How many points a win against `mode` pays right now (before HP / streak bonuses). */
export function winPoints(points: number, mode: RankedMode): number {
  const over = tierIndex(points) - RANK_COMFORT[mode]
  if (over <= 0) return RANK_WIN[mode]
  return Math.max(1, Math.round(RANK_WIN[mode] / Math.pow(2, over)))
}

/**
 * Score one ranked match. Losing never drops you out of a tier you've
 * reached (tier floors), so a bad night can't undo a promotion.
 */
export function applyRanked(prev: RankState, m: { mode: RankedMode; won: boolean; draw?: boolean; hpLeft: number; maxHp: number }): RankResult {
  const before = tierIndex(prev.points)
  let delta: number
  if (m.draw && !m.won) {
    // A draw neither gains nor loses points, and keeps your win streak alive.
    delta = 0
  } else if (m.won) {
    const hp = m.maxHp > 0 ? Math.max(0, Math.min(1, m.hpLeft / m.maxHp)) : 0
    const base = winPoints(prev.points, m.mode)
    delta = base + Math.round(base * RANK_HP_BONUS * hp) + Math.round(base * RANK_STREAK_PER * Math.min(prev.streak, RANK_STREAK_MAX))
  } else {
    const floor = RANK_TIERS[before].min
    delta = Math.max(floor, prev.points - RANK_LOSS[m.mode]) - prev.points || 0
  }
  const points = prev.points + delta
  const after = tierIndex(points)
  return {
    state: {
      v: 1,
      points,
      best: Math.max(prev.best, points),
      streak: m.won ? prev.streak + 1 : m.draw ? prev.streak : 0,
      played: prev.played + 1,
      won: prev.won + (m.won ? 1 : 0),
    },
    delta,
    promoted: after > before ? RANK_TIERS[after] : null,
  }
}

/** The bot that gives a fair climb at your tier. */
export function suggestedDifficulty(points: number): Difficulty {
  const i = tierIndex(points)
  return i <= 1 ? 'normal' : i <= 3 ? 'hard' : 'nightmare'
}
