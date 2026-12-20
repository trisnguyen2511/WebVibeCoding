// 📊 Thống kê — the lobby's stats view, built only from what the game already
// keeps: the profile (doodle-duel-profile-v1), the short match history in the
// quests record (doodle-duel-quests-v1) and the ladder (doodle-duel-rank-v1).
// Pure: no React, no storage.

import type { MatchMode, Profile } from './achievements'
import { DIFFICULTIES } from './bot'
import type { MatchRecord } from './quests'
import { RankState, RankTier, rankProgress } from './rank'
import { FUSIONS, WEAPONS, Weapon } from './weapons'

/** How many recent results the form strip shows. */
export const FORM_SIZE = 10
/** How many weapons the "most used" list shows. */
export const TOP_WEAPONS = 5

/** Display order and labels for the per-opponent bars (practice has no result, so it's left out). */
export const MODE_ORDER: Exclude<MatchMode, 'practice'>[] = ['easy', 'normal', 'hard', 'nightmare', 'online', 'daily', 'tower', 'boss']

export const MODE_LABEL: Record<Exclude<MatchMode, 'practice'>, { emoji: string; label: string }> = {
  easy: { emoji: DIFFICULTIES.easy.avatar, label: `Máy ${DIFFICULTIES.easy.label}` },
  normal: { emoji: DIFFICULTIES.normal.avatar, label: `Máy ${DIFFICULTIES.normal.label}` },
  hard: { emoji: DIFFICULTIES.hard.avatar, label: `Máy ${DIFFICULTIES.hard.label}` },
  nightmare: { emoji: DIFFICULTIES.nightmare.avatar, label: `Máy ${DIFFICULTIES.nightmare.label}` },
  online: { emoji: '👥', label: 'Online' },
  daily: { emoji: '📅', label: 'Thử thách ngày' },
  tower: { emoji: '🗼', label: 'Leo Tháp' },
  boss: { emoji: '👑', label: 'Đấu Trùm' },
}

export interface ModeStat {
  mode: Exclude<MatchMode, 'practice'>
  emoji: string
  label: string
  played: number
  wins: number
  /** 0..1 */
  rate: number
}

export interface WeaponUse {
  weapon: Weapon
  count: number
  /** Share of the most-used weapon's count, 0..1 (bar length). */
  share: number
}

export interface FormEntry {
  won: boolean
  mode: MatchMode
  day: string
}

export interface PlayerStats {
  /** Nothing played yet: show the empty state. */
  empty: boolean
  matches: number
  wins: number
  /** Lifetime wins / matches, 0..1 (same rule as the Thẻ Chiến Binh). */
  winRate: number
  bestCombo: number
  perfects: number
  damage: number
  /** Ranked / real matches in the stored history (practice excluded). */
  recentPlayed: number
  /** Longest run of wins in the stored history; null when there's no history. */
  longestStreak: number | null
  /** Wins in a row up to the latest match. */
  currentStreak: number
  byMode: ModeStat[]
  topWeapons: WeaponUse[]
  /** Last results, oldest first (newest at the end). */
  form: FormEntry[]
  rank: {
    tier: RankTier
    next: RankTier | null
    frac: number
    toNext: number
    points: number
    best: number
    played: number
    won: number
  }
}

const ALL_WEAPONS = [...WEAPONS, ...FUSIONS]

/** Whole-number percent, 0..100. */
export function pct(frac: number): number {
  return Math.round(Math.min(1, Math.max(0, frac)) * 100)
}

/** History lines that have a real result (practice dropped), newest first like the store. */
export function realMatches(history: MatchRecord[]): MatchRecord[] {
  return history.filter((r) => r.mode !== 'practice')
}

/** Longest run of consecutive wins in a newest-first history. */
export function longestWinStreak(history: MatchRecord[]): number {
  let best = 0
  let run = 0
  for (const r of history) {
    run = r.won ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** Wins in a row counting back from the newest match. */
export function currentWinStreak(history: MatchRecord[]): number {
  let n = 0
  for (const r of history) {
    if (!r.won) break
    n++
  }
  return n
}

/** Win rate per opponent / mode over the history, in MODE_ORDER, only modes you've played. */
export function winRateByMode(history: MatchRecord[]): ModeStat[] {
  const acc: Partial<Record<MatchMode, { played: number; wins: number }>> = {}
  for (const r of realMatches(history)) {
    const a = acc[r.mode] ?? { played: 0, wins: 0 }
    a.played++
    if (r.won) a.wins++
    acc[r.mode] = a
  }
  return MODE_ORDER.flatMap((mode) => {
    const a = acc[mode]
    if (!a) return []
    return [{ mode, ...MODE_LABEL[mode], played: a.played, wins: a.wins, rate: a.wins / a.played }]
  })
}

/** The most-drawn weapons (fusions included), unknown ids ignored; ties keep catalogue order. */
export function topWeapons(p: Profile, n = TOP_WEAPONS): WeaponUse[] {
  const used = ALL_WEAPONS.map((weapon, i) => ({ weapon, i, count: p.weapons[weapon.id] ?? 0 })).filter((u) => u.count > 0)
  used.sort((a, b) => b.count - a.count || a.i - b.i)
  const top = used.slice(0, n)
  const max = top[0]?.count ?? 1
  return top.map((u) => ({ weapon: u.weapon, count: u.count, share: u.count / max }))
}

/** Last `n` real results, oldest first. */
export function recentForm(history: MatchRecord[], n = FORM_SIZE): FormEntry[] {
  return realMatches(history)
    .slice(0, n)
    .reverse()
    .map((r) => ({ won: r.won, mode: r.mode, day: r.day }))
}

export function buildStats(p: Profile, history: MatchRecord[], rank: RankState): PlayerStats {
  const real = realMatches(history)
  const rp = rankProgress(rank.points)
  return {
    empty: p.matches === 0 && real.length === 0 && rank.played === 0,
    matches: p.matches,
    wins: p.wins,
    winRate: p.matches ? p.wins / p.matches : 0,
    bestCombo: p.bestCombo,
    perfects: p.perfects,
    damage: p.damage,
    recentPlayed: real.length,
    longestStreak: real.length ? longestWinStreak(real) : null,
    currentStreak: currentWinStreak(real),
    byMode: winRateByMode(real),
    topWeapons: topWeapons(p),
    form: recentForm(real),
    rank: { ...rp, points: rank.points, best: Math.max(rank.best, rank.points), played: rank.played, won: rank.won },
  }
}
