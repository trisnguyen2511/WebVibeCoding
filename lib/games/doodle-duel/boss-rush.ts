// Đại Chiến Trùm — every boss back to back. Your health carries over (with a
// little healing between fights), the bosses come in a bit lighter. Pure data
// and functions; the lobby keeps the record in localStorage.

import { BossId } from './boss'

export const RUSH_ORDER: BossId[] = ['landlady', 'proctor', 'paper-dragon', 'alchemist', 'snow-queen']
export const RUSH_PLAYER_HP = 130
/** Share of your max health restored between bosses. */
export const RUSH_HEAL_SHARE = 0.5
/** × boss health in a rush. */
export const RUSH_BOSS_HP = 0.75
export const RUSH_KEY = 'doodle-duel-rush-v1'

export interface RushRun {
  /** 0-based index into RUSH_ORDER of the boss to fight now. */
  stage: number
  hp: number
  maxHp: number
  /** Fight time so far (ms). */
  timeMs: number
}

export function newRush(): RushRun {
  return { stage: 0, hp: RUSH_PLAYER_HP, maxHp: RUSH_PLAYER_HP, timeMs: 0 }
}

export function rushBoss(r: RushRun): BossId {
  return RUSH_ORDER[Math.min(r.stage, RUSH_ORDER.length - 1)]
}

/** After beating the current boss: next stage, healed a bit. */
export function rushWin(r: RushRun, hpLeft: number, ms: number): RushRun {
  const hp = Math.min(r.maxHp, Math.max(1, Math.round(hpLeft + r.maxHp * RUSH_HEAL_SHARE)))
  return { ...r, stage: r.stage + 1, hp, timeMs: r.timeMs + Math.max(0, ms) }
}

export function isRushCleared(r: RushRun): boolean {
  return r.stage >= RUSH_ORDER.length
}

export interface RushRecord {
  tries: number
  clears: number
  /** Most bosses beaten in one run. */
  bestStage: number
  /** Fastest full clear (ms of fight time). */
  bestMs: number | null
}

export function emptyRushRecord(): RushRecord {
  return { tries: 0, clears: 0, bestStage: 0, bestMs: null }
}

export function parseRushRecord(raw: string | null): RushRecord {
  if (!raw) return emptyRushRecord()
  try {
    const d = JSON.parse(raw) as Partial<Record<keyof RushRecord, unknown>>
    const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
    return {
      tries: n(d.tries),
      clears: n(d.clears),
      bestStage: Math.min(RUSH_ORDER.length, n(d.bestStage)),
      bestMs: typeof d.bestMs === 'number' && d.bestMs > 0 ? d.bestMs : null,
    }
  } catch {
    return emptyRushRecord()
  }
}

/** A run ended (cleared or lost at `r.stage`). */
export function recordRush(rec: RushRecord, r: RushRun): RushRecord {
  const cleared = isRushCleared(r)
  return {
    tries: rec.tries + 1,
    clears: rec.clears + (cleared ? 1 : 0),
    bestStage: Math.max(rec.bestStage, Math.min(RUSH_ORDER.length, r.stage)),
    bestMs: cleared ? (rec.bestMs === null ? r.timeMs : Math.min(rec.bestMs, r.timeMs)) : rec.bestMs,
  }
}
