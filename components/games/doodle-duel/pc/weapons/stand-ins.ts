// Generic stand-in models for weapons, one readable shape per family
// (lib/games/doodle-duel/stand-in.ts), tinted with the weapon's own colour
// (WEAPON_COLOR). Authored like the old weapon models: metres, centred near
// the origin, +y up, +z facing you, the business end of thrown things at −z.
//
// To replace a stand-in with a real model: add `pc/weapons/models/<id>.ts`
// exporting `build(mb: MeshBuilder, tint: Rgba): void`, and register it in
// MODEL_BUILDERS below — everything else (hand, opponent, projectiles, the
// wind-up icon) picks it up through `itemMesh()`.

import * as pc from 'playcanvas'
import { WEAPON_COLOR } from '@/lib/games/doodle-duel/weapon-colors'
import { StandInKind, standInKind } from '@/lib/games/doodle-duel/stand-in'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { MeshBuilder, Rgba, V3, lerp, pinMesh } from '../geo'
import { PAL, Palette, paletteMaterial } from '../mats'

export type ModelBuilder = (mb: MeshBuilder, tint: Rgba) => void

/** Real per-weapon models (phase 2 fills this in). */
export const MODEL_BUILDERS: Partial<Record<string, ModelBuilder>> = {}

/** sRGB hex → linear rgba (vertex colours multiply the linear albedo). */
export function linearTint(hex: string): Rgba {
  const n = parseInt(hex.replace('#', ''), 16)
  const ch = (v: number) => Math.pow(v / 255, 2.2)
  return [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255), 1]
}

const DARK: Rgba = [0.05, 0.05, 0.06, 1]
const WOOD: Rgba = [0.18, 0.09, 0.04, 1]

function mix(a: Rgba, b: Rgba, t: number): Rgba {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), 1]
}

