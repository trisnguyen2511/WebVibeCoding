// Playing with the phone held sideways: camera framing, aim, camera-hand
// mapping, gyro look-around and the lobby hint — in portrait and landscape.

import { cameraAngles, angleDiff } from '@/lib/games/doodle-duel/ar-view'
import {
  DEFAULT_FOV_V,
  LANDSCAPE_FOV_H,
  MIN_FOV_V,
  fovForAspect,
  gestureSpan,
  horizontalFov,
  makeCamera,
  metresPerPixel,
  resizeCamera,
  screenToWorld,
  worldToScreen,
} from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { classifyPose, Landmark, palmSize } from '@/lib/games/doodle-duel/hand-pose'
import * as hm from '@/lib/games/doodle-duel/hand-model'
import { ARM_DELAY_MS, HandAction, HandController, HandSample, handDistance } from '@/lib/games/doodle-duel/interaction'
import { LookFilter } from '@/lib/games/doodle-duel/look-filter'
import {
  isSidewaysAngle,
  normalizeScreenAngle,
  portraitMetric,
  readScreenAngle,
  shouldShowLandscapeHint,
} from '@/lib/games/doodle-duel/orientation'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const PORTRAIT: [number, number] = [390, 844]
const LANDSCAPES: [number, number][] = [
  [844, 390],
  [932, 430],
  [740, 360],
]
const target = v3(0, DUEL_CONFIG.world.opponentBodyY, -DUEL_CONFIG.world.arenaLength)

describe('doodle-duel landscape — aspect-aware field of view', () => {
  it('portrait (and square-ish screens) keep today’s 72° vertical FOV exactly', () => {
    expect(fovForAspect(...PORTRAIT)).toBe(DEFAULT_FOV_V)
    expect(fovForAspect(360, 740)).toBe(DEFAULT_FOV_V)
    expect(fovForAspect(800, 800)).toBe(DEFAULT_FOV_V)
    expect(makeCamera(...PORTRAIT).fovV).toBe(DEFAULT_FOV_V)
  })

  it.each(LANDSCAPES)('%ix%i landscape: a ~90° panorama, not a 115° fish-eye', (w, h) => {
    const fov = fovForAspect(w, h)
    expect(fov).toBeLessThan(DEFAULT_FOV_V)
    expect(fov).toBeGreaterThanOrEqual(MIN_FOV_V)
    const cam = makeCamera(w, h)
    expect(horizontalFov(cam)).toBeCloseTo(LANDSCAPE_FOV_H, 3)
    // Still a much wider view than portrait (~37° across).
    expect(horizontalFov(cam)).toBeGreaterThan(horizontalFov(makeCamera(...PORTRAIT)) * 2)
    // The old fixed 72° would have spread over 110°+.
    expect(horizontalFov({ fovV: DEFAULT_FOV_V, width: w, height: h })).toBeGreaterThan(110)
  })

  it('very wide windows never zoom in past the minimum', () => {
    expect(fovForAspect(3000, 600)).toBe(MIN_FOV_V)
  })

  it('bad sizes fall back to the default', () => {
    expect(fovForAspect(0, 0)).toBe(DEFAULT_FOV_V)
    expect(fovForAspect(NaN, 400)).toBe(DEFAULT_FOV_V)
  })

  it('narrows smoothly as the screen widens (no jump while rotating / resizing)', () => {
    let prev = fovForAspect(400, 800)
    for (let w = 400; w <= 1800; w += 10) {
      const f = fovForAspect(w, 800)
      expect(f).toBeLessThanOrEqual(prev + 1e-9)
      expect(prev - f).toBeLessThan(1)
      prev = f
    }
  })

  it.each(LANDSCAPES)('%ix%i: the opponent fills more of the screen height than with the old 72°', (w, h) => {
    const top = v3(target.x, target.y + 0.6, target.z)
    const bottom = v3(target.x, target.y - 0.6, target.z)
    const cam = makeCamera(w, h)
    const old = { ...cam, fovV: DEFAULT_FOV_V }
    const span = (c: typeof cam) => (worldToScreen(c, bottom).y - worldToScreen(c, top).y) / h
    expect(span(cam)).toBeGreaterThan(span(old) * 1.3)
    // …and stays on screen, framed near the middle.
    const s = worldToScreen(cam, target)
    expect(s.x).toBeCloseTo(w / 2, 3)
    expect(s.y).toBeGreaterThan(h * 0.2)
    expect(s.y).toBeLessThan(h * 0.8)
  })

  it('rotating mid-match: resizeCamera swaps size + FOV but keeps where you look', () => {
    const p = makeCamera(390, 844, 0.2, -0.1)
    const l = resizeCamera(p, 844, 390)
    expect(l.fovV).toBe(fovForAspect(844, 390))
    expect([l.yaw, l.pitch, l.width, l.height]).toEqual([0.2, -0.1, 844, 390])
    expect(resizeCamera(l, 844, 390)).toBe(l)
    expect(resizeCamera(l, 390, 844).fovV).toBe(DEFAULT_FOV_V)
  })
})

