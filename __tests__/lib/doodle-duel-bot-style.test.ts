import { BotBrain, DIFFICULTIES, DIFFICULTY_ORDER, Difficulty, QuipMoment } from '@/lib/games/doodle-duel/bot'
import { COUNTDOWN_MS, GameState, aimVelocity, castSpell, createGame, getFighter, step, throwHeld } from '@/lib/games/doodle-duel/engine'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

function game(seed: number, d: Difficulty): GameState {
  const s = createGame({ seed, hazardsEnabled: false }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: DIFFICULTIES[d].maxHp },
  ])
  step(s, COUNTDOWN_MS)
  return s
}
const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}
/** Run until the bot announces what it's drawing; returns that weapon id. */
function firstIntent(s: GameState, bot: BotBrain): string | null {
  for (let i = 0; i < 400; i++) {
    bot.update(s, 16)
    const it = f(s, 'b').intent
    if (it) return it.weaponId
    step(s, 16)
  }
  return null
}
function hand(s: GameState, ids: string[]) {
  f(s, 'b').cards = ids.map((weaponId) => ({ weaponId, readyAt: 0 }))
}

describe('doodle-duel bot styles', () => {
  it('every bot has a style title and lines for every moment', () => {
    const moments: QuipMoment[] = ['start', 'hurt', 'low', 'win', 'lose', 'perfect']
    for (const d of DIFFICULTY_ORDER) {
      const st = DIFFICULTIES[d].style
      expect(st.title.length).toBeGreaterThan(0)
      for (const m of moments) expect(st.quips[m].length).toBeGreaterThan(0)
      expect(st.eatBelow).toBeGreaterThan(0)
      expect(st.eatBelow).toBeLessThan(1)
    }
  })

  it('the lazy bot eats early, the robot does not', () => {
    const eatsAt = (d: Difficulty) => {
      let eats = 0
      for (let seed = 1; seed <= 20; seed++) {
        const s = game(seed, d)
        hand(s, ['banh-mi', 'fireball', 'star-shield', 'dart'])
        f(s, 'b').hp = Math.round(f(s, 'b').maxHp * 0.6)
        if (firstIntent(s, new BotBrain('b', d)) === 'banh-mi') eats++
      }
      return eats
    }
    expect(eatsAt('easy')).toBeGreaterThan(8)
    expect(eatsAt('normal')).toBe(0)
  })

  it('the robot favours the water gun', () => {
    let gun = 0
    for (let seed = 1; seed <= 200; seed++) {
      const s = game(seed, 'normal')
      hand(s, ['water-gun', 'dart', 'star-shield', 'banh-mi'])
      if (firstIntent(s, new BotBrain('b', 'normal')) === 'water-gun') gun++
    }
    // 20% of the time it takes the hardest hitter (the dart); otherwise gun 3 : 1.2 dart ≈ 57%.
    // Without a style it would be about 40%.
    expect(gun).toBeGreaterThan(96)
  })

  it('the nightmare bot answers an attack with a reflecting shield when it has one', () => {
    let reflect = 0
    let tries = 0
    for (let seed = 1; seed <= 20; seed++) {
      const s = game(seed, 'nightmare')
      hand(s, ['star-shield', 'frying-pan', 'banh-mi', 'milk-tea'])
      const p = f(s, 'p')
      p.cards[0] = { weaponId: 'fireball', readyAt: 0 }
      p.drawReadyAt = 0
      castSpell(s, 'p', 0, 0.8)
      const spec = getWeapon('fireball').projectile
      if (!spec) throw new Error('no projectile')
      throwHeld(s, 'p', aimVelocity(p.hand, f(s, 'b').body, spec.speed, spec.gravity), 1)
      step(s, 16)
      const pick = firstIntent(s, new BotBrain('b', 'nightmare'))
      if (pick === 'star-shield' || pick === 'frying-pan') {
        tries++
        if (pick === 'frying-pan') reflect++
      }
    }
    expect(tries).toBeGreaterThan(10)
    expect(reflect).toBe(tries)
  })
})
