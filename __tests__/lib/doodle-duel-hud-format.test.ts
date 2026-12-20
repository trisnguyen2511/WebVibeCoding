import { cardBlock, cardBlockLabel, formatCooldown, formatMatchClock, hpTone, statusIcons } from '@/lib/games/doodle-duel/hud-format'

describe('doodle-duel HUD formatting', () => {
  it('formats a match length as m:ss', () => {
    expect(formatMatchClock(0)).toBe('0:00')
    expect(formatMatchClock(9_400)).toBe('0:09')
    expect(formatMatchClock(38_600)).toBe('0:39')
    expect(formatMatchClock(65_000)).toBe('1:05')
    expect(formatMatchClock(600_000)).toBe('10:00')
    expect(formatMatchClock(-50)).toBe('0:00')
    expect(formatMatchClock(Number.NaN)).toBe('0:00')
  })

  it('formats a cooldown with one decimal and never shows 0.0s while waiting', () => {
    expect(formatCooldown(3_600)).toBe('3.6s')
    expect(formatCooldown(3_610)).toBe('3.7s')
    expect(formatCooldown(20)).toBe('0.1s')
    expect(formatCooldown(0)).toBe('0.0s')
    expect(formatCooldown(-5)).toBe('0.0s')
  })

  it('explains why a card cannot be drawn, most important reason first', () => {
    const base = { phase: 'fight' as const, ready: true, stunned: false, cooldownLeft: null }
    expect(cardBlock(base)).toBeNull()
    expect(cardBlock({ ...base, ready: false })).toBe('dealing')
    expect(cardBlock({ ...base, ready: false, cooldownLeft: 1200 })).toBe('cooldown')
    expect(cardBlock({ ...base, cooldownLeft: 1200, stunned: true })).toBe('stun')
    expect(cardBlock({ ...base, phase: 'countdown', stunned: true })).toBe('countdown')
    expect(cardBlock({ ...base, phase: 'over' })).toBe('over')
    expect(cardBlock({ ...base, cooldownLeft: 0 })).toBeNull()
  })

  it('labels every block reason in Vietnamese', () => {
    expect(cardBlockLabel(null)).toMatch(/Sẵn sàng/)
    expect(cardBlockLabel('cooldown', 2_340)).toBe('Hồi chiêu vẽ 2.4s')
    expect(cardBlockLabel('stun')).toMatch(/choáng/)
    expect(cardBlockLabel('dealing')).toMatch(/chia bài/)
    expect(cardBlockLabel('countdown')).toMatch(/bắt đầu/)
    expect(cardBlockLabel('over')).toMatch(/kết thúc/)
  })

  it('reads HP as ok / warn / low', () => {
    expect(hpTone(100, 100)).toBe('ok')
    expect(hpTone(59, 100)).toBe('warn')
    expect(hpTone(29, 100)).toBe('low')
    expect(hpTone(0, 0)).toBe('low')
  })

  it('lists status icons in a fixed order (bad effects first), each with a Vietnamese label', () => {
    const none = { stun: false, stink: false, haste: false, soaked: false, spicy: false, chill: false }
    expect(statusIcons(none)).toEqual([])
    const some = statusIcons({ ...none, haste: true, stun: true, chill: true })
    expect(some.map((s) => s.icon)).toEqual(['💫', '🥶', '⚡'])
    expect(some.every((s) => s.label.length > 0)).toBe(true)
    // Same flags in any order → same icon order (no shuffling between HUD updates).
    expect(statusIcons({ ...none, chill: true, stun: true, haste: true })).toEqual(some)
  })
})

import { heldMeterFraction } from '@/lib/games/doodle-duel/hud-format'

describe('doodle-duel held-item meter', () => {
  it('a shield shows its time left before it fades', () => {
    expect(heldMeterFraction({ use: 'shield' }, { left: 1500, total: 6000, ammo: 1 })).toBeCloseTo(0.25)
  })
  it('a gun / laser shows shots or beam time left', () => {
    expect(heldMeterFraction({ use: 'gun', ammo: 6 }, { left: null, total: 1, ammo: 3 })).toBeCloseTo(0.5)
    expect(heldMeterFraction({ use: 'beam', ammo: 3000 }, { left: null, total: 1, ammo: 3000 })).toBe(1)
  })
  it('a thrown attack or food is kept until used: no meter', () => {
    expect(heldMeterFraction({ use: 'throw' }, { left: null, total: 1, ammo: 1 })).toBeNull()
    expect(heldMeterFraction({ use: 'eat' }, { left: null, total: 1, ammo: 1 })).toBeNull()
  })
})