describe('doodle-duel landscape — input uses the very camera that is drawn', () => {
  it.each([PORTRAIT, ...LANDSCAPES])('%ix%i: screen ↔ world round-trips (aim lands where you touch)', (w, h) => {
    const cam = makeCamera(w, h, 0.15, -0.05)
    for (const [x, y] of [
      [w * 0.1, h * 0.2],
      [w * 0.5, h * 0.5],
      [w * 0.92, h * 0.85],
    ]) {
      const s = worldToScreen(cam, screenToWorld(cam, x, y, 4))
      expect(s.x).toBeCloseTo(x, 6)
      expect(s.y).toBeCloseTo(y, 6)
    }
  })

  it.each(LANDSCAPES)('%ix%i: the tracked hand lands under its own screen points', (w, h) => {
    const cam = makeCamera(w, h)
    const lm: Landmark[] = [
      { x: w * 0.7, y: h * 0.8, z: 0 },
      { x: w * 0.72, y: h * 0.6, z: -0.02 },
    ]
    const joints = hm.landmarksToWorld(cam, lm, (l) => l, handDistance(0.5), 0.15)
    joints.forEach((j, i) => {
      const s = worldToScreen(cam, j)
      expect(s.x).toBeCloseTo(lm[i].x, 4)
      expect(s.y).toBeCloseTo(lm[i].y, 4)
    })
  })

  it.each(LANDSCAPES)('%ix%i: the touch hand is centred under the finger', (w, h) => {
    const cam = makeCamera(w, h)
    const joints = hm.placeTemplateHand(cam, w * 0.76, h * 0.84, handDistance(0.5), 'open')
    const s = joints.map((j) => worldToScreen(cam, j))
    const cx = s.reduce((a, p) => a + p.x, 0) / s.length
    expect(Math.abs(cx - w * 0.76)).toBeLessThan(w * 0.05)
  })

  it('metres per pixel follow the narrower landscape FOV (throw aim-error maths)', () => {
    const cam = makeCamera(844, 390, 0, 0)
    const centre = screenToWorld(cam, 422, 195, 10)
    const nudged = v3(centre.x + metresPerPixel(cam, 10) * 20, centre.y, centre.z)
    expect(worldToScreen(cam, nudged).x - 422).toBeCloseTo(20, 6)
  })
})

/** Feed (x, y, engaged) samples 16 ms apart on `cam`; collect actions. */
function play(cam: ReturnType<typeof makeCamera>, weaponId: string, path: [number, number, boolean][]): HandAction[] {
  const ctl = new HandController()
  const weapon = getWeapon(weaponId)
  const out: HandAction[] = []
  ctl.update({ t: 0, x: cam.width * 0.5, y: cam.height * 0.7, depth: 0.5, engaged: false, tracked: true }, { cam, weapon, target })
  path.forEach(([x, y, engaged], i) => {
    const s: HandSample = { t: ARM_DELAY_MS + 16 * (i + 1), x, y, depth: 0.5, engaged, tracked: true }
    out.push(...ctl.update(s, { cam, weapon, target }).actions)
  })
  return out
}
function line(from: [number, number], to: [number, number], frames: number, engaged: boolean): [number, number, boolean][] {
  return Array.from({ length: frames }, (_, i) => {
    const k = (i + 1) / frames
    return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, engaged] as [number, number, boolean]
  })
}

