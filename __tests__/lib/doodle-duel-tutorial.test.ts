import { GameEvent } from '@/lib/games/doodle-duel/engine'
import { TUTORIAL_COUNT, TUTORIAL_STEPS, advanceTutorial, stepIndex } from '@/lib/games/doodle-duel/tutorial'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const pos = { x: 0, y: 1, z: -9 }
const cast = (weaponId: string, fighterId = 'me'): GameEvent => ({ type: 'cast', fighterId, weaponId, quality: 0.7, perfect: false })

describe('doodle-duel tutorial', () => {
  it('steps are in order, every needed card exists, wording for touch and hand', () => {
    expect(TUTORIAL_STEPS.map((s) => s.id)).toEqual(['draw', 'throw', 'shield', 'eat', 'done'])
    expect(TUTORIAL_COUNT).toBe(4)
    for (const s of TUTORIAL_STEPS) {
      if (s.weaponId) expect(() => getWeapon(s.weaponId as string)).not.toThrow()
      expect(s.touch.length).toBeGreaterThan(10)
      expect(s.hand.length).toBeGreaterThan(10)
    }
    expect(stepIndex('shield')).toBe(2)
  })

  it('walks through draw → throw → shield → eat → done', () => {
    let s = advanceTutorial('draw', [cast('fireball')], 'me', 'dummy')
    expect(s).toBe('throw')
    s = advanceTutorial(s, [{ type: 'hit', targetId: 'dummy', ownerId: 'me', weaponId: 'fireball', damage: 10, status: null, pos }], 'me', 'dummy')
    expect(s).toBe('shield')
    s = advanceTutorial(s, [{ type: 'blocked', targetId: 'me', weaponId: 'fireball', shieldWeaponId: 'star-shield', pos }], 'me', 'dummy')
    expect(s).toBe('eat')
    s = advanceTutorial(s, [{ type: 'heal', fighterId: 'me', amount: 12 }], 'me', 'dummy')
    expect(s).toBe('done')
  })

  it('actions by the dummy and the wrong card do not count', () => {
    expect(advanceTutorial('draw', [cast('dart')], 'me', 'dummy')).toBe('draw')
    expect(advanceTutorial('draw', [cast('fireball', 'dummy')], 'me', 'dummy')).toBe('draw')
    expect(advanceTutorial('shield', [{ type: 'blocked', targetId: 'dummy', weaponId: 'fireball', shieldWeaponId: 'star-shield', pos }], 'me', 'dummy')).toBe('shield')
    expect(advanceTutorial('eat', [{ type: 'heal', fighterId: 'dummy', amount: 12 }], 'me', 'dummy')).toBe('eat')
  })

  it('a miss sends you back to draw another one', () => {
    expect(advanceTutorial('throw', [{ type: 'miss', ownerId: 'me', weaponId: 'fireball', pos }], 'me', 'dummy')).toBe('draw')
    expect(advanceTutorial('throw', [{ type: 'held-expired', fighterId: 'me', weaponId: 'fireball' }], 'me', 'dummy')).toBe('draw')
  })

  it('a reflect also counts as blocking', () => {
    expect(advanceTutorial('shield', [{ type: 'reflected', targetId: 'me', ownerId: 'dummy', weaponId: 'fireball', pos }], 'me', 'dummy')).toBe('eat')
  })
})
