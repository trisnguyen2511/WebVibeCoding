// PlayCanvas renderer, Phase 2: every weapon has a model and a carved tablet
// icon, the ?ddw= debug switch, and where the stone tablets stand.

import { parseDebugWeapon } from '@/lib/games/doodle-duel/debug-weapon'
import { DEFAULT_FOV_V, DEFAULT_PITCH, fovForAspect } from '@/lib/games/doodle-duel/camera-model'
import { createGame, circleSeats, partyRadius } from '@/lib/games/doodle-duel/engine'
import { FIT_DEPTH, FOLLOW_DEAD, OTHER_DEPTH, fallbackFit, fitTablets, followYaw, seesFace, wrapAngle, yawOf } from '@/lib/games/doodle-duel/tablet-layout'
import { FUSIONS, WEAPONS } from '@/lib/games/doodle-duel/weapons'
import { PICTOS } from '@/components/games/doodle-duel/pc/tablets/pictos'

const ALL_IDS = [...WEAPONS, ...FUSIONS].map((w) => w.id)

describe('doodle-duel ?ddw= debug weapon', () => {
  it('parses hold / fly / summon with a known weapon id', () => {
    expect(parseDebugWeapon('?ddw=hold:fireball')).toEqual({ mode: 'hold', id: 'fireball', u: 0.5 })
    expect(parseDebugWeapon('?x=1&ddw=fly:bow:0.8')).toEqual({ mode: 'fly', id: 'bow', u: 0.8 })
    expect(parseDebugWeapon('ddw=summon:lucky-cat')).toEqual({ mode: 'summon', id: 'lucky-cat', u: 0.5 })
    expect(parseDebugWeapon('?ddw=hold:ice-arrow')?.id).toBe('ice-arrow')
  })
  it('clamps u and falls back on junk', () => {
    expect(parseDebugWeapon('?ddw=fly:dart:7')?.u).toBe(1)
    expect(parseDebugWeapon('?ddw=fly:dart:-2')?.u).toBe(0)
    expect(parseDebugWeapon('?ddw=fly:dart:abc')?.u).toBe(0.5)
  })
  it('ignores unknown modes, unknown ids and a missing param', () => {
    expect(parseDebugWeapon('?ddw=eat:fireball')).toBeNull()
    expect(parseDebugWeapon('?ddw=hold:not-a-weapon')).toBeNull()
    expect(parseDebugWeapon('?ddw=hold')).toBeNull()
    expect(parseDebugWeapon('?perf=1')).toBeNull()
    expect(parseDebugWeapon('')).toBeNull()
  })
})

describe('doodle-duel tablet pictograms', () => {
  it('every weapon and fusion has its own carved icon', () => {
    for (const id of ALL_IDS) expect(typeof PICTOS[id]).toBe('function')
    expect(ALL_IDS.length).toBe(56)
  })
  it('has no icons for ids that do not exist', () => {
    for (const id of Object.keys(PICTOS)) expect(ALL_IDS).toContain(id)
  })
})

