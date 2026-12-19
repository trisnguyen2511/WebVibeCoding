import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { COUNTDOWN_MS, GameState, aimVelocity, castSpell, createGame, drawCooldownLeft, eat, getFighter, step, throwHeld } from '@/lib/games/doodle-duel/engine'
import {
  FLOOR_HEAL,
  PERKS,
  TOWER_FLOORS,
  applyPerk,
  clearFloor,
  isTowerCleared,
  modsFor,
  newRun,
  perkChoices,
  readBest,
} from '@/lib/games/doodle-duel/tower'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

function game(perks: Parameters<typeof modsFor>[0], hp?: number): GameState {
  const s = createGame({ seed: 9, hazardsEnabled: false }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false, mods: modsFor(perks), hp },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 500 },
  ])
  step(s, COUNTDOWN_MS)
  return s
}
const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}
function fireballDamage(s: GameState): number {
  const p = f(s, 'p')
  p.cards[0] = { weaponId: 'fireball', readyAt: 0 }
  p.drawReadyAt = 0
  castSpell(s, 'p', 0, 0.6)
  const spec = getWeapon('fireball').projectile!
  throwHeld(s, 'p', aimVelocity(p.hand, f(s, 'b').body, spec.speed, spec.gravity), 1)
  for (let i = 0; i < 300; i++) {
    const hit = step(s, 16).find((e) => e.type === 'hit')
    if (hit && hit.type === 'hit') return hit.damage
  }
  throw new Error('no hit')
}

describe('Leo Tháp: perks change the fight', () => {
  it('Mũi Nhọn adds damage, and stacks', () => {
    const base = fireballDamage(game([]))
    expect(fireballDamage(game(['sharp']))).toBe(Math.round(base * 1.15))
    expect(fireballDamage(game(['sharp', 'sharp']))).toBe(Math.round(base * 1.15 * 1.15))
  })

  it('Tay Nhanh shortens the drawing cooldown', () => {
    const s = game(['quick'])
    const p = f(s, 'p')
    p.cards[0] = { weaponId: 'dart', readyAt: 0 }
    castSpell(s, 'p', 0, 0.6)
    expect(drawCooldownLeft(s, p)).toBeCloseTo(DUEL_CONFIG.drawCooldownMs.attack * 0.75)
  })

  it('Khiên Dày gives shields one more charge; Đầu Bếp heals more; Ma Cà Rồng drains', () => {
    const s = game(['guard', 'chef', 'vampire'], 40)
    const p = f(s, 'p')
    p.cards[0] = { weaponId: 'star-shield', readyAt: 0 }
    castSpell(s, 'p', 0, 0.6)
    expect(p.held?.charges).toBe((getWeapon('star-shield').shield?.charges ?? 0) + 1)
    p.held = null
    p.drawReadyAt = 0
    p.cards[1] = { weaponId: 'banh-mi', readyAt: 0 }
    castSpell(s, 'p', 1, 0.6)
    const before = p.hp
    eat(s, 'p')
    expect(p.hp - before).toBeGreaterThan(getWeapon('banh-mi').heal ?? 0)
    const hpBefore = p.hp
    const dealt = fireballDamage(s)
    expect(p.hp - hpBefore).toBe(Math.round(Math.round(dealt * 0.15) * 1.5)) // chef boosts the drain too
  })

  it('a fighter can start a floor hurt', () => {
    expect(f(game([], 37), 'p').hp).toBe(37)
  })
})

describe('Leo Tháp: the climb', () => {
  it('floors get harder towards the boss', () => {
    const order = ['easy', 'normal', 'hard', 'nightmare']
    for (let i = 1; i < TOWER_FLOORS.length; i++) {
      expect(order.indexOf(TOWER_FLOORS[i].difficulty)).toBeGreaterThanOrEqual(order.indexOf(TOWER_FLOORS[i - 1].difficulty))
    }
  })

  it('clearing a floor heals a bit and goes up; the run ends at the top', () => {
    let run = newRun(1)
    run = clearFloor(run, 30)
    expect(run.floor).toBe(1)
    expect(run.hp).toBe(30 + FLOOR_HEAL)
    for (let i = 1; i < TOWER_FLOORS.length; i++) run = clearFloor(run, 100)
    expect(isTowerCleared(run)).toBe(true)
  })

  it('offers three different perks, never a one-off perk twice, and a heal when you are low', () => {
    let run = newRun(42)
    for (let floor = 0; floor < 6; floor++) {
      const offer = perkChoices(run)
      expect(new Set(offer).size).toBe(offer.length)
      expect(offer.length).toBe(3)
      for (const id of offer) {
        const perk = PERKS.find((p) => p.id === id)
        if (!perk?.stacks) expect(run.perks).not.toContain(id)
      }
      run = applyPerk(clearFloor(run, 50), offer[0])
    }
    const low = { ...newRun(3), hp: 20 }
    expect(perkChoices(low)).toContain('rest')
    expect(perkChoices(run)).toEqual(perkChoices(run)) // same offer on reload
  })

  it('Da Trâu raises max health', () => {
    const run = applyPerk(newRun(1), 'tough')
    expect(run.maxHp).toBe(125)
  })

  it('reads the saved best safely', () => {
    expect(readBest(null)).toBe(0)
    expect(readBest('abc')).toBe(0)
    expect(readBest('99')).toBe(TOWER_FLOORS.length)
    expect(readBest('3')).toBe(3)
  })
})
