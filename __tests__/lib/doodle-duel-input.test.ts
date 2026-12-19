import { aimMultiplier, angleDiff, cameraAngles, projectDirection } from '@/lib/games/doodle-duel/ar-view'
import { classifyPose, Landmark, palmCenter, palmSize } from '@/lib/games/doodle-duel/hand-pose'
import { DRAWING_GAP_MS, StrokeCollector } from '@/lib/games/doodle-duel/stroke'

describe('doodle-duel AR view', () => {
  it('phone upright facing north looks at yaw 0, pitch 0', () => {
    const c = cameraAngles(0, 90, 0)
    expect(c.yaw).toBeCloseTo(0, 5)
    expect(c.pitch).toBeCloseTo(0, 5)
  })

  it('turning the phone left (alpha +90) looks west (yaw -90)', () => {
    expect(cameraAngles(90, 90, 0).yaw).toBeCloseTo(-90, 5)
  })

  it('tilting the phone back (beta > 90) looks up', () => {
    expect(cameraAngles(0, 120, 0).pitch).toBeCloseTo(30, 5)
  })

  it('wraps angle differences', () => {
    expect(angleDiff(170, -170)).toBe(-20)
    expect(angleDiff(-170, 170)).toBe(20)
  })

  it('centred target = full aim, off-screen = miss', () => {
    const cam = { yaw: 0, pitch: 0 }
    const centre = projectDirection(0, 0, cam, 400, 800)
    expect(centre.x).toBe(200)
    expect(aimMultiplier(centre, 400, 800)).toBeCloseTo(1)
    const away = projectDirection(90, 0, cam, 400, 800)
    expect(away.onScreen).toBe(false)
    expect(aimMultiplier(away, 400, 800)).toBe(0)
  })
})

/** Build a fake 21-landmark hand: wrist at origin, fingers pointing up (y-) when extended. */
function hand(ext: { index: boolean; middle: boolean; ring: boolean; pinky: boolean }): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.8 }))
  const finger = (pip: number, tip: number, x: number, up: boolean) => {
    lm[pip] = { x, y: 0.6 }
    lm[tip] = up ? { x, y: 0.4 } : { x, y: 0.7 }
  }
  finger(6, 8, 0.45, ext.index)
  finger(10, 12, 0.5, ext.middle)
  finger(14, 16, 0.55, ext.ring)
  finger(18, 20, 0.6, ext.pinky)
  lm[9] = { x: 0.5, y: 0.65 } // middle knuckle → palm size 0.15
  return lm
}

describe('doodle-duel hand pose', () => {
  it('detects pointing, open palm and fist', () => {
    expect(classifyPose(hand({ index: true, middle: false, ring: false, pinky: false }))).toBe('point')
    expect(classifyPose(hand({ index: true, middle: true, ring: true, pinky: true }))).toBe('open')
    expect(classifyPose(hand({ index: false, middle: false, ring: false, pinky: false }))).toBe('grab')
    expect(classifyPose(hand({ index: true, middle: true, ring: false, pinky: false }))).toBe('peace')
  })

  it('only counts ✌️ when the two fingers are spread', () => {
    const together = hand({ index: true, middle: true, ring: false, pinky: false })
    together[8] = { x: 0.49, y: 0.4 }
    expect(classifyPose(together)).toBe('other')
  })

  it('detects a pinch only when the index finger reaches out', () => {
    const pinch = hand({ index: true, middle: false, ring: false, pinky: false })
    pinch[4] = { x: 0.46, y: 0.41 } // thumb tip on the index tip
    expect(classifyPose(pinch)).toBe('pinch')
    const fist = hand({ index: false, middle: false, ring: false, pinky: false })
    fist[4] = { x: 0.45, y: 0.7 } // thumb resting on a curled index finger
    expect(classifyPose(fist)).toBe('grab')
  })

  it('measures palm size and centre', () => {
    const lm = hand({ index: true, middle: true, ring: true, pinky: true })
    expect(palmSize(lm)).toBeCloseTo(0.15)
    expect(palmCenter(lm).y).toBeCloseTo(0.725)
  })

  it('needs all 21 landmarks', () => {
    expect(classifyPose([])).toBe('other')
  })
})

describe('doodle-duel stroke collector', () => {
  it('finishes a drawing after the pen stays up for the gap', () => {
    const c = new StrokeCollector()
    c.penDown(0, 0, 0)
    c.penMove(50, 0)
    c.penMove(100, 0)
    c.penUp(100)
    expect(c.tick(100 + DRAWING_GAP_MS - 1)).toBeNull()
    const done = c.tick(100 + DRAWING_GAP_MS)
    expect(done).toHaveLength(3)
    expect(c.hasInk).toBe(false)
  })

  it('keeps multiple strokes in one drawing if the pause is short', () => {
    const c = new StrokeCollector()
    c.penDown(0, 0, 0)
    c.penMove(100, 100)
    c.penUp(100)
    c.penDown(100, 0, 200)
    c.penMove(0, 100)
    c.penUp(300)
    const done = c.tick(300 + DRAWING_GAP_MS)!
    expect(new Set(done.map((p) => p.stroke)).size).toBe(2)
  })
})
