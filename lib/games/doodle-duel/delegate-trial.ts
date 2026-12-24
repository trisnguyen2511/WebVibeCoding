// Hand AI: GPU or CPU? Phones differ — on some the GPU reads the hand fastest,
// on others it is busy drawing the 3D view and the CPU (in the worker's own
// thread) answers sooner. So the worker times both on the first frames of a
// match and keeps the faster one. Pure.

import type { HandDelegate } from './hand-worker-protocol'

export const DELEGATE_TRIAL = {
  /** Readings timed per delegate. */
  samples: 15,
  /** Of those, the first few are warm-up (shader compile, caches) and don't count. */
  warmup: 4,
  /**
   * The CPU keeps the GPU free for the 3D view, so it wins unless the GPU is clearly faster:
   * CPU is chosen when its time ≤ GPU time × this.
   */
  cpuSlack: 1.15,
} as const

export interface DelegateTrial {
  /** Delegate being timed now; null once decided. */
  current: HandDelegate | null
  times: Record<HandDelegate, number[]>
  winner: HandDelegate | null
}

export function createTrial(): DelegateTrial {
  return { current: 'GPU', times: { GPU: [], CPU: [] }, winner: null }
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Time (ms) a delegate takes per reading, warm-up left out. */
export function trialTime(xs: number[]): number {
  return median(xs.slice(Math.min(DELEGATE_TRIAL.warmup, Math.max(0, xs.length - 1))))
}

/**
 * Record a reading that took `ms` on `delegate`. Returns what to do next:
 * 'keep' (go on timing), 'try-cpu' (start timing the CPU), or 'decided' (see trial.winner).
 */
export function trialRecord(t: DelegateTrial, delegate: HandDelegate, ms: number): 'keep' | 'try-cpu' | 'decided' {
  if (t.winner || delegate !== t.current) return 'keep'
  const xs = t.times[delegate]
  xs.push(ms)
  if (xs.length < DELEGATE_TRIAL.samples) return 'keep'
  if (delegate === 'GPU') {
    t.current = 'CPU'
    return 'try-cpu'
  }
  t.winner = trialTime(t.times.CPU) <= trialTime(t.times.GPU) * DELEGATE_TRIAL.cpuSlack ? 'CPU' : 'GPU'
  t.current = null
  return 'decided'
}

/** The CPU couldn't start: the GPU it is. */
export function trialCpuFailed(t: DelegateTrial): void {
  t.winner = 'GPU'
  t.current = null
}