describe('doodle-duel landscape — gestures feel the same sideways', () => {
  it('gestureSpan is width × height in portrait and swaps in landscape', () => {
    expect(gestureSpan({ width: 390, height: 844 })).toEqual({ w: 390, h: 844 })
    expect(gestureSpan({ width: 844, height: 390 })).toEqual({ w: 390, h: 844 })
  })

  it('the same physical flick throws with the same power upright and sideways', () => {
    const flick = (cam: ReturnType<typeof makeCamera>) => {
      const x = worldToScreen(cam, target).x
      const y0 = cam.height * 0.85
      // 200 px up in 6 frames (96 ms), then let go.
      const path = [...line([x, y0], [x, y0], 3, true), ...line([x, y0], [x, y0 - 200], 6, true), [x, y0 - 210, false] as [number, number, boolean]]
      const thr = play(cam, 'fireball', path).find((a) => a.type === 'throw')
      if (!thr || thr.type !== 'throw') throw new Error('no throw')
      return thr
    }
    const p = flick(makeCamera(390, 844))
    const l = flick(makeCamera(844, 390))
    expect(l.power).toBeCloseTo(p.power, 6)
    // Aimed straight: no sideways error in landscape either.
    expect(Math.abs(l.velocity.x)).toBeLessThan(1)
  })

  it('a slow nudge that does not count upright does not count sideways either', () => {
    const nudge = (cam: ReturnType<typeof makeCamera>) => {
      const x = worldToScreen(cam, target).x
      const y0 = cam.height * 0.85
      // 40 px over 160 ms ≈ 250 px/s — under the flick threshold in portrait.
      return play(cam, 'fireball', [...line([x, y0], [x, y0], 2, true), ...line([x, y0], [x, y0 - 40], 10, true)]).filter((a) => a.type === 'throw')
    }
    expect(nudge(makeCamera(390, 844))).toHaveLength(0)
    expect(nudge(makeCamera(844, 390))).toHaveLength(0)
  })
})

describe('doodle-duel landscape — camera landmarks → screen (object-cover)', () => {
  const screenL = { w: 844, h: 390 }
  const videoL = { w: 960, h: 540 } // frames rotate with the phone
  const videoP = { w: 540, h: 960 }

  it('landscape frame on a landscape screen: full width, top/bottom cropped evenly', () => {
    const sc = 844 / 960
    expect(hm.videoToScreen({ x: 0.5, y: 0.5 }, videoL, screenL, false)).toEqual({ x: 422, y: 195 })
    const tl = hm.videoToScreen({ x: 0, y: 0 }, videoL, screenL, false)
    expect(tl.x).toBeCloseTo(0, 6)
    expect(tl.y).toBeCloseTo((390 - 540 * sc) / 2, 6)
    expect(tl.y).toBeLessThan(0)
    expect(hm.videoToScreen({ x: 1, y: 1 }, videoL, screenL, false).x).toBeCloseTo(844, 6)
  })

  it('mirrors around the landscape screen centre for a front camera', () => {
    const a = hm.videoToScreen({ x: 0.3, y: 0.4 }, videoL, screenL, false)
    const b = hm.videoToScreen({ x: 0.3, y: 0.4 }, videoL, screenL, true)
    expect(a.x + b.x).toBeCloseTo(844, 6)
    expect(a.y).toBeCloseTo(b.y, 6)
  })

  it('same pixel scale upright and sideways, so a hand moves the same distance on screen', () => {
    // 0.1 of the long side: across in landscape, up/down in portrait.
    const l0 = hm.videoToScreen({ x: 0.45, y: 0.5 }, videoL, screenL, false)
    const l1 = hm.videoToScreen({ x: 0.55, y: 0.5 }, videoL, screenL, false)
    const p0 = hm.videoToScreen({ x: 0.5, y: 0.45 }, videoP, { w: 390, h: 844 }, false)
    const p1 = hm.videoToScreen({ x: 0.5, y: 0.55 }, videoP, { w: 390, h: 844 }, false)
    expect(l1.x - l0.x).toBeCloseTo(p1.y - p0.y, 6)
  })

  it('rotation mid-match: the centre of the frame stays the centre of the screen', () => {
    expect(hm.videoToScreen({ x: 0.5, y: 0.5 }, videoP, { w: 390, h: 844 }, false)).toEqual({ x: 195, y: 422 })
    expect(hm.videoToScreen({ x: 0.5, y: 0.5 }, videoL, screenL, false)).toEqual({ x: 422, y: 195 })
  })
})

