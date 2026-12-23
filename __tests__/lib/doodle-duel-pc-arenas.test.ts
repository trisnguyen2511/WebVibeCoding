// Pure rules behind the PlayCanvas arenas and FX: per-arena environment
// (HDRI, sun / moon, haze, ambient motes), the courtyard override, weather
// moods, particle budgets, the player's screen-edge statuses and the wind-up
// tell maths.

import { ARENAS, ArenaId } from '@/lib/games/doodle-duel/arenas'
import { ARENA_ENV, arenaLook, arenaSetFor } from '@/lib/games/doodle-duel/arena-look'
import {
  AMBIENT_MAX,
  FOG_HIDE_M,
  WINDUP_URGENT,
  approach,
  fogHazeDensity,
  fxHazardFromQuery,
  hazardMood,
  motionScale,
  offscreenArrow,
  particleCount,
  playerEdgeStatuses,
  windUpFill,
  windUpPulse,
} from '@/lib/games/doodle-duel/arena-weather'
import { HAZARD_IDS } from '@/lib/games/doodle-duel/hazards'
import { STATUS_FX_FADE_MS } from '@/lib/games/doodle-duel/status-visuals'

const IDS = ARENAS.map((a) => a.id as ArenaId)

describe('doodle-duel arena environments', () => {
  it('every arena has its own environment entry', () => {
    for (const id of IDS) {
      expect(ARENA_ENV[id]).toBeDefined()
      expect(arenaLook(id).env).toBe(ARENA_ENV[id])
    }
  })

  it('night arenas have a moon and lantern lights; day arenas a sun above the horizon', () => {
    for (const id of IDS) {
      const env = ARENA_ENV[id]
      const look = arenaLook(id)
      if (look.tod === 'night') {
        expect(env.moon).not.toBeNull()
        expect(env.pointLights).toBeGreaterThan(0)
      } else {
        expect(env.sun.elevation).toBeGreaterThan(0)
      }
      expect(env.pointLights).toBeLessThanOrEqual(2)
      expect(env.haze.density).toBeGreaterThan(0)
      expect(env.haze.density).toBeLessThan(fogHazeDensity(0, 1))
      expect(env.bloom).toBeGreaterThan(0)
    }
  })

  it('the arenas do not all share one sky', () => {
    expect(new Set(IDS.map((id) => ARENA_ENV[id].hdri)).size).toBeGreaterThanOrEqual(4)
    expect(new Set(IDS.map((id) => ARENA_ENV[id].ambient)).size).toBeGreaterThanOrEqual(4)
  })

  it('the Mid-Autumn moon is the biggest', () => {
    const moons = IDS.map((id) => ARENA_ENV[id].moon?.size ?? 0)
    expect(ARENA_ENV['trung-thu'].moon?.size).toBe(Math.max(...moons))
  })

  it('?set=courtyard shows the academy courtyard in any arena', () => {
    expect(arenaSetFor('beach')).toBe('beach')
    expect(arenaSetFor('beach', '?set=courtyard')).toBe('courtyard')
    expect(arenaSetFor('noel', '?gfx=pc&set=courtyard&perf=1')).toBe('courtyard')
    expect(arenaSetFor('noel', '?set=other')).toBe('noel')
  })
})

