// Quality tiers of the PlayCanvas renderer (Thấp / Vừa / Cao) and how the
// battle's coarse `quality` prop maps onto them. Pure — the scene applies the
// numbers. Adaptive resolution keeps using adaptive-dpr.ts; when even the
// lowest resolution of a tier is too slow, the governor steps down a tier.

import { DPR_TUNING, DprConfig, DprMeter, clampDpr, meterFrame, newDprMeter } from './adaptive-dpr'

export type TierName = 'low' | 'mid' | 'high'

export interface TierSpec {
  label: string
  /** Device-pixel-ratio range (the device's own ratio caps the top). */
  dpr: [number, number]
  shadows: boolean
  shadowRes: number
  /** MSAA samples of the camera frame (1 = off). */
  samples: number
  bloom: boolean
  /** Analytic sky clouds. */
  clouds: boolean
  /** Particle / mote density multiplier. */
  particles: number
}

export const TIERS: Record<TierName, TierSpec> = {
  low: { label: 'Thấp', dpr: [0.75, 1.25], shadows: false, shadowRes: 0, samples: 1, bloom: false, clouds: false, particles: 0.4 },
  mid: { label: 'Vừa', dpr: [0.85, 1.5], shadows: true, shadowRes: 1024, samples: 1, bloom: true, clouds: true, particles: 0.7 },
  high: { label: 'Cao', dpr: [1, 1.75], shadows: true, shadowRes: 2048, samples: 2, bloom: true, clouds: true, particles: 1 },
}

export interface DeviceHints {
  /** navigator.hardwareConcurrency */
  cores: number
  /** window.devicePixelRatio */
  dpr: number
  /** min(screen.width, screen.height) in CSS px */
  shortSide: number
}

/**
 * The battle passes 'high' / 'low' (4 cores or fewer = 'low'). 'high' becomes Cao on
 * strong devices and Vừa on the rest (a phone with a small, dense screen); 'low' is Thấp.
 */
export function tierForQuality(quality: 'high' | 'low', hints: DeviceHints): TierName {
  if (quality === 'low') return 'low'
  const physical = hints.shortSide * Math.max(1, hints.dpr)
  return hints.cores >= 8 && physical >= 800 ? 'high' : 'mid'
}

/** One step down (Thấp stays Thấp). */
export function lowerTier(t: TierName): TierName {
  return t === 'high' ? 'mid' : 'low'
}

/** DPR config of a tier on this device. */
export function tierDprConfig(t: TierName, deviceDpr: number): DprConfig {
  const [lo, hi] = TIERS[t].dpr
  const max = Math.min(hi, Math.max(lo, deviceDpr || 1))
  return { min: Math.min(lo, max), max }
}

export interface TierGovernor {
  tier: TierName
  cfg: DprConfig
  meter: DprMeter
  /** Frame time collected over the current window (same length as the DPR meter's). */
  windowMs: number
  windowFrames: number
  /** Slow windows in a row while already at the tier's lowest resolution. */
  slowAtFloor: number
}

export const TIER_DROP = {
  /** Slow windows at the lowest resolution before the next tier down. */
  slowWindows: 2,
} as const

export function newTierGovernor(tier: TierName, deviceDpr: number): TierGovernor {
  const cfg = tierDprConfig(tier, deviceDpr)
  return { tier, cfg, meter: newDprMeter(cfg), windowMs: 0, windowFrames: 0, slowAtFloor: 0 }
}

export interface GovernorStep {
  dpr: number
  /** The tier changed this frame (apply its settings). */
  tierChanged: boolean
}

/** Feed one frame time (ms); returns the DPR to render at and whether the tier dropped. Mutates `g`. */
export function governFrame(g: TierGovernor, frameMs: number, deviceDpr: number): GovernorStep {
  const before = g.meter.dpr
  const dpr = meterFrame(g.meter, frameMs, g.cfg)
  if (frameMs > 0 && frameMs <= DPR_TUNING.outlierMs && g.meter.elapsed >= DPR_TUNING.warmupMs) {
    g.windowMs += frameMs
    g.windowFrames++
    if (g.windowMs >= DPR_TUNING.windowMs) {
      const avg = g.windowMs / g.windowFrames
      g.windowMs = 0
      g.windowFrames = 0
      const atFloor = before <= g.cfg.min + 1e-6 && dpr <= g.cfg.min + 1e-6
      g.slowAtFloor = atFloor && avg > DPR_TUNING.slowMs ? g.slowAtFloor + 1 : 0
      if (g.slowAtFloor >= TIER_DROP.slowWindows && g.tier !== 'low') {
        g.tier = lowerTier(g.tier)
        g.cfg = tierDprConfig(g.tier, deviceDpr)
        // Start the new tier near its top: the cheaper settings usually buy the pixels back.
        g.meter = newDprMeter(g.cfg)
        g.meter.elapsed = DPR_TUNING.warmupMs
        g.meter.dpr = clampDpr(g.cfg.max, g.cfg)
        g.slowAtFloor = 0
        return { dpr: g.meter.dpr, tierChanged: true }
      }
    }
  }
  return { dpr, tierChanged: false }
}
