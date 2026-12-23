// The item palette: one tiny atlas (16 × 1 cells) of PBR "finishes" for the
// weapon models. Albedo comes from the vertex colour, so a cell only says how
// rough / metallic / glowing a surface is — every model then renders with ONE
// opaque material (and one glass material for see-through parts).

import * as pc from 'playcanvas'
import { makeTexture } from '../assets'
import type { V2 } from '../geo'
import { canvas, ctx2d } from '../mats'

/** [roughness, metalness, emission (linear, × ITEM_EMISSIVE)]. */
const CELLS = {
  rough: [0.92, 0, 0],
  matte: [0.72, 0, 0],
  satin: [0.5, 0, 0],
  gloss: [0.28, 0, 0],
  lacquer: [0.12, 0, 0],
  metal: [0.32, 1, 0],
  chrome: [0.12, 1, 0],
  brushed: [0.5, 1, 0],
  glowLo: [0.4, 0, 0.25],
  glow: [0.3, 0, 0.55],
  glowHi: [0.2, 0, 1],
  /** Very faint self-light (snow, porcelain): reads in shade without blooming. */
  lit: [0.6, 0, 0.08],
} satisfies Record<string, [number, number, number]>

export type ItemCell = keyof typeof CELLS

/** Material emissive intensity: glowHi = 4, glow = 2.2, glowLo = 1 (bloom picks up > 1). */
export const ITEM_EMISSIVE = 4

const NAMES = Object.keys(CELLS) as ItemCell[]
const N = 16
const C = 4

/** uv1 of each cell (cell centre). */
export const ITEM_PAL = Object.fromEntries(NAMES.map((n, i) => [n, [(i * C + C / 2) / (N * C), 0.5] as V2])) as Record<ItemCell, V2>

export interface ItemPalette {
  albedo: pc.Texture
  orm: pc.Texture
  emissive: pc.Texture
  destroy(): void
}

export function buildItemPalette(device: pc.GraphicsDevice): ItemPalette {
  const W = N * C
  const ca = canvas(W, C)
  const cr = canvas(W, C)
  const ce = canvas(W, C)
  const xa = ctx2d(ca)
  const xr = ctx2d(cr)
  const xe = ctx2d(ce)
  xa.fillStyle = '#fff'
  xa.fillRect(0, 0, W, C)
  xe.fillStyle = '#000'
  xe.fillRect(0, 0, W, C)
  NAMES.forEach((n, i) => {
    const [r, m, e] = CELLS[n]
    xr.fillStyle = `rgb(255,${Math.round(r * 255)},${Math.round(m * 255)})`
    xr.fillRect(i * C, 0, C, C)
    if (e > 0) {
      const v = Math.round(Math.pow(e, 1 / 2.2) * 255)
      xe.fillStyle = `rgb(${v},${v},${v})`
      xe.fillRect(i * C, 0, C, C)
    }
  })
  const o = { mip: false, repeat: false, aniso: 1 }
  const albedo = makeTexture(device, ca, { ...o, srgb: true, name: 'item-albedo' })
  const orm = makeTexture(device, cr, { ...o, name: 'item-orm' })
  const emissive = makeTexture(device, ce, { ...o, srgb: true, name: 'item-emissive' })
  for (const t of [albedo, orm, emissive]) {
    t.minFilter = pc.FILTER_NEAREST
    t.magFilter = pc.FILTER_NEAREST
  }
  return {
    albedo,
    orm,
    emissive,
    destroy() {
      albedo.destroy()
      orm.destroy()
      emissive.destroy()
    },
  }
}

function base(name: string, pal: ItemPalette): pc.StandardMaterial {
  const m = new pc.StandardMaterial()
  m.name = name
  m.useMetalness = true
  m.diffuseMap = pal.albedo
  m.diffuseMapUv = 1
  m.diffuseVertexColor = true
  m.diffuseVertexColorChannel = 'rgb'
  m.glossMap = pal.orm
  m.glossMapChannel = 'g'
  m.glossInvert = true
  m.glossMapUv = 1
  m.gloss = 1
  m.metalnessMap = pal.orm
  m.metalnessMapChannel = 'b'
  m.metalnessMapUv = 1
  m.metalness = 1
  m.emissiveMap = pal.emissive
  m.emissiveMapUv = 1
  m.emissive = new pc.Color(1, 1, 1)
  m.emissiveIntensity = ITEM_EMISSIVE
  // Glowing parts glow in their own colour.
  m.emissiveVertexColor = true
  m.emissiveVertexColorChannel = 'rgb'
  m.cull = pc.CULLFACE_NONE
  return m
}

/** Opaque item material: vertex alpha is baked ambient occlusion. */
export function itemMaterial(pal: ItemPalette): pc.StandardMaterial {
  const m = base('items', pal)
  m.aoVertexColor = true
  m.aoVertexColorChannel = 'a'
  m.update()
  return m
}

/** See-through parts: vertex alpha is the opacity; drawn after the opaque pass, no depth write. */
export function itemGlassMaterial(pal: ItemPalette): pc.StandardMaterial {
  const m = base('items-glass', pal)
  m.opacityVertexColor = true
  m.opacityVertexColorChannel = 'a'
  m.opacity = 1
  m.blendType = pc.BLEND_NORMAL
  m.depthWrite = false
  m.update()
  return m
}
