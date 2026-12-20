import type { GameEvent } from '@/lib/games/doodle-duel/engine'
import {
  HAPTICS,
  HAPTIC_MIN_GAP_MS,
  HAPTIC_PRIORITY,
  HURT_HEAVY_DAMAGE,
  HURT_MEDIUM_DAMAGE,
  buzzCue,
  hapticAllowed,
  hapticFor,
  hurtPattern,
  newHapticGate,
  patternLength,
  recordHaptic,
  setHapticsEnabled,
} from '@/lib/games/doodle-duel/haptics'

const ctx = { me: 'me', myTeam: 0 }
const pos = { x: 0, y: 1, z: -2 }
const hit = (targetId: string, ownerId: string, damage: number): GameEvent => ({ type: 'hit', targetId, ownerId, weaponId: 'fireball', damage, status: null, pos })

describe('doodle-duel haptics — event → pattern', () => {
  it('my perfect block buzzes longer than a plain block; an opponent\'s is silent', () => {
    const pb = (fighterId: string): GameEvent => ({ type: 'perfect-block', fighterId, weaponId: 'fireball', shieldWeaponId: 'star-shield', pos })
    const mine = hapticFor(pb('me'), ctx)
    expect(mine?.pattern).toEqual(HAPTICS.perfectBlock)
    expect(patternLength(HAPTICS.perfectBlock)).toBeGreaterThan(patternLength(HAPTICS.blocked))
    expect(hapticFor(pb('opp'), ctx)).toBeNull()
  })

  it('getting hit buzzes harder for bigger damage', () => {
    const light = hapticFor(hit('me', 'opp', 4), ctx)
    const medium = hapticFor(hit('me', 'opp', HURT_MEDIUM_DAMAGE), ctx)
    const heavy = hapticFor(hit('me', 'opp', HURT_HEAVY_DAMAGE + 5), ctx)
    expect(light && medium && heavy).toBeTruthy()
    expect(patternLength(light!.pattern)).toBeLessThan(patternLength(medium!.pattern))
    expect(patternLength(medium!.pattern)).toBeLessThan(patternLength(heavy!.pattern))
    expect(heavy!.priority).toBe(HAPTIC_PRIORITY.hurt)
  })

  it('hurtPattern tiers follow the damage thresholds', () => {
    expect(hurtPattern(HURT_MEDIUM_DAMAGE - 1)).toEqual([...HAPTICS.hurtLight])
    expect(hurtPattern(HURT_MEDIUM_DAMAGE)).toEqual([...HAPTICS.hurtMedium])
    expect(hurtPattern(HURT_HEAVY_DAMAGE)).toEqual([...HAPTICS.hurtHeavy])
  })

  it('my hit landing is a short single tick; a 0-damage hit is silent', () => {
    const cue = hapticFor(hit('opp', 'me', 12), ctx)
    expect(cue).toEqual({ pattern: HAPTICS.landed, priority: HAPTIC_PRIORITY.tick })
    expect(typeof cue!.pattern).toBe('number')
    expect(patternLength(cue!.pattern)).toBeLessThanOrEqual(20)
    expect(hapticFor(hit('opp', 'me', 0), ctx)).toBeNull()
  })

  it("other fighters' hits don't buzz", () => {
    expect(hapticFor(hit('opp', 'opp2', 10), ctx)).toBeNull()
  })

  it('blocking is a double tick, only for my own block', () => {
    const mine = hapticFor({ type: 'blocked', targetId: 'me', weaponId: 'fireball', shieldWeaponId: 'shield', pos }, ctx)
    expect(Array.isArray(mine!.pattern) && mine!.pattern.length).toBe(3)
    expect(hapticFor({ type: 'blocked', targetId: 'opp', weaponId: 'fireball', shieldWeaponId: 'shield', pos }, ctx)).toBeNull()
  })

  it('a perfect draw is a tiny tick; a normal one is silent', () => {
    expect(hapticFor({ type: 'cast', fighterId: 'me', weaponId: 'fireball', quality: 0.9, perfect: true }, ctx)).toEqual({ pattern: HAPTICS.perfect, priority: HAPTIC_PRIORITY.tick })
    expect(hapticFor({ type: 'cast', fighterId: 'me', weaponId: 'fireball', quality: 0.6, perfect: false }, ctx)).toBeNull()
    expect(hapticFor({ type: 'cast', fighterId: 'opp', weaponId: 'fireball', quality: 0.9, perfect: true }, ctx)).toBeNull()
  })

  it('win, lose and draw have their own patterns at top priority', () => {
    const win = hapticFor({ type: 'game-over', winnerTeam: 0 }, ctx)
    const lose = hapticFor({ type: 'game-over', winnerTeam: 1 }, ctx)
    const draw = hapticFor({ type: 'game-over', winnerTeam: null }, ctx)
    expect(win!.pattern).toEqual([...HAPTICS.win])
    expect(lose!.pattern).toEqual([...HAPTICS.lose])
    expect(draw!.pattern).toEqual([...HAPTICS.draw])
    expect(win!.priority).toBe(HAPTIC_PRIORITY.result)
    // Team-relative: on team 1 the same event is a win.
    expect(hapticFor({ type: 'game-over', winnerTeam: 1 }, { me: 'me', myTeam: 1 })!.pattern).toEqual([...HAPTICS.win])
  })

  it('unrelated events stay silent', () => {
    expect(hapticFor({ type: 'fight-start' }, ctx)).toBeNull()
    expect(hapticFor({ type: 'miss', ownerId: 'me', weaponId: 'fireball', pos }, ctx)).toBeNull()
  })

  it('every pattern is short and non-negative', () => {
    for (const p of Object.values(HAPTICS)) {
      const parts = Array.isArray(p) ? p : [p]
      expect(parts.every((ms) => ms >= 0)).toBe(true)
      expect(patternLength(p)).toBeLessThanOrEqual(800)
    }
  })
})

