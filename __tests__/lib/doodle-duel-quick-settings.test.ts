import { SETTINGS_KEY, applyQuick, mergeStoredSettings, percentLabel, quickDiff, quickFrom } from '@/lib/games/doodle-duel/quick-settings'

const base = quickFrom({ sound: true, sfxVolume: 0.8, music: true, sensitivity: 'mid', leftHanded: false })

describe('doodle-duel quick settings (⏸ menu)', () => {
  it('uses the lobby storage key', () => {
    expect(SETTINGS_KEY).toBe('doodle-duel-settings-v2')
  })

  it('fills defaults for old saves (Rung on, volume full, right hand)', () => {
    const q = quickFrom({ sound: true, music: true, sensitivity: 'low' })
    expect(q).toEqual({ sound: true, sfxVolume: 1, music: true, sensitivity: 'low', leftHanded: false, haptics: true, handScale: 0.8, inkLive: true, graphics: 'new', showFps: false, hints: true })
    expect(quickFrom({ sound: true, music: true, sensitivity: 'low', haptics: false }).haptics).toBe(false)
  })

  it('turning music on turns sound on too (same as the lobby)', () => {
    const muted = { ...base, sound: false, music: false }
    expect(applyQuick(muted, { music: true })).toMatchObject({ music: true, sound: true })
    expect(applyQuick(base, { music: false })).toMatchObject({ music: false, sound: true })
  })

  it('clamps the volume', () => {
    expect(applyQuick(base, { sfxVolume: 3 }).sfxVolume).toBe(1)
    expect(applyQuick(base, { sfxVolume: -1 }).sfxVolume).toBe(0)
  })

  it('carries and clamps the hand size (Cỡ bàn tay)', () => {
    expect(quickFrom({ sound: true, music: true, sensitivity: 'low', handScale: 1.1 }).handScale).toBe(1.1)
    expect(applyQuick(base, { handScale: 5 }).handScale).toBe(1.2)
    expect(applyQuick(base, { handScale: 0.1 }).handScale).toBe(0.6)
    expect(quickDiff(base, applyQuick(base, { handScale: 0.7 }))).toEqual({ handScale: 0.7 })
  })

  it('reports only what changed', () => {
    const next = applyQuick({ ...base, sound: false, music: false }, { music: true })
    expect(quickDiff({ ...base, sound: false, music: false }, next)).toEqual({ music: true, sound: true })
    expect(quickDiff(base, base)).toEqual({})
  })

  it('merges into the saved JSON without losing other lobby fields', () => {
    const raw = JSON.stringify({ mode: 'hard', glove: 'neon', sfxVolume: 1, haptics: true })
    expect(JSON.parse(mergeStoredSettings(raw, { sfxVolume: 0.4, haptics: false }))).toEqual({ mode: 'hard', glove: 'neon', sfxVolume: 0.4, haptics: false })
  })

  it('survives a missing or broken save', () => {
    expect(JSON.parse(mergeStoredSettings(null, { music: false }))).toEqual({ music: false })
    expect(JSON.parse(mergeStoredSettings('{oops', { music: false }))).toEqual({ music: false })
    expect(JSON.parse(mergeStoredSettings('[1,2]', { music: false }))).toEqual({ music: false })
  })

  it('labels volume as a percentage', () => {
    expect(percentLabel(0.35)).toBe('35%')
    expect(percentLabel(2)).toBe('100%')
  })
})
