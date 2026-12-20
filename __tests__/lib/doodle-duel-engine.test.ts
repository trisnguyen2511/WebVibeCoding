import { BotBrain, DIFFICULTIES, DIFFICULTY_ORDER, Difficulty } from '@/lib/games/doodle-duel/bot'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  dealWeaponId,
  eat,
  fireShot,
  getFighter,
  heldLifetimeMs,
  isSlotReady,
  releaseBow,
  setBeam,
  setHand,
  slam,
  slash,
  step,
  summon,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { areConfusable } from '@/lib/games/doodle-duel/glyphs'
import { add, sub, v3 } from '@/lib/games/doodle-duel/vec'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

function newGame(seed = 1, hazards = false, botHp?: number): GameState {
  const s = createGame({ seed, hazardsEnabled: hazards }, [
    { id: 'p', name: 'Bạn', avatar: '🧑', team: 0, isBot: false },
    { id: 'b', name: 'Bot', avatar: '🤖', team: 1, isBot: true, maxHp: botHp },
  ])
  step(s, COUNTDOWN_MS)
  expect(s.phase).toBe('fight')
  return s
}

/** Force a weapon into a fighter's hand (as if they drew it perfectly). */
function give(s: GameState, id: string, weaponId: string, quality = 0.6): GameEvent[] {
  const f = getFighter(s, id)
  if (!f) throw new Error('no fighter')
  f.cards[0] = { weaponId, readyAt: 0 }
  f.drawReadyAt = 0
  return castSpell(s, id, 0, quality)
}

function run(s: GameState, ms: number, each?: () => void): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) {
    out.push(...step(s, 16))
    each?.()
  }
  return out
}

/** The shield in f's hand went up long ago: blocks with it are plain, not perfect. */
function age(f: { held: { since: number } | null }) {
  if (f.held) f.held.since -= DUEL_CONFIG.shield.perfectWindowMs + 1
}

const fighter = (s: GameState, id: string) => {
  const f = getFighter(s, id)
  if (!f) throw new Error('no fighter')
  return f
}

describe('doodle-duel engine: drawing and the card hand', () => {
  it('casting puts the weapon in your hand and re-deals the card', () => {
    const s = newGame()
    const ev = give(s, 'p', 'fireball')
    expect(ev[0]).toMatchObject({ type: 'cast', weaponId: 'fireball' })
    const p = fighter(s, 'p')
    expect(p.held?.weaponId).toBe('fireball')
    expect(isSlotReady(s, p.cards[0])).toBe(false)
    run(s, DUEL_CONFIG.spinMs + 20)
    expect(isSlotReady(s, p.cards[0])).toBe(true)
  })

  it('cannot cast during the countdown', () => {
    const s = createGame({ seed: 1, hazardsEnabled: false }, [
      { id: 'p', name: 'A', avatar: 'a', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: 'b', team: 1, isBot: true },
    ])
    expect(castSpell(s, 'p', 0, 1)[0]).toMatchObject({ type: 'fizzle', reason: 'not-fighting' })
  })

  it('always deals a readable hand: no shared or look-alike glyphs, at least one attack', () => {
    for (let seed = 1; seed < 200; seed++) {
      const s = newGame(seed)
      const p = fighter(s, 'p')
      for (let i = 0; i < 20; i++) {
        const slot = i % 4
        p.cards[slot].weaponId = dealWeaponId(s, p, slot)
        const ws = p.cards.map((c) => getWeapon(c.weaponId))
        expect(ws.some((w) => w.category === 'attack' || w.category === 'summon')).toBe(true)
        for (let a = 0; a < ws.length; a++)
          for (let b = a + 1; b < ws.length; b++) {
            expect(ws[a].glyph).not.toBe(ws[b].glyph)
            expect(areConfusable(ws[a].glyph, ws[b].glyph)).toBe(false)
          }
      }
    }
  })

  it('attacks, food and summons stay in your hand until used — they never time out', () => {
    for (const id of ['dart', 'water-gun', 'laser-glasses', 'banh-mi', 'paper-dragon']) {
      const s = newGame()
      give(s, 'p', id)
      expect(fighter(s, 'p').held?.expiresAt).toBeNull()
      const ev = run(s, 30000)
      expect(ev.some((e) => e.type === 'held-expired')).toBe(false)
      expect(fighter(s, 'p').held?.weaponId).toBe(id)
    }
  })

  it('defensive items fade after their duration (longer for a cleaner drawing)', () => {
    const w = getWeapon('star-shield')
    const low = heldLifetimeMs(w, 0)
    const high = heldLifetimeMs(w, 1)
    expect(low).not.toBeNull()
    expect(high!).toBeGreaterThan(low!)
    for (const sw of WEAPONS.filter((x) => x.category === 'defense')) expect(heldLifetimeMs(sw, 0.7)).not.toBeNull()
    for (const aw of WEAPONS.filter((x) => x.category !== 'defense')) expect(heldLifetimeMs(aw, 0.7)).toBeNull()
  })
})