/** A hand drawn in camera pixels around the frame centre, normalised to a w × h frame. */
function pixelHand(px: { x: number; y: number }[], w: number, h: number): Landmark[] {
  return px.map((p) => ({ x: (w / 2 + p.x) / w, y: (h / 2 + p.y) / h, z: 0 }))
}
/** Pinch-ish hand: palm 100 px tall, index reaching up, thumb tip 30 px to the side of it. */
function pinchishPx(): { x: number; y: number }[] {
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 60 }))
  lm[0] = { x: 0, y: 60 } // wrist
  lm[9] = { x: 0, y: -40 } // middle knuckle → palm 100 px
  lm[6] = { x: -10, y: -50 }
  lm[8] = { x: -12, y: -110 } // index tip, reaching
  lm[4] = { x: 18, y: -110 } // thumb tip 30 px right of the index tip
  for (const [pip, tip, x] of [
    [10, 12, 4],
    [14, 16, 14],
    [18, 20, 24],
  ]) {
    lm[pip] = { x, y: -30 }
    lm[tip] = { x, y: 0 } // curled
  }
  return lm
}

describe('doodle-duel landscape — hand metrics in portrait units', () => {
  it('portrait frames are left untouched', () => {
    const lm = pixelHand(pinchishPx(), 540, 960)
    expect(portraitMetric(lm, 540, 960)).toBe(lm)
    expect(portraitMetric(lm, 0, 0)).toBe(lm)
  })

  it('the same hand at the same distance has the same palm size upright and sideways', () => {
    const px = pinchishPx()
    const upright = palmSize(pixelHand(px, 540, 960))
    const sideways = pixelHand(px, 960, 540)
    // Raw, the sideways palm would read ~1.8× bigger (= "hand much closer").
    expect(palmSize(sideways) / upright).toBeGreaterThan(1.7)
    expect(palmSize(portraitMetric(sideways, 960, 540))).toBeCloseTo(upright, 9)
    expect(hm.depthFromPalm(palmSize(portraitMetric(sideways, 960, 540)))).toBeCloseTo(hm.depthFromPalm(upright), 9)
  })

  it('the same pose is read upright and sideways (no false pinch in landscape)', () => {
    const px = pinchishPx()
    const upright = classifyPose(pixelHand(px, 540, 960))
    expect(upright).not.toBe('pinch')
    // Raw landscape normalisation shrinks the side gap and inflates the palm: a false pinch.
    expect(classifyPose(pixelHand(px, 960, 540))).toBe('pinch')
    expect(classifyPose(portraitMetric(pixelHand(px, 960, 540), 960, 540))).toBe(upright)
  })

  it('keeps z and only rescales x/y', () => {
    const out = portraitMetric([{ x: 0.5, y: 0.5, z: -0.1 }, { x: 0.2, y: 0.4 }], 960, 540)
    expect(out[0]).toEqual({ x: 0.5 * (960 / 540), y: 0.5 * (540 / 960), z: -0.1 })
    expect(out[1].z).toBeUndefined()
  })
})

describe('doodle-duel landscape — screen angle', () => {
  it('normalises any angle to 0 / 90 / 180 / 270', () => {
    expect(normalizeScreenAngle(0)).toBe(0)
    expect(normalizeScreenAngle(90)).toBe(90)
    expect(normalizeScreenAngle(-90)).toBe(270)
    expect(normalizeScreenAngle(180)).toBe(180)
    expect(normalizeScreenAngle(270)).toBe(270)
    expect(normalizeScreenAngle(450)).toBe(90)
    expect(normalizeScreenAngle(undefined)).toBe(0)
    expect(normalizeScreenAngle(NaN)).toBe(0)
  })

  it('prefers screen.orientation.angle, falls back to window.orientation (old iOS)', () => {
    expect(readScreenAngle(90, -90)).toBe(90)
    expect(readScreenAngle(undefined, -90)).toBe(270)
    expect(readScreenAngle(null, 90)).toBe(90)
    expect(readScreenAngle(undefined, undefined)).toBe(0)
  })

  it('knows which angles are sideways', () => {
    expect([0, 90, 180, 270].map((a) => isSidewaysAngle(normalizeScreenAngle(a)))).toEqual([false, true, false, true])
  })
})

