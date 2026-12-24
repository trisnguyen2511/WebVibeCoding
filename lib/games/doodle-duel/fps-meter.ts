// 📊 Bảng FPS: frame-rate meter for the in-game FPS panel (⏸ menu toggles it). Pure.
//
// Feed it one timestamp per displayed frame (requestAnimationFrame). Every
// `windowMs` it publishes the average FPS, the average frame time, the "low"
// (FPS of the slowest frame in that window — the stutter you feel) and keeps
// a short history for the sparkline. A long gap (tab hidden, phone locked)
// restarts the window instead of reporting a fake 1 FPS.

export const FPS_METER = {
  /** How often a new reading is published (ms). */
  windowMs: 500,
  /** Readings kept for the sparkline (500 ms each → the last 30 s). */
  historyLen: 60,
  /** A frame longer than this means the page was asleep: start over (ms). */
  gapMs: 1000,
  /** Sparkline / colour scale top (FPS). */
  scaleMax: 60,
  /** At or above: smooth. */
  good: 50,
  /** At or above: playable; below: laggy. */
  ok: 30,
} as const

export interface FpsMeter {
  /** Last frame's timestamp (ms), or -1 before the first frame / after a gap. */
  last: number
  /** Time and frames gathered in the current window. */
  acc: number
  frames: number
  /** Longest frame in the current window (ms). */
  worst: number
  /** Latest reading (0 until the first window closes). */
  fps: number
  ms: number
  low: number
  /** Past FPS readings, oldest first, at most FPS_METER.historyLen. */
  history: number[]
}

export function createFpsMeter(): FpsMeter {
  return { last: -1, acc: 0, frames: 0, worst: 0, fps: 0, ms: 0, low: 0, history: [] }
}

/** Count a frame shown at `now` (ms). Returns true when a new reading was published. */
export function fpsTick(m: FpsMeter, now: number, windowMs: number = FPS_METER.windowMs): boolean {
  if (m.last < 0) {
    m.last = now
    return false
  }
  const dt = now - m.last
  m.last = now
  if (!(dt > 0)) return false
  if (dt > FPS_METER.gapMs) {
    m.acc = 0
    m.frames = 0
    m.worst = 0
    return false
  }
  m.acc += dt
  m.frames++
  if (dt > m.worst) m.worst = dt
  if (m.acc < windowMs) return false
  m.fps = (m.frames * 1000) / m.acc
  m.ms = m.acc / m.frames
  m.low = 1000 / m.worst
  m.history.push(m.fps)
  if (m.history.length > FPS_METER.historyLen) m.history.splice(0, m.history.length - FPS_METER.historyLen)
  m.acc = 0
  m.frames = 0
  m.worst = 0
  return true
}

export type FpsTone = 'good' | 'ok' | 'bad'

export function fpsTone(fps: number): FpsTone {
  return fps >= FPS_METER.good ? 'good' : fps >= FPS_METER.ok ? 'ok' : 'bad'
}

/** Screen-reader / tooltip text, e.g. "58 khung hình mỗi giây, thấp nhất 41". */
export function fpsLabel(m: Pick<FpsMeter, 'fps' | 'low'>): string {
  if (!m.fps) return 'Đang đo FPS…'
  const word = { good: 'mượt', ok: 'tạm được', bad: 'giật' }[fpsTone(m.fps)]
  return `${Math.round(m.fps)} khung hình mỗi giây (${word}), thấp nhất ${Math.round(m.low)}`
}
