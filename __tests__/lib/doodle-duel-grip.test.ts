import { makeCamera } from '@/lib/games/doodle-duel/camera-model'
import {
  GRIP_BLEND_MS,
  GRIP_CURL,
  GripKind,
  HOLDS,
  REF_PALM_M,
  STRING_HOLD,
  TRIGGER_PULL,
  anchorPoint,
  createBasis,
  createHandFrame,
  curlJoints,
  easeGrip,
  gripWeight,
  handFrame,
  holdFor,
  holdPivot,
  holdRotation,
  itemBasis,
  presentJoints,
  SHIELD_MAX_OFFSET,
  shieldHandle,
  shieldPresentScale,
} from '@/lib/games/doodle-duel/grip'
import { HAND_BONES, placeTemplateHand, templateHand } from '@/lib/games/doodle-duel/hand-model'
import { handDistance } from '@/lib/games/doodle-duel/interaction'
import { Vec3, dist, dot, len, sub } from '@/lib/games/doodle-duel/vec'
import { FUSIONS, WEAPONS, WEAPON_BY_ID } from '@/lib/games/doodle-duel/weapons'

const VIEWER: Vec3 = { x: 0, y: 0, z: 1 }
const GRIPS = Object.keys(GRIP_CURL) as GripKind[]
const TIPS = [4, 8, 12, 16, 20]
const right = (pose: 'open' | 'grab' = 'open') => templateHand(pose)
/** The template hand mirrored left ↔ right (a left hand), as placeTemplateHand draws it. */
const left = (pose: 'open' | 'grab' = 'open') => templateHand(pose).map((j) => ({ x: -j.x, y: j.y, z: j.z }))

function frameOf(joints: Vec3[], viewer = VIEWER) {
  const f = createHandFrame()
  expect(handFrame(joints, viewer, f)).toBe(true)
  return f
}

function boneLengths(j: Vec3[]): number[] {
  return HAND_BONES.map(([a, b]) => dist(j[a], j[b]))
}

/** Rotate every joint about the y axis then the x axis (a hand turned in space). */
function turned(joints: Vec3[], ay: number, ax: number): Vec3[] {
  return joints.map((p) => {
    const x1 = p.x * Math.cos(ay) + p.z * Math.sin(ay)
    const z1 = -p.x * Math.sin(ay) + p.z * Math.cos(ay)
    return { x: x1, y: p.y * Math.cos(ax) - z1 * Math.sin(ax), z: p.y * Math.sin(ax) + z1 * Math.cos(ax) }
  })
}

describe('doodle-duel grip — hand frame', () => {
  it('is orthonormal for right, left and turned hands', () => {
    for (const j of [right(), left(), right('grab'), turned(right(), 0.6, -0.4), turned(left(), -0.8, 0.3)]) {
      const f = frameOf(j)
      for (const a of [f.across, f.up, f.normal]) expect(len(a)).toBeCloseTo(1, 6)
      expect(dot(f.across, f.up)).toBeCloseTo(0, 6)
      expect(dot(f.across, f.normal)).toBeCloseTo(0, 6)
      expect(dot(f.up, f.normal)).toBeCloseTo(0, 6)
      expect(f.length).toBeGreaterThan(0.05)
    }
  })

  it('points the palm normal away from the viewer and tells right from left', () => {
    const r = frameOf(right())
    const l = frameOf(left())
    expect(r.normal.z).toBeLessThan(-0.9)
    expect(l.normal.z).toBeLessThan(-0.9)
    expect(r.side).toBe(1)
    expect(l.side).toBe(-1)
    // up = towards the fingers, across = index → pinky (mirrored on a left hand)
    expect(r.up.y).toBeGreaterThan(0.9)
    expect(r.across.x).toBeGreaterThan(0.9)
    expect(l.across.x).toBeLessThan(-0.9)
  })

  it('works for the hand as placed in the scene, and refuses degenerate joints', () => {
    const cam = makeCamera(390, 844)
    const j = placeTemplateHand(cam, 280, 600, handDistance(0.5), 'open')
    const f = frameOf(j, cam.pos)
    const toEye = sub(cam.pos, f.origin)
    expect(dot(f.normal, toEye)).toBeLessThan(0)
    const flat = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))
    expect(handFrame(flat, VIEWER, createHandFrame())).toBe(false)
    expect(handFrame([], VIEWER, createHandFrame())).toBe(false)
  })
})

