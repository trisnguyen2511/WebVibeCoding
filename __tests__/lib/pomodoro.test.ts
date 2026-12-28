import { finish, freshState, pause, restore, restoreTasks, secondsLeft, sessionsUntilLong, setMinutes, start, switchTo } from '@/lib/pomodoro'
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

  it('goes focus → short three times, then long, then focus', () => {
    let s = freshState(NOW)
    const seen: string[] = []
    for (let i = 0; i < 9; i++) { seen.push(s.mode); s = finish(s, NOW) }
    expect(seen).toEqual(['focus', 'short', 'focus', 'short', 'focus', 'short', 'focus', 'long', 'focus'])
    expect([s.sessions, s.endsAt, sessionsUntilLong(3), sessionsUntilLong(4)]).toEqual([5, null, 1, 4])
  })

  it('auto-starts when asked and starts counting again on a new day', () => {
    const s = finish({ ...freshState(NOW), autoStart: true, sessions: 7 }, NOW + 24 * 3600_000)
    expect([s.sessions, s.mode, s.endsAt]).toEqual([1, 'short', NOW + 24 * 3600_000 + 300_000])
  })

  it('changing minutes resets only the current mode', () => {
    const run = start(freshState(NOW), NOW)
    expect(setMinutes(run, 'long', 20)).toMatchObject({ endsAt: run.endsAt, durations: { long: 20 } })
    expect(setMinutes(run, 'focus', 999)).toMatchObject({ endsAt: null, secondsLeft: 180 * 60 })
    expect(switchTo(run, 'short')).toMatchObject({ endsAt: null, secondsLeft: 300 })
  })

  it('survives a reload, and broken or stale data', () => {
    const run = { ...start(freshState(NOW), NOW), sessions: 3 }
    expect(restore(JSON.parse(JSON.stringify(run)), NOW + 1000)).toEqual({ ...run, secondsLeft: 1500 })
    expect(restore({ ...run, day: '2026-12-27' }, NOW).sessions).toBe(0)
    expect(restore({ ...run, endsAt: NOW + 9e9 }, NOW).endsAt).toBeNull()
    for (const bad of [null, 5, 'x', [], { durations: null, mode: 1, sessions: -1, secondsLeft: 'a' }]) expect(restore(bad, NOW)).toEqual(freshState(NOW))
    expect(restoreTasks([{ id: '1', text: 'a', done: 1 }, null, { id: 2 }])).toEqual([{ id: '1', text: 'a', done: false }])
    expect(restoreTasks({})).toEqual([])
  })
})

it('localToday follows the local clock, not UTC', () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 0, 5, 0, 30))
  expect(localToday()).toBe('2026-01-05')
  jest.setSystemTime(new Date(2026, 0, 5, 23, 30))
  expect(localToday()).toBe('2026-01-05')
  jest.useRealTimers()
})
