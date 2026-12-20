import {
  CAMERA_CAPTURE,
  CAMERA_FRAME,
  fitVideo,
  handShapeScale,
  mapHandToScreen,
  palmTravelScale,
  pictureCoverage,
  videoPointInBox,
} from '@/lib/games/doodle-duel/camera-frame'
import { videoToScreen } from '@/lib/games/doodle-duel/hand-model'

const PHONE = { w: 390, h: 844 }
const PORTRAIT_4_3 = { w: 720, h: 960 }
const OLD_PORTRAIT_16_9 = { w: 540, h: 960 }

/** A flat open hand centred at (cx, cy) in normalised video coordinates. */
function hand(cx: number, cy: number, spread = 0.08): { x: number; y: number; z: number }[] {
  const palm = new Set([0, 5, 9, 13, 17])
  return Array.from({ length: 21 }, (_, i) => {
    if (palm.has(i)) return { x: cx, y: cy, z: 0 }
    const a = (i / 21) * Math.PI * 2
    return { x: cx + Math.cos(a) * spread, y: cy + Math.sin(a) * spread, z: 0 }
  })
}
const palmOf = (pts: { x: number; y: number }[]) => {
  const idx = [0, 5, 9, 13, 17]
  return { x: idx.reduce((s, i) => s + pts[i].x, 0) / 5, y: idx.reduce((s, i) => s + pts[i].y, 0) / 5 }
}

