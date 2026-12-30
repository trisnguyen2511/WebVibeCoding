import { freshState, start } from '@/lib/pomodoro'
import { HISTORY_LIMIT, addSession, byTask, dayStart, hoursMinutes, lastDays, restoreHistory, sessionOf, streak, summarize, totalsBetween, weekStart, type FocusSession } from '@/lib/pomodoro-stats'

const at = (day: number, hour = 12, minute = 0, month = 11) => new Date(2026, month, day, hour, minute).getTime()
/** A session of `minutes` that ended at the given local time in December 2026. */
const done = (day: number, hour: number, minute: number, minutes = 25, task = ''): FocusSession =>
  ({ start: at(day, hour, minute) - minutes * 60_000, end: at(day, hour, minute), minutes, task })

// Monday 28 December 2026, mid-morning.
const NOW = at(28, 10)

describe('pomodoro history', () => {
  it('records a finished focus session, and nothing for a break', () => {
    const run = start(freshState(NOW), NOW)
    expect(sessionOf(run, NOW + 1500_000, '  Viết báo cáo ')).toEqual({ start: NOW, end: NOW + 1500_000, minutes: 25, task: 'Viết báo cáo' })
    expect(sessionOf({ ...run, mode: 'short' }, NOW, '')).toBeNull()
    // No start on record (saved by an older version): the session is taken to have run without a pause.
    expect(sessionOf({ ...run, startedAt: null }, NOW + 1500_000, '')).toMatchObject({ start: NOW, minutes: 25 })
    expect(sessionOf(run, NOW, 'x'.repeat(500))?.task).toHaveLength(200)
  })

  it('reads storage defensively', () => {
    const good = done(28, 9, 0)
    for (const bad of [null, 'x', 5, {}, [null, 1, 'a', {}, { ...good, minutes: 0 }, { ...good, minutes: 2.5 }, { ...good, minutes: 999 }, { ...good, end: NaN }, { ...good, task: 3 }, { ...good, start: good.end + 1 }]]) expect(restoreHistory(bad)).toEqual([])
    expect(restoreHistory([done(28, 9, 0), { ...done(27, 9, 0), extra: 1 }, 'junk']).map((h) => h.end)).toEqual([at(27, 9), at(28, 9)])
  })

  it('keeps only the newest sessions and adds each once', () => {
    let history: FocusSession[] = []
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) history = addSession(history, { start: i * 1000, end: i * 1000 + 500, minutes: 25, task: '' })
    expect([history.length, history[0].start, history[history.length - 1].start]).toEqual([HISTORY_LIMIT, 20_000, (HISTORY_LIMIT + 19) * 1000])
    expect(addSession(history, history[5])).toBe(history)
    expect(restoreHistory(Array.from({ length: 900 }, (_, i) => ({ start: i, end: i + 1, minutes: 1, task: '' })))).toHaveLength(HISTORY_LIMIT)
  })
})