describe('doodle-duel grip — finger curl', () => {
  it('amount 0 leaves the hand exactly as it was', () => {
    const j = right()
    const f = frameOf(j)
    const out: Vec3[] = []
    for (const g of GRIPS) {
      curlJoints(j, f, GRIP_CURL[g], 0, out)
      out.forEach((p, i) => expect(dist(p, j[i])).toBeLessThan(1e-12))
    }
  })

  it('keeps every bone length, for every grip, on both hands, at any amount', () => {
    for (const j of [right(), left(), right('grab'), turned(left('grab'), 0.5, 0.2)]) {
      const f = frameOf(j)
      const before = boneLengths(j)
      const out: Vec3[] = []
      for (const g of GRIPS) {
        for (const a of [0.3, 1]) {
          curlJoints(j, f, GRIP_CURL[g], a, out)
          boneLengths(out).forEach((l, i) => expect(l).toBeCloseTo(before[i], 9))
        }
      }
    }
  })

  it('never moves the wrist or the knuckles (so the hand frame stays put)', () => {
    const j = right()
    const f = frameOf(j)
    const out: Vec3[] = []
    curlJoints(j, f, GRIP_CURL.power, 1, out)
    for (const i of [0, 1, 5, 9, 13, 17]) expect(dist(out[i], j[i])).toBeLessThan(1e-12)
  })

  it('closes the fingers into the palm on a right and on a left hand', () => {
    for (const j of [right(), left()]) {
      const f = frameOf(j)
      const out: Vec3[] = []
      curlJoints(j, f, GRIP_CURL.power, 1, out)
      for (const t of [8, 12, 16, 20]) {
        const rel = (p: Vec3) => dot(sub(p, f.origin), f.normal)
        expect(rel(out[t])).toBeGreaterThan(rel(j[t]) + 0.2 * f.length)
        // and the fingertip comes back down towards the wrist
        expect(dist(out[t], j[0])).toBeLessThan(dist(j[t], j[0]))
      }
    }
  })

  it('a left hand curls as the exact mirror image of a right hand', () => {
    const r = right()
    const l = left()
    const fr = frameOf(r)
    const fl = frameOf(l)
    const outR: Vec3[] = []
    const outL: Vec3[] = []
    for (const g of GRIPS) {
      curlJoints(r, fr, GRIP_CURL[g], 1, outR)
      curlJoints(l, fl, GRIP_CURL[g], 1, outL)
      outR.forEach((p, i) => {
        expect(outL[i].x).toBeCloseTo(-p.x, 9)
        expect(outL[i].y).toBeCloseTo(p.y, 9)
        expect(outL[i].z).toBeCloseTo(p.z, 9)
      })
    }
  })

  it('ball grip: the ball sits in the cupped hand (out of the palm), fingertips curled onto it', () => {
    const j = right()
    const f = frameOf(j)
    const out: Vec3[] = []
    curlJoints(j, f, GRIP_CURL.ball, 1, out)
    const hold = holdFor(WEAPON_BY_ID.fireball)
    const centre = anchorPoint(f, hold.anchor, { x: 0, y: 0, z: 0 })
    // Fireball: mid shell radius 0.105 m in the model, scaled for this hand.
    const radius = (0.105 * hold.scale * f.length) / REF_PALM_M
    for (const t of [8, 12, 16]) {
      const d = dist(out[t], centre)
      expect(Math.abs(d - radius)).toBeLessThan(0.35 * f.length)
      // curled: closer to the ball than the open fingertip was
      expect(Math.abs(d - radius)).toBeLessThan(Math.abs(dist(j[t], centre) - radius))
    }
    // the ball sits out of the palm (on the palm side), not inside the hand
    const outward = (centre.x - f.origin.x) * f.normal.x + (centre.y - f.origin.y) * f.normal.y + (centre.z - f.origin.z) * f.normal.z
    expect(outward).toBeGreaterThan(0.4 * f.length)
  })

  it('pinch grip brings the thumb and index tips together', () => {
    const j = right()
    const f = frameOf(j)
    const out: Vec3[] = []
    curlJoints(j, f, GRIP_CURL.pinch, 1, out)
    expect(dist(out[4], out[8])).toBeLessThan(0.3 * f.length)
    expect(dist(out[4], out[8])).toBeLessThan(dist(j[4], j[8]) * 0.5)
  })

  it('a gun trigger pull bends the index further', () => {
    const j = right()
    const f = frameOf(j)
    const a: Vec3[] = []
    const b: Vec3[] = []
    curlJoints(j, f, GRIP_CURL.gun, 1, a)
    curlJoints(j, f, GRIP_CURL.gun, 1, b, TRIGGER_PULL)
    expect(dist(b[8], j[0])).toBeLessThan(dist(a[8], j[0]))
    expect(dist(b[12], a[12])).toBeLessThan(1e-12)
  })

  it('writes into the reused buffer (no new joint objects once grown)', () => {
    const j = right()
    const f = frameOf(j)
    const out: Vec3[] = []
    curlJoints(j, f, GRIP_CURL.ball, 1, out)
    const first = out[8]
    curlJoints(j, f, GRIP_CURL.power, 0.5, out)
    expect(out[8]).toBe(first)
    expect(out).toHaveLength(21)
  })
})

