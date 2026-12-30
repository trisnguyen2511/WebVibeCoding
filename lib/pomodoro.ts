export type PomodoroMode = 'focus' | 'short' | 'long'
export type Durations = Record<PomodoroMode, number>
export interface PomodoroTask {
  id: string
  text: string
  done: boolean
  /** Focus sessions planned for it. */
  est: number
  /** Focus sessions finished for it. */
  spent: number
}

export const POMODORO_MODES: PomodoroMode[] = ['focus', 'short', 'long']
export const DEFAULT_DURATIONS: Durations = { focus: 25, short: 5, long: 15 }
export const MAX_MINUTES = 180
export const LONG_EVERY = { min: 2, max: 8, fallback: 4 } as const
export const DAILY_GOAL = { min: 0, max: 24, fallback: 8 } as const
export const MAX_ESTIMATE = 20

export interface PomodoroState {
  mode: PomodoroMode
  durations: Durations
  /** Focus sessions finished on `day`. */
  sessions: number
  day: string
  autoStart: boolean
  /** Clock time the running session ends, or null while paused. */
  endsAt: number | null
  /** Time left while paused. */
  secondsLeft: number
  /** A long break comes after this many focus sessions. */
  longEvery: number
  /** Focus sessions wanted per day; 0 for no goal. */
  dailyGoal: number
  /** The task the focus sessions count for. */
  taskId: string | null
  /** When the session on screen was first started; pauses don't move it. */
  startedAt: number | null
}

export const localDay = (now: number): string => {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const freshState = (now: number): PomodoroState => ({
  mode: 'focus', durations: DEFAULT_DURATIONS, sessions: 0, day: localDay(now), autoStart: false, endsAt: null, secondsLeft: DEFAULT_DURATIONS.focus * 60,
  longEvery: LONG_EVERY.fallback, dailyGoal: DAILY_GOAL.fallback, taskId: null, startedAt: null,
})

export const secondsLeft = (s: PomodoroState, now: number): number =>
  s.endsAt === null ? s.secondsLeft : Math.max(0, Math.ceil((s.endsAt - now) / 1000))

export const clampMinutes = (n: number): number => Math.min(MAX_MINUTES, Math.max(1, Math.round(n)))

/** A whole number inside the range, or the fallback for anything that is not a number. */
export const clampInt = (n: unknown, range: { min: number; max: number; fallback: number }): number =>
  (typeof n === 'number' && Number.isFinite(n) ? Math.min(range.max, Math.max(range.min, Math.round(n))) : range.fallback)

export const switchTo = (s: PomodoroState, mode: PomodoroMode): PomodoroState =>
  ({ ...s, mode, endsAt: null, secondsLeft: s.durations[mode] * 60, startedAt: null })

export const start = (s: PomodoroState, now: number): PomodoroState =>
  (s.endsAt === null ? { ...s, endsAt: now + s.secondsLeft * 1000, startedAt: s.startedAt ?? now } : s)

export const pause = (s: PomodoroState, now: number): PomodoroState =>
  ({ ...s, endsAt: null, secondsLeft: secondsLeft(s, now) })

/** Focus sessions finished today; the count in the state may still be yesterday's. */
export const sessionsToday = (s: PomodoroState, now: number): number => (s.day === localDay(now) ? s.sessions : 0)

/** Short break, or the long one when a round is complete. */
const breakAfter = (sessions: number, every: number): PomodoroMode => (sessions % every === 0 ? 'long' : 'short')

/** The session just ended: count it, line up the next one, and run it when auto-start is on. */
export function finish(s: PomodoroState, now: number): PomodoroState {
  const day = localDay(now)
  const before = day === s.day ? s.sessions : 0
  const sessions = s.mode === 'focus' ? before + 1 : before
  const mode: PomodoroMode = s.mode !== 'focus' ? 'focus' : breakAfter(sessions, s.longEvery)
  const next = { ...switchTo(s, mode), sessions, day }
  return s.autoStart ? start(next, now) : next
}

/** Moves on without counting the session on screen. */
export function skip(s: PomodoroState, now: number): PomodoroState {
  const sessions = sessionsToday(s, now)
  const mode: PomodoroMode = s.mode !== 'focus' ? 'focus' : breakAfter(sessions + 1, s.longEvery)
  return { ...switchTo(s, mode), sessions, day: localDay(now) }
}

export const setMinutes = (s: PomodoroState, mode: PomodoroMode, minutes: number): PomodoroState => {
  const durations = { ...s.durations, [mode]: clampMinutes(minutes) }
  return mode === s.mode ? { ...s, durations, endsAt: null, secondsLeft: durations[mode] * 60, startedAt: null } : { ...s, durations }
}

export const sessionsUntilLong = (sessions: number, every: number = LONG_EVERY.fallback): number => every - (sessions % every)

/** Rebuilds saved state; anything odd falls back to its default. */
export function restore(raw: unknown, now: number): PomodoroState {
  const base = freshState(now)
  if (typeof raw !== 'object' || raw === null) return base
  const r = raw as Record<string, unknown>
  const saved = (typeof r.durations === 'object' && r.durations !== null ? r.durations : {}) as Record<string, unknown>
  const minutes = (m: PomodoroMode) => (typeof saved[m] === 'number' && Number.isFinite(saved[m]) ? clampMinutes(saved[m] as number) : DEFAULT_DURATIONS[m])
  const durations: Durations = { focus: minutes('focus'), short: minutes('short'), long: minutes('long') }
  const mode = POMODORO_MODES.find((m) => m === r.mode) ?? 'focus'
  const full = durations[mode] * 60
  const sameDay = r.day === base.day
  // Never more than a full session ahead, whatever the clock did meanwhile.
  const endsAt = typeof r.endsAt === 'number' && Number.isFinite(r.endsAt) && r.endsAt <= now + full * 1000 ? r.endsAt : null
  const secondsLeft = typeof r.secondsLeft === 'number' && r.secondsLeft > 0 && r.secondsLeft <= full ? Math.ceil(r.secondsLeft) : full
  const untouched = endsAt === null && secondsLeft === full
  return {
    mode,
    durations,
    sessions: sameDay && Number.isInteger(r.sessions) && (r.sessions as number) >= 0 ? (r.sessions as number) : 0,
    day: base.day,
    autoStart: r.autoStart === true,
    endsAt,
    secondsLeft,
    longEvery: clampInt(r.longEvery, LONG_EVERY),
    dailyGoal: clampInt(r.dailyGoal, DAILY_GOAL),
    taskId: typeof r.taskId === 'string' && r.taskId ? r.taskId : null,
    startedAt: !untouched && typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) && r.startedAt <= now ? r.startedAt : null,
  }
}

