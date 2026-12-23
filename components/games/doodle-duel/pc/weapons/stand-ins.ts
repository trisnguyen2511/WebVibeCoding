// Weapon meshes for every layer: built on first use from the per-weapon model
// specs (./models — one spec per weapon id, ported from the old R3F
// weapon-models.tsx / hero-models.tsx), cached per (id, variant) and shared.
//
// Each model is at most two draw calls: an opaque mesh (the shared item
// material: albedo from vertex colours, PBR finish + glow from the item
// palette, baked AO in vertex alpha) and, if it has see-through parts, a glass
// mesh. Creatures are rigid-part rigs (skinned, still one draw call).
//
// Authored like the old models: metres, centred near the origin, +y up, +z
// facing you, the business end of thrown things at −z. Shields come back at
// unit radius (callers scale them by `shield.radius`).
//
// To add or replace a model: write its spec in ./models/<family>.ts and list
// it in that family's table — the hand, opponents, projectiles and creatures
// pick it up through ctx.items.

import * as pc from 'playcanvas'
import { getWeapon, WEAPON_BY_ID } from '@/lib/games/doodle-duel/weapons'
import { Rgba, pinMesh } from '../geo'
import type { Palette } from '../mats'
import { buildItemPalette, itemGlassMaterial, itemMaterial } from './item-palette'
import { Kit, ModelVariant } from './kit'
import { MODEL_BUILDERS, ModelSpec, RigSpec } from './models'
import { pellet } from './models/attack'

export type { ModelVariant }
export { MODEL_BUILDERS }

/** sRGB hex → linear rgba (vertex colours multiply the linear albedo). */
export function linearTint(hex: string): Rgba {
  const n = parseInt(hex.replace('#', ''), 16)
  const ch = (v: number) => Math.pow(v / 255, 2.2)
  return [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255), 1]
}

export interface ItemParts {
  opaque: pc.Mesh
  glass: pc.Mesh | null
  /** Rig of a skinned creature build (bones `rb0…`), pivots already scaled. */
  rig: RigSpec | null
  /** Build scale of this variant (FX coordinates in the spec are multiplied by it). */
  scale: number
  spec: ModelSpec | null
  tris: number
}

export interface ItemMeshes {
  /** The shared opaque item material. */
  material: pc.StandardMaterial
  /** See-through parts (canopies, shield faces, halos): blended, no depth write. */
  glassMaterial: pc.StandardMaterial
  /** Opaque mesh of a weapon (built on first use, cached). Default variant: held. */
  mesh(weaponId: string, variant?: ModelVariant): pc.Mesh
  /** Opaque + glass meshes and the rig of one variant. */
  parts(weaponId: string, variant: ModelVariant): ItemParts
  spec(weaponId: string): ModelSpec | null
  destroy(): void
}

/** The builder a variant uses (falls back to the held model). */
export function builderFor(spec: ModelSpec, v: ModelVariant): (k: Kit) => void {
  switch (v) {
    case 'flying':
      return spec.fly ?? spec.build
    case 'spark':
      return spec.spark ?? spec.fly ?? spec.build
    case 'frame':
      return spec.frame ?? spec.build
    case 'creature':
      return spec.creature ?? spec.build
    default:
      return spec.build
  }
}

/** Shield radius a weapon is authored at (1 for everything else). */
function radiusOf(id: string): number {
  return WEAPON_BY_ID[id] ? getWeapon(id).shield?.radius ?? 0.17 : 0.17
}

export function createItemMeshes(device: pc.GraphicsDevice, palette?: Palette): ItemMeshes {
  void palette
  const pal = buildItemPalette(device)
  const material = itemMaterial(pal)
  const glassMaterial = itemGlassMaterial(pal)
  const cache = new Map<string, ItemParts>()

  const build = (id: string, variant: ModelVariant): ItemParts => {
    const spec = MODEL_BUILDERS[id] ?? null
    const r = radiusOf(id)
    const rigged = !!spec?.rig && spec.rig.variants.includes(variant)
    const k = new Kit(variant, r, rigged)
    const scale = spec?.scale?.[variant] ?? 1
    // Shields are authored at their real radius; deliver unit radius (not the thrown disc).
    const unit = spec?.shield && (variant === 'held' || variant === 'ghost') ? 1 / r : 1
    if (rigged) k.bone(0)
    k.group({ s: scale * unit }, () => {
      if (spec) builderFor(spec, variant)(k)
      else pellet(k, '#A78BFA')
    })
    if (k.opaque.vcount === 0) k.paint('#000000', 'matte').box(1e-4, 1e-4, 1e-4)
    const built = k.opaque.build(device)
    const opaque = pinMesh(built.mesh)
    let tris = built.tris
    let rig: RigSpec | null = null
    if (rigged && spec?.rig) {
      const s = scale
      const src = spec.rig
      const pivots = src.pivots.map((p) => [p[0] * s, p[1] * s, p[2] * s] as [number, number, number])
      rig = { pivots, variants: src.variants, pose: src.pose }
      const ibp = pivots.map((p) => new pc.Mat4().setTranslate(-p[0], -p[1], -p[2]))
      opaque.skin = new pc.Skin(device, ibp, pivots.map((_, i) => `rb${i}`))
    }
    let glass: pc.Mesh | null = null
    if (k.glass.vcount > 0) {
      const g = k.glass.build(device)
      glass = pinMesh(g.mesh)
      tris += g.tris
    }
    return { opaque, glass, rig, scale, spec, tris }
  }

  const parts = (id: string, variant: ModelVariant): ItemParts => {
    const key = `${id}|${variant}`
    let p = cache.get(key)
    if (!p) {
      p = build(id, variant)
      cache.set(key, p)
    }
    return p
  }

  return {
    material,
    glassMaterial,
    mesh: (id, variant = 'held') => parts(id, variant).opaque,
    parts,
    spec: (id) => MODEL_BUILDERS[id] ?? null,
    destroy() {
      cache.forEach((p) => {
        p.opaque.destroy()
        p.glass?.destroy()
      })
      cache.clear()
      material.destroy()
      glassMaterial.destroy()
      pal.destroy()
    },
  }
}