const STAND_INS: Record<StandInKind, ModelBuilder> = {
  ball(mb, c) {
    mb.pal = PAL.item
    mb.color = c
    mb.identity()
    mb.sphere(0.11, { seg: 14, rings: 9 })
    mb.pal = PAL.itemGlow
    mb.setTransform([0, 0, 0], [90, 0, 0])
    mb.lathe(
      [
        [0.116, -0.012],
        [0.122, 0],
        [0.116, 0.012],
      ],
      { seg: 18 }
    )
  },
  disc(mb, c) {
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0, 0.0175], [90, 0, 0], [1, 1, 1.4])
    mb.cylinder(0.11, 0.11, 0.035, { seg: 18, capTop: true, capBottom: true })
    mb.color = mix(c, DARK, 0.5)
    mb.setTransform([0, 0.04, -0.02], [0, 0, 0])
    mb.tube(
      [
        [-0.06, 0, 0.02],
        [0, 0.03, -0.02],
        [0.06, 0, 0.02],
      ],
      0.01,
      { seg: 5 }
    )
  },
  dart(mb, c) {
    mb.pal = PAL.steel
    mb.color = [1, 1, 1, 1]
    mb.setTransform([0, 0, -0.12], [-90, 0, 0])
    mb.cylinder(0.018, 0.001, 0.08, { seg: 8 })
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0, 0.1], [-90, 0, 0])
    mb.cylinder(0.012, 0.012, 0.22, { seg: 6 })
    for (let k = 0; k < 3; k++) {
      mb.setTransform([0, 0, 0.1], [0, 0, k * 120])
      mb.box(0.004, 0.06, 0.06)
    }
  },
  bow(mb, c) {
    mb.pal = PAL.item
    mb.color = mix(c, WOOD, 0.5)
    mb.identity()
    const arc: V3[] = []
    for (let i = 0; i <= 10; i++) {
      const a = lerp(-1.1, 1.1, i / 10)
      arc.push([Math.sin(a) * 0.04 - 0.04, Math.sin(a) * 0.3, -Math.cos(a) * 0.08 + 0.04])
    }
    mb.tube(arc, (t) => 0.012 * (1 - 0.4 * Math.abs(t - 0.5)), { seg: 6 })
    mb.pal = PAL.string
    mb.color = [1, 1, 1, 1]
    mb.tube(
      [
        [-0.04 + Math.sin(-1.1) * 0.04, Math.sin(-1.1) * 0.3, -Math.cos(1.1) * 0.08 + 0.04],
        [-0.04 + Math.sin(1.1) * 0.04, Math.sin(1.1) * 0.3, -Math.cos(1.1) * 0.08 + 0.04],
      ],
      0.002,
      { seg: 4 }
    )
  },
  gun(mb, c) {
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0.03, -0.04])
    mb.box(0.06, 0.07, 0.2)
    mb.setTransform([0, 0.04, -0.17], [-90, 0, 0])
    mb.cylinder(0.018, 0.018, 0.08, { seg: 8 })
    mb.color = mix(c, DARK, 0.6)
    mb.setTransform([0, -0.04, 0.02], [-15, 0, 0])
    mb.box(0.05, 0.11, 0.05)
    mb.pal = PAL.itemGlow
    mb.setTransform([0, 0.08, -0.06])
    mb.sphere(0.022, { seg: 8, rings: 5 })
  },
  hammer(mb, c) {
    mb.pal = PAL.item
    mb.color = WOOD
    mb.setTransform([0, -0.3, 0])
    mb.cylinder(0.018, 0.016, 0.3, { seg: 8 })
    mb.color = c
    mb.setTransform([0, 0.16, 0])
    mb.box(0.2, 0.1, 0.1)
    mb.pal = PAL.itemGlow
    mb.setTransform([0, 0.16, 0.052])
    mb.box(0.06, 0.06, 0.005)
  },
  claw(mb, c) {
    mb.pal = PAL.item
    mb.color = mix(c, DARK, 0.3)
    mb.setTransform([0, -0.02, 0])
    mb.box(0.1, 0.06, 0.08)
    mb.pal = PAL.steel
    mb.color = [1, 1, 1, 1]
    for (let k = -1; k <= 1; k++) {
      const path: V3[] = []
      for (let i = 0; i <= 6; i++) {
        const t = i / 6
        path.push([k * 0.03, 0.01 + t * 0.16, -Math.sin(t * 1.4) * 0.06])
      }
      mb.identity()
      mb.tube(path, (t) => lerp(0.008, 0.001, t), { seg: 5 })
    }
  },
  glasses(mb, c) {
    mb.pal = PAL.item
    mb.color = mix(c, DARK, 0.5)
    for (const sx of [-1, 1]) {
      mb.setTransform([sx * 0.045, 0, 0], [90, 0, 0])
      mb.lathe(
        [
          [0.03, -0.004],
          [0.036, 0],
          [0.03, 0.004],
        ],
        { seg: 14 }
      )
      mb.pal = PAL.itemGlow
      mb.color = c
      mb.setTransform([sx * 0.045, 0, -0.002], [90, 0, 0])
      mb.cylinder(0.03, 0.03, 0.002, { seg: 14, capTop: true })
      mb.pal = PAL.item
      mb.color = mix(c, DARK, 0.5)
    }
    mb.setTransform([0, 0.01, 0])
    mb.box(0.03, 0.006, 0.006)
  },
  shield(mb, c) {
    // Unit radius (scaled by the shield's radius), face towards +z.
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0, 0], [90, 0, 0])
    mb.lathe(
      [
        [0.001, 0.12],
        [0.5, 0.1],
        [0.92, 0.04],
        [1, 0],
        [0.98, -0.04],
        [0.001, -0.05],
      ],
      { seg: 28 }
    )
    mb.pal = PAL.itemGlow
    mb.color = c
    mb.setTransform([0, 0, 0], [90, 0, 0])
    mb.lathe(
      [
        [0.9, 0.06],
        [1.02, 0.01],
        [0.9, -0.03],
      ],
      { seg: 28 }
    )
    mb.setTransform([0, 0, 0.13], [90, 0, 0])
    mb.sphere(0.14, { seg: 10, rings: 6 })
  },
  umbrella(mb, c) {
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0, 0], [90, 0, 0])
    mb.lathe(
      [
        [1, -0.02],
        [0.75, 0.22],
        [0.4, 0.36],
        [0.001, 0.4],
      ],
      { seg: 8, wobble: (a) => 1 - 0.06 * Math.abs(Math.sin(a * 4)) }
    )
    mb.color = mix(c, [1, 1, 1, 1], 0.6)
    mb.setTransform([0, 0, -0.005], [90, 0, 0])
    mb.lathe(
      [
        [0.001, 0.38],
        [0.42, 0.33],
        [0.76, 0.2],
        [1, -0.03],
      ],
      { seg: 8 }
    )
  },
  food(mb, c) {
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0, 0], [0, 0, 0], [1, 0.8, 1])
    mb.sphere(0.09, { seg: 12, rings: 8 })
    mb.color = [0.1, 0.35, 0.08, 1]
    mb.setTransform([0, 0.08, 0], [0, 0, 30], [1, 0.3, 0.6])
    mb.sphere(0.04, { seg: 6, rings: 4 })
  },
  creature(mb, c) {
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0, 0], [0, 0, 0], [1, 0.9, 1.3])
    mb.sphere(0.1, { seg: 12, rings: 8 })
    mb.setTransform([0, 0.09, -0.08])
    mb.sphere(0.06, { seg: 10, rings: 6 })
    mb.color = mix(c, [1, 1, 1, 1], 0.5)
    for (const sx of [-1, 1]) {
      mb.setTransform([sx * 0.14, 0.04, 0], [0, 0, sx * 25], [1.6, 0.12, 0.9])
      mb.sphere(0.07, { seg: 8, rings: 4 })
    }
    mb.pal = PAL.itemGlow
    mb.color = [1, 1, 1, 1]
    for (const sx of [-1, 1]) {
      mb.setTransform([sx * 0.025, 0.11, -0.13])
      mb.sphere(0.012, { seg: 6, rings: 4 })
    }
  },
  gauntlet(mb, c) {
    mb.pal = PAL.item
    mb.color = c
    mb.setTransform([0, 0, 0], [0, 0, 0], [1, 1.2, 0.8])
    mb.sphere(0.07, { seg: 12, rings: 8 })
    mb.color = mix(c, DARK, 0.4)
    mb.setTransform([0, -0.09, 0])
    mb.cylinder(0.055, 0.06, 0.08, { seg: 12 })
    mb.pal = PAL.itemGlow
    mb.setTransform([0, 0, -0.058])
    mb.sphere(0.022, { seg: 8, rings: 5 })
  },
}

