import { FPS_METER, createFpsMeter, fpsLabel, fpsTick, fpsTone } from '@/lib/games/doodle-duel/fps-meter'
import { quickFrom } from '@/lib/games/doodle-duel/quick-settings'

/** Feed frames `dt` ms apart for `ms` ms starting at `t0`; returns the end time. */
function run(m: ReturnType<typeof createFpsMeter>, t0: number, dt: number, ms: number): number {
  let t = t0
  while (t < t0 + ms) {
    t += dt
    fpsTick(m, t)
  }
  return t
}

describe('📊 Bảng FPS meter', () => {
  it('reads a steady 60 FPS as 60 with a 16.7 ms frame time', () => {
    const m = createFpsMeter()
    fpsTick(m, 0)
    run(m, 0, 1000 / 60, 1000)
    expect(m.fps).toBeCloseTo(60, 0)
    expect(m.ms).toBeCloseTo(16.7, 1)
    expect(m.low).toBeCloseTo(60, 0)
  })

  it('publishes a reading every half second, not every frame', () => {
    const m = createFpsMeter()
    let published = 0
    fpsTick(m, 0)
    for (let t = 10; t <= 2000; t += 10) if (fpsTick(m, t)) published++
    expect(published).toBe(Math.floor(2000 / FPS_METER.windowMs))
    expect(m.history.length).toBe(published)
  })

  it('shows a stutter in the low even when the average looks fine', () => {
    const m = createFpsMeter()
    fpsTick(m, 0)
    let t = run(m, 0, 1000 / 60, 200)
    t += 100 // one 100 ms hitch
    fpsTick(m, t)
    run(m, t, 1000 / 60, 300)
    expect(m.fps).toBeGreaterThan(40)
    expect(m.low).toBeCloseTo(10, 0)
  })

  it('ignores a long sleep (hidden tab) instead of reporting 1 FPS', () => {
    const m = createFpsMeter()
    fpsTick(m, 0)
    let t = run(m, 0, 1000 / 60, 1000)
    t += 5000
    fpsTick(m, t)
    run(m, t, 1000 / 60, 600)
    expect(m.fps).toBeCloseTo(60, 0)
    expect(Math.min(...m.history)).toBeGreaterThan(50)
  })

  it('keeps only the last 30 s of readings', () => {
    const m = createFpsMeter()
    fpsTick(m, 0)
    run(m, 0, 20, 60_000)
    expect(m.history.length).toBe(FPS_METER.historyLen)
  })

  it('grades smooth / playable / laggy and says so in Vietnamese', () => {
    expect(fpsTone(60)).toBe('good')
    expect(fpsTone(40)).toBe('ok')
    expect(fpsTone(20)).toBe('bad')
    expect(fpsLabel({ fps: 0, low: 0 })).toBe('Đang đo FPS…')
    expect(fpsLabel({ fps: 58.4, low: 41.2 })).toBe('58 khung hình mỗi giây (mượt), thấp nhất 41')
  })

  it('is off unless the player turned it on', () => {
    const base = { sound: true, music: true, sensitivity: 'mid' as const }
    expect(quickFrom(base).showFps).toBe(false)
    expect(quickFrom({ ...base, showFps: true }).showFps).toBe(true)
  })
})
