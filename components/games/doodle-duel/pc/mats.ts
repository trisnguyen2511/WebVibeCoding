// Materials, the palette atlas and small runtime-generated textures.
//
// Palette atlas: one 64×64 texture (16×16 cells) holding albedo, roughness /
// metalness and emission for every flat-coloured surface (characters, glove,
// stand-in items, trims). A mesh points its uv1 at a cell, so a whole
// character is ONE material = one draw call. Opponent looks recolour a few
// cells (robe, mantle, hat…) in their own copy of the atlas.

import * as pc from 'playcanvas'
import { makeTexture } from './assets'
import type { V2 } from './geo'

type Cell = [albedo: string, roughness: number, metalness: number, emissive: string | null, emissiveStrength?: number]

const DEF = {
  // opponent ("Pháp sư Orin"): teal robe, wine lining, indigo mantle, midnight-violet felt hat
  robe: ['#174c55', 0.76, 0, null],
  robeDeep: ['#0d3036', 0.82, 0, null],
  robeLight: ['#2a6a72', 0.7, 0, null],
  lining: ['#5e2238', 0.6, 0, null],
  mantle: ['#29296a', 0.64, 0, null],
  felt: ['#2b2359', 0.86, 0, null],
  feltDark: ['#17122f', 0.9, 0, null],
  beard: ['#7a4a2e', 0.8, 0, null],
  beardDark: ['#4f2f1c', 0.85, 0, null],
  rosy: ['#d9806e', 0.5, 0, null],
  iris: ['#5a3b22', 0.35, 0, null],
  parchment: ['#e6d5ad', 0.8, 0, null],
  sash: ['#9c2432', 0.58, 0, null],
  gold: ['#d6a64a', 0.32, 1, null],
  goldDark: ['#9a7330', 0.42, 1, null],
  skin: ['#e0a686', 0.55, 0, null],
  eyeWhite: ['#efe6dc', 0.4, 0, null],
  leather: ['#3a2a22', 0.55, 0, null],
  wood: ['#5a3a22', 0.6, 0, null],
  woodDark: ['#3b2415', 0.65, 0, null],
  crystal: ['#56e0ff', 0.12, 0, '#3fd8ff', 0.8],
  runeCyan: ['#40d0ff', 0.5, 0, '#40d0ff', 0.7],
  // player side (brand violet)
  glove: ['#3b1f73', 0.5, 0, null],
  gloveDark: ['#1f1240', 0.55, 0, null],
  gloveSeam: ['#a78bfa', 0.5, 0, null],
  runeViolet: ['#a78bfa', 0.5, 0, '#b794ff', 1],
  // stand-in items: neutral bases, tinted per weapon by vertex colour
  item: ['#ffffff', 0.45, 0, null],
  itemGlow: ['#ffffff', 0.3, 0, '#ffffff', 1],
  steel: ['#b9bcc4', 0.3, 1, null],
  rubber: ['#c0392b', 0.45, 0, null],
  string: ['#f1f1f1', 0.6, 0, '#d8ccff', 0.5],
  // props
  iron: ['#2a2a30', 0.5, 1, null],
  lanternGlass: ['#ffcf85', 0.2, 0, '#ffb45c', 1],
  stoneLight: ['#cbb89a', 0.8, 0, null],
  leaf: ['#3f6b2a', 0.75, 0, null],
  bark: ['#4a3526', 0.85, 0, null],
  white: ['#ffffff', 0.5, 0, null],
  black: ['#0b0b10', 0.8, 0, null],
} satisfies Record<string, Cell>

export type PalName = keyof typeof DEF

const NAMES = Object.keys(DEF) as PalName[]
const N = 16
const C = 4
const S = N * C

/** uv1 of every palette cell (cell centre; v = 0 is the top row). */
export const PAL = Object.fromEntries(NAMES.map((n, i) => [n, [((i % N) * C + C / 2) / S, (Math.floor(i / N) * C + C / 2) / S]])) as Record<PalName, V2>

