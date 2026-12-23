// Pure rules behind the PlayCanvas renderer ("Đồ hoạ: Mới"): which renderer runs,
// quality tiers, per-arena looks, the stone tablets' state, stand-in model
// families, weapon colours and the burst helpers shared with the old scene.

import { ARENAS, ArenaId } from '@/lib/games/doodle-duel/arenas'
import { ARENA_TIME, arenaLook, gradeTint, hueOf } from '@/lib/games/doodle-duel/arena-look'
import { DPR_TUNING } from '@/lib/games/doodle-duel/adaptive-dpr'
import { COUNTDOWN_MS, GameState, createGame, getFighter, step } from '@/lib/games/doodle-duel/engine'
import { applyQuick, quickFrom } from '@/lib/games/doodle-duel/quick-settings'
import { TIERS, governFrame, lowerTier, newTierGovernor, tierDprConfig, tierForQuality } from '@/lib/games/doodle-duel/render-tiers'
import { DEFAULT_GRAPHICS, chooseRenderer, graphicsFromQuery, parseGraphics, storedGraphics } from '@/lib/games/doodle-duel/renderer-choice'
import { flightKind, standInKind } from '@/lib/games/doodle-duel/stand-in'
import { tabletGlow, tabletViews, wasRedealt } from '@/lib/games/doodle-duel/tablet-state'
import { HERO_COLORS, WEAPON_COLOR } from '@/lib/games/doodle-duel/weapon-colors'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'
import { burstHash, fadeOut, pruneBursts } from '@/components/games/doodle-duel/pc/fx/bursts-layer'
import type { Burst } from '@/components/games/doodle-duel/scene/runtime'

describe('doodle-duel renderer choice (🎨 Đồ hoạ)', () => {
  it('defaults to the new renderer; only "old" picks the old one', () => {
    expect(DEFAULT_GRAPHICS).toBe('new')
    expect(parseGraphics(undefined)).toBe('new')
    expect(parseGraphics('old')).toBe('old')
    expect(parseGraphics('weird')).toBe('new')
  })

  it('reads the saved choice from the lobby settings JSON', () => {
    expect(storedGraphics(null)).toBe('new')
    expect(storedGraphics('{"graphics":"old","sound":true}')).toBe('old')
    expect(storedGraphics('not json')).toBe('new')
    expect(storedGraphics('[1,2]')).toBe('new')
  })

  it('?gfx=three forces the old renderer, ?gfx=pc the new one', () => {
    expect(graphicsFromQuery('?gfx=three')).toBe('old')
    expect(graphicsFromQuery('?mode=x&gfx=old')).toBe('old')
    expect(graphicsFromQuery('?gfx=pc')).toBe('new')
    expect(graphicsFromQuery('?perf=1')).toBeNull()
    expect(chooseRenderer({ choice: 'new', search: '?gfx=three', pcFailed: false })).toBe('three')
    expect(chooseRenderer({ choice: 'old', search: '?gfx=pc', pcFailed: false })).toBe('pc')
    expect(chooseRenderer({ choice: 'new', search: '', pcFailed: false })).toBe('pc')
    expect(chooseRenderer({ choice: 'old', search: '', pcFailed: false })).toBe('three')
  })

  it('falls back to three.js whenever PlayCanvas failed, whatever the URL says', () => {
    expect(chooseRenderer({ choice: 'new', search: '?gfx=pc', pcFailed: true })).toBe('three')
  })

  it('is a quick setting: old saves get the default, changes are parsed', () => {
    const q = quickFrom({ sound: true, music: true, sensitivity: 'mid' })
    expect(q.graphics).toBe('new')
    expect(applyQuick(q, { graphics: 'old' }).graphics).toBe('old')
    expect(quickFrom({ sound: true, music: true, sensitivity: 'mid', graphics: 'old' }).graphics).toBe('old')
  })
})

