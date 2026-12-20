import { WEAPONS } from '@/lib/games/doodle-duel/weapons'
import { WeaponFx, soundLength, weaponFx } from '@/lib/games/doodle-duel/weapon-fx'
import {
  PREVIEW_GAP_MS,
  PREVIEW_MAX_GAP_MS,
  parseSfxVolume,
  previewDuration,
  previewSchedule,
  volumeLabel,
} from '@/lib/games/doodle-duel/sound-preview'

describe('doodle-duel codex sound preview', () => {
  it('plays cast → launch → impact in order, starting at once', () => {
    for (const w of WEAPONS) {
      const steps = previewSchedule(weaponFx(w.id))
      expect(steps.map((s) => s.part)).toEqual(['cast', 'launch', 'impact'])
      expect(steps[0].at).toBe(0)
      for (let i = 1; i < steps.length; i++) {
        const gap = steps[i].at - steps[i - 1].at
        expect(gap).toBeGreaterThanOrEqual(PREVIEW_GAP_MS)
        expect(gap).toBeLessThanOrEqual(PREVIEW_MAX_GAP_MS)
      }
    }
  })

  it('waits for a long sound to finish (up to the cap)', () => {
    const tone = (dur: number) => [{ wave: 'sine' as const, f: 440, dur, vol: 0.1 }]
    const base = weaponFx(WEAPONS[0].id)
    const fx: WeaponFx = { ...base, cast: tone(0.7), launch: tone(2), impact: tone(0.3) }
    const steps = previewSchedule(fx)
    expect(steps[1].at).toBe(780)
    expect(steps[2].at - steps[1].at).toBe(PREVIEW_MAX_GAP_MS)
    expect(previewDuration(fx)).toBe(steps[2].at + 300)
  })

  it('total preview length covers the impact sound', () => {
    const fx = weaponFx(WEAPONS[0].id)
    const steps = previewSchedule(fx)
    expect(previewDuration(fx)).toBeGreaterThanOrEqual(steps[2].at + Math.round(soundLength(fx.impact) * 1000) - 1)
  })

  it('parses saved SFX volume safely', () => {
    expect(parseSfxVolume(undefined)).toBe(1)
    expect(parseSfxVolume('0.5')).toBe(1)
    expect(parseSfxVolume(Number.NaN)).toBe(1)
    expect(parseSfxVolume(0.35)).toBe(0.35)
    expect(parseSfxVolume(-2)).toBe(0)
    expect(parseSfxVolume(7)).toBe(1)
    expect(volumeLabel(0.35)).toBe('35%')
    expect(volumeLabel(0)).toBe('0%')
  })
})
