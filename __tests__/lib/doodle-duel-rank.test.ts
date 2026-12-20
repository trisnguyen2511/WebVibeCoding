import {
  RANK_LOSS, RANK_TIERS, RANK_WIN, applyRanked, emptyRank, isRankedMode, parseRank, rankProgress, suggestedDifficulty, tierFor, winPoints,
} from '@/lib/games/doodle-duel/rank'

const win = (mode: 'easy' | 'normal' | 'hard' | 'nightmare' | 'online', hp = 0) => ({ mode, won: true, hpLeft: hp, maxHp: 100 })
const loss = (mode: 'easy' | 'normal' | 'hard' | 'nightmare' | 'online') => ({ mode, won: false, hpLeft: 0, maxHp: 100 })

describe('doodle-duel rank ladder', () => {
  it('tiers climb in order from Đồng to Huyền Thoại', () => {
    expect(RANK_TIERS[0].min).toBe(0)
    for (let i = 1; i < RANK_TIERS.length; i++) expect(RANK_TIERS[i].min).toBeGreaterThan(RANK_TIERS[i - 1].min)
    expect(tierFor(0).name).toBe('Đồng')
    expect(tierFor(99).name).toBe('Đồng')
    expect(tierFor(100).name).toBe('Bạc')
    expect(tierFor(5000).name).toBe('Huyền Thoại')
  })

  it('a harder opponent pays more for a win and costs less for a loss', () => {
    expect(RANK_WIN.easy).toBeLessThan(RANK_WIN.normal)
    expect(RANK_WIN.normal).toBeLessThan(RANK_WIN.hard)
    expect(RANK_WIN.hard).toBeLessThan(RANK_WIN.nightmare)
    expect(RANK_LOSS.easy).toBeGreaterThan(RANK_LOSS.nightmare)
  })

  it('a plain win adds the base points and starts a streak', () => {
    const r = applyRanked(emptyRank(), win('hard'))
    expect(r.delta).toBe(RANK_WIN.hard)
    expect(r.state.points).toBe(RANK_WIN.hard)
    expect(r.state.streak).toBe(1)
    expect(r.state.played).toBe(1)
    expect(r.state.won).toBe(1)
  })

  it('full HP and a win streak add bonus points', () => {
    const flawless = applyRanked(emptyRank(), win('hard', 100))
    expect(flawless.delta).toBeGreaterThan(RANK_WIN.hard)
    let s = emptyRank()
    const deltas: number[] = []
    for (let i = 0; i < 6; i++) {
      const r = applyRanked(s, win('normal'))
      deltas.push(r.delta)
      s = r.state
    }
    expect(deltas[1]).toBeGreaterThan(deltas[0])
    expect(deltas[3]).toBeGreaterThan(deltas[1])
    expect(deltas[5]).toBe(deltas[3]) // streak bonus is capped
  })

  it('a loss takes points and resets the streak but never drops you out of your tier', () => {
    let s = { ...emptyRank(), points: 110, streak: 4 }
    const r = applyRanked(s, loss('easy'))
    expect(r.state.points).toBe(100) // floor of Bạc
    expect(r.delta).toBe(-10)
    expect(r.state.streak).toBe(0)
    s = r.state
    expect(applyRanked(s, loss('easy')).delta).toBe(0)
    expect(applyRanked(emptyRank(), loss('normal')).state.points).toBe(0)
  })

  it('reports a promotion when a win crosses into a new tier', () => {
    const r = applyRanked({ ...emptyRank(), points: 95 }, win('normal'))
    expect(r.promoted?.name).toBe('Bạc')
    expect(applyRanked({ ...emptyRank(), points: 10 }, win('normal')).promoted).toBeNull()
  })

  it('wins against an opponent far below your tier pay less (no farming Dễ to the top)', () => {
    expect(winPoints(0, 'easy')).toBe(RANK_WIN.easy)
    expect(winPoints(260, 'easy')).toBeLessThan(RANK_WIN.easy)
    expect(winPoints(1000, 'easy')).toBe(1)
    expect(winPoints(1000, 'nightmare')).toBe(RANK_WIN.nightmare)
  })

  it('progress shows the way to the next tier', () => {
    const p = rankProgress(175)
    expect(p.tier.name).toBe('Bạc')
    expect(p.next?.name).toBe('Vàng')
    expect(p.frac).toBeCloseTo(0.5)
    expect(p.toNext).toBe(75)
    expect(rankProgress(1200).next).toBeNull()
  })

  it('suggests a fair opponent for your tier', () => {
    expect(suggestedDifficulty(0)).toBe('normal')
    expect(suggestedDifficulty(300)).toBe('hard')
    expect(suggestedDifficulty(800)).toBe('nightmare')
  })

  it('only bot duels and online matches are ranked', () => {
    expect(isRankedMode('hard')).toBe(true)
    expect(isRankedMode('online')).toBe(true)
    expect(isRankedMode('practice')).toBe(false)
    expect(isRankedMode('tower')).toBe(false)
    expect(isRankedMode('daily')).toBe(false)
  })

  it('parses saved data defensively', () => {
    expect(parseRank(null)).toEqual(emptyRank())
    expect(parseRank('nope')).toEqual(emptyRank())
    expect(parseRank('{"v":2,"points":50}')).toEqual(emptyRank())
    expect(parseRank('{"v":1,"points":-5,"streak":"x"}').points).toBe(0)
    const s = parseRank(JSON.stringify({ v: 1, points: 320, best: 300, streak: 2, played: 9, won: 6 }))
    expect(s).toEqual({ v: 1, points: 320, best: 320, streak: 2, played: 9, won: 6 })
  })

  it('a decent player climbs at a sensible pace (balance)', () => {
    // Win 80% of Thường, 55% Khó, 30% Ác Mộng — playing the suggested bot each time.
    const rate = { easy: 0.95, normal: 0.8, hard: 0.55, nightmare: 0.3, online: 0.5 }
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    let s = emptyRank()
    const reachedAt: Record<string, number> = {}
    for (let n = 1; n <= 400; n++) {
      const mode = suggestedDifficulty(s.points)
      const won = rnd() < rate[mode]
      s = applyRanked(s, { mode, won, hpLeft: won ? 40 : 0, maxHp: 100 }).state
      const t = tierFor(s.points).id
      if (!(t in reachedAt)) reachedAt[t] = n
    }
    // Bạc in a short session, Kim Cương takes real effort, Huyền Thoại is a long goal.
    expect(reachedAt['bac']).toBeLessThanOrEqual(12)
    expect(reachedAt['vang']).toBeLessThanOrEqual(25)
    expect(reachedAt['kim-cuong']).toBeGreaterThan(30)
    expect(reachedAt['huyen-thoai']).toBeGreaterThan(60)
    expect(reachedAt['huyen-thoai']).toBeLessThan(400)
  })

  it('a draw neither gains nor loses points and keeps the win streak', () => {
    const prev = { v: 1 as const, points: 300, best: 320, streak: 3, played: 10, won: 7 }
    const r = applyRanked(prev, { mode: 'hard', won: false, draw: true, hpLeft: 40, maxHp: 100 })
    expect(r.delta).toBe(0)
    expect(r.state.points).toBe(300)
    expect(r.state.streak).toBe(3)
    expect(r.state.played).toBe(11)
    expect(r.state.won).toBe(7)
    expect(r.promoted).toBeNull()
  })
})
