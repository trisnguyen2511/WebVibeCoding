import {
  activeTask, creditTask, durationText, finish, freshState, moveTask, newTask, pause, restore, restoreTasks, secondsLeft, sessionsToday, sessionsUntilLong, setEstimate,
  setMinutes, skip, start, switchTo, workload,
} from '@/lib/pomodoro'
import { localToday } from '@/lib/timeline-storage'

const NOW = new Date(2026, 11, 28, 10, 0, 0).getTime()

describe('pomodoro', () => {
  it('runs against the clock and keeps the rest on pause', () => {
    const run = start(freshState(NOW), NOW)
    expect(secondsLeft(run, NOW + 60_500)).toBe(1440)
    expect(start(run, NOW + 5000)).toBe(run)
    const paused = pause(run, NOW + 60_000)
    expect([paused.endsAt, secondsLeft(paused, NOW + 9e9)]).toEqual([null, 1440])
  })

  it('remembers when a session first started, through pauses, until it is reset', () => {
    const paused = pause(start(freshState(NOW), NOW), NOW + 60_000)
    const again = start(paused, NOW + 600_000)
    expect([paused.startedAt, again.startedAt, again.endsAt]).toEqual([NOW, NOW, NOW + 600_000 + 1440_000])
    expect([switchTo(again, 'focus').startedAt, setMinutes(again, 'focus', 30).startedAt, setMinutes(again, 'long', 30).startedAt]).toEqual([null, null, NOW])
  })

  it('goes focus → short three times, then long, then focus', () => {
    let s = freshState(NOW)
    const seen: string[] = []
    for (let i = 0; i < 9; i++) { seen.push(s.mode); s = finish(s, NOW) }
    expect(seen).toEqual(['focus', 'short', 'focus', 'short', 'focus', 'short', 'focus', 'long', 'focus'])
    expect([s.sessions, s.endsAt, sessionsUntilLong(3), sessionsUntilLong(4)]).toEqual([5, null, 1, 4])
  })

  it('takes the long break after as many sessions as asked', () => {
    let s = { ...freshState(NOW), longEvery: 2 }
    const seen: string[] = []
    for (let i = 0; i < 6; i++) { seen.push(s.mode); s = finish(s, NOW) }
    expect(seen).toEqual(['focus', 'short', 'focus', 'long', 'focus', 'short'])
    expect([sessionsUntilLong(1, 2), sessionsUntilLong(2, 2), sessionsUntilLong(5, 3)]).toEqual([1, 2, 1])
  })

  it('skips without counting', () => {
    const run = { ...start(freshState(NOW), NOW), sessions: 3, autoStart: true }
    const skipped = skip(run, NOW + 5000)
    expect([skipped.mode, skipped.sessions, skipped.endsAt, skipped.startedAt]).toEqual(['long', 3, null, null])
    expect([skip(skipped, NOW).mode, skip({ ...run, sessions: 1 }, NOW).mode]).toEqual(['focus', 'short'])
    // Yesterday's count is not carried into today.
    expect(skip(run, NOW + 24 * 3600_000)).toMatchObject({ sessions: 0, mode: 'short' })
  })

  it('auto-starts when asked and starts counting again on a new day', () => {
    const s = finish({ ...freshState(NOW), autoStart: true, sessions: 7 }, NOW + 24 * 3600_000)
    expect([s.sessions, s.mode, s.endsAt, s.startedAt]).toEqual([1, 'short', NOW + 24 * 3600_000 + 300_000, NOW + 24 * 3600_000])
    const old = { ...freshState(NOW), sessions: 5 }
    expect([sessionsToday(old, NOW + 3600_000), sessionsToday(old, NOW + 24 * 3600_000)]).toEqual([5, 0])
  })

  it('changing minutes resets only the current mode', () => {
    const run = start(freshState(NOW), NOW)
    expect(setMinutes(run, 'long', 20)).toMatchObject({ endsAt: run.endsAt, durations: { long: 20 } })
    expect(setMinutes(run, 'focus', 999)).toMatchObject({ endsAt: null, secondsLeft: 180 * 60 })
    expect(switchTo(run, 'short')).toMatchObject({ endsAt: null, secondsLeft: 300 })
  })

  it('survives a reload, and broken or stale data', () => {
    const run = { ...start(freshState(NOW), NOW), sessions: 3, longEvery: 3, dailyGoal: 6, taskId: 'a' }
    expect(restore(JSON.parse(JSON.stringify(run)), NOW + 1000)).toEqual({ ...run, secondsLeft: 1500 })
    expect(restore({ ...run, day: '2026-12-27' }, NOW).sessions).toBe(0)
    expect(restore({ ...run, endsAt: NOW + 9e9 }, NOW).endsAt).toBeNull()
    for (const bad of [null, 5, 'x', [], { durations: null, mode: 1, sessions: -1, secondsLeft: 'a', longEvery: 'x', dailyGoal: null, taskId: 7, startedAt: 'y' }]) expect(restore(bad, NOW)).toEqual(freshState(NOW))
    expect(restore({ longEvery: 99, dailyGoal: -3, startedAt: NOW + 5 }, NOW)).toMatchObject({ longEvery: 8, dailyGoal: 0, startedAt: null })
  })

  it('reads what earlier versions saved: no long-break setting, no goal, tasks without counts', () => {
    const old = { mode: 'short', durations: { focus: 50, short: 10, long: 30 }, sessions: 2, day: '2026-12-28', autoStart: true, endsAt: null, secondsLeft: 120 }
    expect(restore(old, NOW)).toEqual({ ...old, longEvery: 4, dailyGoal: 8, taskId: null, startedAt: null })
    expect(restoreTasks([{ id: '1', text: 'a', done: 1 }, null, { id: 2 }, { id: '3', text: 'Viết báo cáo', done: true }]))
      .toEqual([{ id: '1', text: 'a', done: false, est: 1, spent: 0 }, { id: '3', text: 'Viết báo cáo', done: true, est: 1, spent: 0 }])
    expect(restoreTasks({})).toEqual([])
  })
})

