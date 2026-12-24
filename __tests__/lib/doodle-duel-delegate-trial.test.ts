import { DELEGATE_TRIAL, createTrial, trialCpuFailed, trialRecord, trialTime } from '@/lib/games/doodle-duel/delegate-trial'

function time(t: ReturnType<typeof createTrial>, d: 'GPU' | 'CPU', ms: number, warm = 200) {
  let out: string = 'keep'
  for (let i = 0; i < DELEGATE_TRIAL.samples; i++) out = trialRecord(t, d, i < DELEGATE_TRIAL.warmup ? warm : ms)
  return out
}

describe('hand AI picks GPU or CPU, whichever is faster on this phone', () => {
  it('times the GPU first, then asks for the CPU', () => {
    const t = createTrial()
    expect(t.current).toBe('GPU')
    expect(time(t, 'GPU', 20)).toBe('try-cpu')
    expect(t.current).toBe('CPU')
  })

  it('keeps the GPU when it is clearly faster', () => {
    const t = createTrial()
    time(t, 'GPU', 15)
    expect(time(t, 'CPU', 40)).toBe('decided')
    expect(t.winner).toBe('GPU')
  })

  it('prefers the CPU (leaves the GPU to the 3D view) when it is about as fast', () => {
    const t = createTrial()
    time(t, 'GPU', 30)
    time(t, 'CPU', 33)
    expect(t.winner).toBe('CPU')
  })

  it('switches to the CPU when the GPU is busy and slow', () => {
    const t = createTrial()
    time(t, 'GPU', 220)
    time(t, 'CPU', 100)
    expect(t.winner).toBe('CPU')
  })

  it('ignores warm-up readings and readings from the delegate not being timed', () => {
    expect(trialTime([500, 500, 500, 500, 20, 21, 22])).toBe(21)
    const t = createTrial()
    expect(trialRecord(t, 'CPU', 5)).toBe('keep')
    expect(t.times.CPU).toHaveLength(0)
  })

  it('falls back to the GPU when the CPU cannot start', () => {
    const t = createTrial()
    time(t, 'GPU', 20)
    trialCpuFailed(t)
    expect(t.winner).toBe('GPU')
    expect(trialRecord(t, 'GPU', 1)).toBe('keep')
  })
})