export interface ItemMeshes {
  /** One shared tinted-palette material for every item. */
  material: pc.StandardMaterial
  /** Mesh of a weapon (built on first use, cached). */
  mesh(weaponId: string): pc.Mesh
  destroy(): void
}

export function createItemMeshes(device: pc.GraphicsDevice, palette: Palette): ItemMeshes {
  const material = paletteMaterial('items', palette, { emissive: 2.2, vertexTint: true, cull: pc.CULLFACE_NONE })
  // Glowing parts glow in the weapon's own colour.
  material.emissiveVertexColor = true
  material.emissiveVertexColorChannel = 'rgb'
  material.update()
  const cache = new Map<string, pc.Mesh>()
  return {
    material,
    mesh(weaponId: string) {
      let m = cache.get(weaponId)
      if (m) return m
      const mb = new MeshBuilder()
      const tint = linearTint(WEAPON_COLOR[weaponId] ?? '#A78BFA')
      const own = MODEL_BUILDERS[weaponId]
      if (own) own(mb, tint)
      else STAND_INS[standInKind(getWeapon(weaponId))](mb, tint)
      m = pinMesh(mb.build(device).mesh)
      cache.set(weaponId, m)
      return m
    },
    destroy() {
      cache.forEach((m) => m.destroy())
      cache.clear()
      material.destroy()
    },
  }
}
