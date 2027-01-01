/** @jest-environment node */
import type { Eye } from '@/lib/games/ar/anchor'
import { Steady } from '@/lib/games/ar/steady'

let seed = 1
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2
/** A camera turned `yaw` degrees, a metre up. */
const eye = (yaw: number, x = 0): Eye => {
  const [c, s] = [Math.cos(yaw / 57.2958), Math.sin(yaw / 57.2958)]
  return { p: [x, 1, 0], R: [c, 0, s, 0, 1, 0, -s, 0, c] }
}
const yawOf = (e: Eye) => Math.atan2(e.R[2], e.R[0]) * 57.2958
const shaky = (yaw: number, x = 0): Eye => eye(yaw + rnd() * 0.12, x + rnd() * 0.003)
const rms = (v: number[]) => Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length)
const steps = (v: number[]) => v.slice(1).map((x, i) => x - v[i])

describe.each([[30], [60]])('chống rung ở %i lần/giây', (hz) => {
  const dt = 1000 / hz
  beforeEach(() => { seed = 7 })

  it('để yên máy: rung giảm ít nhất 8 lần', () => {
    const f = new Steady()
    const raw: number[] = []
    const out: number[] = []
    for (let i = 0; i < hz * 8; i++) {
      const e = shaky(20, 1)
      const s = f.pass(e, dt)
      if (i > hz) { raw.push(yawOf(e)); out.push(yawOf(s)) }
    }
    expect(rms(steps(out))).toBeLessThan(rms(steps(raw)) / 8)
  })

  it('xoay hoặc bước đi đều: nhà không bị kéo lê theo sau', () => {
    const f = new Steady()
    let turned = 0
    let walked = 0
    for (let i = 0; i < hz * 2; i++) {
      const t = i / hz
      const s = f.pass(shaky(40 * t, 1.2 * t), dt)
      if (t > 0.5) {
        turned = Math.max(turned, Math.abs(yawOf(s) - 40 * t))
        walked = Math.max(walked, Math.abs(s.p[0] - 1.2 * t))
      }
    }
    expect(turned).toBeLessThan(0.45)
    expect(walked).toBeLessThan(0.02)
  })

  it('xoay thật chậm cũng không tụt lại', () => {
    const f = new Steady()
    let worst = 0
    for (let i = 0; i < hz * 6; i++) worst = Math.max(worst, Math.abs(yawOf(f.pass(shaky((0.8 * i) / hz), dt)) - (0.8 * i) / hz))
    expect(worst).toBeLessThan(0.45)
  })

  it('đang yên mà xoay thì theo kịp ngay, dừng lại thì không trôi quá', () => {
    const f = new Steady()
    for (let i = 0; i < hz * 2; i++) f.pass(shaky(0), dt)
    let worst = 0
    for (let i = 0; i < hz; i++) {
      const u = Math.min(1, i / hz / 0.8)
      const yaw = 30 * u * u * (3 - 2 * u)
      worst = Math.max(worst, Math.abs(yawOf(f.pass(shaky(yaw), dt)) - yaw))
    }
    expect(worst).toBeLessThan(1)
    for (let i = 0; i < hz * 2; i++) f.pass(shaky(30), dt)
    expect(Math.abs(yawOf(f.pass(shaky(30), dt)) - 30)).toBeLessThan(0.15)
  })
})

it('bị dời hẳn đi thì theo luôn, không lướt qua cả phòng', () => {
  const f = new Steady()
  f.pass(eye(0, 0), 33)
  expect(f.pass(eye(0, 2), 33).p[0]).toBe(2)
})

it('xoay quanh mọi hướng vẫn ra đúng hướng', () => {
  for (let yaw = -180; yaw <= 180; yaw += 15) {
    const got = new Steady().pass(eye(yaw), 33)
    eye(yaw).R.forEach((v, i) => expect(got.R[i]).toBeCloseTo(v, 6))
  }
})
