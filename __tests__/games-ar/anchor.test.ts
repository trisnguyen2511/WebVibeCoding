/** @jest-environment node */
import { Anchoring, Bridge, drift, eyeFromQuaternion, eyeFromSheet, fitAnchor, mix, toWorld, type Anchor, type Eye, type Return, type Vec3 } from '@/lib/games/ar/anchor'
import { lookAt } from '../helpers/ar-camera'

const turn = (yaw: number, [x, y, z]: Vec3): Vec3 => [Math.cos(yaw) * x + Math.sin(yaw) * z, y, -Math.sin(yaw) * x + Math.cos(yaw) * z]
/** The opposite of toWorld: what the engine would report for a camera of our world. */
const toSlam = (a: Anchor, e: Eye): Eye => {
  const p = turn(a.yaw, e.p)
  const cols = [0, 1, 2].map((c) => turn(a.yaw, [e.R[c], e.R[3 + c], e.R[6 + c]]))
  return { p: [p[0] * a.scale + a.t[0], p[1] * a.scale + a.t[1], p[2] * a.scale + a.t[2]], R: [0, 1, 2].flatMap((r) => cols.map((c) => c[r])) }
}
const near = (a: number[], b: number[], digits = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits))

const REAL: Anchor = { yaw: 2.4, scale: 3.1, t: [0.4, -1.2, 2.2] }
let seed = 3
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5 }
/** Camera i of a slow sideways walk past the sheet. */
const walk = (i: number) => eyeFromSheet(lookAt([-20 + i * 2, 35, 40 + Math.sin(i) * 3]))
const sight = (anchor: Anchor, i: number, at: number, noise = 0) => {
  const sheet = walk(i)
  const slam = toSlam(anchor, sheet)
  slam.p = slam.p.map((v) => v + rnd() * noise * anchor.scale) as Vec3
  return { sheet, slam, at }
}

