/** @jest-environment node */
import { CODE_DISTANCE, CODES, matPdf, matRects, PAGE_MM, SHEETS } from '@/lib/games/ar/mat'
import { Detector, turn, type Seen } from '@/lib/games/ar/detect'
import { cameraAt, project, type Pose } from '@/lib/games/ar/pose'
import { snagOf, Tracker } from '@/lib/games/ar/tracker'
import { lookAt, photograph } from '../helpers/ar-camera'

const W = 360
const H = 640
const FOCAL = 0.8
const shoot = (pose: Pose, more: Partial<Parameters<typeof photograph>[1]> = {}) => photograph(pose, { w: W, h: H, focal: FOCAL, ...more })

const bits = (n: number) => n.toString(2).split('1').length - 1

describe('tờ giấy in', () => {
  it('mã nào cũng khác hẳn mã khác và khác chính nó khi xoay', () => {
    CODES.forEach((code, i) => {
      const turned = [code, turn(code), turn(turn(code)), turn(turn(turn(code)))]
      turned.slice(1).forEach((t) => expect(bits(t ^ code)).toBeGreaterThanOrEqual(CODE_DISTANCE))
      CODES.slice(i + 1).forEach((other) => turned.forEach((t) => expect(bits(t ^ other)).toBeGreaterThanOrEqual(CODE_DISTANCE)))
      expect(turn(turned[3])).toBe(code)
    })
  })

  it('nằm gọn trong trang A4, chừa lề cho máy in', () => {
    for (const r of SHEETS.flatMap((_, i) => matRects(i))) {
      expect(r.x).toBeGreaterThan(8)
      expect(r.y).toBeGreaterThan(8)
      expect(r.x + r.w).toBeLessThan(PAGE_MM.w - 8)
      expect(r.y + r.h).toBeLessThan(PAGE_MM.h - 12)
    }
  })

  it('xuất PDF đúng cấu trúc, bảng xref trỏ đúng chỗ', () => {
    const pdf = matPdf()
    const at = Number(/startxref\n(\d+)/.exec(pdf)?.[1])
    expect(pdf.slice(at, at + 4)).toBe('xref')
    const offsets = Array.from(pdf.slice(at).matchAll(/^(\d{10}) 00000 n/gm), (m) => Number(m[1]))
    expect(offsets).toHaveLength(5)
    offsets.forEach((o, i) => expect(pdf.slice(o, o + 7)).toBe(`${i + 1} 0 obj`))
    // eslint-disable-next-line no-control-regex
    expect(/^[\x00-\x7f]*$/.test(pdf)).toBe(true)
  })
})

