import { COUNTDOWN_MS, GameEvent, createGame, step } from '@/lib/games/doodle-duel/engine'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { HAZARDS } from '@/lib/games/doodle-duel/hazards'
import { MUTATOR_BY_ID } from '@/lib/games/doodle-duel/daily'
import { SEASON_EVENTS } from '@/lib/games/doodle-duel/events'
import { FROST, frostClearedFraction, frostGrid, wipeFrost } from '@/lib/games/doodle-duel/frost'

describe('doodle-duel ❄️ Kính Đóng Băng', () => {
  it('starts fully frosted; wiping clears only cells near the hand', () => {
    const g = frostGrid(10, 10)
    expect(frostClearedFraction(g)).toBe(0)
    const n = wipeFrost(g, 50, 50, 10, 100, 100)
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThan(10)
    expect(g.cells[0]).toBe(1)
    expect(wipeFrost(g, 50, 50, 10, 100, 100)).toBe(0) // already clear
  })

  it('a sweep across the screen melts it, a single dab does not', () => {
    const w = 390, h = 600
    const dab = frostGrid()
    wipeFrost(dab, w / 2, h / 2, FROST.radius, w, h)
    expect(frostClearedFraction(dab)).toBeLessThan(FROST.clearAt)
    const sweep = frostGrid()
    for (let y = 0; y <= h; y += 30) for (let x = 0; x <= w; x += 30) wipeFrost(sweep, x, y, FROST.radius, w, h)
    expect(frostClearedFraction(sweep)).toBeGreaterThanOrEqual(FROST.clearAt)
  })

  it('is a real hazard brought by Kỷ Băng Hà and the Giáng Sinh event', () => {
    expect(MUTATOR_BY_ID['ice-age'].rules?.hazardPool).toEqual(['frost-glass'])
    expect(MUTATOR_BY_ID['ice-age'].hazards).toBe(true)
    const noel = SEASON_EVENTS.find((e) => e.id === 'noel')
    expect(noel?.rules.hazardPool).toEqual(['frost-glass'])
    expect(noel?.hazards).toBe(true)
    const s = createGame({ seed: 4, hazardsEnabled: true, rules: { hazardPool: ['frost-glass'] } }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    const ev: GameEvent[] = []
    const total = COUNTDOWN_MS + DUEL_CONFIG.hazards.firstMs + HAZARDS['frost-glass'].durationMs + 200
    for (let t = 0; t < total; t += 50) ev.push(...step(s, 50))
    expect(ev).toContainEqual({ type: 'hazard-start', hazard: 'frost-glass' })
    expect(ev).toContainEqual({ type: 'hazard-end', hazard: 'frost-glass' })
  })
})
