import {
  CRIT_DAMAGE,
  damageStyle,
  fizzleHint,
  heartbeatIntervalMs,
  HEARTBEAT,
  lowHpDanger,
  placeFloater,
  toastAllowed,
  TOAST_REPEAT_MS,
} from '@/lib/games/doodle-duel/feel'

describe('doodle-duel feel — damage numbers', () => {
  it('grows with damage and flags crits', () => {
    const small = damageStyle(3, false)
    const mid = damageStyle(10, false)
    const big = damageStyle(CRIT_DAMAGE, false)
    expect(small.size).toBeLessThan(mid.size)
    expect(mid.size).toBeLessThan(big.size)
    expect(small.crit).toBe(false)
    expect(big.crit).toBe(true)
    expect(big.text).toBe(`-${CRIT_DAMAGE}!`)
    expect(mid.text).toBe('-10')
  })

  it('caps the size so a huge hit still fits on a phone', () => {
    expect(damageStyle(999, true).size).toBeLessThanOrEqual(60)
    expect(damageStyle(14, true).size).toBeLessThanOrEqual(44)
  })

  it('colours damage taken differently from damage dealt', () => {
    expect(damageStyle(20, true).color).not.toBe(damageStyle(20, false).color)
  })
})

describe('doodle-duel feel — floater placement', () => {
  it('keeps a lone floater where it was asked', () => {
    expect(placeFloater([], 200, 300, 30, 0)).toBe(300)
  })

  it('pushes a second floater above an overlapping one', () => {
    const y = placeFloater([{ x: 200, y: 300, size: 40, born: 0 }], 205, 300, 40, 100)
    expect(y).toBeLessThan(300 - 30)
  })

  it('ignores old floaters and far-away ones', () => {
    expect(placeFloater([{ x: 200, y: 300, size: 40, born: 0 }], 200, 300, 40, 2000)).toBe(300)
    expect(placeFloater([{ x: 20, y: 300, size: 20, born: 0 }], 360, 300, 20, 10)).toBe(300)
  })

  it('never goes above the top limit', () => {
    expect(placeFloater([{ x: 200, y: 90, size: 40, born: 0 }], 200, 90, 40, 10, 80)).toBe(80)
  })
})

describe('doodle-duel feel — toast throttle', () => {
  it('blocks the same key inside the window and allows it after', () => {
    const last: Record<string, number> = {}
    expect(toastAllowed(last, 'a', 1000)).toBe(true)
    expect(toastAllowed(last, 'a', 1000 + TOAST_REPEAT_MS - 1)).toBe(false)
    expect(toastAllowed(last, 'b', 1001)).toBe(true)
    expect(toastAllowed(last, 'a', 1000 + TOAST_REPEAT_MS)).toBe(true)
  })
})

describe('doodle-duel feel — low HP danger', () => {
  it('is 0 at or above 25% and when dead', () => {
    expect(lowHpDanger(25, 100)).toBe(0)
    expect(lowHpDanger(80, 100)).toBe(0)
    expect(lowHpDanger(0, 100)).toBe(0)
    expect(lowHpDanger(5, 0)).toBe(0)
  })

  it('rises as HP drops', () => {
    expect(lowHpDanger(24, 100)).toBeGreaterThan(0)
    expect(lowHpDanger(5, 100)).toBeGreaterThan(lowHpDanger(20, 100))
    expect(lowHpDanger(1, 100)).toBeLessThanOrEqual(1)
  })

  it('heart beats faster with more danger', () => {
    expect(heartbeatIntervalMs(1)).toBeLessThan(heartbeatIntervalMs(0.1))
    expect(heartbeatIntervalMs(1)).toBeGreaterThanOrEqual(500)
    expect(HEARTBEAT.length).toBeGreaterThan(0)
    for (const n of HEARTBEAT) expect(n.vol).toBeLessThanOrEqual(0.4)
  })
})

describe('doodle-duel feel — fizzle hints', () => {
  it('says why each fizzle happened', () => {
    expect(fizzleHint('stunned')).toMatch(/choáng/)
    expect(fizzleHint('cooldown', { cooldownMs: 1234 })).toContain('1.2s')
    expect(fizzleHint('not-ready', { nextCardMs: 800 })).toContain('0.8s')
    expect(fizzleHint('unrecognized', { closest: '🔥 Cầu lửa' })).toContain('🔥 Cầu lửa')
    expect(fizzleHint('unrecognized')).toMatch(/Không nhận ra/)
    expect(fizzleHint('busy')).toBeTruthy()
    expect(fizzleHint('not-fighting')).toBeTruthy()
  })
})
