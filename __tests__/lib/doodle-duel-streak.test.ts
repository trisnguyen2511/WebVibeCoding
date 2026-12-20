import { ACHIEVEMENT_BY_ID, emptyProfile, parseProfile } from '@/lib/games/doodle-duel/achievements'
import {
  STREAK_CYCLE,
  STREAK_GRACE_DAYS,
  STREAK_MILESTONES,
  StreakState,
  applyStreakToProfile,
  claimStreak,
  cycleDay,
  daysBetween,
  emptyStreak,
  parseStreak,
  streakDay,
  streakReward,
  streakStatus,
  streakView,
} from '@/lib/games/doodle-duel/streak'

const st = (over: Partial<StreakState> = {}): StreakState => ({ ...emptyStreak(), ...over })

/** Claim on each listed day, in order. */
function claimAll(days: string[], s: StreakState = emptyStreak()): StreakState {
  for (const d of days) s = claimStreak(s, d).state
  return s
}

describe('doodle-duel streak: dates', () => {
  it('uses the local calendar date', () => {
    expect(streakDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(streakDay(new Date(2026, 0, 6, 0, 1))).toBe('2026-01-06')
  })

  it('counts whole days across month, year and leap boundaries', () => {
    expect(daysBetween('2026-01-31', '2026-02-01')).toBe(1)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2028-02-28', '2028-02-29')).toBe(1)
    expect(daysBetween('2028-02-29', '2028-03-01')).toBe(1)
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1)
    expect(daysBetween('2026-03-01', '2026-02-27')).toBe(-2)
  })

  it('ignores DST: the spring-forward and fall-back nights are still one day', () => {
    expect(daysBetween('2026-03-07', '2026-03-08')).toBe(1)
    expect(daysBetween('2026-03-08', '2026-03-09')).toBe(1)
    expect(daysBetween('2026-10-31', '2026-11-01')).toBe(1)
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
  })
})

