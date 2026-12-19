import { BotBrain } from '@/lib/games/doodle-duel/bot'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  drawCooldownFor,
  eat,
  getFighter,
  hasStatus,
  setHand,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { FUSIONS, WEAPONS, fusionOf, fusionPartners, getWeapon } from '@/lib/games/doodle-duel/weapons'

function newGame(seed = 9): GameState {
  const s = createGame({ seed, hazardsEnabled: false }, [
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
function give(s: GameState, id: string, weaponId: string, quality = 0.6, slot = 0) {
  const x = f(s, id)
  x.cards[slot] = { weaponId, readyAt: 0 }
  x.drawReadyAt = 0
  return castSpell(s, id, slot, quality)
}
function run(s: GameState, ms: number): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) out.push(...step(s, 16))
  return out
}

describe('doodle-duel Hợp Thể (fusion)', () => {
  it('fusionOf works in either order and only for real recipes', () => {
    for (const w of FUSIONS) {
      const [a, b] = w.fusion
      expect(fusionOf(a, b)).toBe(w.id)
      expect(fusionOf(b, a)).toBe(w.id)
      expect(fusionOf(a, a)).toBeNull()
    }
    expect(fusionOf('dart', 'pho-bo')).toBeNull()
    expect(fusionOf('fire-arrow', 'fireball')).toBeNull()
  })

  it('every recipe uses dealable weapons and has the glyph of one of its parts', () => {
    const dealable = new Set(WEAPONS.map((w) => w.id))
    for (const w of FUSIONS) {
      expect(dealable.has(w.fusion[0])).toBe(true)
      expect(dealable.has(w.fusion[1])).toBe(true)
      expect(dealable.has(w.id)).toBe(false)
      expect([getWeapon(w.fusion[0]).glyph, getWeapon(w.fusion[1]).glyph]).toContain(w.glyph)
      expect(getWeapon(w.id).id).toBe(w.id)
    }
    expect(fusionPartners('fireball').map((x) => x.result).sort()).toEqual(['fire-arrow', 'steam-bomb'])
  })

  it('drawing the partner while holding a weapon fuses them', () => {
    const s = newGame()
    give(s, 'p', 'bow', 0.4)
    const ev = give(s, 'p', 'fireball', 0.9, 1)
    expect(f(s, 'p').held?.weaponId).toBe('fire-arrow')
    expect(ev).toContainEqual({ type: 'fused', fighterId: 'p', from: ['bow', 'fireball'], weaponId: 'fire-arrow' })
    expect(ev.find((e) => e.type === 'cast')).toMatchObject({ weaponId: 'fire-arrow' })
  })

  it('a fused weapon keeps the better of the two drawings', () => {
    const s = newGame()
    give(s, 'p', 'pho-bo', 0.9)
    give(s, 'p', 'lau-thai', 0.3, 1)
    expect(f(s, 'p').held).toMatchObject({ weaponId: 'hotpot-deluxe', quality: 0.9 })
  })

  it('drawing something else while holding just replaces the weapon', () => {
    const s = newGame()
    give(s, 'p', 'bow')
    const ev = give(s, 'p', 'dart', 0.6, 1)
    expect(f(s, 'p').held?.weaponId).toBe('dart')
    expect(ev.some((e) => e.type === 'fused')).toBe(false)
  })

  it('fusions are never dealt as cards', () => {
    const ids = new Set(FUSIONS.map((w) => w.id))
    for (let seed = 1; seed <= 15; seed++) {
      const s = newGame(seed)
      for (let i = 0; i < 40; i++) {
        give(s, 'p', 'dart', 0.6, i % 4)
        for (const c of f(s, 'p').cards) expect(ids.has(c.weaponId)).toBe(false)
      }
    }
  })

  it('a fusion hits harder than either of its parts', () => {
    for (const w of FUSIONS) {
      const power = (id: string) => {
        const x = getWeapon(id)
        // A gun's power is its whole magazine.
        const shot = x.projectile ? x.projectile.damage * (x.use === 'gun' ? x.ammo ?? 1 : 1) : undefined
        // A healing cat's power is everything it can heal.
        const cat = x.creature?.guardHeal ? (x.creature.guardHeal * x.creature.lifeMs) / x.creature.fireEveryMs : undefined
        // A summon's power is everything it can throw before it leaves.
        const thrower = x.creature && !x.creature.guardHeal ? (x.creature.fire.damage * x.creature.lifeMs) / x.creature.fireEveryMs : undefined
        return shot ?? cat ?? thrower ?? x.ground?.damage ?? x.heal ?? (x.shield ? x.shield.charges * x.shield.durationMs : 0)
      }
      expect(power(w.id)).toBeGreaterThan(Math.max(power(w.fusion[0]), power(w.fusion[1])) - 1e-9)
    }
  })

  it('a steam bomb soaks the target', () => {
    const s = newGame()
    give(s, 'p', 'fireball')
    give(s, 'p', 'water-balloon', 0.6, 1)
    const b = f(s, 'b')
    const before = drawCooldownFor(s, b, getWeapon('fireball'))
    const p = f(s, 'p')
    const spec = getWeapon('steam-bomb').projectile!
    throwHeld(s, 'p', aimVelocity(p.hand, b.body, spec.speed, spec.gravity), 1)
    run(s, 2500)
    expect(b.hp).toBeLessThan(200)
    expect(drawCooldownFor(s, b, getWeapon('fireball'))).toBeCloseTo(before * DUEL_CONFIG.soakedCooldown)
  })

  it('the magnet pan catches a thrown weapon', () => {
    const s = newGame()
    give(s, 'b', 'frying-pan')
    give(s, 'b', 'magnet', 0.6, 1)
    const b = f(s, 'b')
    expect(b.held?.weaponId).toBe('magnet-pan')
    const shieldZ = b.body.z + b.forwardZ * 0.55
    setHand(s, 'b', v3(b.body.x, b.body.y, shieldZ), v3())
    give(s, 'p', 'fireball')
    const p = f(s, 'p')
    const spec = getWeapon('fireball').projectile!
    throwHeld(s, 'p', aimVelocity(p.hand, v3(b.body.x, b.body.y, shieldZ), spec.speed, spec.gravity), 1)
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'caught' && e.fighterId === 'b')).toBe(true)
    expect(b.hp).toBe(200)
  })

  it('the deluxe hotpot heals more and makes you spicy', () => {
    const s = newGame()
    const p = f(s, 'p')
    p.hp = 40
    give(s, 'p', 'pho-bo')
    give(s, 'p', 'lau-thai', 0.6, 1)
    eat(s, 'p')
    expect(p.hp).toBeGreaterThanOrEqual(40 + getWeapon('pho-bo').heal!)
    expect(hasStatus(s, p, 'spicy')).toBe(true)
  })

  it('bots fuse by the same rules when they hold a partner', () => {
    let fused = 0
    for (let seed = 1; seed <= 12; seed++) {
      const s = newGame(seed)
      const brain = new BotBrain('b', 'nightmare')
      give(s, 'b', 'bow')
      const b = f(s, 'b')
      b.cards[1] = { weaponId: 'fireball', readyAt: 0 }
      b.drawReadyAt = s.time + 500
      for (let t = 0; t < 6000; t += 50) {
        const ev = [...step(s, 50), ...brain.update(s, 50)]
        if (ev.some((e) => e.type === 'fused' && e.fighterId === 'b')) {
          fused++
          break
        }
      }
    }
    expect(fused).toBeGreaterThanOrEqual(8)
  })

  it('a practice deck deals only the picked weapons, so a recipe can be drilled', () => {
    const deck = Object.fromEntries(WEAPONS.map((w) => [w.id, w.id === 'bow' || w.id === 'fireball' ? 1 : 0]))
    const s = createGame({ seed: 4, hazardsEnabled: false }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false, deck },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    step(s, COUNTDOWN_MS)
    const p = f(s, 'p')
    for (let i = 0; i < 30; i++) {
      p.drawReadyAt = 0
      p.cards.forEach((c) => (c.readyAt = 0))
      castSpell(s, 'p', i % 4, 0.6)
      for (const c of p.cards.filter((_, k) => k === i % 4)) expect(['bow', 'fireball']).toContain(c.weaponId)
    }
  })

  it('Tết recipes: cat + lì xì → Mèo Phát Lộc, fireworks + lì xì → Pháo Lì Xì', () => {
    expect(fusionOf('lucky-cat', 'li-xi')).toBe('cat-fortune')
    expect(fusionOf('li-xi', 'fireworks')).toBe('firecracker')
    const s = newGame()
    give(s, 'p', 'li-xi', 0.5)
    give(s, 'p', 'lucky-cat', 0.8, 1)
    expect(f(s, 'p').held?.weaponId).toBe('cat-fortune')
    const cat = getWeapon('cat-fortune').creature!
    const base = getWeapon('lucky-cat').creature!
    expect(cat.guardHeal!).toBeGreaterThan(base.guardHeal!)
    expect(cat.hp).toBeGreaterThan(base.hp)
    const fc = getWeapon('firecracker').projectile!.split!
    const fw = getWeapon('fireworks').projectile!.split!
    expect(fc.count * fc.damage).toBeGreaterThan(fw.count * fw.damage)
  })
})
