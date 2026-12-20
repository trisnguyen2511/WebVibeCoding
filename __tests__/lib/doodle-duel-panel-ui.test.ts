import { bossPhaseStates, bossProgressLabel, fraction, itemState, percent, splitReward } from '@/lib/games/doodle-duel/panel-ui'
import { ACHIEVEMENTS } from '@/lib/games/doodle-duel/achievements'

describe('lobby panel helpers', () => {
  it('clamps progress to 0..1 and survives a zero target', () => {
    expect(fraction(3, 4)).toBe(0.75)
    expect(fraction(9, 4)).toBe(1)
    expect(fraction(-2, 4)).toBe(0)
    expect(fraction(0, 0)).toBe(1)
    expect(fraction(Number.NaN, 5)).toBe(0)
    expect(percent(1, 3)).toBe(33)
  })

  it('tells done, started and untouched rows apart', () => {
    expect(itemState(true, 0)).toBe('done')
    expect(itemState(false, 2)).toBe('progress')
    expect(itemState(false, 0)).toBe('locked')
  })

  it('splits the glove reward off an achievement description', () => {
    expect(splitReward('Hạ Táo Quân → mở Găng Cá Chép')).toEqual({ text: 'Hạ Táo Quân', reward: 'Mở Găng Cá Chép' })
    expect(splitReward('Thắng 1 trận')).toEqual({ text: 'Thắng 1 trận', reward: null })
    expect(splitReward('→ ')).toEqual({ text: '→ ', reward: null })
  })

  it('every glove-unlocking achievement yields a reward chip', () => {
    const withReward = ACHIEVEMENTS.filter((a) => a.desc.includes('→'))
    expect(withReward.length).toBeGreaterThan(0)
    for (const a of withReward) expect(splitReward(a.desc).reward).toMatch(/^Mở /)
  })

  it('reads boss phase pips from the record', () => {
    expect(bossPhaseStates(undefined, 3)).toEqual(['locked', 'locked', 'locked'])
    expect(bossPhaseStates({ tries: 2, wins: 0, bestPhase: 1 }, 3)).toEqual(['cleared', 'reached', 'locked'])
    expect(bossPhaseStates({ tries: 1, wins: 0, bestPhase: 0 }, 3)).toEqual(['reached', 'locked', 'locked'])
    expect(bossPhaseStates({ tries: 3, wins: 1, bestPhase: 2 }, 3)).toEqual(['cleared', 'cleared', 'cleared'])
    // A corrupt bestPhase past the end still marks the last phase as reached.
    expect(bossPhaseStates({ tries: 1, wins: 0, bestPhase: 9 }, 3)).toEqual(['cleared', 'cleared', 'reached'])
  })

  it('labels boss progress in Vietnamese', () => {
    expect(bossProgressLabel(undefined, 3)).toBe('Chưa đấu')
    expect(bossProgressLabel({ tries: 2, wins: 0, bestPhase: 1 }, 3)).toBe('Tới giai đoạn 2/3')
    expect(bossProgressLabel({ tries: 2, wins: 1, bestPhase: 2 }, 3)).toBe('Đã phá cả 3 giai đoạn')
  })
})
