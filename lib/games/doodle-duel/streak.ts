// Chuỗi ngày — the daily login streak with a 7-day reward calendar. Pure data +
// functions; the lobby keeps the state in localStorage and claims on a tap.
// Days are local calendar dates (YYYY-MM-DD), compared as dates, never as ms,
// so DST and time zones can't add or drop a day.

import { ACHIEVEMENT_BY_ID, Achievement, Profile } from './achievements'
import { dateKey } from './daily'

// ── tunables ─────────────────────────────────────────────────

/** Days in one reward calendar (then it starts again at day 1). */
export const STREAK_CYCLE = 7
/** "Đóng băng chuỗi": missed days forgiven once per calendar cycle. */
export const STREAK_GRACE_DAYS = 1
/** Calendar days that unlock a streak achievement (the reward). */
export const STREAK_MILESTONES: { streak: number; achievement: string }[] = [
  { streak: 3, achievement: 'streak-3' },
  { streak: 7, achievement: 'streak-7' },
]

export const STREAK_KEY = 'doodle-duel-streak-v1'

// ── state ────────────────────────────────────────────────────

export interface StreakState {
  v: 1
  /** Last claimed local day, YYYY-MM-DD. */
  lastClaim: string | null
  /** Days in a row claimed (including a frozen gap). */
  streak: number
  /** Longest streak ever. */
  best: number
  /** Days claimed ever. */
  total: number
  /** The grace was spent in the current calendar cycle. */
  freezeUsed: boolean
}

export function emptyStreak(): StreakState {
  return { v: 1, lastClaim: null, streak: 0, best: 0, total: 0, freezeUsed: false }
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0)

export function parseStreak(raw: string | null): StreakState {
  if (!raw) return emptyStreak()
  try {
    const s = JSON.parse(raw) as Partial<StreakState> | null
    if (!s || s.v !== 1) return emptyStreak()
    const lastClaim = typeof s.lastClaim === 'string' && DAY_RE.test(s.lastClaim) ? s.lastClaim : null
    const streak = lastClaim ? count(s.streak) : 0
    return { v: 1, lastClaim, streak, best: Math.max(count(s.best), streak), total: count(s.total), freezeUsed: s.freezeUsed === true }
  } catch {
    return emptyStreak()
  }
}

/** Today's key in local time. */
export function streakDay(d: Date): string {
  return dateKey(d)
}

/** Whole calendar days from `a` to `b` (both YYYY-MM-DD); negative if b is earlier. */
export function daysBetween(a: string, b: string): number {
  const utc = (k: string) => {
    const [y, m, d] = k.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((utc(b) - utc(a)) / 86400000)
}

export type StreakStatus = 'new' | 'available' | 'frozen' | 'claimed' | 'broken'

/**
 * Where today stands:
 * - new: never claimed · claimed: already claimed today
 * - available: claimed yesterday, the chain goes on
 * - frozen: missed ≤ STREAK_GRACE_DAYS days and the grace is unused — it goes on
 * - broken: missed more (or the clock went backwards) — starts again at 1
 */
export function streakStatus(s: StreakState, today: string): StreakStatus {
  if (!s.lastClaim) return 'new'
  const gap = daysBetween(s.lastClaim, today)
  if (gap === 0) return 'claimed'
  if (gap === 1) return 'available'
  if (gap > 1 && gap - 1 <= STREAK_GRACE_DAYS && !s.freezeUsed) return 'frozen'
  return 'broken'
}

/** Position 1..STREAK_CYCLE of a streak count in the calendar. */
export function cycleDay(streak: number): number {
  return streak <= 0 ? 1 : ((streak - 1) % STREAK_CYCLE) + 1
}

export type DotState = 'claimed' | 'today' | 'future'

export interface StreakView {
  status: StreakStatus
  /** Streak as shown now (0 when broken / new). */
  streak: number
  /** The streak that was lost (broken only). */
  lost: number
  canClaim: boolean
  /** Streak count after today's claim (or today's, if already claimed). */
  todayStreak: number
  /** Today's slot in the calendar, 1..STREAK_CYCLE. */
  todayDay: number
  dots: DotState[]
}

export function streakView(s: StreakState, today: string): StreakView {
  const status = streakStatus(s, today)
  const alive = status === 'available' || status === 'frozen' || status === 'claimed'
  const streak = alive ? s.streak : 0
  const todayStreak = status === 'claimed' ? s.streak : streak + 1
  const todayDay = cycleDay(todayStreak)
  const dots: DotState[] = Array.from({ length: STREAK_CYCLE }, (_, i) => {
    const day = i + 1
    if (day < todayDay) return 'claimed'
    if (day === todayDay) return status === 'claimed' ? 'claimed' : 'today'
    return 'future'
  })
  return { status, streak, lost: status === 'broken' ? s.streak : 0, canClaim: status !== 'claimed', todayStreak, todayDay, dots }
}

/** Tap "Nhận quà hôm nay". `claimed` is false if today was already taken. */
export function claimStreak(s: StreakState, today: string): { state: StreakState; claimed: boolean; froze: boolean } {
  const status = streakStatus(s, today)
  if (status === 'claimed') return { state: s, claimed: false, froze: false }
  const alive = status === 'available' || status === 'frozen'
  const streak = alive ? s.streak + 1 : 1
  const froze = status === 'frozen'
  // A finished calendar earns the grace back; a fresh start does too.
  const freezeUsed = cycleDay(streak) === STREAK_CYCLE ? false : alive ? s.freezeUsed || froze : false
  return {
    state: { v: 1, lastClaim: today, streak, best: Math.max(s.best, streak), total: s.total + 1, freezeUsed },
    claimed: true,
    froze,
  }
}

// ── reward ───────────────────────────────────────────────────

export interface StreakReward {
  emoji: string
  /** Short Vietnamese line, e.g. "Mở huy hiệu 🔥 Ba Ngày Liền". */
  text: string
  /** The claim at `streak` unlocks this achievement. */
  unlocks: Achievement | null
}

/**
 * What a claim reaching `streak` gives: progress towards (or the unlock of) the
 * next streak achievement the player doesn't have yet. No currency — the
 * achievements are the reward, like every other goal in the game.
 */
export function streakReward(streak: number, profile: Profile): StreakReward {
  const next = STREAK_MILESTONES.find((m) => !profile.unlocked.includes(m.achievement))
  if (!next) return { emoji: '🔥', text: 'Đủ huy hiệu chuỗi — giữ lửa để phá kỷ lục', unlocks: null }
  const a = ACHIEVEMENT_BY_ID[next.achievement]
  const have = Math.max(profile.bestStreak, streak)
  if (have >= next.streak) return { emoji: a.emoji, text: `Mở huy hiệu ${a.emoji} ${a.name}`, unlocks: a }
  return { emoji: a.emoji, text: `Tiến tới huy hiệu ${a.emoji} ${a.name} · ${streak}/${next.streak}`, unlocks: null }
}

/** Write the streak into the profile and unlock the streak achievements it now earns. */
export function applyStreakToProfile(prev: Profile, best: number): { profile: Profile; unlocked: Achievement[] } {
  const p: Profile = { ...prev, unlocked: [...prev.unlocked], bestStreak: Math.max(prev.bestStreak, best) }
  const unlocked: Achievement[] = []
  for (const m of STREAK_MILESTONES) {
    const a = ACHIEVEMENT_BY_ID[m.achievement]
    if (p.unlocked.includes(a.id)) continue
    const [cur, target] = a.progress(p, null)
    if (cur >= target) {
      p.unlocked.push(a.id)
      unlocked.push(a)
    }
  }
  return { profile: p, unlocked }
}
