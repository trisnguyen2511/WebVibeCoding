// Adaptive render resolution for the 3D duel: when a phone can't hold a smooth
// frame rate, render fewer pixels (lower device-pixel ratio) instead of
// stuttering; step back up once frames are fast again. Pure logic — the scene
// feeds it frame times and applies the returned DPR.

export interface DprConfig {
  /** Lowest DPR it may drop to. */
  min: number
  /** Highest DPR (already capped by the device's own pixel ratio). */
  max: number
}

export const DPR_TUNING = {
  /** Size of one DPR step. */
  step: 0.25,
  /** Average frame time (ms) above which a window counts as slow (~45 fps). */
  slowMs: 22,
  /** Average frame time (ms) below which a window counts as fast (~57 fps). */
  fastMs: 17.5,
  /** Length of one measuring window (ms). */
  windowMs: 1500,
  /** Ignore the first part of a match (shader compiles, model uploads). */
  warmupMs: 2500,
  /** Fast windows in a row needed before stepping back up (avoids flip-flopping). */
  fastWindowsToRaise: 3,
  /** Single frames longer than this (tab switch, GC pause) are left out of the average. */
  outlierMs: 250,
} as const

export interface DprMeter {
  dpr: number
  /** Time measured so far, including warm-up (ms). */
  elapsed: number
  windowMs: number
  windowFrames: number
  fastStreak: number
}

export function clampDpr(value: number, cfg: DprConfig): number {
  return Math.min(cfg.max, Math.max(cfg.min, value))
}

export function newDprMeter(cfg: DprConfig): DprMeter {
  return { dpr: cfg.max, elapsed: 0, windowMs: 0, windowFrames: 0, fastStreak: 0 }
}

/**
 * Feeds one frame time (ms) into the meter (mutated in place — it runs every frame)
 * and returns the DPR to render at. The value only changes at the end of a window.
 */
export function meterFrame(m: DprMeter, frameMs: number, cfg: DprConfig): number {
  if (!(frameMs > 0) || frameMs > DPR_TUNING.outlierMs) return m.dpr
  m.elapsed += frameMs
  if (m.elapsed < DPR_TUNING.warmupMs) return m.dpr
  m.windowMs += frameMs
  m.windowFrames++
  if (m.windowMs < DPR_TUNING.windowMs) return m.dpr
  const avg = m.windowMs / m.windowFrames
  m.windowMs = 0
  m.windowFrames = 0
  if (avg > DPR_TUNING.slowMs) {
    m.fastStreak = 0
    m.dpr = clampDpr(m.dpr - DPR_TUNING.step, cfg)
  } else if (avg < DPR_TUNING.fastMs) {
    m.fastStreak++
    if (m.fastStreak >= DPR_TUNING.fastWindowsToRaise) {
      m.fastStreak = 0
      m.dpr = clampDpr(m.dpr + DPR_TUNING.step, cfg)
    }
  } else {
    m.fastStreak = 0
  }
  return m.dpr
}
