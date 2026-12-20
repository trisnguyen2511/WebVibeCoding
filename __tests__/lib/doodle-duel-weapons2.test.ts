import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, eat, getFighter, setHand, step, summon, throwHeld } from '@/lib/games/doodle-duel/engine'
import { add, v3 } from '@/lib/games/doodle-duel/vec'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

function newGame(): GameState {
  const s = createGame({ seed: 5, hazardsEnabled: false }, [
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
function throwAt(s: GameState, from: string, to: string, offset = v3()) {
  const spec = getWeapon(f(s, from).held!.weaponId).projectile!
  return throwHeld(s, from, aimVelocity(f(s, from).hand, add(f(s, to).body, offset), spec.speed, spec.gravity), 1)
}

describe('doodle-duel weapon pack 2', () => {
  it('every new weapon is in the catalogue with a use and a glyph', () => {
    for (const id of ['fireworks', 'non-la', 'mam-tom', 'magic-mirror', 'pho-bo', 'hornets']) {
      const w = WEAPONS.find((x) => x.id === id)
      expect(w).toBeDefined()
      expect(w?.glyph).toBeTruthy()
    }
  })

  it('fireworks burst into sparks mid-flight, and the sparks still hurt', () => {
    const s = newGame()
    give(s, 'p', 'fireworks')
    throwAt(s, 'p', 'b')
    const spec = getWeapon('fireworks').projectile!
    const ev = run(s, spec.split!.afterMs + 40)
    expect(ev.some((e) => e.type === 'burst')).toBe(true)
    expect(s.projectiles.filter((p) => p.spark)).toHaveLength(spec.split!.count)
    const hp = f(s, 'b').hp
    const later = run(s, 2000)
    expect(later.filter((e) => e.type === 'hit').length).toBeGreaterThanOrEqual(1)
    expect(f(s, 'b').hp).toBeLessThan(hp)
  })

  it('a straw hat that misses flies back into your hand', () => {
    const s = newGame()
    give(s, 'p', 'non-la', 0.8)
    // Way off to the side: even homing can't save it.
    const p = f(s, 'p')
    throwHeld(s, 'p', v3(14, 2, -3), 1)
    expect(p.held).toBeNull()
    const ev = run(s, 3000)
    expect(ev.some((e) => e.type === 'returned' && e.fighterId === 'p')).toBe(true)
    expect(p.held?.weaponId).toBe('non-la')
    expect(p.held?.quality).toBeCloseTo(0.8)
  })

  it('the magic mirror sends an attack back without swinging', () => {
    const s = newGame()
    give(s, 'b', 'magic-mirror')
    const b = f(s, 'b')
    b.held!.since -= DUEL_CONFIG.shield.perfectWindowMs + 1 // raised long ago: a plain block, not a perfect one
    give(s, 'p', 'dart')
    const p = f(s, 'p')
    // Hold the mirror right in the dart's path.
    const shieldZ = b.body.z + b.forwardZ * 0.55
    setHand(s, 'b', v3(b.body.x, b.body.y, shieldZ), v3())
    const spec = getWeapon('dart').projectile!
    throwHeld(s, 'p', aimVelocity(p.hand, v3(b.body.x, b.body.y, shieldZ), spec.speed, 0), 1)
    const hp = p.hp
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'reflected')).toBe(true)
    expect(p.hp).toBeLessThan(hp)
    expect(b.held).toBeNull() // one charge
  })

  it('phở heals a little now and more over the next seconds', () => {
    const s = newGame()
    const p = f(s, 'p')
    p.hp = 50
    give(s, 'p', 'pho-bo', 0.6)
    eat(s, 'p')
    const right = p.hp
    expect(right).toBeGreaterThan(50)
    run(s, 5200)
    const total = 5000 / DUEL_CONFIG.regen.everyMs
    expect(p.hp - right).toBeGreaterThanOrEqual((total - 1) * DUEL_CONFIG.regen.perTick)
    const done = p.hp
    run(s, 2000)
    expect(p.hp).toBe(done)
  })

  it('hornets sting often but go down from a single hit', () => {
    const s = newGame()
    give(s, 'p', 'hornets')
    summon(s, 'p')
    const ev = run(s, 4000)
    expect(ev.filter((e) => e.type === 'creature-fire').length).toBeGreaterThanOrEqual(3)
    const c = s.creatures[0]
    expect(c.hp).toBeLessThanOrEqual(getWeapon('fireball').projectile!.damage)
  })

  it('a burst of sparks landing together adds only one combo stack', () => {
    const s = newGame()
    give(s, 'p', 'fireworks')
    throwAt(s, 'p', 'b')
    run(s, 3000)
    expect(f(s, 'p').combo).toBe(1)
  })
})
