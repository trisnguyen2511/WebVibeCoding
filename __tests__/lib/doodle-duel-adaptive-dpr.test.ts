import { DPR_TUNING, clampDpr, meterFrame, newDprMeter } from '@/lib/games/doodle-duel/adaptive-dpr'

const CFG = { min: 1, max: 1.75 }

/** Feeds `ms` worth of frames of `frameMs` each; returns the last DPR. */
function run(m: ReturnType<typeof newDprMeter>, frameMs: number, ms: number): number {
  let dpr = m.dpr
  for (let t = 0; t < ms; t += frameMs) dpr = meterFrame(m, frameMs, CFG)
  return dpr
}

describe('doodle-duel adaptive DPR', () => {
  it('starts at the max and clamps to the band', () => {
    expect(newDprMeter(CFG).dpr).toBe(1.75)
    expect(clampDpr(3, CFG)).toBe(1.75)
    expect(clampDpr(0.2, CFG)).toBe(1)
  })

  it('keeps full resolution on a smooth device', () => {
    const m = newDprMeter(CFG)
    expect(run(m, 16.7, 20000)).toBe(1.75)
  })

  it('ignores slow frames during warm-up', () => {
    const m = newDprMeter(CFG)
    expect(run(m, 40, DPR_TUNING.warmupMs - 100)).toBe(1.75)
  })

  it('steps down one notch per slow window and stops at the minimum', () => {
    const m = newDprMeter(CFG)
    run(m, 16.7, DPR_TUNING.warmupMs)
    expect(run(m, 33, DPR_TUNING.windowMs + 50)).toBe(1.5)
    expect(run(m, 33, 30000)).toBe(1)
  })

  it('steps back up only after several fast windows in a row', () => {
    const m = newDprMeter(CFG)
    run(m, 16.7, DPR_TUNING.warmupMs)
    run(m, 33, DPR_TUNING.windowMs * 3)
    const low = m.dpr
    expect(low).toBeLessThan(1.75)
    expect(run(m, 14, DPR_TUNING.windowMs * (DPR_TUNING.fastWindowsToRaise - 1))).toBe(low)
    expect(run(m, 14, DPR_TUNING.windowMs * 2)).toBe(low + DPR_TUNING.step)
  })

  it('a middling window resets the fast streak', () => {
    const m = newDprMeter(CFG)
    run(m, 16.7, DPR_TUNING.warmupMs)
    run(m, 33, DPR_TUNING.windowMs + 50)
    const low = m.dpr
    run(m, 14, DPR_TUNING.windowMs * 2)
    run(m, 19, DPR_TUNING.windowMs + 50)
    run(m, 14, DPR_TUNING.windowMs * 2)
    expect(m.dpr).toBe(low)
  })

  it('skips outlier frames (tab switches, GC pauses)', () => {
    const m = newDprMeter(CFG)
    run(m, 16.7, DPR_TUNING.warmupMs)
    for (let i = 0; i < 20; i++) meterFrame(m, 1000, CFG)
    expect(m.dpr).toBe(1.75)
    expect(meterFrame(m, Number.NaN, CFG)).toBe(1.75)
  })
})
