import {
  ACHIEVEMENTS,
  ACHIEVEMENT_BY_ID,
  MatchSummary,
  achievementProgress,
  emptyProfile,
  parseProfile,
  recordMatch,
} from '@/lib/games/doodle-duel/achievements'
import { GLOVES } from '@/lib/games/doodle-duel/gloves'
import { FUSIONS, WEAPONS } from '@/lib/games/doodle-duel/weapons'

const match = (over: Partial<MatchSummary> = {}): MatchSummary => ({
  mode: 'normal',
  won: true,
  durationMs: 60000,
  hpLeft: 50,
  maxHp: 100,
  casts: 8,
  perfects: 0,
  bestCombo: 0,
  reflects: 0,
  blocks: 0,
  damageDealt: 100,
  weapons: ['fireball'],
  eats: 0,
  ...over,
})

describe('doodle-duel achievements', () => {
  it('ids are unique and every legendary glove points at a real achievement', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
    const legendary = GLOVES.filter((g) => g.unlock)
    expect(legendary.length).toBe(10)
    for (const g of legendary) expect(ACHIEVEMENT_BY_ID[g.unlock as string]).toBeDefined()
  })

  it('first win unlocks once and only once', () => {
    const a = recordMatch(emptyProfile(), match())
    expect(a.unlocked.map((x) => x.id)).toContain('first-win')
    expect(a.profile.wins).toBe(1)
    const b = recordMatch(a.profile, match())
    expect(b.unlocked.map((x) => x.id)).not.toContain('first-win')
    expect(b.profile.unlocked.filter((id) => id === 'first-win')).toHaveLength(1)
  })

  it('practice matches count as played but never as wins', () => {
    const r = recordMatch(emptyProfile(), match({ mode: 'practice', hpLeft: 100 }))
    expect(r.profile.matches).toBe(1)
    expect(r.profile.wins).toBe(0)
    expect(r.unlocked.map((x) => x.id)).not.toContain('first-win')
    expect(r.unlocked.map((x) => x.id)).not.toContain('flawless')
  })

  it('a loss does not count as a win or a fastest win', () => {
    const r = recordMatch(emptyProfile(), match({ won: false, durationMs: 10000 }))
    expect(r.profile.wins).toBe(0)
    expect(r.profile.fastestWinMs).toBeNull()
  })

  it('flawless needs a real win at full health', () => {
    expect(recordMatch(emptyProfile(), match({ hpLeft: 99 })).unlocked.map((a) => a.id)).not.toContain('flawless')
    expect(recordMatch(emptyProfile(), match({ hpLeft: 100 })).unlocked.map((a) => a.id)).toContain('flawless')
  })

  it('speedrun keeps the fastest win', () => {
    let p = recordMatch(emptyProfile(), match({ durationMs: 70000 })).profile
    p = recordMatch(p, match({ durationMs: 50000 })).profile
    expect(p.fastestWinMs).toBe(50000)
    const r = recordMatch(p, match({ durationMs: 35000 }))
    expect(r.unlocked.map((a) => a.id)).toContain('speedrun')
  })

  it('nightmare win unlocks the jade dragon glove achievement; wins are tracked per mode', () => {
    const r = recordMatch(emptyProfile(), match({ mode: 'nightmare' }))
    expect(r.unlocked.map((a) => a.id)).toContain('beat-nightmare')
    expect(r.profile.winsBy.nightmare).toBe(1)
    expect(r.profile.winsBy.normal).toBeUndefined()
  })

  it('perfect draws add up across matches', () => {
    let p = emptyProfile()
    for (let i = 0; i < 4; i++) p = recordMatch(p, match({ perfects: 12, won: false })).profile
    expect(p.perfects).toBe(48)
    expect(p.unlocked).not.toContain('perfects-50')
    const r = recordMatch(p, match({ perfects: 2, won: false }))
    expect(r.unlocked.map((a) => a.id)).toContain('perfects-50')
  })

  it('arsenal needs every weapon drawn at least once', () => {
    const all = WEAPONS.map((w) => w.id)
    const r1 = recordMatch(emptyProfile(), match({ weapons: all.slice(1) }))
    expect(r1.unlocked.map((a) => a.id)).not.toContain('arsenal')
    const r2 = recordMatch(r1.profile, match({ weapons: [all[0]] }))
    expect(r2.unlocked.map((a) => a.id)).toContain('arsenal')
  })

  it('fuse-all needs every Hợp Thể recipe once, and fusions do not count towards the arsenal', () => {
    const all = FUSIONS.map((w) => w.id)
    const r1 = recordMatch(emptyProfile(), match({ weapons: all.slice(1) }))
    expect(r1.unlocked.map((a) => a.id)).not.toContain('fuse-all')
    expect(achievementProgress(r1.profile, ACHIEVEMENT_BY_ID['arsenal']).cur).toBe(0)
    const r2 = recordMatch(r1.profile, match({ weapons: [all[0]] }))
    expect(r2.unlocked.map((a) => a.id)).toContain('fuse-all')
  })

  it('tower clear and online win unlock from the match itself', () => {
    expect(recordMatch(emptyProfile(), match({ mode: 'tower', towerCleared: true })).unlocked.map((a) => a.id)).toContain('tower-clear')
    expect(recordMatch(emptyProfile(), match({ mode: 'online' })).unlocked.map((a) => a.id)).toContain('online-win')
  })

  it('progress is capped and finished achievements read as done', () => {
    const p = recordMatch(emptyProfile(), match({ reflects: 3 })).profile
    expect(achievementProgress(p, ACHIEVEMENT_BY_ID['reflect-25'])).toEqual({ done: false, cur: 3, target: 25 })
    expect(achievementProgress(p, ACHIEVEMENT_BY_ID['reflect-1'])).toEqual({ done: true, cur: 1, target: 1 })
  })

  it('does not change the profile passed in', () => {
    const p = emptyProfile()
    recordMatch(p, match({ weapons: ['dart'] }))
    expect(p.matches).toBe(0)
    expect(p.weapons).toEqual({})
  })

  it('parseProfile survives junk and old versions', () => {
    expect(parseProfile(null)).toEqual(emptyProfile())
    expect(parseProfile('{oops')).toEqual(emptyProfile())
    expect(parseProfile(JSON.stringify({ v: 9, wins: 5 }))).toEqual(emptyProfile())
    const saved = recordMatch(emptyProfile(), match()).profile
    expect(parseProfile(JSON.stringify(saved))).toEqual(saved)
  })
})