describe('doodle-duel haptics — gate (no stacking)', () => {
  const tick = { pattern: 14, priority: HAPTIC_PRIORITY.tick }
  const hurt = { pattern: [90, 40, 170], priority: HAPTIC_PRIORITY.hurt }
  const result = { pattern: [220, 110, 320], priority: HAPTIC_PRIORITY.result }

  it('the first cue always plays', () => {
    expect(hapticAllowed(newHapticGate(), 0, HAPTIC_PRIORITY.tick)).toBe(true)
  })

  it(`drops a same-priority cue within ${HAPTIC_MIN_GAP_MS}ms, allows it after`, () => {
    const g = recordHaptic(newHapticGate(), 1000, tick)
    expect(hapticAllowed(g, 1000 + HAPTIC_MIN_GAP_MS - 1, tick.priority)).toBe(false)
    expect(hapticAllowed(g, 1000 + HAPTIC_MIN_GAP_MS, tick.priority)).toBe(true)
  })

  it('a more important cue cuts in at once', () => {
    const g = recordHaptic(newHapticGate(), 1000, tick)
    expect(hapticAllowed(g, 1010, HAPTIC_PRIORITY.hurt)).toBe(true)
  })

  it("a lesser cue never cuts off a stronger pattern that's still playing", () => {
    const g = recordHaptic(newHapticGate(), 1000, hurt)
    expect(hapticAllowed(g, 1000 + 200, tick.priority)).toBe(false)
    expect(hapticAllowed(g, 1000 + patternLength(hurt.pattern), tick.priority)).toBe(true)
    // The result pattern always wins.
    expect(hapticAllowed(g, 1005, result.priority)).toBe(true)
  })

  it('patternLength sums buzzes and pauses', () => {
    expect(patternLength(30)).toBe(30)
    expect(patternLength([10, 20, 30])).toBe(60)
  })
})

describe('doodle-duel haptics — runtime', () => {
  const nav = navigator as Navigator & { vibrate?: (p: VibratePattern) => boolean }
  const original = nav.vibrate

  afterEach(() => {
    if (original) Object.defineProperty(nav, 'vibrate', { value: original, configurable: true, writable: true })
    else delete (nav as { vibrate?: unknown }).vibrate
    setHapticsEnabled(true)
  })

  it('respects the Rung toggle and the device support', () => {
    const spy = jest.fn(() => true)
    Object.defineProperty(nav, 'vibrate', { value: spy, configurable: true, writable: true })
    setHapticsEnabled(false)
    expect(buzzCue({ pattern: 30, priority: HAPTIC_PRIORITY.result })).toBe(false)
    expect(spy).not.toHaveBeenCalled()
    setHapticsEnabled(true)
    expect(buzzCue({ pattern: 30, priority: HAPTIC_PRIORITY.result })).toBe(true)
    expect(spy).toHaveBeenCalledWith(30)
  })

  it('does nothing where vibration is missing', () => {
    delete (nav as { vibrate?: unknown }).vibrate
    setHapticsEnabled(true)
    expect(buzzCue({ pattern: 30, priority: HAPTIC_PRIORITY.result })).toBe(false)
  })
})