const ESTIMATE = { min: 1, max: MAX_ESTIMATE, fallback: 1 } as const

export const newTask = (text: string, now: number, est = 1): PomodoroTask =>
  ({ id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, text: text.trim(), done: false, est: clampInt(est, ESTIMATE), spent: 0 })

/** Tasks saved by any version: older ones had no estimate and no count. */
export function restoreTasks(raw: unknown): PomodoroTask[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return (raw as unknown[]).flatMap((t) => {
    const { id, text, done, est, spent } = (typeof t === 'object' && t !== null ? t : {}) as Record<string, unknown>
    if (typeof id !== 'string' || typeof text !== 'string' || !text || seen.has(id)) return []
    seen.add(id)
    return [{ id, text, done: done === true, est: clampInt(est, ESTIMATE), spent: clampInt(spent, { min: 0, max: 9999, fallback: 0 }) }]
  })
}

/** One more finished session for the task. */
export const creditTask = (tasks: PomodoroTask[], id: string | null): PomodoroTask[] =>
  tasks.map((t) => (t.id === id ? { ...t, spent: t.spent + 1 } : t))

export const setEstimate = (tasks: PomodoroTask[], id: string, est: number): PomodoroTask[] =>
  tasks.map((t) => (t.id === id ? { ...t, est: clampInt(est, ESTIMATE) } : t))

/** Moves a task one place up (-1) or down (1); the ends stay where they are. */
export function moveTask(tasks: PomodoroTask[], id: string, by: -1 | 1): PomodoroTask[] {
  const from = tasks.findIndex((t) => t.id === id)
  const to = from + by
  if (from < 0 || to < 0 || to >= tasks.length) return tasks
  const next = [...tasks]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

/** The task sessions count for: the chosen one while it is open, else nothing. */
export const activeTask = (tasks: PomodoroTask[], id: string | null): PomodoroTask | null =>
  tasks.find((t) => t.id === id && !t.done) ?? null

/** Sessions planned and finished over the open tasks. */
export function workload(tasks: PomodoroTask[]): { planned: number; spent: number; left: number } {
  const open = tasks.filter((t) => !t.done)
  const planned = open.reduce((n, t) => n + t.est, 0)
  const spent = open.reduce((n, t) => n + t.spent, 0)
  return { planned, spent, left: open.reduce((n, t) => n + Math.max(0, t.est - t.spent), 0) }
}

/** 45 → "45 phút", 120 → "2 giờ", 125 → "2 giờ 5 phút". */
export function durationText(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (hours === 0) return `${rest} phút`
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`
}
