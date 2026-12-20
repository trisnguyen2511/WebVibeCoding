// Readability of the duel lane: how the opponent and incoming projectiles
// are made to stand out from each arena's backdrop (city lights, lanterns,
// snow…). Pure numbers — scene/opponent.tsx and scene/projectiles.tsx use them.

import { ARENA_BY_ID, ArenaId, ArenaSpec } from './arenas'

/** "#rrggbb" → [r, g, b] in 0..1 (sRGB, no colour management). */
export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [0, 0, 0]
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** WCAG relative luminance (0 = black, 1 = white). */
export function relativeLuminance(hex: string): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  const [r, g, b] = hexToRgb(hex).map(lin)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two colours (1 … 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Below this backdrop luminance an arena counts as dark (night / dusk). */
export const DARK_BACKDROP = 0.18

/**
 * What sits behind the opponent. The fog colour is tuned to the horizon of
 * each arena, so it is a good stand-in for the busy backdrop at the far end.
 */
export function backdropColor(spec: ArenaSpec): string {
  return spec.fog.color
}

export function isDarkBackdrop(spec: ArenaSpec): boolean {
  return relativeLuminance(backdropColor(spec)) < DARK_BACKDROP
}

export interface Readability {
  /** Edge colour mixed into the opponent's silhouette (sRGB 0..1). */
  rim: [number, number, number]
  /** How much of the edge colour is mixed in at the very rim (0..1). */
  rimStrength: number
  /** Opacity of the soft contact shadow under the opponent. */
  shadowOpacity: number
  /** Opacity of the dark halo behind flying projectiles (helps on bright skies). */
  projectileHalo: number
  /** Brightness multiplier of the additive glow round flying projectiles. */
  projectileGlow: number
  /** The dot under a flying projectile: a dark shadow on light floors, a cast glow on dark ones. */
  groundDot: 'shadow' | 'glow'
  dark: boolean
}

/** Per-arena readability tuning, derived from the arena's visual data. */
export function readabilityFor(id: ArenaId): Readability {
  const spec = ARENA_BY_ID[id] ?? ARENA_BY_ID.rooftop
  const dark = isDarkBackdrop(spec)
  return {
    rim: hexToRgb(spec.rim),
    // A bright edge on a dark arena glows; a dark edge on a bright one is an
    // ink outline and wants a little less so the mascot keeps its colours.
    rimStrength: dark ? 0.9 : 0.75,
    shadowOpacity: dark ? 0.85 : 0.62,
    projectileHalo: dark ? 0.3 : 0.5,
    projectileGlow: dark ? 1 : 0.75,
    groundDot: groundDotStyle(spec),
    dark,
  }
}

/** Light floors (snow, sand, court, planks) show a shadow best; dark tiles / asphalt a glow. */
export function groundDotStyle(spec: ArenaSpec): 'shadow' | 'glow' {
  return spec.floor === 'tiles' || spec.floor === 'asphalt' ? 'glow' : 'shadow'
}

/**
 * Ground shadow under something flying at `height` metres: bigger and
 * fainter the higher it is, so you can read both its lane and its height.
 */
export function flyingShadow(height: number): { scale: number; opacity: number } {
  const h = Math.max(0, Math.min(4, height))
  return { scale: 0.36 + h * 0.1, opacity: 0.6 - h * 0.08 }
}

/** Projectile / creature models shrink away between these depths (metres in front of the camera). */
export const NEAR_CAMERA_FADE = { near: 0.6, far: 1.5 } as const

/**
 * Model scale for something flying at `depth` metres in front of the camera
 * (depth along the view direction; ≤ 0 = beside or behind you): full size
 * from `far` out, easing to nothing at `near`, so a big model (a Nón Lá) never
 * fills the screen as it reaches you. Only things coming at you shrink: your
 * own throw leaves your hand at full size. Visual only — hits use the engine's positions.
 */
export function nearCameraScale(depth: number, approaching = true): number {
  if (!approaching) return 1
  const { near, far } = NEAR_CAMERA_FADE
  const t = Math.max(0, Math.min(1, (depth - near) / (far - near)))
  return t * t * (3 - 2 * t)
}
