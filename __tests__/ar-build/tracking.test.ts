import { CODE_DISTANCE, CODES, matPdf, matRects, PAGE_MM } from '@/lib/ar-build/mat'
import { Detector, turn } from '@/lib/ar-build/detect'
import { blend, cameraAt, project, type Pose } from '@/lib/ar-build/pose'
import { Tracker } from '@/lib/ar-build/tracker'
import { lookAt, photograph } from '../helpers/ar-camera'

const W = 360
const H = 640
const FOCAL = 0.8

const bits = (n: number) => n.toString(2).split('1').length - 1

/** Worst distance in pixels between where a block corner is drawn and where it belongs, over the whole board and up to 6 blocks high. */
function drawnOff(got: Pose, gotFocal: number, real: Pose, realFocal = FOCAL): number {
  let worst = 0
  for (const x of [-6, 0, 6]) for (const y of [-7.5, 0, 7.5]) for (const z of [0, -6]) {
    const a = project(got, gotFocal * H, x, y, z)
    const b = project(real, realFocal * H, x, y, z)
    if (b.depth < 1 || Math.abs(b.u) > W / 2 || Math.abs(b.v) > H / 2) continue
    worst = Math.max(worst, Math.hypot(a.u - b.u, a.v - b.v))
  }
  return worst
}

describe('thảm in', () => {
  it('mã nào cũng khác hẳn mã khác và khác chính nó khi xoay', () => {
    CODES.forEach((code, i) => {
      const turned = [code, turn(code), turn(turn(code)), turn(turn(turn(code)))]
      turned.slice(1).forEach((t) => expect(bits(t ^ code)).toBeGreaterThanOrEqual(CODE_DISTANCE))
      CODES.slice(i + 1).forEach((other) => turned.forEach((t) => expect(bits(t ^ other)).toBeGreaterThanOrEqual(CODE_DISTANCE)))
      expect(turn(turned[3])).toBe(code)
    })
    expect(CODES).toHaveLength(20)
  })

  it('nằm gọn trong trang A4, chừa lề cho máy in', () => {
    for (const r of matRects()) {
      expect(r.x).toBeGreaterThan(8)
      expect(r.y).toBeGreaterThan(20)
      expect(r.x + r.w).toBeLessThan(PAGE_MM.w - 8)
      expect(r.y + r.h).toBeLessThan(PAGE_MM.h - 20)
    }
  })

  it('xuất PDF đúng cấu trúc, bảng xref trỏ đúng chỗ', () => {
    const pdf = matPdf()
    const at = Number(/startxref\n(\d+)/.exec(pdf)?.[1])
    expect(pdf.slice(at, at + 4)).toBe('xref')
    const offsets = Array.from(pdf.slice(at).matchAll(/^(\d{10}) 00000 n/gm), (m) => Number(m[1]))
    offsets.forEach((o, i) => expect(pdf.slice(o, o + 7)).toBe(`${i + 1} 0 obj`))
    // eslint-disable-next-line no-control-regex
    expect(/^[\x00-\x7f]*$/.test(pdf)).toBe(true)
  })
})

