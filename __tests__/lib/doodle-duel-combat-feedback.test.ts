import { DUEL_CONFIG as C } from '@/lib/games/doodle-duel/config'
import {
  blockedStyle,
  comboBonusLabel,
  comboSize,
  comboTimeLeft,
  drawGrade,
  floaterShadow,
  GOOD_DRAW,
  healStyle,
  OK_DRAW,
} from '@/lib/games/doodle-duel/combat-feedback'

describe('doodle-duel combat feedback — draw grades', () => {
  it('maps quality to four tiers with a word, not colour alone', () => {
    expect(drawGrade(C.perfect.quality).tier).toBe('perfect')
    expect(drawGrade(GOOD_DRAW).tier).toBe('good')
    expect(drawGrade(OK_DRAW).tier).toBe('ok')
    expect(drawGrade(OK_DRAW - 0.01).tier).toBe('bad')
    expect(drawGrade(0.9).label).toBe('Hoàn hảo')
    expect(drawGrade(0.7).label).toBe('Tốt')
    expect(drawGrade(0.4).label).toBe('Tạm')
    expect(drawGrade(0.1).label).toBe('Hỏng')
  })

  it('every tier has a distinct colour and icon', () => {
    const tiers = [0.95, 0.7, 0.4, 0.1].map(drawGrade)
    expect(new Set(tiers.map((t) => t.color)).size).toBe(4)
    expect(new Set(tiers.map((t) => t.icon)).size).toBe(4)
  })

  it('treats NaN as a failed drawing', () => {
    expect(drawGrade(Number.NaN).tier).toBe('bad')
  })
})

describe('doodle-duel combat feedback — combo', () => {
  it('decays from 1 to 0 over the combo window', () => {
    expect(comboTimeLeft(3, 10_000, 10_000 - C.combo.windowMs)).toBe(1)
    expect(comboTimeLeft(3, 10_000, 10_000 - C.combo.windowMs / 2)).toBeCloseTo(0.5)
    expect(comboTimeLeft(3, 10_000, 12_000)).toBe(0)
  })

  it('is 0 without a real combo', () => {
    expect(comboTimeLeft(1, 10_000, 5_000)).toBe(0)
    expect(comboTimeLeft(0, 10_000, 5_000)).toBe(0)
  })

  it('grows the badge with the streak but caps it', () => {
    expect(comboSize(3)).toBeGreaterThan(comboSize(2))
    expect(comboSize(50)).toBe(comboSize(C.combo.maxStacks + 2))
  })

  it('labels the damage bonus, capped at max stacks', () => {
    expect(comboBonusLabel(0)).toBe('')
    expect(comboBonusLabel(2)).toBe(`+${Math.round(C.combo.stepBonus * 2 * 100)}%`)
    expect(comboBonusLabel(99)).toBe(comboBonusLabel(C.combo.maxStacks))
  })
})

describe('doodle-duel combat feedback — numbers', () => {
  it('heals are green, prefixed with + and grow with the amount', () => {
    const s = healStyle(5)
    expect(s.text).toBe('+5')
    expect(s.color).toBe('#4ADE80')
    expect(healStyle(20).size).toBeGreaterThan(s.size)
    expect(healStyle(-3).text).toBe('+0')
  })

  it('blocked hits show a shield and zero', () => {
    expect(blockedStyle().text).toBe('🛡 0')
  })

  it('every label gets a dark outline; crits add a glow', () => {
    const plain = floaterShadow('#FDE047', false)
    expect(plain).toContain('rgba(0,0,0,0.9)')
    expect(plain).not.toContain('#FDE047')
    expect(floaterShadow('#FDE047', true)).toContain('0 0 18px #FDE047')
  })
})
