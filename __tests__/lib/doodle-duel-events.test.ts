import { SEASON_EVENTS, eventDaysLeft, eventFor } from '@/lib/games/doodle-duel/events'
import { ARENA_BY_ID } from '@/lib/games/doodle-duel/arenas'
import { BOSS_BY_ID } from '@/lib/games/doodle-duel/boss'
import { WEAPONS } from '@/lib/games/doodle-duel/weapons'

const day = (m: number, d: number) => new Date(2026, m - 1, d, 12)

describe('doodle-duel season events', () => {
  it('the date picks the event, both ends included; quiet weeks have none', () => {
    expect(eventFor(day(12, 14))).toBeNull()
    expect(eventFor(day(12, 15))?.id).toBe('noel')
    expect(eventFor(day(12, 20))?.id).toBe('noel')
    expect(eventFor(day(12, 31))?.id).toBe('noel')
    expect(eventFor(day(1, 5))).toBeNull()
    expect(eventFor(day(2, 6))?.id).toBe('tet')
    expect(eventFor(day(9, 15))?.id).toBe('trung-thu')
    expect(eventFor(day(6, 1))).toBeNull()
  })

  it('counts the days left including today', () => {
    const noel = SEASON_EVENTS[0]
    expect(eventDaysLeft(noel, day(12, 31))).toBe(1)
    expect(eventDaysLeft(noel, day(12, 20))).toBe(12)
  })

  it('every event points at a real arena, boss and weapons; windows never overlap', () => {
    const ids = new Set(WEAPONS.map((w) => w.id))
    for (const e of SEASON_EVENTS) {
      expect(ARENA_BY_ID[e.arena]).toBeDefined()
      expect(BOSS_BY_ID[e.boss]).toBeDefined()
      for (const id of Object.keys(e.rules.weaponWeights ?? {})) expect(ids.has(id)).toBe(true)
    }
    for (let m = 1; m <= 12; m++)
      for (let d = 1; d <= 28; d++) {
        const k = m * 100 + d
        const on = SEASON_EVENTS.filter((e) => k >= e.from[0] * 100 + e.from[1] && k <= e.to[0] * 100 + e.to[1])
        expect(on.length).toBeLessThanOrEqual(1)
      }
  })
})
