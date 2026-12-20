// Đỡ hoàn hảo (perfect block) and bots that read the telegraph to raise a shield in time.

import { BotBrain, DIFFICULTIES, Difficulty, DifficultySpec, MIN_WIND_UP_MS } from '@/lib/games/doodle-duel/bot'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  getFighter,
  isPerfectBlock,
  setHand,
  setIntent,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

function newGame(): GameState {
  const s = createGame({ seed: 3, hazardsEnabled: false }, [
    { id: 'p', name: 'Bạn', avatar: '🧑', team: 0, isBot: false },
    { id: 'b', name: 'Bot', avatar: '🤖', team: 1, isBot: true },
  ])
  step(s, COUNTDOWN_MS)
  return s
}

const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}

function give(s: GameState, id: string, weaponId: string) {
  const x = f(s, id)
  x.cards[0] = { weaponId, readyAt: 0 }
  x.drawReadyAt = 0
  return castSpell(s, id, 0, 0.6)
}

function run(s: GameState, ms: number): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) out.push(...step(s, 16))
  return out
}

/** The bot throws a dart at p, whose star shield sits right in its path. */
function dartIntoShield(s: GameState) {
  give(s, 'b', 'dart')
  const p = f(s, 'p')
  const b = f(s, 'b')
  const v = aimVelocity(b.hand, p.body, getWeapon('dart').projectile?.speed ?? 26, 0)
  const z = p.body.z - 0.55
  const t = (z - b.hand.z) / v.z
  setHand(s, 'p', v3(b.hand.x + v.x * t, b.hand.y + v.y * t, z), v3())
  throwHeld(s, 'b', v)
  return s.projectiles[s.projectiles.length - 1].damage
}

describe('doodle-duel perfect block', () => {
  it('a shield raised just before the hit: free, the attack goes back harder, the drawing cooldown ends', () => {
    const s = newGame()
    give(s, 'p', 'star-shield')
    const p = f(s, 'p')
    const charges = p.held?.charges
    expect(p.drawReadyAt).toBeGreaterThan(s.time)
    const dmg = dartIntoShield(s)
    const ev = run(s, 2500)
    const perfect = ev.find((e) => e.type === 'perfect-block')
    expect(perfect).toMatchObject({ type: 'perfect-block', fighterId: 'p', weaponId: 'dart', shieldWeaponId: 'star-shield' })
    expect(ev.some((e) => e.type === 'reflected' && e.targetId === 'p')).toBe(true)
    expect(ev.some((e) => e.type === 'blocked')).toBe(false)
    expect(p.held?.charges).toBe(charges)
    expect(p.drawReadyAt).toBeLessThanOrEqual(s.time)
    expect(p.hp).toBe(p.maxHp)
    const back = ev.find((e) => e.type === 'hit' && e.targetId === 'b')
    expect(back && back.type === 'hit' && back.damage).toBe(Math.round(dmg * DUEL_CONFIG.shield.perfectReflectDamage))
  })

  it('a shield held up all along gives a plain block that costs a hit', () => {
    const s = newGame()
    give(s, 'p', 'star-shield')
    const p = f(s, 'p')
    run(s, DUEL_CONFIG.shield.perfectWindowMs + 50)
    expect(p.held && isPerfectBlock(s, p.held)).toBe(false)
    const charges = p.held?.charges ?? 0
    dartIntoShield(s)
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'perfect-block')).toBe(false)
    expect(ev.some((e) => e.type === 'blocked' && e.targetId === 'p')).toBe(true)
    expect(p.held?.charges).toBe(charges - 1)
  })

  it('the window is data, measured from the moment the shield appears', () => {
    const s = newGame()
    give(s, 'p', 'umbrella')
    const held = f(s, 'p').held
    if (!held) throw new Error()
    expect(isPerfectBlock(s, held)).toBe(true)
    run(s, DUEL_CONFIG.shield.perfectWindowMs - 40)
    expect(isPerfectBlock(s, held)).toBe(true)
    run(s, 80)
    expect(isPerfectBlock(s, held)).toBe(false)
  })
})

describe('doodle-duel bots read the telegraph', () => {
  const spec = (readWindUp: number): Difficulty => {
    const id = `test-read-${readWindUp}` as Difficulty
    ;(DIFFICULTIES as Record<string, DifficultySpec>)[id] = { ...DIFFICULTIES.normal, readWindUp, reactDelayMs: 100, strafeSpeed: 0, dodge: 0 }
    return id
  }

  /** p starts drawing a coconut (its intent shows); returns when it would land on the bot after the quickest wind-up. */
  function telegraph(s: GameState): number {
    const b = f(s, 'b')
    b.cards = [
      { weaponId: 'star-shield', readyAt: 0 },
      { weaponId: 'fireball', readyAt: 0 },
      { weaponId: 'fireball', readyAt: 0 },
      { weaponId: 'fireball', readyAt: 0 },
    ]
    const castAt = s.time + 2600
    // Already visible for a moment when the bot looks up from its last move.
    setIntent(s, 'p', { weaponId: 'coconut', startedAt: s.time - 500, castAt })
    const flight = (1000 * DUEL_CONFIG.world.arenaLength) / (getWeapon('coconut').projectile?.speed ?? 11)
    return castAt + MIN_WIND_UP_MS + flight
  }

  function play(s: GameState, brain: BotBrain, ms: number): GameEvent[] {
    const out: GameEvent[] = []
    for (let t = 0; t < ms; t += 50) out.push(...step(s, 50), ...brain.update(s, 50))
    return out
  }

  it('a reading bot answers an attack glyph with a shield that comes up just before it lands', () => {
    const s = newGame()
    const brain = new BotBrain('b', spec(1))
    const impact = telegraph(s)
    const ev = play(s, brain, impact - s.time)
    const cast = ev.find((e) => e.type === 'cast' && e.fighterId === 'b')
    expect(cast && cast.type === 'cast' && getWeapon(cast.weaponId).category).toBe('defense')
    const held = f(s, 'b').held
    expect(held && getWeapon(held.weaponId).use).toBe('shield')
    // Not raised way too early: it waited for the right moment instead of drawing at once.
    expect(held && impact - held.since).toBeLessThan(1600)
  })

  it('a bot that does not read attacks instead', () => {
    const s = newGame()
    const brain = new BotBrain('b', spec(0))
    const impact = telegraph(s)
    const ev = play(s, brain, impact - s.time)
    const cast = ev.find((e) => e.type === 'cast' && e.fighterId === 'b')
    expect(cast && cast.type === 'cast' && cast.weaponId).toBe('fireball')
  })

  it('reading the telegraph is difficulty data: harder bots read more often', () => {
    const r = ['easy', 'normal', 'hard', 'nightmare'].map((d) => DIFFICULTIES[d as Difficulty].readWindUp)
    for (let i = 1; i < r.length; i++) expect(r[i]).toBeGreaterThan(r[i - 1])
    expect(r[0]).toBeGreaterThan(0)
    expect(r[r.length - 1]).toBeLessThanOrEqual(0.6)
  })
})