describe('pomodoro tasks', () => {
  const a = { id: 'a', text: 'Đọc sách', done: false, est: 3, spent: 1 }
  const b = { id: 'b', text: 'Dọn nhà', done: true, est: 1, spent: 1 }
  const c = { id: 'c', text: 'Học tiếng Anh', done: false, est: 2, spent: 5 }

  it('keeps estimates and counts in range, and drops a repeated id', () => {
    expect(restoreTasks([{ ...a, est: 99, spent: -2 }, { ...a, text: 'again' }, { ...c, est: 2.4, spent: 'x' }]))
      .toEqual([{ ...a, est: 20, spent: 0 }, { ...c, est: 2, spent: 0 }])
    expect(newTask('  Mua sữa  ', NOW, 0)).toMatchObject({ text: 'Mua sữa', done: false, est: 1, spent: 0 })
    expect(newTask('x', NOW).id).not.toBe(newTask('x', NOW).id)
  })

  it('counts a finished session for the chosen task only', () => {
    expect(creditTask([a, b, c], 'a').map((t) => t.spent)).toEqual([2, 1, 5])
    expect(creditTask([a, b], null)).toEqual([a, b])
    expect(creditTask([a], 'gone')).toEqual([a])
    expect(setEstimate([a, c], 'c', 0).map((t) => t.est)).toEqual([3, 1])
  })

  it('a finished or deleted task is no longer the one being worked on', () => {
    expect([activeTask([a, b], 'a'), activeTask([a, b], 'b'), activeTask([a, b], 'zzz'), activeTask([], null)]).toEqual([a, null, null, null])
  })

  it('moves a task up and down, and leaves the ends alone', () => {
    const ids = (list: typeof a[]) => list.map((t) => t.id).join('')
    expect([ids(moveTask([a, b, c], 'c', -1)), ids(moveTask([a, b, c], 'a', 1)), ids(moveTask([a, b, c], 'a', -1)), ids(moveTask([a, b, c], 'c', 1)), ids(moveTask([a, b, c], 'x', 1))])
      .toEqual(['acb', 'bac', 'abc', 'abc', 'abc'])
  })

  it('writes a length of time the way it is said', () => {
    expect([0, 45, 60, 125, 59.6, -3].map(durationText)).toEqual(['0 phút', '45 phút', '1 giờ', '2 giờ 5 phút', '1 giờ', '0 phút'])
  })

  it('adds up what is planned and left over the open tasks', () => {
    expect(workload([a, b, c])).toEqual({ planned: 5, spent: 6, left: 2 })
    expect(workload([])).toEqual({ planned: 0, spent: 0, left: 0 })
  })
})

it('localToday follows the local clock, not UTC', () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 0, 5, 0, 30))
  expect(localToday()).toBe('2026-01-05')
  jest.setSystemTime(new Date(2026, 0, 5, 23, 30))
  expect(localToday()).toBe('2026-01-05')
  jest.useRealTimers()
})
