import { RECOIL, WEB_STRAND, recoilAmount, recoilKick, strandOpacity, strandPoints } from '@/lib/games/doodle-duel/web-shooter-fx'
import { holdFor, signHoldFor } from '@/lib/games/doodle-duel/grip'
import { restPose } from '@/lib/games/doodle-duel/viewmodel'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { Vec3 } from '@/lib/games/doodle-duel/vec'

/** Palm direction and finger direction (wrist → middle knuckle) of a rest pose, camera-local. */
function palmAndFingers(hold: Parameters<typeof restPose>[0], side: 1 | -1 = 1) {
  const j = restPose(hold, side).joints
  const a = { x: j[5].x - j[0].x, y: j[5].y - j[0].y, z: j[5].z - j[0].z }
  const b = { x: j[17].x - j[0].x, y: j[17].y - j[0].y, z: j[17].z - j[0].z }
  let n = { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
  const nl = Math.hypot(n.x, n.y, n.z)
  // For a left hand the knuckle order is mirrored, so the cross product flips.
  n = { x: (n.x / nl) * side, y: (n.y / nl) * side, z: (n.z / nl) * side }
  const f = { x: j[9].x - j[0].x, y: j[9].y - j[0].y, z: j[9].z - j[0].z }
  const fl = Math.hypot(f.x, f.y, f.z)
  return { palm: n, fingers: { x: f.x / fl, y: f.y / fl, z: f.z / fl } }
}

describe('web shooter hand pose', () => {
  const w = getWeapon('web-shooter')

  it.each([1, -1] as const)('the 🤟 sign lies palm up, fingers reaching into the screen (side %i)', (side) => {
    const { palm, fingers } = palmAndFingers(signHoldFor(w, 'spider'), side)
    expect(palm.y).toBeGreaterThan(0.6)
    // Palm turned a little towards you, so you see it.
    expect(palm.z).toBeGreaterThan(0.2)
    // Fingers forward (away from the camera).
    expect(fingers.z).toBeLessThan(-0.5)
  })

  it('rests palm up too (not the back of the hand)', () => {
    const { palm } = palmAndFingers(holdFor(w))
    expect(palm.y).toBeGreaterThan(0.5)
  })

  it('is a free hand (camera hand drawn as tracked) — other gauntlets keep their authored pose', () => {
    expect(holdFor(w).free).toBe(true)
    expect(signHoldFor(w, 'spider').free).toBe(true)
    expect(holdFor(getWeapon('repulsor-glove')).free).toBeUndefined()
    expect(holdFor(getWeapon('fireball')).free).toBeUndefined()
  })
})

describe('recoil kick', () => {
  it('is zero before the shot and once it settles', () => {
    expect(recoilAmount(-5)).toBe(0)
    expect(recoilAmount(RECOIL.totalMs)).toBe(0)
    expect(recoilAmount(5000)).toBe(0)
    expect(recoilAmount(Number.NaN)).toBe(0)
  })

  it('peaks fast, then springs back with only a small overshoot', () => {
    expect(recoilAmount(0)).toBe(0)
    expect(recoilAmount(RECOIL.attackMs)).toBeCloseTo(1, 5)
    let min = 1
    for (let t = RECOIL.attackMs; t < RECOIL.totalMs; t += 2) min = Math.min(min, recoilAmount(t))
    expect(min).toBeLessThan(0)
    expect(min).toBeGreaterThan(-0.1)
    expect(Math.abs(recoilAmount(RECOIL.totalMs - 1))).toBeLessThan(0.01)
  })

  it('flicks the fingers up and the hand back; smaller with reduced motion', () => {
    const full = recoilKick(RECOIL.attackMs, false, { pitch: 0, back: 0, lift: 0 })
    const calm = recoilKick(RECOIL.attackMs, true, { pitch: 0, back: 0, lift: 0 })
    expect(full.pitch).toBeCloseTo(RECOIL.pitch, 5)
    expect(full.back).toBeGreaterThan(0)
    expect(full.lift).toBeGreaterThan(0)
    expect(calm.pitch).toBeCloseTo(RECOIL.pitch * RECOIL.reducedScale, 5)
    // A light kick: well under 30°.
    expect(full.pitch).toBeLessThan(Math.PI / 6)
  })
})

describe('web strand', () => {
  const from: Vec3 = { x: 0.2, y: 1.1, z: 1.5 }
  const to: Vec3 = { x: 0, y: 1.3, z: -2 }

  it('runs from the wrist to the blob', () => {
    const pts = strandPoints(from, to, 50, [])
    expect(pts).toHaveLength(WEB_STRAND.points)
    expect(pts[0]).toEqual(from)
    const last = pts[pts.length - 1]
    expect(last.x).toBeCloseTo(to.x, 6)
    expect(last.y).toBeCloseTo(to.y, 6)
    expect(last.z).toBeCloseTo(to.z, 6)
  })

  it('sags a little in the middle and its ripple dies away', () => {
    const mid = Math.floor(WEB_STRAND.points / 2)
    const early = strandPoints(from, to, 0, [])
    const late = strandPoints(from, to, 2000, [])
    const t = mid / (WEB_STRAND.points - 1)
    const straightY = from.y + (to.y - from.y) * t
    expect(late[mid].y).toBeLessThan(straightY)
    const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
    expect(straightY - late[mid].y).toBeLessThanOrEqual(WEB_STRAND.sag * len + 1e-9)
    const side = (p: Vec3) => Math.abs(p.x - (from.x + (to.x - from.x) * t))
    expect(side(late[mid])).toBeLessThan(1e-3)
    expect(Number.isFinite(early[mid].x)).toBe(true)
  })

  it('reuses the output buffer (no allocation per frame)', () => {
    const buf: Vec3[] = []
    const a = strandPoints(from, to, 10, buf)
    const first = a[3]
    strandPoints(from, to, 20, buf)
    expect(buf[3]).toBe(first)
  })

  it('is solid right after the shot, then fades out', () => {
    expect(strandOpacity(0)).toBe(1)
    expect(strandOpacity(WEB_STRAND.holdMs)).toBe(1)
    const mid = strandOpacity(WEB_STRAND.holdMs + WEB_STRAND.fadeMs / 2)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(strandOpacity(WEB_STRAND.holdMs + WEB_STRAND.fadeMs)).toBe(0)
    expect(strandOpacity(-1)).toBe(0)
  })
})

describe('free hand (camera): the device rides on the tracked wrist', () => {
  it('recovers the viewmodel turn from a tracked hand in the rest shape', async () => {
    const { handQuat, quatConj, quatMul, rotateVec } = await import('@/lib/games/doodle-duel/viewmodel')
    const hold = holdFor(getWeapon('web-shooter'))
    for (const side of [1, -1] as const) {
      const rest = restPose(hold, side)
      // Some world turn of the whole hand.
      const ang = 0.9
      const ax = { x: 0.3, y: 0.8, z: -0.52 }
      const al = Math.hypot(ax.x, ax.y, ax.z)
      const Q = { x: (ax.x / al) * Math.sin(ang / 2), y: (ax.y / al) * Math.sin(ang / 2), z: (ax.z / al) * Math.sin(ang / 2), w: Math.cos(ang / 2) }
      const L = 0.08
      const origin = { x: 0.1, y: 1.4, z: -0.6 }
      const joints = rest.joints.map((j) => {
        const v = rotateVec(Q, j, { x: 0, y: 0, z: 0 })
        return { x: origin.x + v.x * L, y: origin.y + v.y * L, z: origin.z + v.z * L }
      })
      const qh = { x: 0, y: 0, z: 0, w: 1 }
      expect(handQuat(joints, side, qh)).toBe(true)
      const qv = quatMul(qh, quatConj(rest.frame, { x: 0, y: 0, z: 0, w: 1 }), { x: 0, y: 0, z: 0, w: 1 })
      // Same rotation as Q (q and −q are the same turn).
      const dot = Math.abs(qv.x * Q.x + qv.y * Q.y + qv.z * Q.z + qv.w * Q.w)
      expect(dot).toBeCloseTo(1, 4)
    }
  })
})
