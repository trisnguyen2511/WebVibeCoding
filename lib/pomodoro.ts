export type PomodoroMode = 'focus' | 'short' | 'long'
export type Durations = Record<PomodoroMode, number>
export interface PomodoroTask { id: string; text: string; done: boolean }

export const POMODORO_MODES: PomodoroMode[] = ['focus', 'short', 'long']
export const DEFAULT_DURATIONS: Durations = { focus: 25, short: 5, long: 15 }
export const MAX_MINUTES = 180
const SESSIONS_PER_ROUND = 4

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
}

export const localDay = (now: number): string => {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const freshState = (now: number): PomodoroState => ({
  mode: 'focus', durations: DEFAULT_DURATIONS, sessions: 0, day: localDay(now), autoStart: false, endsAt: null, secondsLeft: DEFAULT_DURATIONS.focus * 60,
})

export const secondsLeft = (s: PomodoroState, now: number): number =>
  s.endsAt === null ? s.secondsLeft : Math.max(0, Math.ceil((s.endsAt - now) / 1000))

export const clampMinutes = (n: number): number => Math.min(MAX_MINUTES, Math.max(1, Math.round(n)))

export const switchTo = (s: PomodoroState, mode: PomodoroMode): PomodoroState =>
  ({ ...s, mode, endsAt: null, secondsLeft: s.durations[mode] * 60 })

export const start = (s: PomodoroState, now: number): PomodoroState =>
  (s.endsAt === null ? { ...s, endsAt: now + s.secondsLeft * 1000 } : s)

export const pause = (s: PomodoroState, now: number): PomodoroState =>
  ({ ...s, endsAt: null, secondsLeft: secondsLeft(s, now) })

/** The session just ended: count it, line up the next one, and run it when auto-start is on. */
export function finish(s: PomodoroState, now: number): PomodoroState {
  const day = localDay(now)
  const before = day === s.day ? s.sessions : 0
  const sessions = s.mode === 'focus' ? before + 1 : before
  const mode: PomodoroMode = s.mode !== 'focus' ? 'focus' : sessions % SESSIONS_PER_ROUND === 0 ? 'long' : 'short'
  const next = { ...switchTo(s, mode), sessions, day }
  return s.autoStart ? start(next, now) : next
}

export const setMinutes = (s: PomodoroState, mode: PomodoroMode, minutes: number): PomodoroState => {
  const durations = { ...s.durations, [mode]: clampMinutes(minutes) }
  return mode === s.mode ? { ...s, durations, endsAt: null, secondsLeft: durations[mode] * 60 } : { ...s, durations }
}

export const sessionsUntilLong = (sessions: number): number => SESSIONS_PER_ROUND - (sessions % SESSIONS_PER_ROUND)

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
  return {
    mode,
    durations,
    sessions: sameDay && Number.isInteger(r.sessions) && (r.sessions as number) >= 0 ? (r.sessions as number) : 0,
    day: base.day,
    autoStart: r.autoStart === true,
    // Never more than a full session ahead, whatever the clock did meanwhile.
    endsAt: typeof r.endsAt === 'number' && Number.isFinite(r.endsAt) && r.endsAt <= now + full * 1000 ? r.endsAt : null,
    secondsLeft: typeof r.secondsLeft === 'number' && r.secondsLeft > 0 && r.secondsLeft <= full ? Math.ceil(r.secondsLeft) : full,
  }
}

export function restoreTasks(raw: unknown): PomodoroTask[] {
  if (!Array.isArray(raw)) return []
  return (raw as unknown[]).flatMap((t) => {
    const { id, text, done } = (typeof t === 'object' && t !== null ? t : {}) as Record<string, unknown>
    return typeof id === 'string' && typeof text === 'string' && text ? [{ id, text, done: done === true }] : []
  })
}
