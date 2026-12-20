import { BURST_LIFE, MAX_BURSTS, createRuntime, pickColor, puffScale, spawnBurst, spawnImpact } from '@/components/games/doodle-duel/scene/runtime'
import { createGame } from '@/lib/games/doodle-duel/engine'
import { FX_WEAPON_IDS, ImpactFx, weaponFx } from '@/lib/games/doodle-duel/weapon-fx'

const far = { x: 0, y: 1.2, z: -6 }

function runtime() {
  return createRuntime(createGame({ seed: 1, hazardsEnabled: false }, []), 'dummy')
}

describe('doodle-duel impact particles', () => {
  test('spawnBurst stays backward compatible (plain sparks)', () => {
    const rt = runtime()
    spawnBurst(rt, far, '#FDE047', 100, { count: 12, speed: 2, ring: true })
    const b = rt.bursts[0]
    expect(b.count).toBe(12)
    expect(b.ring).toBe(true)
    expect(b.shape).toBeUndefined()
    expect(b.gravity).toBeUndefined()
    expect(b.life).toBeUndefined()
    expect(b.colors).toBeUndefined()
  })

  test('spawnImpact adds one burst per layer plus a ring-only burst', () => {
    const rt = runtime()
    const fx: ImpactFx = {
      layers: [
        { shape: 'spark', colors: ['#FDE047', '#EF4444'], count: 30, speed: 3.6, gravity: 3 },
        { shape: 'puff', colors: ['#52525B'], count: 8, speed: 0.8, gravity: -1.2, size: 3, life: 1 },
      ],
      ring: '#FB923C',
      heavy: true,
    }
    spawnImpact(rt, far, fx, 500)
    expect(rt.bursts).toHaveLength(3)
    const [spark, puff, ring] = rt.bursts
    expect(spark.colors).toEqual(['#FDE047', '#EF4444'])
    expect(spark.gravity).toBe(3)
    expect(puff.shape).toBe('puff')
    expect(puff.gravity).toBe(-1.2)
    expect(puff.life).toBe(1)
    expect(puff.scale).toBe(3)
    expect(ring.ring).toBe(true)
    expect(ring.count).toBe(0)
    expect(ring.color).toBe('#FB923C')
    expect(ring.scale).toBeGreaterThan(1)
  })

  test('effects right in front of the camera are scaled down', () => {
    const rt = runtime()
    spawnImpact(rt, { ...rt.cam.pos }, weaponFx('fireball').fx, 0)
    for (const b of rt.bursts) expect(b.size).toBeLessThan(0.5)
  })

  test('burst list is capped, dropping the oldest', () => {
    const rt = runtime()
    for (let i = 0; i < MAX_BURSTS + 10; i++) spawnImpact(rt, far, weaponFx('firecracker').fx, i)
    expect(rt.bursts).toHaveLength(MAX_BURSTS)
    expect(rt.bursts[rt.bursts.length - 1].born).toBe(MAX_BURSTS + 9)
  })

  test('every weapon impact has drawable layers', () => {
    for (const id of FX_WEAPON_IDS) {
      const rt = runtime()
      spawnImpact(rt, far, weaponFx(id).fx, 0)
      const particles = rt.bursts.filter((b) => !b.ring)
      expect(particles.length).toBeGreaterThan(0)
      for (const b of particles) {
        expect(b.count).toBeGreaterThan(0)
        expect((b.life ?? BURST_LIFE) > 0).toBe(true)
      }
    }
  })

  test('pickColor is deterministic and in range', () => {
    const cs = ['#111111', '#222222', '#333333']
    expect(pickColor(cs, 0, '#fff')).toBe('#111111')
    expect(pickColor(cs, 0.5, '#fff')).toBe('#222222')
    expect(pickColor(cs, 0.999, '#fff')).toBe('#333333')
    expect(pickColor(cs, 1, '#fff')).toBe('#333333')
    expect(pickColor(undefined, 0.4, '#fff')).toBe('#fff')
    expect(pickColor([], 0.4, '#fff')).toBe('#fff')
  })

  test('puffs swell then shrink away', () => {
    expect(puffScale(0.3)).toBeCloseTo(1)
    expect(puffScale(0.1)).toBeLessThan(1)
    expect(puffScale(0.8)).toBeLessThan(puffScale(0.4))
    expect(puffScale(1)).toBe(0)
  })
})
