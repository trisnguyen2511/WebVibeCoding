import { ARENAS, ARENA_BY_ID, arenaForSeed, isArenaChoice, resolveArena } from '@/lib/games/doodle-duel/arenas'

describe('doodle-duel arenas', () => {
  it('ids are unique and every arena has a name, sky and floor', () => {
    expect(new Set(ARENAS.map((a) => a.id)).size).toBe(ARENAS.length)
    for (const a of ARENAS) {
      expect(a.name.length).toBeGreaterThan(0)
      expect(a.sky.top).toMatch(/^#[0-9a-f]{6}$/i)
      expect(a.fog.near).toBeLessThan(a.fog.far)
      expect(ARENA_BY_ID[a.id]).toBe(a)
    }
  })

  it('the same seed gives the same arena (online + daily) and every arena is reachable', () => {
    expect(arenaForSeed(123456)).toBe(arenaForSeed(123456))
    const seen = new Set(Array.from({ length: 40 }, (_, i) => arenaForSeed(i * 7919)))
    expect(seen.size).toBe(ARENAS.length)
    expect(ARENAS.map((a) => a.id)).toContain(arenaForSeed(-5))
  })

  it('random resolves to a real arena for any roll, a fixed choice stays', () => {
    for (const roll of [0, 0.25, 0.5, 0.999999]) expect(ARENA_BY_ID[resolveArena('random', roll)]).toBeDefined()
    expect(resolveArena('beach', 0.9)).toBe('beach')
  })

  it('validates saved choices', () => {
    expect(isArenaChoice('random')).toBe(true)
    expect(isArenaChoice('pine-hill')).toBe(true)
    expect(isArenaChoice('moon-base')).toBe(false)
    expect(isArenaChoice(undefined)).toBe(false)
  })
})
