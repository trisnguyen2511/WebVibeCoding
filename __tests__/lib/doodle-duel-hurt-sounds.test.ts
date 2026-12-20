import { HURT_KIND, HURT_WEAPON_IDS, hurtKind, hurtSound, hurtTier } from '@/lib/games/doodle-duel/hurt-sounds'
import { soundLength, weaponFx } from '@/lib/games/doodle-duel/weapon-fx'

describe('doodle-duel: what you hear when you get hit', () => {
  it('every listed weapon id is real', () => {
    for (const id of Object.keys(HURT_KIND)) expect(HURT_WEAPON_IDS).toContain(id)
  })

  it('every weapon gives a sane, short hurt sound for each tier', () => {
    for (const id of HURT_WEAPON_IDS) {
      for (const dmg of [3, 10, 20]) {
        const s = hurtSound(id, dmg)
        expect(s.length).toBeGreaterThan(weaponFx(id).impact.length)
        expect(soundLength(s)).toBeLessThanOrEqual(1.6)
        for (const nt of s) {
          expect(nt.vol).toBeGreaterThan(0)
          expect(nt.vol).toBeLessThanOrEqual(0.6)
          expect(nt.f).toBeGreaterThanOrEqual(20)
        }
      }
    }
  })

  it('different kinds of weapon sound different when they hit you', () => {
    const ids = ['fireball', 'water-balloon', 'snowball', 'thunder-hammer', 'claws', 'mam-tom', 'fireworks', 'chicken', 'den-ong-sao', 'kite', 'coconut']
    const kinds = new Set(ids.map(hurtKind))
    expect(kinds.size).toBe(ids.length)
    const keys = new Set(ids.map((id) => JSON.stringify(hurtSound(id, 10))))
    expect(keys.size).toBe(ids.length)
  })

  it('harder hits are louder, and the same hit reuses the same sound object', () => {
    expect(hurtTier(3)).toBe(0)
    expect(hurtTier(10)).toBe(1)
    expect(hurtTier(20)).toBe(2)
    const peak = (dmg: number) => Math.max(...hurtSound('coconut', dmg).map((x) => x.vol))
    expect(peak(20)).toBeGreaterThan(peak(3))
    expect(hurtSound('coconut', 10)).toBe(hurtSound('coconut', 11))
  })
})