export interface Palette {
  albedo: pc.Texture
  orm: pc.Texture
  emissive: pc.Texture
}

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const x = c.getContext('2d')
  if (!x) throw new Error('2d canvas unavailable')
  return x
}

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** Build the palette textures; `recolor` swaps the albedo of a few cells (opponent looks). */
export function buildPalette(device: pc.GraphicsDevice, recolor: Partial<Record<PalName, string>> = {}): Palette {
  const ca = canvas(S, S)
  const cr = canvas(S, S)
  const ce = canvas(S, S)
  const xa = ctx2d(ca)
  const xr = ctx2d(cr)
  const xe = ctx2d(ce)
  xe.fillStyle = '#000'
  xe.fillRect(0, 0, S, S)
  NAMES.forEach((n, i) => {
    const cx = i % N
    const cy = Math.floor(i / N)
    const cell: Cell = DEF[n]
    const [a, r, m, e, es] = cell
    xa.fillStyle = recolor[n] ?? a
    xa.fillRect(cx * C, cy * C, C, C)
    // ORM-style: r = 1 (ao), g = roughness, b = metalness
    xr.fillStyle = `rgb(255,${Math.round(r * 255)},${Math.round(m * 255)})`
    xr.fillRect(cx * C, cy * C, C, C)
    if (e) {
      const [er, eg, eb] = hexRgb(e)
      const k = es ?? 1
      xe.fillStyle = `rgb(${Math.round(er * k)},${Math.round(eg * k)},${Math.round(eb * k)})`
      xe.fillRect(cx * C, cy * C, C, C)
    }
  })
  const o = { mip: false, repeat: false, aniso: 1 }
  const pal: Palette = {
    albedo: makeTexture(device, ca, { ...o, srgb: true, name: 'pal-albedo' }),
    orm: makeTexture(device, cr, { ...o, name: 'pal-orm' }),
    emissive: makeTexture(device, ce, { ...o, srgb: true, name: 'pal-emissive' }),
  }
  for (const t of [pal.albedo, pal.orm, pal.emissive]) {
    t.minFilter = pc.FILTER_NEAREST
    t.magFilter = pc.FILTER_NEAREST
  }
  return pal
}

export function destroyPalette(p: Palette) {
  p.albedo.destroy()
  p.orm.destroy()
  p.emissive.destroy()
}

export interface PaletteMatOpts {
  detailNormal?: pc.Texture | null
  detailTiling?: number
  emissive?: number
  sheen?: boolean
  cull?: number
  bumpiness?: number
  /** Multiply albedo by the vertex colour rgb (stand-in items are tinted that way). */
  vertexTint?: boolean
}

/** Material using the palette on uv1 and an optional tiling detail normal on uv0. */
export function paletteMaterial(name: string, pal: Palette, { detailNormal = null, detailTiling = 1, emissive = 3, sheen = false, cull = pc.CULLFACE_BACK, bumpiness = 0.6, vertexTint = false }: PaletteMatOpts = {}): pc.StandardMaterial {
  const m = new pc.StandardMaterial()
  m.name = name
  m.useMetalness = true
  m.diffuseMap = pal.albedo
  m.diffuseMapUv = 1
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
  m.emissiveIntensity = emissive
  m.aoVertexColor = true
  m.aoVertexColorChannel = 'a'
  if (vertexTint) {
    m.diffuseVertexColor = true
    m.diffuseVertexColorChannel = 'rgb'
  }
  if (detailNormal) {
    m.normalMap = detailNormal
    m.normalMapUv = 0
    m.normalMapTiling = new pc.Vec2(detailTiling, detailTiling)
    m.bumpiness = bumpiness
  }
  if (sheen) {
    m.useSheen = true
    m.sheen = new pc.Color(0.24, 0.24, 0.28)
    m.sheenGloss = 0.35
  }
  m.cull = cull
  m.update()
  return m
}

export interface PbrOpts {
  tiling?: number
  bumpiness?: number
  vertexTint?: boolean
  vertexAO?: boolean
  specularity?: number
}

/** Tiling PBR material from the downloaded maps. */
export function pbrMaterial(name: string, maps: { albedo: pc.Texture; normal?: pc.Texture | null; orm?: pc.Texture | null }, { tiling = 1, bumpiness = 1, vertexTint = true, vertexAO = true, specularity = 1 }: PbrOpts = {}): pc.StandardMaterial {
  const m = new pc.StandardMaterial()
  m.name = name
  m.useMetalness = true
  m.metalness = 0
  m.diffuseMap = maps.albedo
  m.diffuseMapTiling = new pc.Vec2(tiling, tiling)
  if (maps.normal) {
    m.normalMap = maps.normal
    m.normalMapTiling = new pc.Vec2(tiling, tiling)
    m.bumpiness = bumpiness
  }
  if (maps.orm) {
    m.glossMap = maps.orm
    m.glossMapChannel = 'g'
    m.glossInvert = true
    m.gloss = 1
    m.glossMapTiling = new pc.Vec2(tiling, tiling)
    m.aoMap = maps.orm
    m.aoMapChannel = 'r'
    m.aoMapTiling = new pc.Vec2(tiling, tiling)
  }
  if (vertexTint) {
    m.diffuseVertexColor = true
    m.diffuseVertexColorChannel = 'rgb'
  }
  if (vertexAO) {
    m.aoVertexColor = true
    m.aoVertexColorChannel = 'a'
  }
  m.specularityFactor = specularity
  m.update()
  return m
}