// ── Gyro: build a real device pose for a camera heading / tilt and screen angle,
// turn it into W3C DeviceOrientation angles, and check cameraAngles reads it back.
type M3 = number[][]
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: number[]) => {
  const n = Math.hypot(a[0], a[1], a[2])
  return a.map((x) => x / n)
}

/**
 * Device rotation (columns = device x, y, z in earth East-North-Up) for a rear
 * camera looking at `heading` (deg clockwise from north) and `tilt` (deg up),
 * with the screen turned by `screenAngle` (screen.orientation.angle: 90 = top to the left).
 */
function devicePose(heading: number, tilt: number, screenAngle: number): M3 {
  const f = [Math.sin(rad(heading)) * Math.cos(rad(tilt)), Math.cos(rad(heading)) * Math.cos(rad(tilt)), Math.sin(rad(tilt))]
  const right = unit(cross(f, [0, 0, 1]))
  const up = cross(right, f)
  const c = Math.cos(rad(screenAngle))
  const s = Math.sin(rad(screenAngle))
  const dx = right.map((r, i) => c * r + s * up[i])
  const dy = right.map((r, i) => -s * r + c * up[i])
  const dz = f.map((x) => -x)
  return [0, 1, 2].map((row) => [dx[row], dy[row], dz[row]])
}

/**
 * R = Rz(alpha)·Rx(beta)·Ry(gamma) → W3C angles (beta in [-180,180), gamma in [-90,90)).
 * `other` returns the second Euler solution (gamma outside ±90°) that some browsers
 * report for a moment around the landscape-upright pose.
 */
function toEuler(R: M3, other = false): { alpha: number; beta: number; gamma: number } {
  const wrap = (x: number) => ((((x + 180) % 360) + 360) % 360) - 180
  let beta = deg(Math.asin(Math.max(-1, Math.min(1, R[2][1]))))
  let alpha: number
  let gamma: number
  if (Math.abs(Math.cos(rad(beta))) < 1e-6) {
    // Gimbal lock (phone exactly upright in portrait): put it all in alpha.
    gamma = 0
    alpha = deg(Math.atan2(R[1][0], R[0][0]))
  } else {
    alpha = deg(Math.atan2(-R[0][1], R[1][1]))
    gamma = deg(Math.atan2(-R[2][0], R[2][2]))
  }
  const inRange = gamma >= -90 && gamma < 90
  if (inRange === other) {
    gamma = wrap(gamma + 180)
    beta = wrap(180 - beta)
    alpha = wrap(alpha + 180)
  }
  return { alpha: ((alpha % 360) + 360) % 360, beta, gamma }
}

