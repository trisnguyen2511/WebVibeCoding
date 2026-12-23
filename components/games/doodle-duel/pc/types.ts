// Shared types of the PlayCanvas duel renderer. See the README at the top of
// ./scene.ts for how layers, opponent looks, weapon models and arenas plug in.

import type * as pc from 'playcanvas'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import type { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import type { TierName, TierSpec } from '@/lib/games/doodle-duel/render-tiers'
import type { ArenaLook } from '@/lib/games/doodle-duel/arena-look'
import type { Runtime } from '../scene/runtime'
import type { FxBatch } from './fx/fx-batch'
import type { Palette } from './mats'
import type { LoadedTextures } from './assets'
import type { ItemMeshes } from './weapons/stand-ins'

/** The camera as placed this frame (rt.cam + shake), in PlayCanvas types. Read-only for layers. */
export interface FrameCamera {
  pos: pc.Vec3
  rot: pc.Quat
  /** Unit axes in world space. */
  right: pc.Vec3
  up: pc.Vec3
  forward: pc.Vec3
  /** Vertical field of view (degrees) and width / height. */
  fovV: number
  aspect: number
  /** Canvas size in CSS px. */
  width: number
  height: number
}

/** Rect in CSS px, relative to the scene's canvas (top-left origin). */
export interface ScreenRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Everything a layer needs, built once per scene. Layers never create their own
 * pc.Application; they add entities under one of the roots and share materials.
 */
export interface PcContext {
  app: pc.AppBase
  device: pc.GraphicsDevice
  /** World root (arena, opponents, projectiles, world FX). */
  world: pc.Entity
  /** Camera entity: children follow the view (tablets). Never move it — the scene does. */
  camera: pc.Entity
  /** Frame camera, updated before every layer update. */
  cam: FrameCamera
  /** Palette atlas (one material = one draw call for flat-coloured props). */
  palette: Palette
  /** Downloaded PBR textures (floor, wall, roof, wood, grass, weave). */
  tex: LoadedTextures
  /** Weapon models (stand-ins until real ones are ported), shared by every layer. */
  items: ItemMeshes
  /** One additive batch of camera-facing quads shared by every FX layer (one draw call). */
  fx: FxBatch
  /** Same, alpha-blended (smoke, chunks, rain, leaves): solid colours that also read on bright skies. */
  solid: FxBatch
  /** Light masks: 1 = world lights, 2 = character fill / rim lights. Characters use 1 | 2. */
  masks: { world: number; character: number }
  quality: TierName
  tier: TierSpec
  arena: ArenaId
  look: ArenaLook
  glove: GloveSpec
  /** Live: prefers-reduced-motion (mirrors rt.reducedMotion). */
  reducedMotion: () => boolean
  /** Owned GPU resources released on destroy (textures, meshes, materials created through helpers). */
  track: <T extends { destroy(): void }>(res: T) => T
  /** Triangles of static geometry built so far (for ?perf=1). */
  stats: { tris: number }
  /** Analytic sky + post chain (null with ?nofx). The arena layer drives the haze (fog hazard) and moon with them. */
  sky: pc.DynamicSkyEffect | null
  frame: pc.CameraFrame | null
}

/**
 * One self-contained part of the scene (arena, opponents, hand, projectiles, tablets…).
 * `update` runs every frame after the camera is placed and `onTick` has advanced the game.
 * `dt` is seconds (clamped to 0.1), `now` is performance.now() ms.
 */
export interface SceneLayer {
  update(rt: Runtime, dt: number, now: number): void
  destroy(): void
}

export type LayerFactory = (ctx: PcContext) => SceneLayer
