import { BotBrain, DIFFICULTIES, DIFFICULTY_ORDER, Difficulty, MIN_WIND_UP_MS } from '@/lib/games/doodle-duel/bot'
import { COUNTDOWN_MS, GameState, castSpell, createGame, getFighter, step } from '@/lib/games/doodle-duel/engine'
import { RELEASE_DELAY_MS, WindUp, getWindUp, setWindUp, threatTone, windUpLeftMs, windUpProgress } from '@/lib/games/doodle-duel/telegraph'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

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
/** Put `weaponId` in the bot's hand. */
function holding(s: GameState, weaponId: string) {
  f(s, 'b').cards = [0, 1, 2, 3].map(() => ({ weaponId, readyAt: 0 }))
  castSpell(s, 'b', 0, 0.8)
  expect(f(s, 'b').held?.weaponId).toBe(weaponId)
  // Nothing in the other slots can fuse with it or tempt the bot away.
  f(s, 'b').cards = [0, 1, 2, 3].map(() => ({ weaponId: 'dart', readyAt: s.time + 60000 }))
}
const botShots = (s: GameState) => s.projectiles.filter((p) => p.ownerId === 'b').length

/** Runs until the bot's first projectile leaves its hand; reports the wind-up it showed and when the shot came. */
function windUpThenRelease(s: GameState, bot: BotBrain): { w: WindUp | null; firedAt: number | null; seenUntil: number } {
  let w: WindUp | null = null
  let seenUntil = -1
  for (let i = 0; i < 300; i++) {
    bot.update(s, 16)
    if (botShots(s) > 0) return { w, firedAt: s.time, seenUntil }
    const cur = getWindUp(s, 'b')
    if (cur) {
      w = w ?? { ...cur }
      seenUntil = s.time
    }
    step(s, 16)
  }
  return { w, firedAt: null, seenUntil }
}

describe('doodle-duel wind-up telegraph', () => {
  it('lead time is data: long on easy, short on nightmare, never below the floor', () => {
    let prevMin = Infinity
    for (const d of DIFFICULTY_ORDER) {
      const [lo, hi] = DIFFICULTIES[d].windUpMs
      expect(lo).toBeGreaterThanOrEqual(MIN_WIND_UP_MS)
      expect(hi).toBeGreaterThanOrEqual(lo)
      expect(lo).toBeLessThanOrEqual(prevMin)
      prevMin = lo
    }
    expect(DIFFICULTIES.easy.windUpMs[0]).toBeGreaterThanOrEqual(700)
    expect(DIFFICULTIES.normal.windUpMs[0]).toBeGreaterThanOrEqual(600)
    expect(DIFFICULTIES.nightmare.windUpMs[0]).toBeLessThan(DIFFICULTIES.easy.windUpMs[0])
  })

  it('attacks are warm, shields / food are calm', () => {
    expect(threatTone(getWeapon('fireball'))).toBe('attack')
    expect(threatTone(getWeapon('star-shield'))).toBe('calm')
    expect(threatTone(getWeapon('banh-mi'))).toBe('calm')
    for (const w of WEAPONS) if (w.category === 'summon') expect(threatTone(w)).toBe('attack')
  })

  it('progress runs 0 → 1 and clamps', () => {
    const w: WindUp = { weaponId: 'fireball', use: 'throw', tone: 'attack', heldSince: 0, startedAt: 1000, releaseAt: 1600 }
    expect(windUpProgress(w, 900)).toBe(0)
    expect(windUpProgress(w, 1300)).toBeCloseTo(0.5)
    expect(windUpProgress(w, 2000)).toBe(1)
    expect(windUpLeftMs(w, 1450)).toBe(150)
    expect(windUpLeftMs(w, 5000)).toBe(0)
  })

  it('wind-ups are kept per game and per fighter', () => {
    const a = game(1, 'easy')
    const b = game(2, 'easy')
    const w: WindUp = { weaponId: 'dart', use: 'throw', tone: 'attack', heldSince: 0, startedAt: 0, releaseAt: 500 }
    setWindUp(a, 'b', w)
    expect(getWindUp(a, 'b')).toEqual(w)
    expect(getWindUp(a, 'p')).toBeNull()
    expect(getWindUp(b, 'b')).toBeNull()
    setWindUp(a, 'b', null)
    expect(getWindUp(a, 'b')).toBeNull()
  })

  it.each(DIFFICULTY_ORDER)('%s: the bot shows its throw before it comes out, for its whole wind-up', (d) => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = game(seed, d)
      holding(s, 'fireball')
      const { w, firedAt, seenUntil } = windUpThenRelease(s, new BotBrain('b', d))
      expect(w).not.toBeNull()
      expect(firedAt).not.toBeNull()
      if (!w || firedAt === null) return
      expect(w.tone).toBe('attack')
      expect(w.weaponId).toBe('fireball')
      const lead = w.releaseAt - w.startedAt
      expect(lead).toBeGreaterThanOrEqual(DIFFICULTIES[d].windUpMs[0])
      expect(lead).toBeLessThanOrEqual(DIFFICULTIES[d].windUpMs[1])
      // It doesn't throw early, and the telegraph stays up until the throw.
      expect(firedAt).toBeGreaterThanOrEqual(w.releaseAt)
      expect(firedAt - w.startedAt).toBeGreaterThanOrEqual(MIN_WIND_UP_MS)
      expect(seenUntil).toBeGreaterThanOrEqual(w.releaseAt - 32)
      // Once it's out, the telegraph is gone.
      expect(getWindUp(s, 'b')).toBeNull()
    }
  })

  it('a bow telegraphs its string pull too', () => {
    const s = game(3, 'nightmare')
    holding(s, 'bow')
    const { w, firedAt } = windUpThenRelease(s, new BotBrain('b', 'nightmare'))
    expect(w?.use).toBe('bow')
    expect(firedAt).not.toBeNull()
    if (!w) return
    expect(w.releaseAt - w.startedAt).toBeGreaterThanOrEqual(DIFFICULTIES.nightmare.windUpMs[0] + RELEASE_DELAY_MS.bow)
  })

  it('a shield is raised at once, with no wind-up', () => {
    const s = game(4, 'normal')
    holding(s, 'star-shield')
    const bot = new BotBrain('b', 'normal')
    for (let i = 0; i < 40; i++) {
      bot.update(s, 16)
      expect(getWindUp(s, 'b')).toBeNull()
      step(s, 16)
    }
  })

  it('a stunned bot drops its telegraph', () => {
    const s = game(5, 'easy')
    holding(s, 'fireball')
    const bot = new BotBrain('b', 'easy')
    bot.update(s, 16)
    expect(getWindUp(s, 'b')).not.toBeNull()
    f(s, 'b').status.stun = s.time + 2000
    bot.update(s, 16)
    expect(getWindUp(s, 'b')).toBeNull()
  })
})