describe('doodle-duel stone tablet layout', () => {
  const aspect = 256 / 360
  it('portrait: your slabs stand on the ground 1.2–3.4 m ahead, in a row across the strip', () => {
    const W = 390
    const H = 844
    const rect = { x: 12, y: 660, w: 366, h: 150 }
    const fit = fitTablets(rect, W, H, DEFAULT_FOV_V, DEFAULT_PITCH, 1.55, aspect, 24)
    expect(fit.depth).toBeGreaterThanOrEqual(FIT_DEPTH[0])
    expect(fit.depth).toBeLessThanOrEqual(FIT_DEPTH[1])
    expect(fit.height).toBeGreaterThan(0.15)
    expect(fit.height).toBeLessThan(1)
    // Left to right, evenly spaced, centred like the strip.
    for (let i = 1; i < 4; i++) expect(fit.xs[i]).toBeGreaterThan(fit.xs[i - 1])
    expect(fit.xs[0] + fit.xs[3]).toBeCloseTo(0, 5)
    // Slabs don't overlap: width (height × aspect) fits the gap.
    expect(fit.height * aspect).toBeLessThan(fit.xs[1] - fit.xs[0])
  })
  it('the slabs project into the bottom ~30% of the resting view (portrait and landscape)', () => {
    for (const [W, H] of [
      [390, 844],
      [844, 390],
      [1280, 720],
    ]) {
      const fovV = fovForAspect(W, H)
      const fit = fallbackFit(W, H, fovV, DEFAULT_PITCH, 1.55, aspect)
      // Screen row of the slab top at depth: eye 1.55 m, pitch DEFAULT_PITCH.
      const angle = Math.atan2(fit.height - 1.55, fit.depth) - DEFAULT_PITCH
      const ny = Math.tan(angle) / Math.tan((fovV * Math.PI) / 360)
      const sy = ((1 - ny) / 2) * H
      expect(sy / H).toBeGreaterThan(0.62)
    }
  })
  it('nobody in a party circle can see another seat’s faces', () => {
    for (let n = 2; n <= 6; n++) {
      const seats = circleSeats(n, partyRadius(n))
      seats.forEach((owner, k) => {
        const f = owner.facing
        for (const lateral of [-0.6, 0, 0.6]) {
          const slab = { x: owner.pos.x + f.x * OTHER_DEPTH - f.z * lateral, z: owner.pos.z + f.z * OTHER_DEPTH + f.x * lateral }
          const face = { x: -f.x, z: -f.z }
          expect(seesFace(owner.pos, slab, face)).toBe(true)
          seats.forEach((other, j) => {
            if (j !== k) expect(seesFace(other.pos, slab, face)).toBe(false)
          })
        }
      })
    }
  })
  it('duel: you see the back of the opponent’s slabs, they see yours from behind', () => {
    const g = createGame({ seed: 3, hazardsEnabled: false }, [
      { id: 'me', name: 'A', avatar: 'a', team: 0, isBot: false },
      { id: 'opp', name: 'B', avatar: 'b', team: 1, isBot: true },
    ])
    const [me, opp] = g.fighters
    const of = opp.facing ?? { x: 0, y: 0, z: 1 }
    const slab = { x: opp.body.x + of.x * OTHER_DEPTH, z: opp.body.z + of.z * OTHER_DEPTH }
    expect(seesFace(me.body, slab, { x: -of.x, z: -of.z })).toBe(false)
    expect(seesFace(opp.body, slab, { x: -of.x, z: -of.z })).toBe(true)
  })
})

describe('doodle-duel your tablets follow where you look', () => {
  it('hold still inside the dead zone (AR jitter), then glide until centred again', () => {
    const s = { yaw: 0, moving: false }
    followYaw(s, FOLLOW_DEAD * 0.9)
    expect(s).toEqual({ yaw: 0, moving: false })
    followYaw(s, 1, FOLLOW_DEAD, 0.5)
    expect(s.yaw).toBeCloseTo(0.5, 6)
    expect(s.moving).toBe(true)
    // Keeps gliding even once inside the dead zone, until centred.
    for (let i = 0; i < 20; i++) followYaw(s, 1, FOLLOW_DEAD, 0.5)
    expect(Math.abs(s.yaw - 1)).toBeLessThan(0.01)
    expect(s.moving).toBe(false)
    // Snap (reduced motion).
    followYaw(s, -1, FOLLOW_DEAD, 1)
    expect(s).toEqual({ yaw: -1, moving: false })
  })
  it('takes the short way round across ±π', () => {
    const s = { yaw: 3, moving: false }
    followYaw(s, -3, 0.1, 0.5)
    expect(Math.abs(wrapAngle(s.yaw - 3))).toBeCloseTo(0.1416, 3)
    expect(Math.abs(wrapAngle(s.yaw + 3))).toBeCloseTo(0.1416, 3)
  })
  it('yawOf matches the camera convention (0 = looking down −z)', () => {
    expect(yawOf({ x: 0, z: -1 })).toBeCloseTo(0, 9)
    expect(yawOf({ x: -1, z: 0 })).toBeCloseTo(Math.PI / 2, 9)
    expect(Math.abs(yawOf({ x: 0, z: 1 }))).toBeCloseTo(Math.PI, 9)
  })
})
