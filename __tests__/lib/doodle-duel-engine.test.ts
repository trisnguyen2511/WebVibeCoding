import {
  GameState,
  HAND_SIZE,
  castCard,
  createGame,
  getFighter,
  step,
  GameEvent,
} from '@/lib/games/doodle-duel/engine'
import { BotBrain } from '@/lib/games/doodle-duel/bot'
import { areConfusable } from '@/lib/games/doodle-duel/glyphs'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

function newGame(seed = 1, hazards = false): GameState {
  const s = createGame({ seed, hazardsEnabled: hazards }, [
    { id: 'me', name: 'Me', avatar: '🫵', team: 0, isBot: false },
    { id: 'bot', name: 'Bot', avatar: '🤖', team: 1, isBot: true },
  ])
  step(s, 3000) // finish the countdown
  return s
}

/** Force a specific weapon into slot 0 of a fighter. */
function give(s: GameState, id: string, weaponId: string, slot = 0) {
  getFighter(s, id)!.hand[slot] = { weaponId, readyAt: 0 }
}

function runFor(s: GameState, ms: number): GameEvent[] {
  const events: GameEvent[] = []
  for (let t = 0; t < ms; t += 50) events.push(...step(s, 50))
  return events
}

describe('doodle-duel engine', () => {
  it('starts with a countdown then fights', () => {
    const s = createGame({ seed: 1, hazardsEnabled: false }, [
      { id: 'a', name: 'A', avatar: 'a', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: 'b', team: 1, isBot: true },
    ])
    expect(s.phase).toBe('countdown')
    expect(step(s, 3000)).toEqual([{ type: 'fight-start' }])
    expect(s.phase).toBe('fight')
  })

  it('deals readable hands: 4 cards, distinct non-confusable glyphs, always an offensive card', () => {
    for (let seed = 1; seed < 200; seed++) {
      const s = newGame(seed)
      for (const f of s.fighters) {
        expect(f.hand).toHaveLength(HAND_SIZE)
        const ws = f.hand.map((c) => getWeapon(c.weaponId))
        const glyphs = ws.map((w) => w.glyph)
        expect(new Set(glyphs).size).toBe(HAND_SIZE)
        for (let i = 0; i < glyphs.length; i++)
          for (let j = i + 1; j < glyphs.length; j++) expect(areConfusable(glyphs[i], glyphs[j])).toBe(false)
        expect(ws.some((w) => w.category === 'attack' || w.category === 'chaos')).toBe(true)
      }
    }
  })

  it('an attack travels, then hits for quality-scaled damage', () => {
    const s = newGame()
    give(s, 'me', 'bow')
    const ev = castCard(s, 'me', 0, { quality: 1 })
    expect(ev.map((e) => e.type)).toEqual(['cast', 'launch'])
    expect(getFighter(s, 'bot')!.hp).toBe(getFighter(s, 'bot')!.maxHp)
    const later = runFor(s, 1100)
    const hit = later.find((e) => e.type === 'hit')
    expect(hit).toMatchObject({ type: 'hit', targetId: 'bot', damage: Math.round(13 * 1.2) })
  })

  it('the used slot spins and gets a new card', () => {
    const s = newGame()
    give(s, 'me', 'dart')
    castCard(s, 'me', 0, { quality: 0.5 })
    expect(castCard(s, 'me', 0, { quality: 0.5 })).toEqual([{ type: 'fizzle', fighterId: 'me', reason: 'not-ready' }])
    runFor(s, 1000)
    expect(getFighter(s, 'me')!.hand[0].readyAt).toBeLessThanOrEqual(s.time)
  })

  it('a shield blocks a projectile', () => {
    const s = newGame()
    give(s, 'bot', 'star-shield')
    castCard(s, 'bot', 0, { quality: 1 })
    give(s, 'me', 'dart')
    castCard(s, 'me', 0, { quality: 1 })
    const ev = runFor(s, 800)
    expect(ev.some((e) => e.type === 'blocked')).toBe(true)
    expect(getFighter(s, 'bot')!.hp).toBe(getFighter(s, 'bot')!.maxHp)
  })

  it('the frying pan reflects an attack back to its owner', () => {
    const s = newGame()
    give(s, 'bot', 'frying-pan')
    castCard(s, 'bot', 0, { quality: 1 })
    give(s, 'me', 'bow')
    castCard(s, 'me', 0, { quality: 1 })
    const ev = runFor(s, 2000)
    expect(ev.some((e) => e.type === 'reflected')).toBe(true)
    expect(ev.find((e) => e.type === 'hit')).toMatchObject({ targetId: 'me' })
  })

  it('the umbrella does not stop melee claws', () => {
    const s = newGame()
    give(s, 'bot', 'umbrella')
    castCard(s, 'bot', 0, { quality: 1 })
    give(s, 'me', 'claws')
    castCard(s, 'me', 0, { quality: 1 })
    const ev = runFor(s, 700)
    expect(ev.some((e) => e.type === 'hit' && e.targetId === 'bot')).toBe(true)
  })

  it('the homing flip-flop cannot be dodged by the conical hat', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = newGame(seed)
      give(s, 'bot', 'conical-hat')
      castCard(s, 'bot', 0, { quality: 1 })
      give(s, 'me', 'flip-flop')
      castCard(s, 'me', 0, { quality: 1 })
      const ev = runFor(s, 1100)
      expect(ev.some((e) => e.type === 'dodged')).toBe(false)
      expect(ev.some((e) => e.type === 'hit' && e.targetId === 'bot')).toBe(true)
    }
  })

  it('a stunned fighter cannot cast', () => {
    const s = newGame()
    give(s, 'me', 'thunder-hammer')
    castCard(s, 'me', 0, { quality: 1 })
    runFor(s, 1600)
    expect(getFighter(s, 'bot')!.status.stun).toBeGreaterThan(s.time)
    expect(castCard(s, 'bot', 1, { quality: 1 })).toEqual([{ type: 'fizzle', fighterId: 'bot', reason: 'stunned' }])
  })

  it('healing never exceeds max HP', () => {
    const s = newGame()
    give(s, 'me', 'banh-mi')
    const ev = castCard(s, 'me', 0, { quality: 1 })
    expect(ev.find((e) => e.type === 'heal')).toMatchObject({ amount: 0 })
    expect(getFighter(s, 'me')!.hp).toBe(getFighter(s, 'me')!.maxHp)
  })

  it('aim 0 (opponent off-screen) means the shot misses', () => {
    const s = newGame()
    give(s, 'me', 'dart')
    castCard(s, 'me', 0, { quality: 1, aim: 0 })
    const ev = runFor(s, 800)
    expect(ev.some((e) => e.type === 'miss')).toBe(true)
    expect(getFighter(s, 'bot')!.hp).toBe(getFighter(s, 'bot')!.maxHp)
  })

  it('a KO ends the match with the right winner', () => {
    const s = newGame()
    getFighter(s, 'bot')!.hp = 5
    give(s, 'me', 'dart')
    castCard(s, 'me', 0, { quality: 1 })
    const ev = runFor(s, 800)
    expect(ev.some((e) => e.type === 'ko' && e.fighterId === 'bot')).toBe(true)
    expect(s.phase).toBe('over')
    expect(s.winnerTeam).toBe(0)
  })

  it('every weapon can be cast without throwing', () => {
    for (const w of WEAPONS) {
      const s = newGame(7)
      give(s, 'me', w.id)
      expect(() => castCard(s, 'me', 0, { quality: 0.7 })).not.toThrow()
      expect(() => runFor(s, 2000)).not.toThrow()
    }
  })

  it('hazards start and end on their own when enabled', () => {
    const s = newGame(3, true)
    const ev = runFor(s, 40000)
    expect(ev.some((e) => e.type === 'hazard-start')).toBe(true)
    expect(ev.some((e) => e.type === 'hazard-end')).toBe(true)
  })

  it('is deterministic for a given seed', () => {
    const a = newGame(99)
    const b = newGame(99)
    expect(a.fighters.map((f) => f.hand)).toEqual(b.fighters.map((f) => f.hand))
  })
})

describe('doodle-duel bot', () => {
  it('beats a player who does nothing, on every difficulty', () => {
    for (const d of ['easy', 'normal', 'hard', 'nightmare'] as const) {
      const s = newGame(11)
      const bot = new BotBrain('bot', d)
      for (let t = 0; t < 180000 && s.phase !== 'over'; t += 50) {
        step(s, 50)
        bot.update(s)
      }
      expect(s.phase).toBe('over')
      expect(s.winnerTeam).toBe(1)
    }
  })

  it('two bots can finish a match against each other, with hazards on', () => {
    const s = createGame({ seed: 5, hazardsEnabled: true }, [
      { id: 'a', name: 'A', avatar: 'a', team: 0, isBot: true },
      { id: 'b', name: 'B', avatar: 'b', team: 1, isBot: true },
    ])
    const a = new BotBrain('a', 'hard')
    const b = new BotBrain('b', 'normal')
    for (let t = 0; t < 600000 && s.phase !== 'over'; t += 50) {
      step(s, 50)
      a.update(s)
      b.update(s)
    }
    expect(s.phase).toBe('over')
  })
})
