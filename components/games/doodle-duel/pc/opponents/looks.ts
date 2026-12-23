// Per-look recolours of the shared Orin rig. Each OpponentLook keeps the old
// mascot's robe / trim colours (so bosses, party seats and the practice dummy
// are still told apart at a glance) on the same wizard silhouette.
//
// To give a look its own model later: add `pc/opponents/<look>.ts` that builds
// a skinned mesh with the same BONES names as orin.ts (so OrinInstance can
// animate it), and return it from `rigFor()` in opponents-layer.ts.

import type { OpponentLook } from '../../scene/runtime'
import type { PalName } from '../mats'

export interface OrinLook {
  /** Palette cells to recolour (albedo, sRGB hex). */
  recolor: Partial<Record<PalName, string>>
  /** Uniform scale of the whole figure (bosses stand taller). */
  scale: number
  boss: boolean
}

const mk = (robe: string, mantle: string, felt: string, trim: string, boss = false, extra: Partial<Record<PalName, string>> = {}): OrinLook => ({
  recolor: { robe, robeDeep: shade(robe, 0.65), mantle, felt, feltDark: shade(felt, 0.55), gold: trim, goldDark: shade(trim, 0.7), ...extra },
  scale: boss ? 1.22 : 1.04,
  boss,
})

/** Darken an sRGB hex colour by k (0..1). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
  const r = c((n >> 16) & 255)
  const g = c((n >> 8) & 255)
  const b = c(n & 255)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

export const ORIN_LOOKS: Record<OpponentLook, OrinLook> = {
  // The default duel opponent keeps the approved teal / indigo wizard.
  rival: { recolor: {}, scale: 1.04, boss: false },
  sloth: mk('#4d6b3a', '#3b4f2c', '#5a4630', '#d9b26f'),
  robot: mk('#52525b', '#3f3f46', '#27272a', '#22d3ee', false, { crystal: '#22d3ee' }),
  boss: mk('#7f1d1d', '#4c1d95', '#2e1065', '#facc15', true),
  skull: mk('#18181b', '#27272a', '#0b0b10', '#a78bfa', false, { skin: '#e7e5e4' }),
  dummy: mk('#a16207', '#854d0e', '#78350f', '#fde68a', false, { robeLight: '#ca8a04' }),
  snowman: mk('#e2e8f0', '#cbd5e1', '#1f2937', '#dc2626', false, { skin: '#f1f5f9' }),
  landlady: mk('#be185d', '#831843', '#500724', '#fde047', true),
  proctor: mk('#1e3a5f', '#172554', '#0f172a', '#e5e7eb', true),
  dragon: mk('#dc2626', '#7f1d1d', '#450a0a', '#facc15', true),
  alchemist: mk('#065f46', '#064e3b', '#022c22', '#a3e635', true, { crystal: '#a3e635' }),
  snowqueen: mk('#0c4a6e', '#075985', '#e0f2fe', '#a5f3fc', true, { crystal: '#a5f3fc' }),
  taoquan: mk('#b91c1c', '#7f1d1d', '#1c1917', '#facc15', true),
  chihang: mk('#e0e7ff', '#c7d2fe', '#a5b4fc', '#fde68a', true),
}