describe('doodle-duel engine: 3D physics', () => {
  it('an aimed throw flies and hits the opponent', () => {
    const s = newGame()
    give(s, 'p', 'fireball')
    const p = fighter(s, 'p')
    const b = fighter(s, 'b')
    const spec = getWeapon('fireball').projectile
    if (!spec) throw new Error()
    expect(throwHeld(s, 'p', aimVelocity(p.hand, b.body, spec.speed, spec.gravity))[0].type).toBe('launch')
    expect(p.held).toBeNull()
    const ev = run(s, 2000)
    const hit = ev.find((e) => e.type === 'hit')
    expect(hit).toMatchObject({ targetId: 'b', weaponId: 'fireball' })
    expect(b.hp).toBeLessThan(b.maxHp)
  })

  it('you can keep an attack and wait out the shield: it fades, your held dart does not', () => {
    const s = newGame()
    give(s, 'b', 'star-shield', 0.6)
    give(s, 'p', 'dart')
    const p = fighter(s, 'p')
    const b = fighter(s, 'b')
    const ev = run(s, 9000)
    expect(ev.some((e) => e.type === 'held-expired' && e.fighterId === 'b')).toBe(true)
    expect(b.held).toBeNull()
    expect(p.held?.weaponId).toBe('dart')
    throwHeld(s, 'p', aimVelocity(p.hand, b.body, 26, 0))
    expect(run(s, 1500).some((e) => e.type === 'hit' && e.targetId === 'b')).toBe(true)
  })

  it('a throw aimed wide misses', () => {
    const s = newGame()
    give(s, 'p', 'dart')
    const p = fighter(s, 'p')
    const b = fighter(s, 'b')
    throwHeld(s, 'p', aimVelocity(p.hand, add(b.body, v3(3, 0, 0)), 26, 0))
    const ev = run(s, 2000)
    expect(ev.some((e) => e.type === 'miss')).toBe(true)
    expect(b.hp).toBe(b.maxHp)
  })

  it('a shield held in the path blocks; moved away it does not', () => {
    for (const placeShield of [true, false]) {
      const s = newGame()
      give(s, 'p', 'dart')
      give(s, 'b', 'star-shield')
      const p = fighter(s, 'p')
      const b = fighter(s, 'b')
      age(b)
      const shieldZ = b.body.z + 0.55
      const v = aimVelocity(p.hand, b.body, 26, 0)
      // Where the dart crosses the shield plane:
      const t = (shieldZ - p.hand.z) / v.z
      const cross = v3(p.hand.x + v.x * t, p.hand.y + v.y * t, shieldZ)
      setHand(s, 'b', placeShield ? cross : add(cross, v3(1.5, 0, 0)), v3())
      throwHeld(s, 'p', v)
      const ev = run(s, 1500)
      if (placeShield) {
        expect(ev.some((e) => e.type === 'blocked')).toBe(true)
        expect(b.hp).toBe(b.maxHp)
        expect(b.held?.charges).toBe(getWeapon('star-shield').shield?.charges ? 2 : 0)
      } else {
        expect(ev.some((e) => e.type === 'hit')).toBe(true)
      }
    }
  })

  it('a big projectile is stopped by a shield held close in front of the face (regression)', () => {
    const s = newGame()
    give(s, 'b', 'durian')
    give(s, 'p', 'star-shield')
    const p = fighter(s, 'p')
    const b = fighter(s, 'b')
    age(p)
    const spec = getWeapon('durian').projectile
    if (!spec) throw new Error()
    const v = aimVelocity(b.hand, p.body, spec.speed, spec.gravity)
    // Shield right where the durian will arrive, 0.6 m in front of the eyes.
    const z = p.body.z - 0.6
    let pos = { ...b.hand }
    let vel = { ...v }
    for (let i = 0; i < 2000 && pos.z < z; i++) {
      vel = { ...vel, y: vel.y - 9.8 * spec.gravity * 0.002 }
      pos = { x: pos.x + vel.x * 0.002, y: pos.y + vel.y * 0.002, z: pos.z + vel.z * 0.002 }
    }
    setHand(s, 'p', v3(pos.x, pos.y, z), v3())
    throwHeld(s, 'b', v)
    const ev = run(s, 2000)
    expect(ev.some((e) => e.type === 'blocked')).toBe(true)
    expect(p.hp).toBe(p.maxHp)
  })

  it('a frying pan reflects only when swung', () => {
    for (const swing of [true, false]) {
      const s = newGame()
      give(s, 'b', 'dart')
      give(s, 'p', 'frying-pan')
      const p = fighter(s, 'p')
      const b = fighter(s, 'b')
      age(p)
      const v = aimVelocity(b.hand, p.body, 26, 0)
      const panZ = p.body.z - 0.5
      const t = (panZ - b.hand.z) / v.z
      setHand(s, 'p', v3(b.hand.x + v.x * t, b.hand.y + v.y * t, panZ), swing ? v3(0, 0, -3) : v3())
      throwHeld(s, 'b', v)
      const ev = run(s, 2500)
      if (swing) {
        expect(ev.some((e) => e.type === 'reflected')).toBe(true)
        expect(ev.some((e) => e.type === 'hit' && e.targetId === 'b')).toBe(true)
      } else {
        expect(ev.some((e) => e.type === 'blocked')).toBe(true)
        expect(b.hp).toBe(b.maxHp)
      }
      expect(p.hp).toBe(p.maxHp)
    }
  })

  it('a ground shockwave is only stopped by a lowered shield, and it stuns', () => {
    for (const low of [true, false]) {
      const s = newGame()
      give(s, 'b', 'thunder-hammer')
      give(s, 'p', 'umbrella')
      const p = fighter(s, 'p')
      setHand(s, 'p', v3(0, low ? p.body.y - 0.5 : p.body.y, p.body.z - 0.5), v3())
      expect(slam(s, 'b', p.body.x)[0].type).toBe('launch')
      const ev = run(s, 2500)
      if (low) {
        expect(ev.some((e) => e.type === 'blocked')).toBe(true)
        expect(p.hp).toBe(p.maxHp)
      } else {
        expect(ev.some((e) => e.type === 'status' && e.status === 'stun')).toBe(true)
        expect(p.held).toBeNull() // stun knocks the weapon out of your hand
      }
    }
  })

  it('a shockwave in the wrong lane misses', () => {
    const s = newGame()
    give(s, 'b', 'thunder-hammer')
    slam(s, 'b', 2.5)
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'miss')).toBe(true)
  })

  it('projectiles flying at each other cancel out', () => {
    const s = newGame()
    give(s, 'p', 'fireball')
    give(s, 'b', 'fireball')
    const p = fighter(s, 'p')
    const b = fighter(s, 'b')
    setHand(s, 'b', v3(p.hand.x, p.hand.y, b.body.z + 0.5), v3())
    throwHeld(s, 'p', v3(0, 0, -15))
    throwHeld(s, 'b', v3(0, 0, 15))
    const ev = run(s, 1500)
    expect(ev.some((e) => e.type === 'intercept')).toBe(true)
    expect(p.hp).toBe(p.maxHp)
    expect(b.hp).toBe(b.maxHp)
  })

  it('a water gun fires its ammo then is used up', () => {
    const s = newGame()
    give(s, 'p', 'water-gun')
    const p = fighter(s, 'p')
    const b = fighter(s, 'b')
    const ammo = getWeapon('water-gun').ammo ?? 0
    for (let i = 0; i < ammo; i++) expect(fireShot(s, 'p', aimVelocity(p.hand, b.body, 24, 0.1))).toHaveLength(1)
    expect(p.held).toBeNull()
    expect(fireShot(s, 'p', v3(0, 0, -20))).toHaveLength(0)
  })

  it('a fully drawn bow hits harder than a half-drawn one', () => {
    const dmg = (charge: number) => {
      const s = newGame()
      give(s, 'p', 'bow', 1)
      const p = fighter(s, 'p')
      const b = fighter(s, 'b')
      releaseBow(s, 'p', aimVelocity(p.hand, b.body, 30, getWeapon('bow').projectile?.gravity ?? 0), charge)
      run(s, 1500)
      return b.maxHp - b.hp
    }
    expect(dmg(1)).toBeGreaterThan(dmg(0.3))
    expect(dmg(0.3)).toBeGreaterThan(0)
  })

  it('claws send several waves', () => {
    const s = newGame()
    give(s, 'p', 'claws')
    const p = fighter(s, 'p')
    const b = fighter(s, 'b')
    const vs = [-0.5, 0, 0.5].map((o) => aimVelocity(p.hand, add(b.body, v3(o, 0, 0)), 20, 0))
    expect(slash(s, 'p', vs)).toHaveLength(3)
    expect(s.projectiles).toHaveLength(3)
  })

  it('a laser beam on target does damage over time; a shield blocks it', () => {
    for (const shielded of [false, true]) {
      const s = newGame()
      give(s, 'p', 'laser-glasses')
      const b = fighter(s, 'b')
      if (shielded) {
        give(s, 'b', 'star-shield')
        setHand(s, 'b', v3(0, b.body.y, b.body.z + 0.55), v3())
      }
      const origin = v3(0, b.body.y, -0.3)
      setBeam(s, 'p', true, origin, sub(b.body, origin))
      run(s, 2200)
      if (shielded) expect(b.hp).toBe(b.maxHp)
      else expect(b.hp).toBeLessThan(b.maxHp - 10)
    }
  })

  it('eating heals and milk tea gives haste', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    p.hp = 50
    give(s, 'p', 'banh-mi')
    const eaten = eat(s, 'p')
    // First the 'eaten' event (the UI plays that food's own sound), then the heal.
    expect(eaten[0]).toEqual({ type: 'eaten', fighterId: 'p', weaponId: 'banh-mi' })
    expect(eaten[1]).toMatchObject({ type: 'heal' })
    expect(p.hp).toBeGreaterThan(60)
    give(s, 'p', 'milk-tea')
    const ev = eat(s, 'p')
    expect(ev.some((e) => e.type === 'status' && e.status === 'haste')).toBe(true)
  })

  it('a summoned dragon flies over, shoots the enemy, and can be shot down', () => {
    const s = newGame()
    give(s, 'p', 'paper-dragon', 1)
    expect(summon(s, 'p')[0].type).toBe('summon')
    expect(s.creatures).toHaveLength(1)
    const b = fighter(s, 'b')
    const ev = run(s, 5000)
    expect(ev.some((e) => e.type === 'creature-fire')).toBe(true)
    expect(b.hp).toBeLessThan(b.maxHp)

    // The bot shoots it down with darts.
    const c = s.creatures[0]
    expect(c).toBeDefined()
    for (let i = 0; i < 4 && s.creatures.length; i++) {
      give(s, 'b', 'dart')
      throwHeld(s, 'b', aimVelocity(fighter(s, 'b').hand, s.creatures[0].pos, 26, 0))
      run(s, 600)
    }
    expect(s.creatures).toHaveLength(0)
  })

  it('a stunned fighter cannot cast', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    p.status.stun = s.time + 1000
    expect(castSpell(s, 'p', 0, 1)[0]).toMatchObject({ type: 'fizzle', reason: 'stunned' })
  })

  it('KO ends the match', () => {
    const s = newGame()
    fighter(s, 'b').hp = 5
    give(s, 'p', 'fireball', 1)
    const p = fighter(s, 'p')
    throwHeld(s, 'p', aimVelocity(p.hand, fighter(s, 'b').body, 15, 0.15))
    const ev = run(s, 2000)
    expect(ev.some((e) => e.type === 'ko')).toBe(true)
    expect(s.phase).toBe('over')
    expect(s.winnerTeam).toBe(0)
  })

  it('is deterministic for a seed', () => {
    const play = () => {
      const s = newGame(42, true)
      const bot = new BotBrain('b', 'hard')
      for (let i = 0; i < 3000 && s.phase !== 'over'; i++) {
        step(s, 16)
        bot.update(s, 16)
      }
      return JSON.stringify(s)
    }
    expect(play()).toBe(play())
  })

  it('hazards come and go', () => {
    const s = newGame(3, true)
    const ev = run(s, 60_000)
    expect(ev.some((e) => e.type === 'hazard-start')).toBe(true)
    expect(ev.some((e) => e.type === 'hazard-end')).toBe(true)
  })
})

