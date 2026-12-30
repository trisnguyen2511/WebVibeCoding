import { MAX_MINUTES, localDay, type PomodoroState } from './pomodoro'

/** One finished focus session. */
export interface FocusSession {
  /** When it was first started. */
  start: number
  /** When it ended. */
  end: number
  /** Minutes of focus; with pauses this is less than end − start. */
  minutes: number
  /** Text of the task it was for, or '' for none. */
  task: string
}

export const HISTORY_LIMIT = 400
const MINUTE = 60_000

function isSession(x: unknown): x is FocusSession {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  return typeof s.start === 'number' && Number.isFinite(s.start) && typeof s.end === 'number' && Number.isFinite(s.end) && s.end > 0 && s.start <= s.end
    && typeof s.minutes === 'number' && Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes <= MAX_MINUTES && typeof s.task === 'string'
}

/** What storage holds, oldest first; anything that is not a session is dropped. */
export function restoreHistory(raw: unknown): FocusSession[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(isSession).map(({ start, end, minutes, task }) => ({ start, end, minutes, task: task.slice(0, 200) })).sort((a, b) => a.end - b.end).slice(-HISTORY_LIMIT)
}

/** The record of a focus session that ended at `end`; null for a break. */
export function sessionOf(s: PomodoroState, end: number, task: string): FocusSession | null {
  if (s.mode !== 'focus') return null
  const minutes = s.durations.focus
  const start = s.startedAt !== null && s.startedAt <= end ? s.startedAt : end - minutes * MINUTE
  return { start, end, minutes, task: task.trim().slice(0, 200) }
}

/** Adds a session once (two open tabs finish the same one) and keeps the newest HISTORY_LIMIT. */
export function addSession(history: FocusSession[], session: FocusSession): FocusSession[] {
  if (history.some((h) => h.start === session.start && h.end === session.end)) return history
  return [...history, session].sort((a, b) => a.end - b.end).slice(-HISTORY_LIMIT)
}

/** Local midnight at the start of the day, `shift` days away. */
export function dayStart(at: number, shift = 0): number {
  const d = new Date(at)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + shift).getTime()
}

/** Local midnight of the Monday the week starts on. */
export function weekStart(at: number): number {
  const sinceMonday = (new Date(at).getDay() + 6) % 7
  return dayStart(at, -sinceMonday)
}

export interface Totals { minutes: number; sessions: number }

/**
 * Focus between two moments. A session counts where it ended; its minutes are
 * split, so one that runs over midnight gives each day its own part.
 */
export function totalsBetween(history: FocusSession[], from: number, to: number): Totals {
  let ms = 0
  let sessions = 0
  for (const h of history) {
    const begin = h.end - h.minutes * MINUTE
    ms += Math.max(0, Math.min(h.end, to) - Math.max(begin, from))
    if (h.end >= from && h.end < to) sessions++
  }
  return { minutes: Math.round(ms / MINUTE), sessions }
}

export interface DayTotals extends Totals {
  /** YYYY-MM-DD, local. */
  day: string
  /** Local midnight. */
  at: number
  /** 0 Sunday … 6 Saturday. */
  weekday: number
}

/** The last `count` days, oldest first, today last. */
export function lastDays(history: FocusSession[], now: number, count = 7): DayTotals[] {
  return Array.from({ length: count }, (_, i) => {
    const at = dayStart(now, i - count + 1)
    return { day: localDay(at), at, weekday: new Date(at).getDay(), ...totalsBetween(history, at, dayStart(at, 1)) }
  })
}

/** Days in a row with at least one finished session. A day without one only breaks the run once it is over. */
export function streak(history: FocusSession[], now: number): number {
  const days = new Set(history.map((h) => localDay(h.end)))
  let back = days.has(localDay(now)) ? 0 : 1
  let run = 0
  while (days.has(localDay(dayStart(now, -back)))) { run++; back++ }
  return run
}

export interface TaskTotals extends Totals { task: string }

/** Focus per task for sessions that ended at or after `from`, most minutes first. */
export function byTask(history: FocusSession[], from = 0): TaskTotals[] {
  const map = new Map<string, TaskTotals>()
  for (const h of history) {
    if (h.end < from) continue
    const row = map.get(h.task) ?? { task: h.task, minutes: 0, sessions: 0 }
    row.minutes += h.minutes
    row.sessions++
    map.set(h.task, row)
  }
  return Array.from(map.values()).sort((a, b) => b.minutes - a.minutes || a.task.localeCompare(b.task, 'vi'))
}

export interface Summary { today: Totals; week: Totals; all: Totals; streak: number; days: DayTotals[] }

export function summarize(history: FocusSession[], now: number): Summary {
  return {
    today: totalsBetween(history, dayStart(now), dayStart(now, 1)),
    week: totalsBetween(history, weekStart(now), dayStart(weekStart(now), 7)),
    all: { minutes: history.reduce((n, h) => n + h.minutes, 0), sessions: history.length },
    streak: streak(history, now),
    days: lastDays(history, now),
  }
}

/** 135 → { hours: 2, minutes: 15 }. */
export const hoursMinutes = (total: number): { hours: number; minutes: number } => ({ hours: Math.floor(total / 60), minutes: total % 60 })
