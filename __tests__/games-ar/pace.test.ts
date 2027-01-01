/** @jest-environment node */
import { Pace, SHARPNESS } from '@/lib/games/ar/pace'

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
