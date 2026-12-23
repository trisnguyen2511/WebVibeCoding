// Downloads and decodes the renderer's few files (≈1 MB): three tiny RGBE HDRIs
// for image-based lighting and the procedural PBR maps of the courtyard.
// Everything else (models, sprites, tablet faces) is generated in code.

import * as pc from 'playcanvas'
import type { TimeOfDay } from '@/lib/games/doodle-duel/arena-look'

const BASE = '/games/doodle-duel/pc'

export interface PbrMaps {
  albedo: pc.Texture
  normal: pc.Texture | null
  orm: pc.Texture | null
}

export interface LoadedTextures {
  floor: PbrMaps
  wall: PbrMaps
  roof: PbrMaps
  wood: PbrMaps
  grass: PbrMaps
  weave: { normal: pc.Texture }
}

export const HDRI_FOR: Record<TimeOfDay, string> = { day: 'park', dusk: 'sunset', night: 'night' }

export interface TextureOpts {
  srgb?: boolean
  repeat?: boolean
  mip?: boolean
  aniso?: number
  name?: string
}

export type TextureSource = HTMLCanvasElement | ImageBitmap

export function makeTexture(device: pc.GraphicsDevice, src: TextureSource, { srgb = false, repeat = true, mip = true, aniso = 4, name = '' }: TextureOpts = {}): pc.Texture {
  const t = new pc.Texture(device, {
    name,
    width: src.width,
    height: src.height,
    format: srgb ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8,
    mipmaps: mip,
    minFilter: mip ? pc.FILTER_LINEAR_MIPMAP_LINEAR : pc.FILTER_LINEAR,
    magFilter: pc.FILTER_LINEAR,
    addressU: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
    addressV: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
    anisotropy: aniso,
  })
  t.setSource(src)
  return t
}

async function bitmap(url: string, signal: AbortSignal): Promise<ImageBitmap> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`asset ${url}: ${res.status}`)
  const blob = await res.blob()
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}

/** Equirect RGBE HDRI → prefiltered env atlas (the source textures are freed). `hdri` overrides the time of day's file. */
export async function loadEnvAtlas(device: pc.GraphicsDevice, tod: TimeOfDay, signal: AbortSignal, hdri?: string): Promise<pc.Texture> {
  const name = hdri ?? HDRI_FOR[tod]
  const bmp = await bitmap(`${BASE}/env/${name}.rgbe.png`, signal)
  const tex = new pc.Texture(device, {
    name: `hdri-${name}`,
    width: bmp.width,
    height: bmp.height,
    format: pc.PIXELFORMAT_RGBA8,
    type: pc.TEXTURETYPE_RGBE,
    projection: pc.TEXTUREPROJECTION_EQUIRECT,
    mipmaps: false,
    minFilter: pc.FILTER_NEAREST,
    magFilter: pc.FILTER_NEAREST,
    addressU: pc.ADDRESS_REPEAT,
    addressV: pc.ADDRESS_CLAMP_TO_EDGE,
  })
  tex.setSource(bmp)
  const src = pc.EnvLighting.generateLightingSource(tex, { size: 128 })
  const atlas = pc.EnvLighting.generateAtlas(src, { size: 512 })
  src.destroy()
  tex.destroy()
  bmp.close()
  return atlas
}

/** All PBR maps, decoded in parallel. */
export async function loadTextures(device: pc.GraphicsDevice, signal: AbortSignal, aniso: number): Promise<LoadedTextures> {
  const load = async (file: string, srgb: boolean) => {
    const bmp = await bitmap(`${BASE}/tex/${file}.webp`, signal)
    const t = makeTexture(device, bmp, { srgb, aniso, name: file })
    bmp.close()
    return t
  }
  const set = async (name: string): Promise<PbrMaps> => {
    const [albedo, normal, orm] = await Promise.all([load(`${name}_albedo`, true), load(`${name}_normal`, false), load(`${name}_orm`, false)])
    return { albedo, normal, orm }
  }
  const [floor, wall, roof, wood, grass, weaveNormal] = await Promise.all([set('floor'), set('wall'), set('roof'), set('wood'), set('grass'), load('weave_normal', false)])
  return { floor, wall, roof, wood, grass, weave: { normal: weaveNormal } }
}

export function destroyTextures(t: LoadedTextures) {
  for (const m of [t.floor, t.wall, t.roof, t.wood, t.grass]) {
    m.albedo.destroy()
    m.normal?.destroy()
    m.orm?.destroy()
  }
  t.weave.normal.destroy()
}
