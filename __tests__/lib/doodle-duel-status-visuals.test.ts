import { createGame } from '@/lib/games/doodle-duel/engine'
import {
  STATUS_FX,
  STATUS_FX_FADE_MS,
  STATUS_FX_MIN_SCALE,
  STATUS_FX_ORDER,
  activeStatusFx,
  statusFxStrength,
} from '@/lib/games/doodle-duel/status-visuals'
import type { StatusId } from '@/lib/games/doodle-duel/weapons'

describe('doodle-duel status visuals', () => {
  it('gives every status its own distinct visual', () => {
    const ids = Object.keys(STATUS_FX) as StatusId[]
    expect([...STATUS_FX_ORDER].sort()).toEqual([...ids].sort())
    expect(new Set(Object.values(STATUS_FX)).size).toBe(ids.length)
    expect(STATUS_FX.stun).toBe('stars')
    expect(STATUS_FX.chill).toBe('frost')
    expect(STATUS_FX.soaked).toBe('drips')
    expect(STATUS_FX.stink).toBe('fumes')
    expect(STATUS_FX.spicy).toBe('flames')
  })

  it('covers every status a fighter can carry', () => {
    const s = createGame({ seed: 1, hazardsEnabled: false }, [
      { id: 'p', name: 'Bạn', avatar: '🧑', team: 0, isBot: false },
      { id: 'b', name: 'Bot', avatar: '🤖', team: 1, isBot: true },
    ])
    const f = s.fighters[1]
    expect(Object.keys(f.status).sort()).toEqual([...STATUS_FX_ORDER].sort())
  })

  it('shows exactly while the status runs (same rule as hasStatus)', () => {
    expect(statusFxStrength(0, 0)).toBe(0)
    expect(statusFxStrength(undefined, 100)).toBe(0)
    expect(statusFxStrength(1000, 1000)).toBe(0)
    expect(statusFxStrength(1000, 1200)).toBe(0)
    expect(statusFxStrength(1000, 999)).toBeGreaterThan(0)
    expect(statusFxStrength(5000, 1000)).toBe(1)
  })

  it('shrinks over the last moments so you can see it ending', () => {
    const end = 10_000
    expect(statusFxStrength(end, end - STATUS_FX_FADE_MS)).toBe(1)
    const mid = statusFxStrength(end, end - STATUS_FX_FADE_MS / 2)
    expect(mid).toBeCloseTo((1 + STATUS_FX_MIN_SCALE) / 2)
    const last = statusFxStrength(end, end - 1)
    expect(last).toBeGreaterThanOrEqual(STATUS_FX_MIN_SCALE)
    expect(last).toBeLessThan(mid)
  })

  it('lists the active visuals in draw order', () => {
    const status: Record<StatusId, number> = { stun: 0, stink: 500, haste: 0, regen: 0, soaked: 0, spicy: 0, chill: 2000, webbed: 0 }
    expect(activeStatusFx(status, 100)).toEqual(['frost', 'fumes'])
    expect(activeStatusFx(status, 1000)).toEqual(['frost'])
    expect(activeStatusFx(status, 3000)).toEqual([])
  })
})
