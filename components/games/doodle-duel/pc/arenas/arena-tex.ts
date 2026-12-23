// Extra PBR maps only some arenas use (sand, snow, asphalt, terracotta, brick,
// concrete, plaster, pine needles, water ripples). Each arena downloads just
// its own few sets, in parallel with the HDRI and the shared maps.

import * as pc from 'playcanvas'
import type { ArenaSetId } from '@/lib/games/doodle-duel/arena-look'
import { PbrMaps, makeTexture } from '../assets'

const BASE = '/games/doodle-duel/pc/tex'

export type ArenaTexName = 'terracotta' | 'brick' | 'sand' | 'snow' | 'asphalt' | 'concrete' | 'plaster' | 'needles' | 'water'

/** Sets each arena needs (water = normal map only). */
export const ARENA_TEX: Record<ArenaSetId, readonly ArenaTexName[]> = {
  rooftop: ['terracotta', 'plaster'],
  'night-market': ['asphalt', 'plaster'],
  beach: ['sand', 'water'],
  'pine-hill': ['needles'],
  noel: ['snow'],
  school: ['concrete', 'plaster'],
  tet: ['brick', 'plaster'],
  'trung-thu': [],
  courtyard: [],
}

export type ArenaTextures = Partial<Record<ArenaTexName, PbrMaps>>

async function load(device: pc.GraphicsDevice, file: string, srgb: boolean, aniso: number, signal: AbortSignal): Promise<pc.Texture> {
  const res = await fetch(`${BASE}/${file}.webp`, { signal })
  if (!res.ok) throw new Error(`asset ${file}: ${res.status}`)
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const t = makeTexture(device, bmp, { srgb, aniso, name: file })
  bmp.close()
  return t
}

export async function loadArenaTextures(device: pc.GraphicsDevice, set: ArenaSetId, aniso: number, signal: AbortSignal): Promise<ArenaTextures> {
  const out: ArenaTextures = {}
  await Promise.all(
    ARENA_TEX[set].map(async (name) => {
      if (name === 'water') {
        const normal = await load(device, 'water_normal', false, aniso, signal)
        out.water = { albedo: normal, normal, orm: null }
        return
      }
      const [albedo, normal, orm] = await Promise.all([load(device, `${name}_albedo`, true, aniso, signal), load(device, `${name}_normal`, false, aniso, signal), load(device, `${name}_orm`, false, aniso, signal)])
      out[name] = { albedo, normal, orm }
    })
  )
  return out
}

export function destroyArenaTextures(t: ArenaTextures) {
  for (const k of Object.keys(t) as ArenaTexName[]) {
    const m = t[k]
    if (!m) continue
    m.albedo.destroy()
    if (m.normal && m.normal !== m.albedo) m.normal.destroy()
    m.orm?.destroy()
  }
}
