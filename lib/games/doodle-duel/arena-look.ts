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
  }
}
