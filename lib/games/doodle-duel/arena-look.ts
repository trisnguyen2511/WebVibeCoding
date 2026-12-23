// How each arena is lit in the PlayCanvas renderer: time of day (picks the HDRI,
// sun / moon and sky) plus colour tints taken from the arena's own data in
// arenas.ts, so every arena still feels distinct while they share one set of
// props. Pure — components/games/doodle-duel/pc/arenas reads it.

import { ARENA_BY_ID, ArenaId, ArenaSpec } from './arenas'
import { hexToRgb } from './arena-readability'

export type TimeOfDay = 'day' | 'dusk' | 'night'

/** Time of day per arena (night markets and festivals at night, the beach and school by day). */
export const ARENA_TIME: Record<ArenaId, TimeOfDay> = {
  rooftop: 'dusk',
  'night-market': 'night',
  beach: 'day',
  'pine-hill': 'day',
  noel: 'night',
  school: 'day',
  tet: 'dusk',
  'trung-thu': 'night',
}

export type Rgb = [number, number, number]

export interface ArenaLook {
  tod: TimeOfDay
  /** Colour grading tint (multiplies the frame; ~1 ± 0.1). */
  grade: Rgb
  /** Sun (day / dusk) or moon (night) light colour, linear-ish 0..1. */
  sun: Rgb
  /** × the time of day's sun intensity. */
  sunScale: number
  /** Distance fog colour and range (m). */
  fog: { color: Rgb; start: number; end: number }
  /** Rune circle colour under the opponent (HDR, > 1 glows). */
  rune: Rgb
  /** Warm lantern / window glow colour. */
  lantern: Rgb
  /** Sky haze multiplier (pine hill is misty). */
  haze: number
  /** Per-arena environment of the PlayCanvas renderer (HDRI, sun, sky, haze, ambient motes). */
  env: ArenaEnv
}

/** Small HDRIs in public/games/doodle-duel/pc/env (image-based lighting only; the sky is analytic). */
export type HdriName = 'park' | 'sunset' | 'night' | 'sky' | 'forest' | 'dawn'

/** Slow ambient motes an arena always has (the old scene's Snowfall variants). */
export type AmbientKind = 'none' | 'snow' | 'petals-red' | 'petals-gold' | 'fireflies' | 'motes' | 'embers'

export interface ArenaEnv {
  hdri: HdriName
  /** Sun (day / dusk) position on the analytic sky, degrees. */
  sun: { azimuth: number; elevation: number }
  /** × the time of day's exposure / IBL intensity / bloom. */
  exposure: number
  envIntensity: number
  bloom: number
  /** Aerial perspective of the sky effect (density per metre, falloff height m, densest at `base` m). */
  haze: { density: number; height: number; base: number }
  /** Optional analytic-sky overrides (otherwise the time of day's). */
  sky?: { turbidity?: number; rayleigh?: number; luminance?: number }
  /** Cloud cover 0..1. */
  clouds: number
  /** Star brightness (night arenas). */
  stars: number
  /** Night moon on the sky (direction towards it, angular radius °, glow, colour). */
  moon: { dir: [number, number, number]; size: number; glow: number; color: Rgb } | null
  ambient: AmbientKind
  /** Real (non-shadow) point lights the set may add at night, besides the sun / moon. */
  pointLights: number
}

