// Shared pieces of the weapon models: the model spec, material shorthands
// (old `<Mat>` / `<Glow>` → item palette cells) and the per-frame FX hook.

import type { V3 } from '../../geo'
import type { Kit, ModelVariant } from '../kit'
import type { ItemCell } from '../item-palette'

/** Pose of the whole model this frame (degrees / scale), on top of how it is held or flies. */
export interface Motion {
  rx: number
  ry: number
  rz: number
  sx: number
  sy: number
  sz: number
}

/** Per-frame FX in the model's own space (the view maps it to the world and into the shared FX batches). */
export interface ItemFxCtx {
  /** Seconds since the view was made. */
  t: number
  variant: ModelVariant
  /** Additive soft glow (dot sprite). Colour is linear HDR. */
  glow(x: number, y: number, z: number, size: number, r: number, g: number, b: number): void
  /** Additive 4-point star sparkle. */
  star(x: number, y: number, z: number, size: number, r: number, g: number, b: number): void
  /** Additive camera-facing ribbon a → b (half-width w). */
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, r: number, g: number, b: number): void
  /** Alpha-blended soft puff (steam, stink, smoke) in a solid colour. */
  puff(x: number, y: number, z: number, size: number, r: number, g: number, b: number): void
  /** Găng Phản Lực charge (0…1) and the last snap (performance.now()). */
  charge: number
  snapAt: number
  now: number
  /** True under prefers-reduced-motion (keep FX calm). */
  still: boolean
}

/** Pose of one rig bone: offset from its pivot (model units) and Euler angles (radians). */
export interface BonePose {
  p: V3
  r: V3
}

/**
 * A rigid sub-part rig (creatures): bone `i` turns about `pivots[i]` (bone 0 = the body);
 * the variants listed are built skinned, so a whole creature is still one draw call.
 */
export interface RigSpec {
  pivots: V3[]
  variants: ModelVariant[]
  pose(t: number, i: number, out: BonePose): void
}

export interface ModelSpec {
  /** Held / worn / own-shield (`k.ghost`) model; every variant falls back to it. */
  build(k: Kit): void
  /** In flight (projectile, creature's shot). */
  fly?(k: Kit): void
  /** A summoned creature (unit scale; in rig builds `k.bone(i)` binds the parts to `rig` bones). */
  creature?(k: Kit): void
  rig?: RigSpec
  /** Uniform build scale per variant (rig pivots follow). */
  scale?: Partial<Record<ModelVariant, number>>
  /** Firework spark after the burst. */
  spark?(k: Kit): void
  /** Bow / slingshot frame alone (while you pull the string). */
  frame?(k: Kit): void
  /** Shields: authored at the weapon's real radius, delivered at unit radius. */
  shield?: boolean
  motion?(t: number, v: ModelVariant, out: Motion): void
  fx?(f: ItemFxCtx): void
  /** Hợp Thể ring of light (two colours, spinning in the model's XY plane), per variant. */
  aura?(v: ModelVariant): { a: string; b: string; r: number } | null
}

export type ModelTable = Record<string, ModelSpec>

/** Old `<Mat color rough metal>` → a palette cell. */
export function cellFor(rough = 0.6, metal = 0): ItemCell {
  if (metal >= 0.6) return rough < 0.2 ? 'chrome' : rough > 0.45 ? 'brushed' : 'metal'
  if (rough >= 0.85) return 'rough'
  if (rough >= 0.6) return 'matte'
  if (rough >= 0.38) return 'satin'
  if (rough >= 0.18) return 'gloss'
  return 'lacquer'
}

export function mat(k: Kit, hex: string, rough = 0.6, metal = 0): Kit {
  return k.paint(hex, cellFor(rough, metal))
}

/** Linear HDR colour from sRGB hex × k (for FX). */
export function hdr(hex: string, k = 1): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  const ch = (v: number) => Math.pow(v / 255, 2.2) * k
  return [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255)]
}

export const HALF_PI = Math.PI / 2
export const PI = Math.PI

/** Rising steam / bubbles: `n` puffs looping over `period` seconds from (x, y0, z) up by `rise`. */
export function steam(f: ItemFxCtx, x: number, y0: number, z: number, rise: number, n: number, size: number, rgb: [number, number, number], period = 1.6, spread = 0.015) {
  if (f.still) return
  for (let i = 0; i < n; i++) {
    const u = (f.t / period + i / n) % 1
    const k = 1 - u
    const sx = x + Math.sin(i * 2.1 + f.t * 1.3) * spread * (0.4 + u)
    const sz = z + Math.cos(i * 1.7 + f.t) * spread * 0.6
    f.puff(sx, y0 + u * rise, sz, size * (0.6 + u), rgb[0] * k, rgb[1] * k, rgb[2] * k)
  }
}

/** Fizzing fuse: a hot core and a few sparks flicking off it. */
export function fuse(f: ItemFxCtx, x: number, y: number, z: number, s: number) {
  const fl = f.still ? 1 : 0.8 + Math.sin(f.now * 0.04) * 0.3
  f.glow(x, y, z, 0.035 * s * fl, 3, 2.2, 0.8)
  if (f.still) return
  for (let i = 0; i < 4; i++) {
    const u = (f.t * 3.1 + i * 0.27) % 1
    const a = i * 2.4 + Math.floor(f.t * 3.1 + i * 0.27) * 1.7
    const d = u * 0.05 * s
    f.star(x + Math.cos(a) * d, y + u * 0.03 * s + Math.sin(a) * d * 0.5, z + Math.sin(a) * d, 0.012 * s * (1 - u), 3, 2, 0.6)
  }
}
