import { FX_WEAPON_IDS, UI_SOUNDS, WEAPON_FX, Sound, soundLength, weaponFx } from '@/lib/games/doodle-duel/weapon-fx'

const sane = (s: Sound) => {
  expect(s.length).toBeGreaterThan(0)
  for (const n of s) {
    expect(n.dur).toBeGreaterThan(0)
    expect(n.vol).toBeGreaterThan(0)
    expect(n.vol).toBeLessThanOrEqual(0.6)
    expect(n.f).toBeGreaterThanOrEqual(20)
    expect(n.f).toBeLessThanOrEqual(12000)
    if (n.to !== undefined) expect(n.to).toBeGreaterThanOrEqual(20)
    expect(n.at ?? 0).toBeGreaterThanOrEqual(0)
  }
  expect(soundLength(s)).toBeLessThanOrEqual(1.6)
}

describe('doodle-duel per-weapon sound & FX', () => {
  it('every weapon has its own sounds and impact effect (no fallback)', () => {
    for (const id of FX_WEAPON_IDS) expect(WEAPON_FX[id]).toBeDefined()
  })

  it('all sounds are short, audible and in a sane pitch range', () => {
    for (const id of FX_WEAPON_IDS) {
      const fx = weaponFx(id)
      sane(fx.cast)
      sane(fx.launch)
      sane(fx.impact)
    }
    for (const s of Object.values(UI_SOUNDS)) sane(s)
  })

  it('no two weapons sound the same when they land', () => {
    const seen = new Map<string, string>()
    for (const id of FX_WEAPON_IDS) {
      const key = JSON.stringify([weaponFx(id).launch, weaponFx(id).impact])
      expect(seen.get(key) ?? id).toBe(id)
      seen.set(key, id)
    }
  })

  it('impact effects have sane particle layers', () => {
    for (const id of FX_WEAPON_IDS) {
      const { fx } = weaponFx(id)
      expect(fx.layers.length).toBeGreaterThan(0)
      for (const l of fx.layers) {
        expect(l.colors.length).toBeGreaterThan(0)
        for (const c of l.colors) expect(c).toMatch(/^#[0-9A-F]{6}$/i)
        expect(l.count).toBeGreaterThan(0)
        expect(l.count).toBeLessThanOrEqual(60)
      }
    }
  })

  it('unknown ids fall back instead of crashing', () => {
    expect(weaponFx('not-a-weapon').impact.length).toBeGreaterThan(0)
  })
})
