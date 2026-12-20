import { emptyProfile, Profile, MatchMode } from '@/lib/games/doodle-duel/achievements'
import type { MatchRecord } from '@/lib/games/doodle-duel/quests'
import { emptyRank } from '@/lib/games/doodle-duel/rank'
import {
  FORM_SIZE,
  buildStats,
  currentWinStreak,
  longestWinStreak,
  pct,
  recentForm,
  topWeapons,
  winRateByMode,
} from '@/lib/games/doodle-duel/stats'

const rec = (mode: MatchMode, won: boolean, day = '2026-12-01'): MatchRecord => ({
  day,
  mode,
  won,
  durationMs: 60000,
  hpLeft: 50,
  maxHp: 100,
  perfects: 1,
  damage: 80,
  fusions: 0,
  top: [],
})
const prof = (over: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), ...over })

describe('doodle-duel Thống kê', () => {
  it('a brand-new player gets the empty state', () => {
    const s = buildStats(emptyProfile(), [], emptyRank())
    expect(s.empty).toBe(true)
    expect(s.winRate).toBe(0)
    expect(s.longestStreak).toBeNull()
    expect(s.byMode).toEqual([])
    expect(s.topWeapons).toEqual([])
    expect(s.form).toEqual([])
    expect(s.rank.tier.name).toBe('Đồng')
  })

  it('one match (even practice-only) is enough to leave the empty state', () => {
    expect(buildStats(prof({ matches: 1 }), [], emptyRank()).empty).toBe(false)
    expect(buildStats(emptyProfile(), [rec('easy', true)], emptyRank()).empty).toBe(false)
  })

  it('headline numbers come from the profile, win rate as wins / matches', () => {
    const s = buildStats(prof({ matches: 8, wins: 3, bestCombo: 6, perfects: 21, damage: 999 }), [], emptyRank())
    expect(s.winRate).toBeCloseTo(3 / 8)
    expect(pct(s.winRate)).toBe(38)
    expect(s.bestCombo).toBe(6)
    expect(s.perfects).toBe(21)
    expect(s.damage).toBe(999)
  })

  it('streaks: longest run and the run up to the newest match (history is newest first)', () => {
    const h = [rec('easy', true), rec('easy', true), rec('hard', false), rec('normal', true), rec('normal', true), rec('normal', true), rec('easy', false)]
    expect(longestWinStreak(h)).toBe(3)
    expect(currentWinStreak(h)).toBe(2)
    expect(currentWinStreak([rec('easy', false), rec('easy', true)])).toBe(0)
    expect(longestWinStreak([])).toBe(0)
  })

  it('practice never counts towards streaks, bars or form', () => {
    const h = [rec('easy', true), rec('practice', false), rec('easy', true)]
    const s = buildStats(prof({ matches: 3, wins: 2 }), h, emptyRank())
    expect(s.longestStreak).toBe(2)
    expect(s.recentPlayed).toBe(2)
    expect(s.byMode.map((m) => m.mode)).toEqual(['easy'])
    expect(s.form).toHaveLength(2)
  })

  it('win rate per opponent: counts, rate, fixed order, only modes played', () => {
    const h = [rec('boss', false), rec('hard', true), rec('easy', true), rec('hard', false), rec('easy', true), rec('hard', false)]
    const by = winRateByMode(h)
    expect(by.map((m) => m.mode)).toEqual(['easy', 'hard', 'boss'])
    expect(by[0]).toMatchObject({ played: 2, wins: 2, rate: 1 })
    expect(by[1]).toMatchObject({ played: 3, wins: 1 })
    expect(by[1].rate).toBeCloseTo(1 / 3)
    expect(by[2]).toMatchObject({ played: 1, wins: 0, rate: 0 })
    expect(by[1].label).toContain('Khó')
  })

  it('top weapons: most used first, at most 5, fusions included, unknown ids ignored, ties by catalogue', () => {
    const p = prof({ weapons: { dart: 4, fireball: 4, chicken: 9, 'fire-arrow': 6, bow: 1, 'banh-mi': 2, 'not-a-weapon': 50 } })
    const top = topWeapons(p)
    expect(top.map((t) => t.weapon.id)).toEqual(['chicken', 'fire-arrow', 'fireball', 'dart', 'banh-mi'])
    expect(top[0].share).toBe(1)
    expect(top[4].share).toBeCloseTo(2 / 9)
    expect(top[0].count).toBe(9)
  })

  it('recent form: last 10 real results, oldest first', () => {
    const h: MatchRecord[] = Array.from({ length: 14 }, (_, i) => rec('normal', i % 3 === 0, `2026-12-${String(20 - i).padStart(2, '0')}`))
    const f = recentForm(h)
    expect(f).toHaveLength(FORM_SIZE)
    expect(f[f.length - 1].day).toBe('2026-12-20')
    expect(f[0].day).toBe('2026-12-11')
    expect(f[f.length - 1].won).toBe(true)
  })

  it('rank progress uses the current points; best never reads below current', () => {
    const s = buildStats(prof({ matches: 5 }), [], { ...emptyRank(), points: 175, best: 120, played: 9, won: 6 })
    expect(s.rank.tier.name).toBe('Bạc')
    expect(s.rank.next?.name).toBe('Vàng')
    expect(s.rank.toNext).toBe(75)
    expect(s.rank.frac).toBeCloseTo(0.5)
    expect(s.rank.best).toBe(175)
    expect(s.rank).toMatchObject({ played: 9, won: 6 })
  })
})