describe('tìm thảm trong ảnh', () => {
  const views: [string, Pose][] = [
    ['nhìn thẳng xuống', lookAt([0, 0, 26])],
    ['góc ngồi bình thường', lookAt([0, 18, 18])],
    ['từ phía đối diện', lookAt([2, -18, 18])],
    ['từ bên trái, nghiêng máy', lookAt([-17, 4, 16], [0, 0], 0.5)],
    ['thấp, gần sát bàn', lookAt([10, 20, 10])],
    ['sát một góc', lookAt([5, 12, 9], [3, 4])],
  ]
  it.each(views)('%s: khối vẽ lệch dưới 1,5 điểm ảnh', (_, real) => {
    const got = new Tracker(FOCAL).track(photograph(real, { w: W, h: H, focal: FOCAL }), W, H, 0)
    expect(got).not.toBeNull()
    expect(got!.markers).toBeGreaterThanOrEqual(4)
    expect(drawnOff(got!.pose, got!.focal, real)).toBeLessThan(1.5)
  })

  it('bị tay che mất nửa thảm vẫn định vị được', () => {
    const real = lookAt([3, 18, 18])
    const grey = photograph(real, { w: W, h: H, focal: FOCAL, cover: (x, y) => x > -1 && y > -4 })
    const got = new Tracker(FOCAL).track(grey, W, H, 0)
    expect(got).not.toBeNull()
    expect(got!.markers).toBeLessThan(14)
    expect(drawnOff(got!.pose, got!.focal, real)).toBeLessThan(2.5)
  })

  it('không có thảm thì không bịa ra', () => {
    const real = lookAt([0, 18, 18])
    const grey = photograph(real, { w: W, h: H, focal: FOCAL, cover: () => true, noise: 12 })
    expect(new Detector().detect(grey, W, H)).toHaveLength(0)
    expect(new Tracker().track(grey, W, H, 0)).toBeNull()
  })

  it('hai máy nhìn từ hai phía thống nhất một chỗ trên bàn', () => {
    const a = lookAt([1, 19, 17])
    const b = lookAt([-4, -17, 19], [1, 0], 0.2)
    const eye = (real: Pose, seed: number) => cameraAt(new Tracker(FOCAL).track(photograph(real, { w: W, h: H, focal: FOCAL, seed }), W, H, 0)!.pose)
    const near = (got: number[], want: number[]) => expect(Math.hypot(...got.map((v, i) => v - want[i]))).toBeLessThan(0.35)
    near(eye(a, 1), cameraAt(a))
    near(eye(b, 2), cameraAt(b))
  })
})

describe('bám theo thảm', () => {
  it('máy để yên thì hình không rung', () => {
    const real = lookAt([2, 18, 17])
    const tracker = new Tracker(FOCAL)
    const spots: { u: number; v: number }[] = []
    for (let i = 0; i < 14; i++) {
      const got = tracker.track(photograph(real, { w: W, h: H, focal: FOCAL, noise: 7, seed: i + 1 }), W, H, i * 33)
      if (i > 5) spots.push(project(got!.pose, got!.focal * H, 5, -6, -3))
    }
    const spread = (k: 'u' | 'v') => Math.max(...spots.map((s) => s[k])) - Math.min(...spots.map((s) => s[k]))
    expect(spread('u')).toBeLessThan(0.5)
    expect(spread('v')).toBeLessThan(0.5)
  })

  it.each([0.68, 1.0])('đi quanh bàn thì tự học ra tiêu cự camera (%f)', (focal) => {
    const tracker = new Tracker()
    let got = null
    let real = lookAt([0, 18, 18])
    for (let i = 0; i < 26; i++) {
      const a = 1.57 + i * 0.09
      const d = 20 * (focal / 0.8)
      real = lookAt([Math.cos(a) * d, Math.sin(a) * d, (13 + 5 * Math.sin(i / 3)) * (focal / 0.8)])
      got = tracker.track(photograph(real, { w: W, h: H, focal, seed: i + 1 }), W, H, i * 33)
      expect(got).not.toBeNull()
    }
    expect(tracker.focalIsLearned).toBe(true)
    expect(Math.abs(got!.focal / focal - 1)).toBeLessThan(0.02)
    expect(drawnOff(got!.pose, got!.focal, real, focal)).toBeLessThan(2.5)
  })

  it('blend đi từ tư thế này sang tư thế kia', () => {
    const a = lookAt([0, 18, 18])
    const b = lookAt([6, 16, 18])
    expect(blend(a, b, 1)).toBe(b)
    const c = blend(a, b, 0.9999999)
    c.R.forEach((v, i) => expect(v).toBeCloseTo(b.R[i], 4))
    blend(a, b, 0).R.forEach((v, i) => expect(v).toBeCloseTo(a.R[i], 6))
  })
})