describe('đọc tờ giấy trong ảnh', () => {
  const views: [string, Pose, number][] = [
    ['nhìn thẳng xuống từ 45 cm', lookAt([0, 0, 45]), 0.5],
    ['ngồi xổm, cách nửa mét', lookAt([0, 35, 35]), 0.5],
    ['từ phía đối diện', lookAt([4, -40, 40]), 0.7],
    ['từ bên trái, nghiêng máy', lookAt([-35, 8, 35], [0, 0], 0.5), 0.7],
    ['đứng thẳng, máy cao 1,4 m', lookAt([10, 50, 140]), 4],
  ]
  it.each(views)('%s: vị trí camera lệch trong mức cho phép', (_, real, limit) => {
    const got = new Tracker(FOCAL).track(shoot(real), W, H)
    expect(got).not.toBeNull()
    const want = cameraAt(real)
    expect(Math.hypot(...cameraAt(got!.pose).map((v, i) => v - want[i]))).toBeLessThan(limit)
    // The middle of the sheet must be drawn where it is, whatever the distance.
    const a = project(got!.pose, got!.focal * H, 0, 0)
    const b = project(real, FOCAL * H, 0, 0)
    expect(Math.hypot(a.u - b.u, a.v - b.v)).toBeLessThan(0.6)
  })

  const screens: [string, number, Pose, number][] = [
    ['điện thoại, từ 45 cm', 1, lookAt([0, 30, 34]), 0.5],
    ['điện thoại, từ bên trái 60 cm', 1, lookAt([-40, 10, 44], [0, 0], 0.3), 0.9],
    ['điện thoại, từ 85 cm', 1, lookAt([5, 45, 72]), 2.5],
    ['máy tính bảng, từ 1,2 m', 2, lookAt([10, 50, 110]), 3],
  ]
  it.each(screens)('tờ giấy trên màn hình %s: ra đúng khoảng cách thật, không bị thu nhỏ', (_, sheet, real, limit) => {
    const got = new Tracker(FOCAL).track(shoot(real, { sheet }), W, H)
    expect(got).not.toBeNull()
    const want = cameraAt(real)
    expect(Math.hypot(...cameraAt(got!.pose).map((v, i) => v - want[i]))).toBeLessThan(limit)
  })

  it('bị bàn chân che mất nửa tờ vẫn đọc được', () => {
    const real = lookAt([5, 35, 35])
    const got = new Tracker(FOCAL).track(shoot(real, { cover: (x, y) => x > -0.3 && y > -4 }), W, H)
    expect(got).not.toBeNull()
    expect(got!.markers).toBeLessThan(6)
  })

  it('biết bốn góc trang giấy nằm đâu trong hình', () => {
    const real = lookAt([10, 40, 45])
    const { page } = new Tracker(FOCAL).track(shoot(real), W, H)!
    ;[[-10.5, -14.85], [10.5, -14.85], [10.5, 14.85], [-10.5, 14.85]].forEach(([x, y], i) => {
      const p = project(real, FOCAL, x, y)
      expect(page[i][0]).toBeCloseTo(p.u, 1)
      expect(page[i][1]).toBeCloseTo(p.v, 1)
    })
  })

  it('không đọc được thì nói vì sao: tối, xa, hay chỉ thấy một góc', () => {
    const t = new Tracker(FOCAL)
    const why = (grey: Uint8Array | Uint8ClampedArray) => snagOf(grey, t.seen, !!t.track(grey, W, H))
    expect(why(new Uint8ClampedArray(W * H).fill(20))).toBe('dark')
    expect(why(new Uint8ClampedArray(W * H).fill(120))).toBeNull()
    expect(why(shoot(lookAt([10, 40, 45])))).toBeNull()
    const marker = (side: number): Seen[] => [{ id: 0, corners: [[0, 0], [side, 0], [side, side], [0, side]] }]
    const plain = new Uint8Array(1000).fill(120)
    expect(snagOf(plain, marker(14), false)).toBe('far')
    expect(snagOf(plain, marker(60), false)).toBe('part')
  })

  it('không có giấy thì không bịa ra', () => {
    const grey = shoot(lookAt([0, 35, 35]), { cover: () => true, noise: 12 })
    expect(new Detector().detect(grey, W, H)).toHaveLength(0)
    expect(new Tracker().track(grey, W, H)).toBeNull()
  })

  it('tờ in và tờ trên màn hình cùng trong hình thì chỉ tin một tờ', () => {
    const real = lookAt([0, 35, 35])
    const both = shoot(real)
    // The left half shows the phone's sheet instead.
    const other = shoot(real, { sheet: 1 })
    for (let y = 0; y < H; y++) for (let x = 0; x < W * 0.5; x++) both[y * W + x] = other[y * W + x]
    const got = new Tracker(FOCAL).track(both, W, H)
    if (got) expect(Math.hypot(...cameraAt(got.pose).map((v, i) => v - cameraAt(real)[i]))).toBeLessThan(3)
  })

  it.each([0.68, 1.0])('đi quanh giấy thì tự học ra tiêu cự camera (%f)', (focal) => {
    const tracker = new Tracker()
    let got = null
    for (let i = 0; i < 14; i++) {
      const a = 1.57 + i * 0.17
      const k = (focal / 0.8) * 1.1
      const real = lookAt([Math.cos(a) * 34 * k, Math.sin(a) * 34 * k, (30 + 9 * Math.sin(i / 2)) * k])
      got = tracker.track(shoot(real, { focal, seed: i + 1 }), W, H)
      expect(got).not.toBeNull()
    }
    expect(Math.abs(got!.focal / focal - 1)).toBeLessThan(0.02)
  })
})
