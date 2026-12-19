import { GameEvent } from '@/lib/games/doodle-duel/engine'
import { HP_SAMPLES_MAX, closeHp, emptyReport, reportEvents, sampleHp, topDamage } from '@/lib/games/doodle-duel/match-report'
import { v3 } from '@/lib/games/doodle-duel/vec'

const hit = (ownerId: string, targetId: string, weaponId: string, damage: number): GameEvent => ({ type: 'hit', ownerId, targetId, weaponId, damage, status: null, pos: v3() })

describe('doodle-duel match report', () => {
  it('splits damage dealt and taken by weapon, and keeps the biggest hit', () => {
    const r = emptyReport()
    reportEvents(r, [hit('me', 'opp', 'fireball', 15), hit('me', 'opp', 'fireball', 12), hit('opp', 'me', 'dart', 9), hit('me', 'opp', 'bow', 22)], 'me')
    reportEvents(r, [{ type: 'beam-hit', ownerId: 'me', targetId: 'opp', damage: 3 }], 'me')
    expect(r.dealt).toEqual({ fireball: 27, bow: 22, 'laser-glasses': 3 })
    expect(r.taken).toEqual({ dart: 9 })
    expect(r.biggest).toEqual({ weaponId: 'bow', damage: 22 })
  })

  it('self-hits (chicken betrayal) are left out', () => {
    const r = emptyReport()
    reportEvents(r, [hit('me', 'me', 'chicken', 9)], 'me')
    expect(r.dealt).toEqual({})
    expect(r.taken).toEqual({})
  })

  it('samples HP about once a second, capped, and always ends on the final values', () => {
    const r = emptyReport()
    for (let ms = 0; ms <= 5000; ms += 100) sampleHp(r, ms, 100 - ms / 100, 100)
    expect(r.hp.length).toBe(6)
    closeHp(r, 5050, 40, 0)
    expect(r.hp[r.hp.length - 1]).toEqual({ t: 5.05, me: 40, opp: 0 })
    const big = emptyReport()
    for (let ms = 0; ms < 1e6; ms += 1000) sampleHp(big, ms, 1, 1)
    expect(big.hp.length).toBe(HP_SAMPLES_MAX)
  })

  it('top damage is sorted with shares that add up', () => {
    const top = topDamage({ a: 10, b: 30, c: 60 })
    expect(top.map((x) => x.weaponId)).toEqual(['c', 'b', 'a'])
    expect(top.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1)
    expect(topDamage({})).toEqual([])
  })
})