describe('doodle-duel grip — touch-mode presentation', () => {
  it('turns the hand about its palm centre without stretching it', () => {
    for (const j of [right(), left()]) {
      const f = frameOf(j)
      const out: Vec3[] = []
      presentJoints(j, f, VIEWER, [-0.8, 0.3, 0.6], 1, out)
      const f2 = frameOf(out)
      expect(dist(f2.origin, f.origin)).toBeLessThan(1e-9)
      boneLengths(out).forEach((l, i) => expect(l).toBeCloseTo(boneLengths(j)[i], 9))
      // still shows you the back of the hand
      expect(f2.normal.z).toBeLessThan(0)
    }
  })

  it('amount 0 = untouched; roll and yaw mirror for a left hand', () => {
    const r = right()
    const out: Vec3[] = []
    presentJoints(r, frameOf(r), VIEWER, [-0.8, 0.3, 0.6], 0, out)
    out.forEach((p, i) => expect(dist(p, r[i])).toBeLessThan(1e-12))
    const l = left()
    const outR: Vec3[] = []
    const outL: Vec3[] = []
    presentJoints(r, frameOf(r), VIEWER, [-0.8, 0.3, 0.6], 1, outR)
    presentJoints(l, frameOf(l), VIEWER, [-0.8, 0.3, 0.6], 1, outL)
    outR.forEach((p, i) => {
      expect(outL[i].x).toBeCloseTo(-p.x, 9)
      expect(outL[i].y).toBeCloseTo(p.y, 9)
      expect(outL[i].z).toBeCloseTo(p.z, 9)
    })
  })

  it('a negative roll puts the thumb up (right hand: turns clockwise as you see it)', () => {
    const r = right()
    const out: Vec3[] = []
    presentJoints(r, frameOf(r), VIEWER, [-1.2, 0, 0], 1, out)
    expect(out[4].y).toBeGreaterThan(r[4].y)
    expect(out[12].x).toBeGreaterThan(r[12].x)
  })
})

describe('doodle-duel grip — holds', () => {
  const all = [...WEAPONS, ...FUSIONS]

  it('every weapon resolves to a grip with sane numbers', () => {
    for (const w of all) {
      const h = holdFor(w)
      expect(GRIPS).toContain(h.grip)
      expect(['fingers', 'thumb', 'barrel']).toContain(h.axis)
      for (const n of [...h.anchor, ...h.pivot, ...h.rot, ...h.present, h.scale]) expect(Number.isFinite(n)).toBe(true)
      expect(h.scale).toBeGreaterThan(0.2)
      expect(h.scale).toBeLessThanOrEqual(1)
      expect(Math.hypot(...h.anchor)).toBeLessThan(2)
    }
  })

  it('every override names a real weapon', () => {
    for (const id of Object.keys(HOLDS)) expect(WEAPON_BY_ID[id]).toBeDefined()
  })

  it('picks sensible grips: fist round handles, cupped balls, pinched thin things, shield handles', () => {
    expect(holdFor(WEAPON_BY_ID['thunder-hammer']).grip).toBe('power')
    expect(holdFor(WEAPON_BY_ID['keo-gay']).grip).toBe('power')
    expect(holdFor(WEAPON_BY_ID.fireball).grip).toBe('ball')
    expect(holdFor(WEAPON_BY_ID.coconut).grip).toBe('ball')
    expect(holdFor(WEAPON_BY_ID.dart).grip).toBe('pinch')
    expect(holdFor(WEAPON_BY_ID['water-gun']).grip).toBe('gun')
    expect(STRING_HOLD.grip).toBe('string')
    for (const w of all.filter((x) => x.use === 'shield')) {
      expect(holdFor(w).grip).toBe('handle')
      const sh = shieldHandle(w.id)
      expect(sh.depth).toBeGreaterThan(0)
    }
    expect(shieldHandle('frying-pan').kind).toBe('pan')
    expect(shieldHandle('umbrella').kind).toBe('shaft')
    expect(shieldHandle('palm-fan').kind).toBe('stem')
  })

  it('pans / fan: the handle leaves the rim and runs into a fist that sits off-centre, the block point still inside the face', () => {
    for (const w of all.filter((x) => x.use === 'shield')) {
      const sh = shieldHandle(w.id)
      // the blocking point (the fist) always stays inside the drawn face
      expect(Math.hypot(sh.offset[0], sh.offset[1])).toBeLessThanOrEqual(SHIELD_MAX_OFFSET)
    }
    for (const id of ['frying-pan', 'magnet-pan', 'palm-fan']) {
      const sh = shieldHandle(id)
      const [ax, ay] = sh.attach
      const [ox, oy] = sh.offset
      // handle at (or past) the rim
      expect(Math.hypot(ax, ay)).toBeGreaterThanOrEqual(0.95)
      // fist clearly off-centre…
      expect(Math.hypot(ox, oy)).toBeGreaterThanOrEqual(0.4)
      // …towards the handle: the fist (at −offset from the face centre) lies between the centre and the rim attach
      expect(-(ax * ox + ay * oy)).toBeGreaterThan(0)
      const fx = -ox
      const fy = -oy
      expect(Math.hypot(fx, fy)).toBeLessThan(Math.hypot(ax, ay))
    }
    // pans: the handle comes off the lower corner on your hand's side
    expect(shieldHandle('frying-pan').attach[0]).toBeGreaterThan(0.5)
    expect(shieldHandle('frying-pan').attach[1]).toBeLessThan(-0.5)
  })

  it('mirrors the model pose for a left hand', () => {
    const h = holdFor(WEAPON_BY_ID['water-gun'])
    expect(holdRotation(h, -1)).toEqual([h.rot[0], -h.rot[1], -h.rot[2]])
    expect(holdPivot(h, -1)).toEqual([-h.pivot[0], h.pivot[1], h.pivot[2]])
    expect(holdRotation(h, 1)).toEqual([...h.rot])
  })

  it('item frame is right-handed and orthonormal, and matches the camera for an upright hand', () => {
    const f = frameOf(right())
    const b = createBasis()
    itemBasis(f, 'fingers', b)
    expect(b.y.y).toBeGreaterThan(0.99)
    expect(b.z.z).toBeGreaterThan(0.99)
    expect(b.x.x).toBeGreaterThan(0.99)
    for (const axis of ['fingers', 'thumb'] as const) {
      for (const j of [right(), left(), turned(right(), 0.4, 0.7)]) {
        itemBasis(frameOf(j), axis, b)
        for (const a of [b.x, b.y, b.z]) expect(len(a)).toBeCloseTo(1, 6)
        expect(dot(b.x, b.y)).toBeCloseTo(0, 6)
        expect(dot(b.y, b.z)).toBeCloseTo(0, 6)
        // x × y = z (right-handed: a proper rotation, never a mirror)
        const c = { x: b.x.y * b.y.z - b.x.z * b.y.y, y: b.x.z * b.y.x - b.x.x * b.y.z, z: b.x.x * b.y.y - b.x.y * b.y.x }
        expect(dot(c, b.z)).toBeCloseTo(1, 6)
      }
    }
    // a handle through the fist points out past the thumb (left of a right hand's back)
    itemBasis(f, 'thumb', b)
    expect(b.y.x).toBeLessThan(-0.9)
  })
})