const rgb = (hex: string): Rgb => {
  const [r, g, b] = hexToRgb(hex)
  return [r, g, b]
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** A colour scaled so its brightest channel is 1 (a hue, without its brightness). */
export function hueOf(c: Rgb): Rgb {
  const m = Math.max(c[0], c[1], c[2], 1e-3)
  return [c[0] / m, c[1] / m, c[2] / m]
}

/** Grading tint: a gentle pull towards the arena's horizon colour (strength 0..1). */
export function gradeTint(spec: ArenaSpec, strength = 0.12): Rgb {
  const h = hueOf(mix(rgb(spec.sky.low), rgb(spec.sky.glow), 0.5))
  const avg = (h[0] + h[1] + h[2]) / 3
  return [1 + (h[0] / avg - 1) * strength, 1 + (h[1] / avg - 1) * strength, 1 + (h[2] / avg - 1) * strength]
}

const MOON_DEFAULT: ArenaEnv['moon'] = { dir: [-0.35, 0.45, -1], size: 1.4, glow: 3, color: [0.8, 0.86, 1] }

/** Environment of each arena — HDRI, where the sun / moon sits (behind or beside the opponent), haze. */
export const ARENA_ENV: Record<ArenaId, ArenaEnv> = {
  rooftop: { hdri: 'sunset', sun: { azimuth: 186, elevation: 1.5 }, exposure: 1, envIntensity: 1, bloom: 1.2, haze: { density: 0.0016, height: 60, base: -16 }, sky: { turbidity: 7, rayleigh: 2.6, luminance: 0.55 }, clouds: 0.38, stars: 0.05, moon: null, ambient: 'motes', pointLights: 1 },
  'night-market': { hdri: 'night', sun: { azimuth: 200, elevation: -20 }, exposure: 1.05, envIntensity: 0.9, bloom: 1.5, haze: { density: 0.006, height: 30, base: -2 }, clouds: 0.25, stars: 0.06, moon: { dir: [-0.4, 0.42, -1], size: 1.1, glow: 2.5, color: [0.78, 0.84, 1] }, ambient: 'embers', pointLights: 2 },
  beach: { hdri: 'sky', sun: { azimuth: 160, elevation: 38 }, exposure: 1, envIntensity: 1.1, bloom: 0.8, haze: { density: 0.0022, height: 60, base: -2 }, clouds: 0.36, stars: 0, moon: null, ambient: 'none', pointLights: 0 },
  'pine-hill': { hdri: 'forest', sun: { azimuth: 205, elevation: 14 }, exposure: 1, envIntensity: 1, bloom: 1, haze: { density: 0.0065, height: 14, base: -2 }, clouds: 0.5, stars: 0, moon: null, ambient: 'motes', pointLights: 0 },
  noel: { hdri: 'night', sun: { azimuth: 200, elevation: -20 }, exposure: 1.25, envIntensity: 2.2, bloom: 1.4, haze: { density: 0.006, height: 30, base: -2 }, clouds: 0.2, stars: 0.09, moon: { dir: [0.35, 0.4, -1], size: 1.3, glow: 3, color: [0.85, 0.9, 1] }, ambient: 'snow', pointLights: 2 },
  school: { hdri: 'park', sun: { azimuth: 130, elevation: 48 }, exposure: 1, envIntensity: 1, bloom: 0.8, haze: { density: 0.0025, height: 50, base: -2 }, clouds: 0.42, stars: 0, moon: null, ambient: 'petals-red', pointLights: 0 },
  tet: { hdri: 'dawn', sun: { azimuth: 172, elevation: 3 }, exposure: 1, envIntensity: 0.9, bloom: 1.4, haze: { density: 0.005, height: 35, base: -2 }, clouds: 0.3, stars: 0.06, moon: null, ambient: 'petals-gold', pointLights: 1 },
  'trung-thu': { hdri: 'night', sun: { azimuth: 200, elevation: -20 }, exposure: 1.2, envIntensity: 2, bloom: 1.5, haze: { density: 0.005, height: 30, base: -2 }, clouds: 0.15, stars: 0.1, moon: { dir: [0.22, 0.3, -1], size: 3.2, glow: 6, color: [1, 0.9, 0.66] }, ambient: 'fireflies', pointLights: 2 },
}

export function arenaLook(id: ArenaId): ArenaLook {
  const spec = ARENA_BY_ID[id]
  const tod = ARENA_TIME[id]
  const fogColor = rgb(spec.fog.color)
  return {
    tod,
    grade: gradeTint(spec),
    sun: mix(hueOf(rgb(spec.light.sun)), [1, 1, 1], 0.35),
    sunScale: Math.max(0.6, Math.min(1.25, spec.light.sunIntensity / (tod === 'night' ? 1.1 : 2.2))),
    // The courtyard is longer than the old arenas: push the fog out, keep each arena's ratio.
    fog: { color: fogColor, start: spec.fog.near * 2.2, end: spec.fog.far * 3.2 },
    rune: spec.rune,
    lantern: tod === 'night' ? [1, 0.7, 0.4] : [1, 0.62, 0.28],
    haze: id === 'pine-hill' ? 2.4 : id === 'beach' ? 0.6 : 1,
    env: ARENA_ENV[id] ?? { ...ARENA_ENV.rooftop, moon: MOON_DEFAULT },
  }
}

/** Which set of props builds an arena: its own, or the academy courtyard (the approved demo look, the fallback). */
export type ArenaSetId = ArenaId | 'courtyard'

/** `?set=courtyard` shows the academy courtyard in any arena (testing / fallback); otherwise the arena's own set. */
export function arenaSetFor(id: ArenaId, search = ''): ArenaSetId {
  const m = /[?&]set=([a-z-]+)/.exec(search)
  return m && m[1] === 'courtyard' ? 'courtyard' : id
}