/** Unlit additive (or alpha) material for glows, rings, decals. */
export function glowMaterial(name: string, map: pc.Texture | null, color: pc.Color, { additive = true, intensity = 1, cull = pc.CULLFACE_NONE, opacityFromMap = false }: { additive?: boolean; intensity?: number; cull?: number; opacityFromMap?: boolean } = {}): pc.StandardMaterial {
  const m = new pc.StandardMaterial()
  m.name = name
  m.useLighting = false
  m.useSkybox = false
  m.useFog = false
  m.diffuse = new pc.Color(0, 0, 0)
  m.emissive = color
  m.emissiveIntensity = intensity
  if (map) {
    m.emissiveMap = map
    if (opacityFromMap) {
      m.opacityMap = map
      m.opacityMapChannel = 'r'
    }
  }
  m.blendType = additive ? pc.BLEND_ADDITIVE : pc.BLEND_NORMAL
  m.depthWrite = false
  m.cull = cull
  m.update()
  return m
}

// ─── runtime canvas textures (small, cheaper than downloading) ───────────────

/** FX sprite atlas 256×256: 2×2 cells — soft dot, streak spark, ring, 4-point star. */
export function fxAtlasCanvas(): HTMLCanvasElement {
  const SZ = 256
  const c = canvas(SZ, SZ)
  const x = ctx2d(c)
  const H = SZ / 2
  const glow = (cx: number, cy: number, r: number, stops: [number, number][]) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r)
    stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`))
    x.fillStyle = g
    x.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  x.fillStyle = '#000'
  x.fillRect(0, 0, SZ, SZ)
  glow(H / 2, H / 2, H / 2, [
    [0, 1],
    [0.18, 0.85],
    [0.45, 0.3],
    [1, 0],
  ])
  x.save()
  x.translate(H + H / 2, H / 2)
  x.scale(1, 0.16)
  glow(0, 0, H / 2, [
    [0, 1],
    [0.3, 0.6],
    [1, 0],
  ])
  x.restore()
  x.save()
  x.translate(H / 2, H + H / 2)
  const g = x.createRadialGradient(0, 0, 0, 0, 0, H / 2)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.66, 'rgba(255,255,255,0.0)')
  g.addColorStop(0.8, 'rgba(255,255,255,1)')
  g.addColorStop(0.9, 'rgba(255,255,255,0.25)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(-H / 2, -H / 2, H, H)
  x.restore()
  x.save()
  x.translate(H + H / 2, H + H / 2)
  glow(0, 0, H * 0.22, [
    [0, 1],
    [1, 0],
  ])
  for (const r of [0, Math.PI / 2]) {
    x.save()
    x.rotate(r)
    x.scale(1, 0.07)
    glow(0, 0, H / 2, [
      [0, 1],
      [0.4, 0.4],
      [1, 0],
    ])
    x.restore()
  }
  x.restore()
  return c
}

/** Floor rune circle: thin concentric rings with rune ticks (white on black, used additively). */
export function runeCircleCanvas(): HTMLCanvasElement {
  const SZ = 512
  const c = canvas(SZ, SZ)
  const x = ctx2d(c)
  x.fillStyle = '#000'
  x.fillRect(0, 0, SZ, SZ)
  x.translate(SZ / 2, SZ / 2)
  x.strokeStyle = '#fff'
  x.fillStyle = '#fff'
  const ring = (r: number, w: number, a = 1) => {
    x.globalAlpha = a
    x.lineWidth = w
    x.beginPath()
    x.arc(0, 0, r, 0, Math.PI * 2)
    x.stroke()
    x.globalAlpha = 1
  }
  ring(244, 3, 0.85)
  ring(232, 1.5, 0.5)
  ring(176, 2, 0.6)
  ring(168, 1.2, 0.35)
  ring(96, 1.5, 0.4)
  for (let i = 0; i < 72; i++) {
    x.save()
    x.rotate((i / 72) * Math.PI * 2)
    x.globalAlpha = i % 6 ? 0.35 : 0.7
    x.fillRect(-0.8, -230, 1.6, i % 6 ? 8 : 14)
    x.restore()
  }
  for (let i = 0; i < 12; i++) {
    x.save()
    x.rotate((i / 12) * Math.PI * 2)
    x.translate(0, -204)
    x.globalAlpha = 0.6
    x.lineWidth = 1.8
    x.beginPath()
    if (i % 3 === 0) x.arc(0, 0, 7, 0, Math.PI * 2)
    else if (i % 3 === 1) {
      x.moveTo(-6, 5)
      x.lineTo(0, -6)
      x.lineTo(6, 5)
    } else {
      x.moveTo(-6, -4)
      x.lineTo(6, -4)
      x.moveTo(0, -4)
      x.lineTo(0, 6)
    }
    x.stroke()
    x.restore()
  }
  x.globalAlpha = 1
  return c
}

/** Soft round spot (contact shadows, light pools). White on black, alpha in red. */
export function softSpotCanvas(size = 64, stops: [number, number][] = [[0, 1], [0.5, 0.55], [1, 0]]): HTMLCanvasElement {
  const c = canvas(size, size)
  const x = ctx2d(c)
  const h = size / 2
  const g = x.createRadialGradient(h, h, 0, h, h, h)
  for (const [o, a] of stops) g.addColorStop(o, `rgba(255,255,255,${a})`)
  x.fillStyle = '#000'
  x.fillRect(0, 0, size, size)
  x.fillStyle = g
  x.fillRect(0, 0, size, size)
  return c
}

/** Puffy cloud card (white, soft alpha). */
export function cloudCanvas(): HTMLCanvasElement {
  const W = 256
  const H = 96
  const c = canvas(W, H)
  const x = ctx2d(c)
  let s = 11
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 26; i++) {
    const cx = W * (0.12 + r() * 0.76)
    const cy = H * (0.45 + (r() - 0.5) * 0.3)
    const rad = H * (0.16 + r() * 0.22) * (1 - Math.abs(cx / W - 0.5))
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad)
    g.addColorStop(0, 'rgba(255,255,255,0.5)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }
  return c
}

/** Banner cloth: deep violet with a gold border and the school crest (original design). */
export function bannerCanvas(): HTMLCanvasElement {
  const W = 256
  const H = 512
  const c = canvas(W, H)
  const x = ctx2d(c)
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#2a1458')
  g.addColorStop(0.6, '#3a1d78')
  g.addColorStop(1, '#2a1458')
  x.fillStyle = g
  x.fillRect(0, 0, W, H)
  for (let i = 0; i < W; i++) {
    const k = 0.5 + 0.5 * Math.sin((i / W) * Math.PI * 6)
    x.fillStyle = `rgba(0,0,0,${0.12 * k})`
    x.fillRect(i, 0, 1, H)
  }
  x.strokeStyle = '#d6a64a'
  x.lineWidth = 6
  x.strokeRect(14, 14, W - 28, H - 60)
  x.lineWidth = 2
  x.strokeRect(24, 24, W - 48, H - 80)
  x.save()
  x.translate(W / 2, H * 0.42)
  x.strokeStyle = '#e8bf63'
  x.lineWidth = 5
  x.beginPath()
  x.arc(0, 0, 70, 0, Math.PI * 2)
  x.stroke()
  x.lineWidth = 2
  x.beginPath()
  x.arc(0, 0, 80, 0, Math.PI * 2)
  x.stroke()
  x.fillStyle = '#e8bf63'
  x.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 22 : 52
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    x.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  x.closePath()
  x.fill()
  x.rotate(-0.7)
  x.fillStyle = '#f3e6c4'
  x.beginPath()
  x.moveTo(0, -95)
  x.quadraticCurveTo(22, -30, 4, 60)
  x.lineTo(-4, 60)
  x.quadraticCurveTo(-22, -30, 0, -95)
  x.fill()
  x.restore()
  x.fillStyle = '#d6a64a'
  x.fillRect(0, H - 40, W, 6)
  for (let i = 0; i < W; i += 8) {
    x.fillStyle = i % 16 ? '#b88a3a' : '#e0b35a'
    x.fillRect(i, H - 34, 5, 34)
  }
  return c
}

/** Small helper: a canvas 2D context (throws if the browser has none). */
export { ctx2d }