describe('doodle-duel weather moods', () => {
  it('only the visual weather hazards change the arena look', () => {
    expect(hazardMood('night').night).toBe(1)
    expect(hazardMood('rain').rain).toBe(1)
    expect(hazardMood('rain').night).toBeGreaterThan(0)
    expect(hazardMood('rain').night).toBeLessThan(1)
    expect(hazardMood('fog').fog).toBe(1)
    expect(hazardMood('wind').wind).toBe(1)
    expect(hazardMood('quake').quake).toBe(1)
    for (const id of HAZARD_IDS) {
      if (['night', 'rain', 'fog', 'wind', 'quake'].includes(id)) continue
      expect(hazardMood(id)).toEqual({ night: 0, fog: 0, rain: 0, wind: 0, quake: 0 })
    }
    expect(hazardMood(null)).toEqual(hazardMood(undefined))
  })

  it('?fxhazard= shows a weather look only for the hazards the scene draws', () => {
    expect(fxHazardFromQuery('?fxhazard=rain')).toBe('rain')
    expect(fxHazardFromQuery('?gfx=pc&fxhazard=mosquito&perf=1')).toBe('mosquito')
    expect(fxHazardFromQuery('?fxhazard=popup-ad')).toBeNull()
    expect(fxHazardFromQuery('')).toBeNull()
  })

  it('hazardMood is safe to call every frame (no new objects)', () => {
    expect(hazardMood('fog')).toBe(hazardMood('fog'))
    expect(hazardMood(null)).toBe(hazardMood('popup-ad'))
  })

  it('approach eases towards the target independent of frame rate', () => {
    expect(approach(0, 1, 0, 2)).toBe(0)
    const one = approach(0, 1, 1, 2)
    let many = 0
    for (let i = 0; i < 60; i++) many = approach(many, 1, 1 / 60, 2)
    expect(many).toBeCloseTo(one, 6)
    expect(approach(0, 1, 100, 2)).toBeCloseTo(1, 6)
  })

  it('full fog hides most of the scene at the old fog distance, the opponent stays a faint shape', () => {
    const d = fogHazeDensity(0.004, 1)
    expect(1 - Math.exp(-d * FOG_HIDE_M)).toBeGreaterThan(0.6)
    const atOpponent = Math.exp(-d * 9)
    expect(atOpponent).toBeGreaterThan(0.25)
    expect(atOpponent).toBeLessThan(0.5)
    expect(fogHazeDensity(0.004, 0)).toBe(0.004)
    expect(fogHazeDensity(0.004, 2)).toBe(d)
  })

  it('particle counts follow strength, tier density and reduced motion', () => {
    expect(particleCount(700, 0, 1, false)).toBe(0)
    expect(particleCount(700, 0.01, 1, false)).toBe(0)
    expect(particleCount(700, 1, 1, false)).toBe(700)
    expect(particleCount(700, 1, 0.4, false)).toBe(280)
    expect(particleCount(700, 1, 1, true)).toBe(350)
    expect(particleCount(700, 0.05, 0.4, true)).toBeGreaterThanOrEqual(8)
    expect(particleCount(4, 1, 0.1, true)).toBeLessThanOrEqual(4)
    expect(motionScale(true)).toBeLessThan(motionScale(false))
  })

  it('ambient motes stay within the effect budget', () => {
    expect(AMBIENT_MAX.none).toBe(0)
    for (const v of Object.values(AMBIENT_MAX)) expect(v).toBeLessThanOrEqual(600)
  })
})

describe('doodle-duel player status overlay', () => {
  it('lists running statuses in draw order and fades their strength at the end', () => {
    const now = 10_000
    const list = playerEdgeStatuses({ regen: now + 5000, stun: now + 100, soaked: now - 1 }, now)
    expect(list.map((s) => s.id)).toEqual(['stun', 'regen'])
    expect(list[0].strength).toBeLessThan(1)
    expect(list[1].strength).toBe(1)
    expect(playerEdgeStatuses({ haste: now + STATUS_FX_FADE_MS }, now)[0].strength).toBe(1)
    expect(playerEdgeStatuses({}, now)).toEqual([])
  })
})

describe('doodle-duel wind-up tell', () => {
  it('fills the ring clockwise with progress', () => {
    expect(windUpFill(0, 48)).toBe(0)
    expect(windUpFill(0.5, 48)).toBe(24)
    expect(windUpFill(1, 48)).toBe(48)
    expect(windUpFill(2, 48)).toBe(48)
    expect(windUpFill(-1, 48)).toBe(0)
  })

  it('pulses fast only in the urgent end of an attack, never with reduced motion', () => {
    const amp = (p: number, attack: boolean) => {
      let m = 0
      for (let t = 0; t < 2; t += 0.004) m = Math.max(m, Math.abs(windUpPulse(p, attack, t, false) - 1))
      return m
    }
    expect(amp(WINDUP_URGENT + 0.1, true)).toBeGreaterThan(amp(0.3, true))
    expect(amp(WINDUP_URGENT + 0.1, false)).toBeCloseTo(amp(0.3, true), 2)
    for (const t of [0, 0.3, 1.7]) expect(windUpPulse(0.95, true, t, true)).toBe(1)
  })

  it('points an edge arrow at attackers outside the view only', () => {
    expect(offscreenArrow(0, 0, false)).toBeNull()
    expect(offscreenArrow(0.5, -0.5, false)).toBeNull()
    const right = offscreenArrow(2, 0, false)
    expect(right?.x).toBeCloseTo(1)
    expect(right?.y).toBeCloseTo(0)
    // behind the camera: the projected point is mirrored
    const behind = offscreenArrow(0.3, 0, true)
    expect(behind?.x).toBeCloseTo(-1)
    const d = offscreenArrow(3, 4, false)
    expect(Math.hypot(d?.x ?? 0, d?.y ?? 0)).toBeCloseTo(1)
  })
})
