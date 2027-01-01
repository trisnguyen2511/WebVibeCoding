/** @jest-environment node */
import { Filming, Pace, SHARPNESS } from '@/lib/games/ar/pace'
import { cameraChoices, readRates } from '@/lib/games/ar/rates'

const run = (ms: (sharpness: number) => number, frames = 1500) => {
  const p = new Pace()
  for (let i = 0; i < frames; i++) p.add(ms(p.sharpness))
  return p
}

describe('đổi độ nét lấy độ mượt', () => {
  it('máy chạy kịp thì giữ nguyên độ nét', () => expect(run(() => 16.7).sharpness).toBe(SHARPNESS[0]))
  it('vẽ nặng thì giảm dần tới khi kịp, không giảm thêm', () => expect(run((s) => 10 + s * 9).sharpness).toBe(1))
  it('chậm không phải do vẽ (iPhone tiết kiệm pin khoá 30 hình) thì trả lại độ nét', () => expect(run(() => 33.3).sharpness).toBe(SHARPNESS[0]))
  it('đang mượt mà máy nóng lên thì mới giảm', () => {
    const p = new Pace()
    for (let i = 0; i < 1000; i++) p.add(16.7)
    for (let i = 0; i < 400; i++) p.add(12 + p.sharpness * 12)
    expect(p.sharpness).toBeLessThan(SHARPNESS[0])
  })
})

describe('camera 60 hình/giây', () => {
  const fill = (f: Filming, dt: number, ms: number, scanning = false) => { let gave = false; for (let t = 0; t < ms; t += dt) gave = f.add(dt, scanning) || gave; return gave }
  it('máy khoẻ thì giữ 60, khựng một lúc không tính', () => {
    const f = new Filming(() => 1e12)
    expect(fill(f, 17, 20000)).toBe(false)
    expect(fill(f, 60, 2600)).toBe(false)
    expect(fill(f, 17, 20000)).toBe(false)
    expect(f.tired).toBe(false)
  })
  it('chậm liên tục thì lùi về 30, nhớ vài ngày rồi thử lại; chọn lại bằng tay thì thử ngay', () => {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } })
    const f = new Filming(() => 1e12)
    expect(fill(f, 34, 9000, true)).toBe(true)
    expect(new Filming(() => 1e12 + 3600e3).tired).toBe(true)
    expect(new Filming(() => 1e12 + 4 * 86400e3).tired).toBe(false)
    f.forgive()
    expect(f.tired).toBe(false)
    expect(new Filming(() => 1e12).tired).toBe(false)
  })
  it('đọc lựa chọn đã lưu, hỏng thì về mặc định; chỉ mời những mức camera làm được', () => {
    expect(readRates('{"camera":60,"game":30}')).toEqual({ camera: 60, game: 30 })
    expect(readRates('{"camera":61,"game":"x"}')).toEqual({ camera: 'auto', game: 'max' })
    expect(readRates('null')).toEqual({ camera: 'auto', game: 'max' })
    expect(readRates('{')).toEqual({ camera: 'auto', game: 'max' })
    expect(cameraChoices(0)).toEqual(['auto', 30])
    expect(cameraChoices(60)).toEqual(['auto', 30, 60])
    expect(cameraChoices(240)).toEqual(['auto', 30, 60, 120])
  })
})