describe('pomodoro stats', () => {
  it('has nothing to show for an empty history', () => {
    const s = summarize([], NOW)
    expect([s.today, s.week, s.all, s.streak]).toEqual([{ minutes: 0, sessions: 0 }, { minutes: 0, sessions: 0 }, { minutes: 0, sessions: 0 }, 0])
    expect(s.days.map((d) => d.minutes)).toEqual([0, 0, 0, 0, 0, 0, 0])
    expect(byTask([])).toEqual([])
  })

  it('cuts days at local midnight, not UTC', () => {
    expect(new Date(dayStart(at(28, 0, 1))).getHours()).toBe(0)
    const history = [done(27, 23, 59), done(28, 0, 30, 25), done(28, 23, 59)]
    const s = summarize(history, at(28, 23, 59))
    // 00:05–00:30 lies wholly in the 28th; 23:34–23:59 of the 27th does not count for it.
    expect(s.today).toEqual({ minutes: 50, sessions: 2 })
    expect(lastDays(history, NOW).slice(-2).map((d) => [d.day, d.minutes, d.sessions])).toEqual([['2026-12-27', 25, 1], ['2026-12-28', 50, 2]])
  })

  it('splits a session that runs over midnight between the two days', () => {
    const late = done(28, 0, 15, 50) // 23:25 → 00:15
    expect(totalsBetween([late], dayStart(at(27)), dayStart(at(28)))).toEqual({ minutes: 35, sessions: 0 })
    expect(totalsBetween([late], dayStart(at(28)), dayStart(at(29)))).toEqual({ minutes: 15, sessions: 1 })
    const days = lastDays([late], NOW)
    expect(days.reduce((n, d) => n + d.minutes, 0)).toBe(50)
    expect(days.reduce((n, d) => n + d.sessions, 0)).toBe(1)
  })

  it('starts the week on Monday', () => {
    expect(new Date(weekStart(NOW)).getDate()).toBe(28) // a Monday is its own start
    expect([new Date(weekStart(at(27, 23, 59))).getDate(), new Date(weekStart(at(31))).getDate()]).toEqual([21, 28]) // Sunday belongs to the week before
    expect(new Date(weekStart(new Date(2027, 0, 3, 23, 59).getTime())).getMonth()).toBe(11) // Sunday 3 Jan 2027 → Monday 28 Dec 2026
    const history = [done(27, 20, 0), done(28, 9, 0), done(28, 0, 10, 25)]
    // Sunday's session is last week's; so are the 15 minutes before midnight of the one that ended at 00:10.
    expect(summarize(history, NOW).week).toEqual({ minutes: 35, sessions: 2 })
    expect(summarize(history, at(27, 22)).week).toEqual({ minutes: 40, sessions: 1 })
  })

  it('shows the last seven days, oldest first, today last', () => {
    const days = lastDays([done(22, 9, 0), done(25, 9, 0, 50), done(21, 9, 0)], NOW)
    expect(days.map((d) => d.day)).toEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'])
    expect(days.map((d) => d.minutes)).toEqual([25, 0, 0, 50, 0, 0, 0])
    expect(days.map((d) => d.weekday)).toEqual([2, 3, 4, 5, 6, 0, 1])
  })

  it('counts a streak of days, and only breaks it once a day has passed without a session', () => {
    const history = [done(24, 9, 0), done(25, 9, 0), done(25, 15, 0), done(26, 9, 0), done(27, 23, 0)]
    expect(streak(history, NOW)).toBe(4) // nothing yet today: still alive
    expect(streak([...history, done(28, 9, 0)], NOW)).toBe(5)
    expect(streak(history, at(29, 10))).toBe(0)
    expect(streak([done(22, 9, 0), done(28, 9, 0)], NOW)).toBe(1)
    // Across a month boundary.
    expect(streak([{ ...done(30, 9, 0), end: at(30, 9, 0, 10), start: at(30, 8, 0, 10) }, { ...done(1, 9, 0), end: at(1, 9, 0, 11), start: at(1, 8, 0, 11) }], at(1, 12, 0, 11))).toBe(2)
  })

  it('adds up time per task, most first, since a given moment', () => {
    const history = [done(20, 9, 0, 25, 'Đọc sách'), done(27, 9, 0, 25, 'Đọc sách'), done(28, 9, 0, 50, 'Viết báo cáo'), done(28, 10, 0, 25, 'Đọc sách'), done(28, 11, 0, 10)]
    expect(byTask(history)).toEqual([{ task: 'Đọc sách', minutes: 75, sessions: 3 }, { task: 'Viết báo cáo', minutes: 50, sessions: 1 }, { task: '', minutes: 10, sessions: 1 }])
    expect(byTask(history, dayStart(NOW, -6)).map((t) => [t.task, t.minutes])).toEqual([['Đọc sách', 50], ['Viết báo cáo', 50], ['', 10]])
  })

  it('writes minutes as hours and minutes', () => {
    expect([hoursMinutes(0), hoursMinutes(59), hoursMinutes(135)]).toEqual([{ hours: 0, minutes: 0 }, { hours: 0, minutes: 59 }, { hours: 2, minutes: 15 }])
  })
})