describe('ghép thế giới SLAM với tờ giấy', () => {
  it('máy nhìn từ mép dưới giấy thì đứng ở phía +Z, trên sàn, mắt hướng xuống giấy', () => {
    const e = eyeFromSheet(lookAt([0, 50, 100]))
    near(e.p, [0, 1, 0.5])
    // Forward is the camera's -Z axis.
    const ahead = [-e.R[2], -e.R[5], -e.R[8]]
    near(ahead, [0, -1 / Math.hypot(1, 0.5), -0.5 / Math.hypot(1, 0.5)])
    // Right of the screen is right of the page.
    near([e.R[0], e.R[3], e.R[6]], [1, 0, 0])
  })

  it('quaternion của engine cho cùng một kiểu ma trận', () => {
    const e = eyeFromQuaternion({ x: 1, y: 2, z: 3 }, { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 })
    near(e.R, [0, 0, 1, 0, 1, 0, -1, 0, 0])
  })

  it('tìm lại đúng góc xoay, tỉ lệ và vị trí', () => {
    const sightings = Array.from({ length: 20 }, (_, i) => sight(REAL, i, i * 50))
    const found = fitAnchor(sightings)!
    expect(found.anchor.yaw).toBeCloseTo(REAL.yaw, 6)
    expect(found.anchor.scale).toBeCloseTo(REAL.scale, 6)
    near(found.anchor.t, REAL.t)
    expect(found.tilt).toBeLessThan(0.01)
    const eye = walk(7)
    const back = toWorld(found.anchor, toSlam(REAL, eye))
    near(back.p, eye.p)
    near(back.R, eye.R)
  })

  it('đo nhiễu 1 cm vẫn ra tỉ lệ sai dưới 3%', () => {
    const found = fitAnchor(Array.from({ length: 20 }, (_, i) => sight(REAL, i, i * 50, 0.01)))!
    expect(Math.abs(found.anchor.scale / REAL.scale - 1)).toBeLessThan(0.03)
  })

  it('đứng yên một chỗ thì chưa quét xong, đi qua lại mới xong', () => {
    const a = new Anchoring()
    for (let i = 0; i < 40; i++) a.add(sight(REAL, 3, i * 100, 0.002))
    expect(a.current).toBeNull()
    expect(a.progress).toBeLessThan(0.3)
    for (let i = 0; i < 20; i++) a.add(sight(REAL, i, 4000 + i * 100))
    expect(a.progress).toBe(1)
    expect(a.current!.scale).toBeCloseTo(REAL.scale, 1)
  })

  it('rời giấy rồi nhìn lại: báo đúng độ lệch và kéo về đúng chỗ, không báo khi chỉ liếc đi chốc lát', () => {
    const a = new Anchoring()
    const seen: Return[] = []
    a.onReturn = (r) => seen.push(r)
    for (let i = 0; i < 20; i++) a.add(sight(REAL, i, i * 100))
    for (let i = 0; i < 6; i++) a.add(sight(REAL, i, 3500 + i * 100))
    expect(seen).toHaveLength(0)

    // Half a minute later the engine's world has slipped: 12 cm and 3 degrees.
    const slipped: Anchor = { yaw: REAL.yaw + (3 * Math.PI) / 180, scale: REAL.scale, t: [REAL.t[0] + 0.12 * REAL.scale, REAL.t[1], REAL.t[2]] }
    for (let i = 0; i < 2; i++) a.add(sight(slipped, i, 32000 + i * 100))
    // The engine loses its footing for a moment, then finds it again.
    for (let i = 0; i < 8; i++) a.add(sight(slipped, i, 34000 + i * 100))
    expect(seen).toHaveLength(1)
    expect(seen[0].awaySeconds).toBeCloseTo(28, 0)
    expect(seen[0].metres).toBeCloseTo(0.12, 2)
    expect(seen[0].degrees).toBeCloseTo(3, 1)
    // Put right slowly enough not to be seen, and then all the way.
    a.glide(33)
    expect(Math.abs(a.current!.t[0] - slipped.t[0])).toBeGreaterThan(0.1 * REAL.scale)
    for (let i = 0; i < 240; i++) a.glide(33)
    near(a.current!.t, slipped.t, 3)
  })

  it('quay máy nhanh khỏi tờ giấy, engine trễ nhịp: tỉ lệ và chỗ đứng của nhà không đổi', () => {
    const a = new Anchoring()
    for (let i = 0; i < 20; i++) a.add(sight(REAL, i, i * 100))
    const before = { ...a.current! }
    // One metre a second towards the door, while the engine reports where the camera was 300 ms ago.
    for (let i = 1; i <= 8; i++) {
      const eye = (k: number) => eyeFromSheet(lookAt([18 + k * 15, 35 + k * 10, 45]))
      a.add({ sheet: eye(i), slam: toSlam(REAL, eye(Math.max(0, i - 2))), at: 2000 + i * 150 })
    }
    for (let i = 0; i < 60; i++) a.glide(33)
    expect(a.current!.scale / before.scale).toBeCloseTo(1, 2)
    expect(drift(before, a.current!).metres).toBeLessThan(0.02)
  })

  it('engine tự nhảy đi mấy mét thì nhà vẫn đứng yên; đi bộ thật và lúc nó tìm lại chỗ thì giữ nguyên', () => {
    const b = new Bridge()
    const R = [1, 0, 0, 0, 1, 0, 0, 0, 1]
    const at = (x: number, ms: number, steady = true) => b.pass({ p: [x, 0, 0], R }, ms, steady, 2).p[0]
    at(0, 0)
    expect(at(0.5, 100)).toBeCloseTo(0.5) // 25 cm in 100 ms: a quick hand
    expect(at(13, 200)).toBeCloseTo(0.5) // 6 m in 100 ms: not a person
    expect(at(13.4, 300)).toBeCloseTo(0.9) // and on from there
    expect(at(0.9, 400)).toBeCloseTo(0.9) // leaping back undoes it
    expect(at(1.3, 500)).toBeCloseTo(1.3)
    expect(b.leaps).toBe(2)
    at(1.3, 600, false)
    expect(at(9, 700)).toBeCloseTo(9)
    expect(b.leaps).toBe(2)
  })

  it('mix quay theo đường ngắn khi góc vượt qua 180 độ', () => {
    const a: Anchor = { yaw: 3.1, scale: 1, t: [0, 0, 0] }
    const b: Anchor = { yaw: -3.1, scale: 1, t: [0, 0, 0] }
    expect(Math.abs(mix(a, b, 0.5).yaw)).toBeCloseTo(Math.PI, 2)
    expect(drift(a, b).degrees).toBeCloseTo(4.77, 1)
  })
})