describe('doodle-duel camera frame — use the whole camera picture', () => {
  it('asks the camera for a sensor-shaped 4:3 picture at 30 fps (16:9 / 60 fps crops the view)', () => {
    expect(CAMERA_CAPTURE.width / CAMERA_CAPTURE.height).toBeCloseTo(4 / 3)
    expect(CAMERA_CAPTURE.frameRate).toBe(30)
  })

  it('contain shows the whole picture inside the box, cover fills it', () => {
    const box = { w: 360, h: 400 }
    const c = fitVideo(PORTRAIT_4_3, box, 'contain')
    expect(c.w).toBeLessThanOrEqual(box.w + 1e-9)
    expect(c.h).toBeLessThanOrEqual(box.h + 1e-9)
    expect(Math.max(c.w / box.w, c.h / box.h)).toBeCloseTo(1)
    const k = fitVideo(PORTRAIT_4_3, box, 'cover')
    expect(k.w).toBeGreaterThanOrEqual(box.w - 1e-9)
    expect(k.h).toBeGreaterThanOrEqual(box.h - 1e-9)
  })

  it('every corner of the picture is visible in the camera check preview', () => {
    const box = { w: 358, h: 439 }
    for (const p of [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }]) {
      const s = videoPointInBox(p, PORTRAIT_4_3, box, false, 'contain')
      expect(s.x).toBeGreaterThanOrEqual(-1e-9)
      expect(s.x).toBeLessThanOrEqual(box.w + 1e-9)
      expect(s.y).toBeGreaterThanOrEqual(-1e-9)
      expect(s.y).toBeLessThanOrEqual(box.h + 1e-9)
    }
    // Cover mode still matches the old mapping.
    const l = { x: 0.3, y: 0.7 }
    const a = videoPointInBox(l, PORTRAIT_4_3, box, true, 'cover')
    const b = videoToScreen(l, PORTRAIT_4_3, box, true)
    expect(a.x).toBeCloseTo(b.x)
    expect(a.y).toBeCloseTo(b.y)
  })

  it('a palm in the middle of the picture lands in the middle of the screen', () => {
    const pts = mapHandToScreen(hand(0.5, 0.5), PORTRAIT_4_3, PHONE, false)
    const p = palmOf(pts)
    expect(p.x).toBeCloseTo(PHONE.w / 2)
    expect(p.y).toBeCloseTo(PHONE.h / 2)
  })

  it('wherever the camera still sees the palm, the drawn palm is on screen', () => {
    for (const video of [PORTRAIT_4_3, { w: 960, h: 720 }, OLD_PORTRAIT_16_9]) {
      for (const gain of [1, 1.25, 1.55 * 1.3]) {
        for (const [x, y] of [[0.02, 0.02], [0.98, 0.5], [0.5, 0.98], [0.1, 0.9]]) {
          const p = palmOf(mapHandToScreen(hand(x, y), video, PHONE, false, gain))
          expect(p.x).toBeGreaterThanOrEqual(CAMERA_FRAME.palmMinX * PHONE.w - 1e-6)
          expect(p.x).toBeLessThanOrEqual(CAMERA_FRAME.palmMaxX * PHONE.w + 1e-6)
          expect(p.y).toBeGreaterThanOrEqual(CAMERA_FRAME.palmMinY * PHONE.h - 1e-6)
          expect(p.y).toBeLessThanOrEqual(CAMERA_FRAME.palmMaxY * PHONE.h + 1e-6)
        }
      }
    }
  })

  it('the palm can reach every screen edge without leaving the camera picture', () => {
    const cov = pictureCoverage(PORTRAIT_4_3, PHONE)
    // The part of the picture that spans the screen is well inside the picture…
    expect(cov.x).toBeLessThan(1)
    expect(cov.y).toBeLessThan(1)
    // …and it is most of the picture, not a narrow crop.
    expect(cov.x).toBeGreaterThan(0.6)
    expect(cov.y).toBeGreaterThan(0.6)
    // Concretely: palm 95% of the way to the coverage box edge → 95% of the way to the screen edge.
    const right = palmOf(mapHandToScreen(hand(0.5 + (cov.x / 2) * 0.95, 0.5), PORTRAIT_4_3, PHONE, false))
    expect(right.x).toBeCloseTo(PHONE.w / 2 + (PHONE.w / 2) * 0.95, 0)
    const bottom = palmOf(mapHandToScreen(hand(0.5, 0.5 + (cov.y / 2) * 0.95), PORTRAIT_4_3, PHONE, false))
    expect(bottom.y).toBeCloseTo(PHONE.h / 2 + (PHONE.h / 2) * 0.95, 0)
  })

  it('uses far more of the picture than the old cover mapping did', () => {
    // Old: 16:9 capture shown with cover — width on screen / width of picture.
    const oldSc = Math.max(PHONE.w / OLD_PORTRAIT_16_9.w, PHONE.h / OLD_PORTRAIT_16_9.h)
    const oldCoverX = PHONE.w / (OLD_PORTRAIT_16_9.w * oldSc)
    // …and a 16:9 capture is itself only 75% of the 4:3 sensor's width.
    const oldOfSensor = oldCoverX * (9 / 16) / (3 / 4)
    const nowOfSensor = pictureCoverage(PORTRAIT_4_3, PHONE).x
    expect(nowOfSensor).toBeGreaterThan(oldOfSensor)
  })

  it('drawing is not lopsided: one axis moves at most maxStretch times faster', () => {
    for (const video of [PORTRAIT_4_3, { w: 960, h: 720 }, { w: 1280, h: 720 }]) {
      for (const screen of [PHONE, { w: 844, h: 390 }]) {
        const t = palmTravelScale(video, screen)
        const r = Math.max(t.x / t.y, t.y / t.x)
        expect(r).toBeLessThanOrEqual(CAMERA_FRAME.maxStretch + 1e-9)
      }
    }
  })

  it('the hand keeps its real shape (uniform size), whatever way up the picture is', () => {
    const portrait = handShapeScale({ w: 720, h: 960 }, PHONE)
    const sideways = handShapeScale({ w: 960, h: 720 }, PHONE)
    expect(sideways).toBeCloseTo(portrait)
    const pts = mapHandToScreen(hand(0.5, 0.5, 0.05), PORTRAIT_4_3, PHONE, false)
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x))
    const h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))
    // A round hand (in pixels of the 720×960 picture) stays round on screen.
    expect(w / h).toBeCloseTo((0.05 * 720) / (0.05 * 960), 1)
  })

  it('a front camera is mirrored', () => {
    const a = palmOf(mapHandToScreen(hand(0.3, 0.5), PORTRAIT_4_3, PHONE, false))
    const b = palmOf(mapHandToScreen(hand(0.3, 0.5), PORTRAIT_4_3, PHONE, true))
    expect(a.x + b.x).toBeCloseTo(PHONE.w)
  })

  it('sensitivity moves the palm further from the middle', () => {
    const lo = palmOf(mapHandToScreen(hand(0.6, 0.5), PORTRAIT_4_3, PHONE, false, 1))
    const hi = palmOf(mapHandToScreen(hand(0.6, 0.5), PORTRAIT_4_3, PHONE, false, 1.5))
    expect(hi.x - PHONE.w / 2).toBeCloseTo((lo.x - PHONE.w / 2) * 1.5)
  })

  it('no landmarks → nothing to draw', () => {
    expect(mapHandToScreen([], PORTRAIT_4_3, PHONE, false)).toEqual([])
  })
})
