import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, drawCooldownFor, eat, getFighter, releaseBow, setHand, step, summon, throwHeld } from '@/lib/games/doodle-duel/engine'
import { add, v3 } from '@/lib/games/doodle-duel/vec'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

function newGame(): GameState {
  const s = createGame({ seed: 9, hazardsEnabled: false }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 200 },
  ])
  step(s, COUNTDOWN_MS)
  return s
}
const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}
function give(s: GameState, id: string, weaponId: string, quality = 0.6) {
  const x = f(s, id)
  x.cards[0] = { weaponId, readyAt: 0 }
  x.drawReadyAt = 0
  return castSpell(s, id, 0, quality)
}
function run(s: GameState, ms: number): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) out.push(...step(s, 16))
  return out
}
/** Raise b's shield right in the line between the fighters. */
function raiseShield(s: GameState, weaponId: string) {
  give(s, 'b', weaponId)
  const b = f(s, 'b')
  const shieldZ = b.body.z + b.forwardZ * 0.55
  setHand(s, 'b', v3(b.body.x, b.body.y, shieldZ), v3())
  return v3(b.body.x, b.body.y, shieldZ)
}
function shoot(s: GameState, weaponId: string, at: ReturnType<typeof v3>) {
  give(s, 'p', weaponId)
  const p = f(s, 'p')
  const spec = getWeapon(weaponId).projectile!
  if (getWeapon(weaponId).use === 'bow') return releaseBow(s, 'p', aimVelocity(p.hand, at, spec.speed, spec.gravity), 1)
  return throwHeld(s, 'p', aimVelocity(p.hand, at, spec.speed, spec.gravity), 1)
}

describe('doodle-duel weapon pack 3', () => {
  it('every new weapon is in the catalogue with a glyph', () => {
    for (const id of ['water-balloon', 'slingshot', 'magnet', 'lau-thai']) {
      const w = WEAPONS.find((x) => x.id === id)
      expect(w).toBeDefined()
      expect(w?.glyph).toBeTruthy()
    }
  })

  it('a water balloon soaks the target, slowing their next draw', () => {
    const s = newGame()
    const b = f(s, 'b')
    const before = drawCooldownFor(s, b, getWeapon('fireball'))
    shoot(s, 'water-balloon', b.body)
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'hit' && e.targetId === 'b')).toBe(true)
    expect(drawCooldownFor(s, b, getWeapon('fireball'))).toBeCloseTo(before * DUEL_CONFIG.soakedCooldown)
    run(s, getWeapon('water-balloon').projectile!.onHit!.durationMs + 200)
    expect(drawCooldownFor(s, b, getWeapon('fireball'))).toBeCloseTo(before)
  })

  it('lẩu Thái makes your hits sting harder for a while', () => {
    const plain = newGame()
    shoot(plain, 'dart', f(plain, 'b').body)
    run(plain, 2000)
    const base = 200 - f(plain, 'b').hp

    const s = newGame()
    give(s, 'p', 'lau-thai')
    eat(s, 'p')
    s.fighters.forEach((x) => { x.cards.forEach((c) => (c.readyAt = 0)) })
    shoot(s, 'dart', f(s, 'b').body)
    run(s, 2000)
    const spicy = 200 - f(s, 'b').hp
    expect(base).toBeGreaterThan(0)
    expect(spicy).toBeGreaterThanOrEqual(Math.round(base * DUEL_CONFIG.spicyDamage) - 1)
  })

  it('a slingshot pebble punches through a shield, using a charge, and still hits (weaker)', () => {
    const plain = newGame()
    shoot(plain, 'slingshot', f(plain, 'b').body)
    run(plain, 2000)
    const full = 200 - f(plain, 'b').hp

    const s = newGame()
    const at = raiseShield(s, 'star-shield')
    const charges = f(s, 'b').held!.charges
    shoot(s, 'slingshot', at)
    const ev = run(s, 2000)
    expect(ev.some((e) => e.type === 'pierced')).toBe(true)
    const b = f(s, 'b')
    if (b.held) expect(b.held.charges).toBe(charges - 1)
    const dealt = 200 - b.hp
    expect(dealt).toBeGreaterThan(0)
    expect(dealt).toBeLessThan(full)
  })

  it('a magnet catches a thrown weapon and puts it in your hand', () => {
    const s = newGame()
    const at = raiseShield(s, 'magnet')
    shoot(s, 'fireball', at)
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'caught' && e.fighterId === 'b')).toBe(true)
    expect(f(s, 'b').held?.weaponId).toBe('fireball')
    expect(f(s, 'b').hp).toBe(200)
  })

  it('a magnet stops a slingshot pebble instead of being pierced, without catching it', () => {
    const s = newGame()
    const at = raiseShield(s, 'magnet')
    shoot(s, 'slingshot', at)
    const ev = run(s, 2000)
    expect(ev.some((e) => e.type === 'pierced')).toBe(false)
    expect(ev.some((e) => e.type === 'caught')).toBe(false)
    expect(f(s, 'b').hp).toBe(200)
  })

  it('a magnet does not catch creature shots', () => {
    const s = newGame()
    give(s, 'p', 'hornets')
    summon(s, 'p')
    const at = raiseShield(s, 'magnet')
    void at
    const ev = run(s, 4000)
    expect(ev.some((e) => e.type === 'caught')).toBe(false)
  })

  it('a caught weapon can be thrown straight back', () => {
    const s = newGame()
    const at = raiseShield(s, 'magnet')
    shoot(s, 'fireball', at)
    run(s, 2500)
    const b = f(s, 'b')
    const p = f(s, 'p')
    const spec = getWeapon('fireball').projectile!
    throwHeld(s, 'b', aimVelocity(b.hand, add(p.body, v3()), spec.speed, spec.gravity), 1)
    const hp = p.hp
    run(s, 2500)
    expect(p.hp).toBeLessThan(hp)
  })
})