describe('doodle-duel grip — blending and shields', () => {
  it('fingers close over GRIP_BLEND_MS and open again', () => {
    let a = 0
    for (let t = 0; t < GRIP_BLEND_MS; t += 16) a = easeGrip(a, true, 16)
    expect(a).toBeGreaterThan(0.9)
    a = easeGrip(a, true, 50)
    expect(a).toBe(1)
    expect(easeGrip(1, false, GRIP_BLEND_MS)).toBe(0)
    expect(easeGrip(0.5, false, 0)).toBe(0.5)
    expect(gripWeight(0)).toBe(0)
    expect(gripWeight(1)).toBe(1)
    expect(gripWeight(0.5)).toBeCloseTo(0.5)
  })

  it('a shield drawn in the fist covers the same screen area as where it blocks', () => {
    // Eye at 0, blocking plane 1.3 m out, fist 0.74 m out, handle 6 cm behind the face.
    const D = 1.3
    const fist = 0.74
    const depth = 0.06
    const k = shieldPresentScale(D, fist, depth)
    // face distance from the eye and radius both scale by k → same angular size
    const faceAt = D * k
    expect(faceAt - depth * k).toBeCloseTo(fist, 9)
    const r = 0.24
    expect((r * k) / faceAt).toBeCloseTo(r / D, 9)
    // never blown up, never vanishing
    expect(shieldPresentScale(1.3, 2, 0.06)).toBe(1)
    expect(shieldPresentScale(1.3, 0, 0.06)).toBeGreaterThan(0)
    expect(shieldPresentScale(0, 0.7, 0.06)).toBe(1)
  })
})

describe('doodle-duel grip — fingertips stay apart from each other', () => {
  it('the power fist does not collapse fingertips onto one point', () => {
    const j = right()
    const f = frameOf(j)
    const out: Vec3[] = []
    curlJoints(j, f, GRIP_CURL.power, 1, out)
    for (let a = 1; a < TIPS.length; a++) for (let b = a + 1; b < TIPS.length; b++) expect([TIPS[a], TIPS[b], dist(out[TIPS[a]], out[TIPS[b]]) > 0.08 * f.length]).toEqual([TIPS[a], TIPS[b], true])
  })
})
