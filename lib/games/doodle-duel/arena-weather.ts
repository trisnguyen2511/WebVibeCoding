// How the 3D scene shows weather hazards, ambient motes, the player's own
// statuses (screen-edge overlay) and the wind-up tell. Pure numbers so the
// PlayCanvas layers stay dumb and the rules are testable. A hazard only shows
// while the engine runs it (state.hazard) — which hazards can run at all is the
// lobby's per-hazard switches (hazards.ts), so a switched-off hazard never shows.

import type { AmbientKind } from './arena-look'
import type { HazardId } from './hazards'
import type { StatusId } from './weapons'
import { STATUS_FX_ORDER, statusFxStrength } from './status-visuals'

/** Target strength (0..1) of each weather look while a hazard runs. */
export interface HazardMood {
  /** Darkness (cúp điện; rain clouds darken a little). */
  night: number
  /** Thick fog pulled in around the lane. */
  fog: number
  rain: number
  wind: number
  /** Dust shaking down, the ground rumbling. */
  quake: number
}

const CALM: HazardMood = Object.freeze({ night: 0, fog: 0, rain: 0, wind: 0, quake: 0 })
const MOODS: Partial<Record<HazardId, HazardMood>> = {
  night: Object.freeze({ ...CALM, night: 1 }),
  rain: Object.freeze({ ...CALM, rain: 1, night: 0.45 }),
  fog: Object.freeze({ ...CALM, fog: 1 }),
  wind: Object.freeze({ ...CALM, wind: 1 }),
  quake: Object.freeze({ ...CALM, quake: 1 }),
}

/** The look a hazard asks for (shared read-only objects: safe to call every frame). */
export function hazardMood(id: HazardId | null | undefined): HazardMood {
  return (id && MOODS[id]) || CALM
}

/**
 * Screenshot / test hook: `?fxhazard=rain` shows that weather LOOK in the 3D scene without the
 * engine running the hazard (no gameplay effect). Only the hazards the scene draws.
 */
export function fxHazardFromQuery(search: string): HazardId | null {
  const m = /[?&]fxhazard=([a-z-]+)/.exec(search)
  const id = m?.[1]
  return id === 'rain' || id === 'wind' || id === 'fog' || id === 'night' || id === 'quake' || id === 'mosquito' ? id : null
}

/** Ease `cur` towards `target` (rate per second), frame-rate independent. */
export function approach(cur: number, target: number, dt: number, rate: number): number {
  const k = 1 - Math.exp(-rate * Math.max(0, dt))
  return cur + (target - cur) * k
}

/** Fog hazard: haze density for a fog strength k — full fog pulls the analytic sky's haze in to FOG_HIDE_M (the old fog's far 11 m): beyond it the scene is a pale wall, the opponent at 9 m a faint shape (its haze also adds bright in-scatter, so this density reads about like the old linear fog). */
export const FOG_HIDE_M = 11
export function fogHazeDensity(base: number, k: number): number {
  const full = 1.1 / FOG_HIDE_M
  return base + (full - base) * Math.max(0, Math.min(1, k))
}

/**
 * Particles to draw for an effect: its maximum × strength × the tier's density,
 * halved under reduced motion (fewer things moving), and never below a readable few once visible.
 */
export function particleCount(max: number, strength: number, density: number, reduced: boolean): number {
  if (strength <= 0.02) return 0
  const n = max * Math.min(1, strength) * density * (reduced ? 0.5 : 1)
  return Math.max(Math.min(max, 8), Math.min(max, Math.floor(n)))
}

/** Motion speed multiplier: everything drifts slowly under reduced motion (nothing flashes or shakes). */
export function motionScale(reduced: boolean): number {
  return reduced ? 0.35 : 1
}

/** Ambient motes per arena at full density. */
export const AMBIENT_MAX: Record<AmbientKind, number> = { none: 0, snow: 520, 'petals-red': 120, 'petals-gold': 110, fireflies: 60, motes: 60, embers: 50 }

/** The player's own statuses shown on the screen edges, strongest first ties broken by draw order. */
export interface EdgeStatus {
  id: StatusId
  strength: number
}

export function playerEdgeStatuses(status: Partial<Record<StatusId, number>>, now: number): EdgeStatus[] {
  const out: EdgeStatus[] = []
  for (const id of STATUS_FX_ORDER) {
    const s = statusFxStrength(status[id], now)
    if (s > 0) out.push({ id, strength: s })
  }
  return out
}

// ── wind-up tell ──────────────────────────────────────────────

/** Last part of an attack wind-up that pulses fast ("it's coming NOW"). */
export const WINDUP_URGENT = 0.75

/** Ring scale pulse at progress p (attacks only get urgent; reduced motion keeps it still). */
export function windUpPulse(p: number, attack: boolean, t: number, reduced: boolean): number {
  if (reduced) return 1
  const urgent = attack && p > WINDUP_URGENT
  return 1 + Math.sin(t * (urgent ? 26 : 9)) * (urgent ? 0.08 : 0.03)
}

/** How many of `segments` ring segments are lit at progress p (fills clockwise from 12 o'clock). */
export function windUpFill(p: number, segments: number): number {
  return Math.max(0, Math.min(segments, Math.floor(Math.max(0, Math.min(1, p)) * segments + 1e-9)))
}

/**
 * Screen-edge arrow for an attacker outside the view: unit direction (x right, y up) from the
 * screen centre towards it, or null when it is on screen. `ndc` = its projected position
 * (−1..1 inside the view; behind the camera when `behind`).
 */
export function offscreenArrow(ndcX: number, ndcY: number, behind: boolean, margin = 0.9): { x: number; y: number } | null {
  let x = ndcX
  let y = ndcY
  if (behind) {
    x = -x
    y = -y
  }
  if (!behind && Math.abs(x) <= margin && Math.abs(y) <= margin) return null
  const l = Math.hypot(x, y)
  if (l < 1e-6) return { x: 0, y: -1 }
  return { x: x / l, y: y / l }
}