describe('rank achievements', () => {
  const ranked = (rankPoints?: number) => match({ mode: 'hard', rankPoints })

  it('reaching a tier unlocks its achievement, and Huyền Thoại opens the crown glove', () => {
    let r = recordMatch(emptyProfile(), ranked(260))
    expect(r.unlocked.map((a) => a.id)).toContain('rank-gold')
    expect(r.profile.bestRank).toBe(260)
    r = recordMatch(r.profile, ranked(1003))
    expect(r.unlocked.map((a) => a.id)).toEqual(expect.arrayContaining(['rank-diamond', 'rank-legend']))
    expect(GLOVES.find((g) => g.id === 'crown')?.unlock).toBe('rank-legend')
  })

  it('best rank never goes down and unranked matches leave it alone', () => {
    let p = recordMatch(emptyProfile(), ranked(400)).profile
    p = recordMatch(p, ranked(300)).profile
    p = recordMatch(p, ranked()).profile
    expect(p.bestRank).toBe(400)
    expect(parseProfile(JSON.stringify({ ...p, bestRank: undefined })).bestRank).toBe(0)
  })
})

describe('boss achievements', () => {
  it('beating a boss counts once per boss; all three unlock Dẹp Loạn Khu Phố', () => {
    let r = recordMatch(emptyProfile(), match({ mode: 'boss', bossId: 'landlady' }))
    expect(r.unlocked.map((a) => a.id)).toContain('boss-1')
    r = recordMatch(r.profile, match({ mode: 'boss', bossId: 'landlady' }))
    r = recordMatch(r.profile, match({ mode: 'boss', bossId: 'proctor', won: false }))
    expect(r.profile.bossesBeaten).toEqual(['landlady'])
    r = recordMatch(r.profile, match({ mode: 'boss', bossId: 'proctor' }))
    r = recordMatch(r.profile, match({ mode: 'boss', bossId: 'paper-dragon' }))
    expect(r.unlocked.map((a) => a.id)).toContain('boss-all')
  })

  it('a win at Đêm Noel unlocks the frost glove; a loss or practice there does not', () => {
    const base = { mode: 'normal' as const, won: true, durationMs: 60000, hpLeft: 50, maxHp: 100, casts: 5, perfects: 0, bestCombo: 0, reflects: 0, blocks: 0, damageDealt: 100, weapons: [], eats: 0 }
    expect(recordMatch(emptyProfile(), { ...base, arena: 'noel' }).unlocked.map((a) => a.id)).toContain('noel-win')
    expect(recordMatch(emptyProfile(), { ...base, arena: 'beach' }).unlocked.map((a) => a.id)).not.toContain('noel-win')
    expect(recordMatch(emptyProfile(), { ...base, arena: 'noel', won: false }).unlocked.map((a) => a.id)).not.toContain('noel-win')
    expect(recordMatch(emptyProfile(), { ...base, arena: 'noel', mode: 'practice' }).unlocked.map((a) => a.id)).not.toContain('noel-win')
  })

  it('3 stars in a drill unlock its achievement; the best stars are kept', () => {
    const drill = match({ mode: 'practice', won: false })
    const a = recordMatch(emptyProfile(), { ...drill, drillStars: 2 })
    expect(a.profile.drillStars).toBe(2)
    expect(a.unlocked.map((x) => x.id)).not.toContain('drill-3')
    const b = recordMatch(a.profile, { ...drill, drillStars: 3 })
    expect(b.unlocked.map((x) => x.id)).toContain('drill-3')
    const c = recordMatch(b.profile, { ...drill, aimStars: 3, drillStars: 1 })
    expect(c.profile.drillStars).toBe(3)
    expect(c.unlocked.map((x) => x.id)).toEqual(['aim-3'])
    // Old saved profiles have no drill fields yet.
    expect(parseProfile(JSON.stringify({ v: 1, matches: 3 })).aimStars).toBe(0)
  })

  it('beating Chị Hằng unlocks the moon glove achievement', () => {
    const r = recordMatch(emptyProfile(), match({ mode: 'boss', bossId: 'chi-hang' }))
    expect(r.unlocked.map((a) => a.id)).toContain('boss-hang')
    expect(GLOVES.find((g) => g.unlock === 'boss-hang')?.id).toBe('moon')
  })

  it('😈 nightmare boss wins are tracked separately and unlock their achievements', () => {
    const a = recordMatch(emptyProfile(), match({ mode: 'boss', bossId: 'landlady' }))
    expect(a.profile.nightmareBosses).toEqual([])
    const b = recordMatch(a.profile, match({ mode: 'boss', bossId: 'landlady', bossNightmare: true }))
    expect(b.profile.nightmareBosses).toEqual(['landlady'])
    expect(b.unlocked.map((x) => x.id)).toContain('boss-nm-1')
    const c = recordMatch(b.profile, match({ mode: 'boss', bossId: 'proctor', bossNightmare: true, won: false }))
    expect(c.profile.nightmareBosses).toEqual(['landlady'])
    expect(parseProfile(JSON.stringify({ v: 1 })).nightmareBosses).toEqual([])
  })

  it('the Giáng Sinh pack has cast-count achievements', () => {
    const a = recordMatch(emptyProfile(), match({ weapons: Array(9).fill('ong-gia-noel') }))
    expect(a.unlocked.map((x) => x.id)).not.toContain('santa-10')
    const b = recordMatch(a.profile, match({ weapons: ['ong-gia-noel', 'keo-gay'] }))
    expect(b.unlocked.map((x) => x.id)).toContain('santa-10')
    const c = recordMatch(b.profile, match({ weapons: Array(19).fill('keo-gay') }))
    expect(c.unlocked.map((x) => x.id)).toContain('candy-20')
    expect(GLOVES.find((g) => g.unlock === 'candy-20')?.id).toBe('candy')
  })

  it('dealing with distractions adds up to Tâm Bất Biến', () => {
    const a = recordMatch(emptyProfile(), match({ cleared: 6 }))
    expect(a.profile.cleared).toBe(6)
    expect(a.unlocked.map((x) => x.id)).not.toContain('clear-10')
    const b = recordMatch(a.profile, match({ cleared: 4 }))
    expect(b.unlocked.map((x) => x.id)).toContain('clear-10')
    expect(parseProfile(JSON.stringify({ v: 1 })).cleared).toBe(0)
  })
})
