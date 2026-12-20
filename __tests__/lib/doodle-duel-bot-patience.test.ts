import { BotBrain, DIFFICULTIES, SHIELD_WAIT_AFTER_MS, SHIELD_WAIT_MAX_MS, shieldFadeAt } from '@/lib/games/doodle-duel/bot'
import { getWindUp } from '@/lib/games/doodle-duel/telegraph'
import { COUNTDOWN_MS, GameEvent, GameState, castSpell, createGame, getFighter, step } from '@/lib/games/doodle-duel/engine'

// Only defensive items time out, so a patient bot can hold its attack until your shield fades.

function game(seed: number): GameState {
  const s = createGame({ seed, hazardsEnabled: false }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 105 },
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
  castSpell(s, id, 0, 0.7)
}
/** Time of the bot's first launch, running bot + engine for up to `ms`. */
function firstLaunch(s: GameState, bot: BotBrain, ms: number): number | null {
  for (let t = 0; t < ms; t += 16) {
    const ev: GameEvent[] = [...bot.update(s, 16), ...step(s, 16)]
    if (ev.some((e) => e.type === 'launch' && 'ownerId' in e && e.ownerId === 'b')) return s.time
  }
  return null
}

describe('doodle-duel bot patience (waits out your shield)', () => {
  const keep = DIFFICULTIES.hard.waitOutShield
  afterEach(() => {
    DIFFICULTIES.hard.waitOutShield = keep
  })

  it('a patient bot holds its dart until your shield fades, then throws just after', () => {
    DIFFICULTIES.hard.waitOutShield = 1
    const s = game(3)
    give(s, 'p', 'umbrella')
    const fade = shieldFadeAt(f(s, 'p'))
    expect(fade).not.toBeNull()
    // The bot was still drawing for a while: your shield has a few seconds left (≤ SHIELD_WAIT_MAX_MS).
    step(s, 2500)
    expect(fade! - s.time).toBeLessThanOrEqual(SHIELD_WAIT_MAX_MS)
    give(s, 'b', 'dart')
    const at = firstLaunch(s, new BotBrain('b', 'hard'), 9000)
    expect(at).not.toBeNull()
    expect(at!).toBeGreaterThanOrEqual(fade!)
    expect(at!).toBeLessThanOrEqual(fade! + SHIELD_WAIT_AFTER_MS[1] + 50)
  })

  it('a waiting bot flags its wind-up so the HUD can warn you', () => {
    DIFFICULTIES.hard.waitOutShield = 1
    const s = game(3)
    give(s, 'p', 'umbrella')
    step(s, 2500)
    give(s, 'b', 'dart')
    const bot = new BotBrain('b', 'hard')
    bot.update(s, 16)
    expect(getWindUp(s, 'b')?.waiting).toBe(true)
  })

  it('an impatient bot throws on its normal wind-up, shield or not', () => {
    DIFFICULTIES.hard.waitOutShield = 0
    const s = game(3)
    give(s, 'p', 'umbrella')
    const fade = shieldFadeAt(f(s, 'p'))!
    step(s, 2500)
    give(s, 'b', 'dart')
    const at = firstLaunch(s, new BotBrain('b', 'hard'), 9000)
    expect(at).not.toBeNull()
    expect(at!).toBeLessThan(fade)
  })

  it('if your shield goes early, a waiting bot attacks soon after', () => {
    DIFFICULTIES.hard.waitOutShield = 1
    const s = game(3)
    give(s, 'p', 'umbrella')
    const fade = shieldFadeAt(f(s, 'p'))!
    step(s, 2500)
    give(s, 'b', 'dart')
    const bot = new BotBrain('b', 'hard')
    for (let i = 0; i < 30; i++) {
      bot.update(s, 16)
      step(s, 16)
    }
    f(s, 'p').held = null // e.g. its last charge was used
    const at = firstLaunch(s, bot, 9000)
    expect(at).not.toBeNull()
    expect(at!).toBeLessThan(fade - 1000)
  })

  it('patience is difficulty data: easy never waits, harder bots wait more often', () => {
    expect(DIFFICULTIES.easy.waitOutShield).toBe(0)
    expect(DIFFICULTIES.normal.waitOutShield).toBeLessThan(DIFFICULTIES.hard.waitOutShield)
    expect(DIFFICULTIES.hard.waitOutShield).toBeLessThan(DIFFICULTIES.nightmare.waitOutShield)
  })
})
