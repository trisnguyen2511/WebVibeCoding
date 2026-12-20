import { makeCamera, screenToWorld, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import {
  DRAW_TIP,
  HAND_SCALE_DEFAULT,
  HAND_SCALE_MAX,
  HAND_SCALE_MIN,
  easePivotWeight,
  handScaleLabel,
  handScalePivot,
  palmCentre,
  parseHandScale,
  scaleJointsAbout,
  scaleJointsAround,
} from '@/lib/games/doodle-duel/hand-size'
import { placeTemplateHand } from '@/lib/games/doodle-duel/hand-model'
import { handDistance } from '@/lib/games/doodle-duel/interaction'
import { Vec3, add, dist, sub } from '@/lib/games/doodle-duel/vec'

const cam = makeCamera(390, 844)
const hand = (): Vec3[] => placeTemplateHand(cam, 280, 700, handDistance(0.5), 'open')

describe('doodle-duel hand size (Cỡ bàn tay)', () => {
  it('defaults to a smaller hand than before, inside the slider range', () => {
    expect(HAND_SCALE_DEFAULT).toBeLessThan(1)
    expect(HAND_SCALE_DEFAULT).toBeGreaterThanOrEqual(HAND_SCALE_MIN)
    expect(HAND_SCALE_MAX).toBeGreaterThan(1)
  })

  it('parses saved values: missing / broken → default, out of range → clamped, snapped to the step', () => {
    expect(parseHandScale(undefined)).toBe(HAND_SCALE_DEFAULT)
    expect(parseHandScale('0.7')).toBe(HAND_SCALE_DEFAULT)
    expect(parseHandScale(NaN)).toBe(HAND_SCALE_DEFAULT)
    expect(parseHandScale(Infinity)).toBe(HAND_SCALE_DEFAULT)
    expect(parseHandScale(0.1)).toBe(HAND_SCALE_MIN)
    expect(parseHandScale(9)).toBe(HAND_SCALE_MAX)
    expect(parseHandScale(0.73)).toBe(0.75)
    expect(parseHandScale(0.9)).toBe(0.9)
  })

  it('labels as a percentage', () => {
    expect(handScaleLabel(0.8)).toBe('80%')
    expect(handScaleLabel(1.2)).toBe('120%')
    expect(handScaleLabel(null)).toBe(`${Math.round(HAND_SCALE_DEFAULT * 100)}%`)
  })

  it('palm centre = mean of the wrist and the four knuckles', () => {
    const j = hand()
    const c = palmCentre(j, { x: 0, y: 0, z: 0 })
    const ids = [0, 5, 9, 13, 17]
    expect(c.x).toBeCloseTo(ids.reduce((s, i) => s + j[i].x, 0) / 5)
    expect(c.y).toBeCloseTo(ids.reduce((s, i) => s + j[i].y, 0) / 5)
    expect(c.z).toBeCloseTo(ids.reduce((s, i) => s + j[i].z, 0) / 5)
  })

  it('scales around the palm centre: the centre stays, every distance to it is scaled', () => {
    const j = hand()
    const c = palmCentre(j, { x: 0, y: 0, z: 0 })
    const out: Vec3[] = []
    scaleJointsAround(j, 0.6, out)
    expect(out).toHaveLength(21)
    const c2 = palmCentre(out, { x: 0, y: 0, z: 0 })
    expect(dist(c, c2)).toBeLessThan(1e-9)
    for (let i = 0; i < 21; i++) expect(dist(out[i], c)).toBeCloseTo(dist(j[i], c) * 0.6, 9)
    // Bone lengths scale too.
    expect(dist(out[0], out[12])).toBeCloseTo(dist(j[0], j[12]) * 0.6, 9)
  })

  it('reuses the output buffer (no new joints per frame) and leaves the input alone', () => {
    const j = hand()
    const before = j.map((p) => ({ ...p }))
    const out: Vec3[] = []
    scaleJointsAround(j, 0.8, out)
    const first = out[3]
    scaleJointsAround(j, 1.2, out)
    expect(out[3]).toBe(first)
    expect(j).toEqual(before)
  })

  it('scale 1 is the identity', () => {
    const j = hand()
    const out: Vec3[] = []
    scaleJointsAround(j, 1, out)
    for (let i = 0; i < 21; i++) expect(dist(out[i], j[i])).toBeLessThan(1e-12)
  })

  it('while drawing (touch), the index tip stays exactly under the finger at any size', () => {
    // Same placement as battle.tsx: template hand, then shifted so the index tip is under the finger.
    const x = 200
    const y = 520
    const d = handDistance(0.5)
    const raw = placeTemplateHand(cam, x, y, d, 'point')
    const shift = sub(screenToWorld(cam, x, y, d), raw[DRAW_TIP])
    const joints = raw.map((p) => add(p, shift))
    for (const s of [HAND_SCALE_MIN, HAND_SCALE_DEFAULT, HAND_SCALE_MAX]) {
      const pivot = handScalePivot(joints, 1, { x: 0, y: 0, z: 0 })
      const out = scaleJointsAbout(joints, pivot, s, [])
      const tip = worldToScreen(cam, out[DRAW_TIP])
      expect(tip.x).toBeCloseTo(x, 6)
      expect(tip.y).toBeCloseTo(y, 6)
      // …and the rest of the hand is still sized.
      expect(dist(out[0], out[DRAW_TIP])).toBeCloseTo(dist(joints[0], joints[DRAW_TIP]) * s, 9)
    }
  })

  it('pivot slides from the palm (0) to the fingertip (1)', () => {
    const j = hand()
    const palm = palmCentre(j, { x: 0, y: 0, z: 0 })
    expect(dist(handScalePivot(j, 0, { x: 0, y: 0, z: 0 }), palm)).toBeLessThan(1e-12)
    expect(dist(handScalePivot(j, 1, { x: 0, y: 0, z: 0 }), j[DRAW_TIP])).toBeLessThan(1e-12)
    const mid = handScalePivot(j, 0.5, { x: 0, y: 0, z: 0 })
    expect(dist(mid, palm)).toBeCloseTo(dist(palm, j[DRAW_TIP]) / 2, 9)
    expect(dist(handScalePivot(j, 4, { x: 0, y: 0, z: 0 }), j[DRAW_TIP])).toBeLessThan(1e-12)
  })

  it('eases the pivot by elapsed time, not frames', () => {
    // One 32 ms step ≈ two 16 ms steps.
    const one = easePivotWeight(0, true, 32)
    const two = easePivotWeight(easePivotWeight(0, true, 16), true, 16)
    expect(one).toBeCloseTo(two, 9)
    expect(one).toBeGreaterThan(0)
    expect(one).toBeLessThan(1)
    expect(easePivotWeight(0.5, false, 0)).toBe(0.5)
    expect(easePivotWeight(0, true, 1000)).toBe(1)
    expect(easePivotWeight(1, false, 1000)).toBe(0)
  })
})

import { displayPivot } from '@/lib/games/doodle-duel/hand-size'

describe('doodle-duel camera hand: drawn fingertip on the stroke', () => {
  const palm = { x: 200, y: 600 }
  const tip = { x: 230, y: 480 }
  const shrink = (p: { x: number; y: number }, c: { x: number; y: number }, s: number) => ({ x: c.x + (p.x - c.x) * s, y: c.y + (p.y - c.y) * s })
  it('while drawing (weight 1) the shrunk hand keeps its index tip exactly where the stroke is', () => {
    const c = displayPivot(palm, tip, 1)
    expect(shrink(tip, c, 0.8)).toEqual(tip)
  })
  it('at rest (weight 0) it shrinks around the palm, so the tip falls short of the real one', () => {
    const c = displayPivot(palm, tip, 0)
    expect(c).toEqual(palm)
    const t = shrink(tip, c, 0.8)
    expect(Math.hypot(t.x - tip.x, t.y - tip.y)).toBeGreaterThan(10)
  })
})
