import { emptyProfile, Profile } from '@/lib/games/doodle-duel/achievements'
import { buildPlayerCard, favoriteWeapon, playstyleTitle } from '@/lib/games/doodle-duel/player-card'
import { emptyRank } from '@/lib/games/doodle-duel/rank'

const prof = (over: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), matches: 20, wins: 10, ...over })

describe('doodle-duel Thẻ Chiến Binh', () => {
  it('the favourite weapon is the one drawn most, fusions included', () => {
    expect(favoriteWeapon(emptyProfile())).toBeNull()
    expect(favoriteWeapon(prof({ weapons: { dart: 3, 'fire-arrow': 5, chicken: 1 } }))?.weapon.id).toBe('fire-arrow')
    expect(favoriteWeapon(prof({ weapons: { 'not-a-weapon': 99, dart: 1 } }))?.weapon.id).toBe('dart')
  })

  it('titles follow how you play, newcomers first', () => {
    expect(playstyleTitle(prof({ matches: 1 }))).toContain('Tân Binh')
    expect(playstyleTitle(prof({ reflects: 12, blocks: 20 }))).toContain('Phản Đòn')
    expect(playstyleTitle(prof({ reflects: 12, blocks: 60 }))).toContain('Bức Tường')
    expect(playstyleTitle(prof({ fusions: 10 }))).toContain('Giả Kim')
    expect(playstyleTitle(prof({ perfects: 30 }))).toContain('Thư Pháp')
    expect(playstyleTitle(prof({ eats: 20 }))).toContain('Ăn Uống')
    expect(playstyleTitle(prof({ weapons: { 'paper-dragon': 9, dart: 2 } }))).toContain('Thuần Thú')
    expect(playstyleTitle(prof({ weapons: { 'banh-mi': 9 } }))).toContain('Đầu Bếp')
    expect(playstyleTitle(prof({ weapons: { dart: 9 } }))).toContain('Pháo Thủ')
  })

  it('the card shows tier from the best rank, stats, and the latest badges', () => {
    const p = prof({ unlocked: ['first-win', 'win-10', 'combo-5', 'reflect-1', 'block-50', 'eat-20', 'chicken-10'], bossesBeaten: ['landlady', 'chi-hang'], damage: 12345 })
    const c = buildPlayerCard(p, { ...emptyRank(), points: 120, best: 300 })
    expect(c.tier.name).toBe('Vàng')
    expect(c.points).toBe(120)
    expect(c.badges).toHaveLength(6)
    expect(c.badges.map((b) => b.id)).not.toContain('first-win')
    expect(c.achievements.done).toBe(7)
    expect(c.bosses.beaten).toBe(2)
    expect(c.stats.find((s) => s.label === 'Thắng')?.value).toBe('10 · 50%')
  })
})