describe('doodle-duel render tiers (Thấp / Vừa / Cao)', () => {
  it('maps the battle quality onto tiers by device strength', () => {
    expect(tierForQuality('low', { cores: 16, dpr: 3, shortSide: 430 })).toBe('low')
    expect(tierForQuality('high', { cores: 8, dpr: 3, shortSide: 390 })).toBe('high')
    expect(tierForQuality('high', { cores: 6, dpr: 3, shortSide: 390 })).toBe('mid')
    expect(tierForQuality('high', { cores: 8, dpr: 1, shortSide: 390 })).toBe('mid')
  })

  it('labels tiers in Vietnamese and gets cheaper going down', () => {
    expect(TIERS.low.label).toBe('Thấp')
    expect(TIERS.mid.label).toBe('Vừa')
    expect(TIERS.high.label).toBe('Cao')
    expect(TIERS.low.shadows).toBe(false)
    expect(TIERS.high.particles).toBeGreaterThan(TIERS.low.particles)
    expect(lowerTier('high')).toBe('mid')
    expect(lowerTier('mid')).toBe('low')
    expect(lowerTier('low')).toBe('low')
  })

  it("caps the DPR range at the device's own pixel ratio", () => {
    expect(tierDprConfig('high', 3)).toEqual({ min: 1, max: 1.75 })
    expect(tierDprConfig('high', 1)).toEqual({ min: 1, max: 1 })
    expect(tierDprConfig('low', 2)).toEqual({ min: 0.75, max: 1.25 })
  })

  it('drops a tier only after slow windows at the lowest resolution', () => {
    const g = newTierGovernor('high', 2)
    let dropped = false
    // Very slow frames for long enough: resolution goes to the floor, then the tier steps down.
    for (let i = 0; i < 2000 && !dropped; i++) dropped = governFrame(g, DPR_TUNING.slowMs + 20, 2).tierChanged
    expect(dropped).toBe(true)
    expect(g.tier).toBe('mid')
    // Fast frames never drop.
    const fast = newTierGovernor('high', 2)
    for (let i = 0; i < 2000; i++) expect(governFrame(fast, 8, 2).tierChanged).toBe(false)
    expect(fast.tier).toBe('high')
  })
})

describe('doodle-duel arena looks', () => {
  it('gives every arena a time of day (night markets / festivals at night, beach / school by day)', () => {
    for (const a of ARENAS) expect(['day', 'dusk', 'night']).toContain(ARENA_TIME[a.id])
    expect(ARENA_TIME['night-market']).toBe('night')
    expect(ARENA_TIME['trung-thu']).toBe('night')
    expect(ARENA_TIME.noel).toBe('night')
    expect(ARENA_TIME.beach).toBe('day')
    expect(ARENA_TIME.school).toBe('day')
    expect(ARENA_TIME.rooftop).toBe('dusk')
  })

  it('tints gently and keeps fog in front of the far wall', () => {
    for (const a of ARENAS) {
      const L = arenaLook(a.id as ArenaId)
      for (const c of L.grade) expect(Math.abs(c - 1)).toBeLessThan(0.2)
      expect(L.fog.end).toBeGreaterThan(L.fog.start)
      expect(L.sunScale).toBeGreaterThanOrEqual(0.6)
      expect(L.sunScale).toBeLessThanOrEqual(1.25)
      expect(gradeTint(a, 0)).toEqual([1, 1, 1])
    }
    expect(arenaLook('pine-hill').haze).toBeGreaterThan(arenaLook('rooftop').haze)
  })

  it('hueOf keeps the hue and normalises the brightest channel to 1', () => {
    expect(hueOf([0.2, 0.1, 0.05])).toEqual([1, 0.5, 0.25])
  })
})

function duel(): GameState {
  const s = createGame({ seed: 7, hazardsEnabled: false }, [
    { id: 'me', name: 'Me', avatar: '', team: 0, isBot: false },
    { id: 'opp', name: 'Bot', avatar: '', team: 1, isBot: true },
  ])
  return s
}