describe('doodle-duel bot', () => {
  function vsIdle(difficulty: Difficulty, seed: number): { s: GameState; ms: number } {
    const s = newGame(seed, false, DIFFICULTIES[difficulty].maxHp)
    const bot = new BotBrain('b', difficulty)
    let ms = 0
    while (s.phase !== 'over' && ms < 240_000) {
      step(s, 16)
      bot.update(s, 16)
      ms += 16
    }
    return { s, ms }
  }

  it.each(DIFFICULTY_ORDER)('%s bot beats a player who does nothing', (d) => {
    const { s } = vsIdle(d, 7)
    expect(s.phase).toBe('over')
    expect(s.winnerTeam).toBe(1)
  })

  it('harder bots kill faster (median over seeds)', () => {
    const median = (d: Difficulty) => {
      const t = [1, 2, 3, 4, 5].map((seed) => vsIdle(d, seed).ms).sort((a, b) => a - b)
      return t[2]
    }
    const times = DIFFICULTY_ORDER.map(median)
    expect(times[0]).toBeGreaterThan(times[3])
    expect(times[1]).toBeGreaterThan(times[3])
  })

  it('telegraphs what it is drawing before the weapon appears', () => {
    const s = newGame(5)
    const bot = new BotBrain('b', 'normal')
    const b = fighter(s, 'b')
    let sawIntent = false
    for (let i = 0; i < 600 && !b.held; i++) {
      step(s, 16)
      bot.update(s, 16)
      if (b.intent) sawIntent = true
    }
    expect(sawIntent).toBe(true)
  })

  it('raises its shield into the path of an incoming throw', () => {
    let blocks = 0
    for (let seed = 1; seed <= 10; seed++) {
      const s = newGame(seed)
      const bot = new BotBrain('b', 'nightmare')
      give(s, 'b', 'star-shield')
      const b = fighter(s, 'b')
      const p = fighter(s, 'p')
      const hp = b.hp
      give(s, 'p', 'dart')
      throwHeld(s, 'p', aimVelocity(p.hand, b.body, 14, 0))
      for (let i = 0; i < 120; i++) {
        step(s, 16)
        bot.update(s, 16)
      }
      if (b.hp === hp) blocks++
    }
    expect(blocks).toBeGreaterThanOrEqual(5)
  })

  it('bot vs bot finishes', () => {
    const s = newGame(11, true)
    const a = new BotBrain('p', 'hard')
    const b = new BotBrain('b', 'hard')
    for (let i = 0; i < 30_000 && s.phase !== 'over'; i++) {
      step(s, 16)
      a.update(s, 16)
      b.update(s, 16)
    }
    expect(s.phase).toBe('over')
  })
})