describe('doodle-duel landscape — gyro look-around in every screen orientation', () => {
  it('the pose builder agrees with the known upright pose', () => {
    const e = toEuler(devicePose(0, 0, 0))
    expect(e.beta).toBeCloseTo(90, 6)
    expect(cameraAngles(e.alpha, e.beta, e.gamma).yaw).toBeCloseTo(0, 6)
  })

  it.each([0, 90, -90, 270, 180])('screen angle %i: heading and tilt read back exactly', (screen) => {
    for (const heading of [0, 35, -120, 179]) {
      for (const tilt of [-30, -5, 0, 20, 45]) {
        const e = toEuler(devicePose(heading, tilt, screen))
        const c = cameraAngles(e.alpha, e.beta, e.gamma)
        expect(angleDiff(c.yaw, heading)).toBeCloseTo(0, 5)
        expect(c.pitch).toBeCloseTo(tilt, 5)
      }
    }
  })

  it.each([90, 270])('screen angle %i: turning right increases yaw, tilting up increases pitch', (screen) => {
    const at = (h: number, t: number) => {
      const e = toEuler(devicePose(h, t, screen))
      return cameraAngles(e.alpha, e.beta, e.gamma)
    }
    expect(angleDiff(at(10, 0).yaw, at(0, 0).yaw)).toBeCloseTo(10, 5)
    expect(at(0, 10).pitch - at(0, 0).pitch).toBeCloseTo(10, 5)
  })

  it('landscape: the browser flipping gamma through ±90° (other Euler solution) changes nothing', () => {
    const R = devicePose(40, 12, 90)
    const a = toEuler(R)
    const b = toEuler(R, true)
    expect(b.gamma).not.toBeCloseTo(a.gamma, 1)
    const ca = cameraAngles(a.alpha, a.beta, a.gamma)
    const cb = cameraAngles(b.alpha, b.beta, b.gamma)
    expect(angleDiff(ca.yaw, cb.yaw)).toBeCloseTo(0, 6)
    expect(ca.pitch).toBeCloseTo(cb.pitch, 6)
  })

  it('a slightly rolled grip (phone not quite level) does not tilt or turn the view', () => {
    for (const screen of [0, 90, 270]) {
      const e0 = toEuler(devicePose(20, 5, screen))
      const e1 = toEuler(devicePose(20, 5, screen + 12))
      const c0 = cameraAngles(e0.alpha, e0.beta, e0.gamma)
      const c1 = cameraAngles(e1.alpha, e1.beta, e1.gamma)
      expect(angleDiff(c1.yaw, c0.yaw)).toBeCloseTo(0, 5)
      expect(c1.pitch).toBeCloseTo(c0.pitch, 5)
    }
  })

  it('the stabilised look offset is identical upright and sideways', () => {
    const run = (screen: number) => {
      const f = new LookFilter()
      let out = { yaw: 0, pitch: 0 }
      for (let i = 0; i <= 60; i++) {
        const t = i * 16
        const e = toEuler(devicePose(100 + Math.min(20, i), 3 + Math.min(8, i / 4), screen))
        f.push(cameraAngles(e.alpha, e.beta, e.gamma), t)
        out = f.step(16) ?? out
      }
      return out
    }
    const p = run(0)
    for (const screen of [90, 270, 180]) {
      const l = run(screen)
      expect(l.yaw).toBeCloseTo(p.yaw, 5)
      expect(l.pitch).toBeCloseTo(p.pitch, 5)
    }
    expect(p.yaw).toBeGreaterThan(15)
  })

  it('re-anchoring after a rotation glides back to centre instead of jumping', () => {
    const f = new LookFilter()
    const feed = (screen: number, h: number, t0: number, n: number) => {
      const outs: { yaw: number; pitch: number }[] = []
      for (let i = 0; i < n; i++) {
        const e = toEuler(devicePose(h, 0, screen))
        f.push(cameraAngles(e.alpha, e.beta, e.gamma), t0 + i * 16)
        const o = f.step(16)
        if (o) outs.push(o)
      }
      return outs
    }
    feed(0, 0, 0, 30)
    // Rotating the phone the player ended up facing 25° to the right.
    const before = feed(90, 25, 480, 40)
    const settled = before[before.length - 1]
    expect(settled.yaw).toBeGreaterThan(20)
    f.recentre()
    const after = feed(90, 25, 1120, 60)
    // First frame barely moves (no snap), and it ends centred.
    expect(Math.abs(after[0].yaw - settled.yaw)).toBeLessThan(settled.yaw * 0.2)
    expect(Math.abs(after[after.length - 1].yaw)).toBeLessThan(1)
  })
})

describe('doodle-duel landscape — lobby hint', () => {
  const base = { coarsePointer: true, width: 390, height: 844, dismissed: false }
  it('shows on a touch phone held upright', () => {
    expect(shouldShowLandscapeHint(base)).toBe(true)
  })
  it('hides once dismissed, in landscape, on tablets and on desktop', () => {
    expect(shouldShowLandscapeHint({ ...base, dismissed: true })).toBe(false)
    expect(shouldShowLandscapeHint({ ...base, width: 844, height: 390 })).toBe(false)
    expect(shouldShowLandscapeHint({ ...base, width: 820, height: 1180 })).toBe(false)
    expect(shouldShowLandscapeHint({ ...base, coarsePointer: false })).toBe(false)
  })
})