describe('doodle-duel streak: rules', () => {
  it('a new player can claim day 1', () => {
    const v = streakView(emptyStreak(), '2026-12-20')
    expect(v.status).toBe('new')
    expect(v.streak).toBe(0)
    expect(v.canClaim).toBe(true)
    expect(v.todayDay).toBe(1)
    expect(v.dots).toEqual(['today', 'future', 'future', 'future', 'future', 'future', 'future'])
  })

  it('claiming is once a day', () => {
    const a = claimStreak(emptyStreak(), '2026-12-20')
    expect(a.claimed).toBe(true)
    expect(a.state).toMatchObject({ lastClaim: '2026-12-20', streak: 1, best: 1, total: 1 })
    const b = claimStreak(a.state, '2026-12-20')
    expect(b.claimed).toBe(false)
    expect(b.state).toBe(a.state)
    expect(streakView(a.state, '2026-12-20')).toMatchObject({ status: 'claimed', canClaim: false, streak: 1 })
  })

  it('continues day to day across a month and a year boundary', () => {
    const s = claimAll(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect(s.streak).toBe(4)
    const m = claimAll(['2027-01-30', '2027-01-31', '2027-02-01'])
    expect(m.streak).toBe(3)
  })

  it('a missed day is frozen once, then the next miss breaks it', () => {
    expect(STREAK_GRACE_DAYS).toBe(1)
    let s = claimAll(['2026-12-01', '2026-12-02'])
    expect(streakStatus(s, '2026-12-04')).toBe('frozen')
    const r = claimStreak(s, '2026-12-04')
    expect(r.froze).toBe(true)
    expect(r.state).toMatchObject({ streak: 3, freezeUsed: true })
    s = r.state
    expect(streakStatus(s, '2026-12-06')).toBe('broken')
    expect(claimStreak(s, '2026-12-06').state.streak).toBe(1)
  })

  it('two missed days break the streak, with the lost count for the copy', () => {
    const s = claimAll(['2026-12-01', '2026-12-02', '2026-12-03'])
    const v = streakView(s, '2026-12-06')
    expect(v).toMatchObject({ status: 'broken', streak: 0, lost: 3, canClaim: true, todayStreak: 1, todayDay: 1 })
    const r = claimStreak(s, '2026-12-06')
    expect(r.state).toMatchObject({ streak: 1, best: 3, total: 4, freezeUsed: false })
  })

  it('a clock that went backwards restarts instead of crashing', () => {
    const s = claimAll(['2026-12-10'])
    expect(streakStatus(s, '2026-12-09')).toBe('broken')
    expect(claimStreak(s, '2026-12-09').state.streak).toBe(1)
  })

  it('the calendar is a 7-day cycle; finishing it earns the freeze back', () => {
    expect(STREAK_CYCLE).toBe(7)
    expect([1, 6, 7, 8, 14, 15].map(cycleDay)).toEqual([1, 6, 7, 1, 7, 1])
    // Day 2 → skip one (frozen) → … → day 7.
    let s = claimAll(['2026-12-01', '2026-12-02', '2026-12-04'])
    expect(s.freezeUsed).toBe(true)
    s = claimAll(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'], s)
    expect(s.streak).toBe(7)
    expect(s.freezeUsed).toBe(false)
    const v = streakView(s, '2026-12-09')
    expect(v.todayDay).toBe(1)
    expect(v.dots[0]).toBe('today')
  })

  it('dots: claimed before today, today highlighted, future after', () => {
    const s = claimAll(['2026-12-01', '2026-12-02', '2026-12-03'])
    expect(streakView(s, '2026-12-04').dots).toEqual(['claimed', 'claimed', 'claimed', 'today', 'future', 'future', 'future'])
    expect(streakView(s, '2026-12-03').dots).toEqual(['claimed', 'claimed', 'claimed', 'future', 'future', 'future', 'future'])
    expect(streakView(s, '2026-12-03').todayDay).toBe(3)
  })

  it('parses bad storage safely', () => {
    expect(parseStreak(null)).toEqual(emptyStreak())
    expect(parseStreak('nope')).toEqual(emptyStreak())
    expect(parseStreak('{"v":2}')).toEqual(emptyStreak())
    expect(parseStreak('{"v":1,"lastClaim":"x","streak":5}')).toMatchObject({ lastClaim: null, streak: 0 })
    expect(parseStreak('{"v":1,"lastClaim":"2026-12-01","streak":4,"best":2,"total":-1}')).toMatchObject({ streak: 4, best: 4, total: 0 })
    const s = claimAll(['2026-12-01', '2026-12-02'])
    expect(parseStreak(JSON.stringify(s))).toEqual(s)
  })
})

describe('doodle-duel streak: reward', () => {
  it('milestones point at real achievements', () => {
    for (const m of STREAK_MILESTONES) expect(ACHIEVEMENT_BY_ID[m.achievement]).toBeDefined()
  })

  it('shows progress, then the unlock on day 3 and day 7', () => {
    const p = emptyProfile()
    expect(streakReward(1, p).text).toContain('1/3')
    expect(streakReward(3, p).unlocks?.id).toBe('streak-3')
    const p3 = { ...p, unlocked: ['streak-3'], bestStreak: 3 }
    expect(streakReward(4, p3).text).toContain('4/7')
    expect(streakReward(7, p3).unlocks?.id).toBe('streak-7')
    expect(streakReward(2, { ...p3, unlocked: ['streak-3', 'streak-7'] }).unlocks).toBeNull()
  })

  it('claims unlock the streak achievements in the profile', () => {
    let p = emptyProfile()
    let s = emptyStreak()
    const got: string[] = []
    const days = ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']
    for (const d of days) {
      s = claimStreak(s, d).state
      const r = applyStreakToProfile(p, s.best)
      p = r.profile
      got.push(...r.unlocked.map((a) => a.id))
    }
    expect(got).toEqual(['streak-3', 'streak-7'])
    expect(p.bestStreak).toBe(7)
    // Nothing unlocks twice; a shorter streak later never lowers the record.
    expect(applyStreakToProfile(p, 2)).toMatchObject({ unlocked: [], profile: { bestStreak: 7 } })
  })

  it('old profiles without the field load with bestStreak 0', () => {
    expect(parseProfile('{"v":1,"wins":3}').bestStreak).toBe(0)
  })

  it('a broken streak does not unlock anything early', () => {
    const s = claimAll(['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06'])
    expect(s.best).toBe(2)
    expect(applyStreakToProfile(emptyProfile(), s.best).unlocked).toEqual([])
  })
})