describe('doodle-duel stone tablets (display only)', () => {
  it('shows one tablet per card with its glyph', () => {
    const s = duel()
    step(s, COUNTDOWN_MS)
    const me = getFighter(s, 'me')
    if (!me) throw new Error('no me')
    const v = tabletViews(s, 'me', null)
    expect(v).toHaveLength(me.cards.length)
    v.forEach((t, i) => {
      expect(t.weaponId).toBe(me.cards[i].weaponId)
      expect(t.glyph).toBe(getWeapon(me.cards[i].weaponId).glyph)
    })
    expect(tabletViews(s, 'nobody', null)).toEqual([])
  })

  it('is not dimmed during the countdown, dimmed while drawing is on cooldown', () => {
    const s = duel()
    expect(tabletViews(s, 'me', null).every((t) => !t.dim)).toBe(true)
    step(s, COUNTDOWN_MS)
    const me = getFighter(s, 'me')
    if (!me) throw new Error('no me')
    me.drawReadyAt = s.time + 2000
    expect(tabletViews(s, 'me', null).every((t) => t.dim && t.block === 'cooldown')).toBe(true)
  })

  it('marks the matched card and glows it brightest', () => {
    const s = duel()
    step(s, COUNTDOWN_MS)
    const v = tabletViews(s, 'me', 2)
    expect(v[2].matched).toBe(true)
    expect(v.filter((t) => t.matched)).toHaveLength(1)
    expect(tabletGlow(v[2])).toBeGreaterThan(tabletGlow({ dim: false, matched: false, ready: true }))
    expect(tabletGlow({ dim: true, matched: false, ready: true })).toBeLessThan(1)
    expect(tabletGlow({ dim: false, matched: false, ready: false })).toBeLessThan(0.5)
  })

  it('sinks and rises only when a slot is re-dealt', () => {
    expect(wasRedealt(undefined, { weaponId: 'a', readyAt: 0 })).toBe(false)
    expect(wasRedealt({ weaponId: 'a', readyAt: 0 }, { weaponId: 'a', readyAt: 0 })).toBe(false)
    expect(wasRedealt({ weaponId: 'a', readyAt: 0 }, { weaponId: 'b', readyAt: 0 })).toBe(true)
    expect(wasRedealt({ weaponId: 'a', readyAt: 0 }, { weaponId: 'a', readyAt: 900 })).toBe(true)
  })
})

describe('doodle-duel stand-in models', () => {
  it('gives every weapon a family; colours are hex (missing ones fall back to accent-soft in the scene)', () => {
    for (const w of WEAPONS) expect(typeof standInKind(w)).toBe('string')
    for (const c of Object.values(WEAPON_COLOR)) expect(c).toMatch(/^#[0-9a-fA-F]{6}$/)
  })

  it('picks readable shapes by use', () => {
    const kindOf = (id: string) => standInKind(getWeapon(id))
    expect(kindOf('fireball')).toBe('ball')
    expect(kindOf('dart')).toBe('dart')
    expect(kindOf('flip-flop')).toBe('disc')
    expect(kindOf('umbrella')).toBe('umbrella')
    for (const w of WEAPONS) if (w.use === 'shield' && !['umbrella', 'palm-fan'].includes(w.id)) expect(standInKind(w)).toBe('shield')
    for (const w of WEAPONS) if (w.use === 'summon') expect(standInKind(w)).toBe('creature')
  })

  it('flight shapes: split sparks and ground waves win over the weapon', () => {
    const fb = getWeapon('fireball')
    expect(flightKind(fb, false, true)).toBe('spark')
    expect(flightKind(fb, true, false)).toBe('wave')
    expect(flightKind(fb, false, false)).toBe('ball')
    expect(flightKind(getWeapon('dart'), false, false)).toBe('arrow')
  })

  it('hero colours are part of the weapon colours', () => {
    for (const [id, c] of Object.entries(HERO_COLORS)) expect(WEAPON_COLOR[id]).toBe(c)
  })
})

describe('doodle-duel bursts (shared with the old scene)', () => {
  it('hash is deterministic and in [0, 1)', () => {
    for (let i = 0; i < 200; i++) {
      const h = burstHash(i * 1.7)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThan(1)
      expect(burstHash(i * 1.7)).toBe(h)
    }
  })

  it('fades only over the tail of a life', () => {
    expect(fadeOut(0.5, 0.3)).toBe(1)
    expect(fadeOut(0.85, 0.3)).toBeCloseTo(0.5)
    expect(fadeOut(1, 0.3)).toBe(0)
  })

  it('removes finished bursts in place', () => {
    const b = (id: number, born: number, life?: number): Burst => ({ id, pos: { x: 0, y: 0, z: 0 }, color: '#fff', count: 4, speed: 1, born, size: 1, life })
    const list = [b(1, 0), b(2, 900), b(3, 0, 2)]
    const same = pruneBursts(list, 1000)
    expect(same).toBe(list)
    expect(list.map((x) => x.id)).toEqual([2, 3])
  })
})
