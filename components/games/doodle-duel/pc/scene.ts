// ═══════════════════════════════════════════════════════════════════════════
//  Doodle Duel — PlayCanvas renderer
// ═══════════════════════════════════════════════════════════════════════════
//
//  The 3D layer of the duel on the PlayCanvas engine (lazy-loaded with the
//  battle; the lobby never downloads it). Gameplay is untouched: the battle
//  controller still owns the game loop through `onTick`, and every layer only
//  READS the shared Runtime (rt) — the same contract as the old three.js scene
//  (../scene/duel-scene.tsx, kept as the "Đồ hoạ: Cũ" fallback).
//
//  Frame order (pc-duel-scene.tsx → this file's `frame`):
//    1. rt.cam = resizeCamera(rt.cam, canvas size)
//    2. onTick(dtMs, now)               — input → engine → bot
//    3. camera placed from rt.cam (+ shake, skipped under reduced motion)
//    4. every layer's update(rt, dt, now), in LAYERS order
//    5. the shared FX batches upload, PlayCanvas renders (CameraFrame: ACES,
//       bloom, vignette, grading; DynamicSkyEffect sky)
//
//  ── Adding a layer ────────────────────────────────────────────────────────
//    Write `(ctx: PcContext) => SceneLayer` (see ./types.ts). Put entities under
//    ctx.world (world space) or ctx.camera (view space), share ctx.palette /
//    ctx.items materials, draw particles / rings / ribbons into ctx.fx
//    (additive) or ctx.solid (alpha) instead of making new draw calls, and free
//    everything you created in destroy(). Then add it to LAYERS below.
//    Budget on Cao: ≤ 80 draw calls, ≤ 150k triangles in total (?perf=1).
//
//  ── Adding an opponent look ───────────────────────────────────────────────
//    Each OpponentLook maps to a model in ./opponents/cast.ts (LOOK_SPEC); the
//    rival and party seats are Orin (./opponents/orin.ts, seat colours from
//    SEAT_PALETTE). A model is one skinned mesh on the shared rig
//    (./opponents/rig.ts bone names) built in ./opponents/<model>.ts with the
//    ./opponents/kit.ts helpers and registered in ./opponents/models.ts;
//    RigInstance animates every model by bone name (cast / hit / wind-up / KO…).
//
//  ── Adding a weapon model ─────────────────────────────────────────────────
//    Every weapon has a real model: a ModelSpec under its id in
//    ./weapons/models/<family>.ts (merged into MODEL_BUILDERS by
//    ./weapons/models/index.ts). `build(k: Kit)` draws the held item with Kit
//    primitives (./weapons/kit.ts: paint(hex, cell) for PBR cells of the item
//    palette, glow(hex, k) for emissive accents, glassy() for see-through
//    parts); optional fly / creature / rig / frame / spark / shield / motion /
//    fx / aura cover the other looks. ctx.items.parts(id, variant) caches one
//    merged mesh per id × variant; ./weapons/item-view.ts shows it (hand,
//    projectiles, creatures). Same axes as the old weapon-models.tsx (metres,
//    +y up, the front at −z). Add its carved line icon to ./tablets/pictos.ts.
//    Debug: ?ddw=hold:<id> | fly:<id> | summon:<id>.
//
//  ── Adding an arena ───────────────────────────────────────────────────────
//    ./arenas/index.ts maps every ArenaId to its own set builder
//    (./arenas/<id>.ts, built from the shared kit in ./arenas/kit.ts); the
//    academy courtyard (./arenas/courtyard.ts) is the fallback and `?set=courtyard`.
//    Sky, HDRI, sun / moon, haze and ambient motes per arena come from
//    lib/.../arena-look.ts (ARENA_ENV); extra PBR maps from ./arenas/arena-tex.ts.
//    Test hooks: ?perf=1 (window.__ddPerf), ?tier=low|mid|high (locks the tier),
//    ?fxdemo=stun,chill… (status visuals on both fighters, looks only),
//    ?fxhazard=rain|wind|fog|night|quake|mosquito (that weather look, no gameplay effect).
// ═══════════════════════════════════════════════════════════════════════════

import * as pc from 'playcanvas'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import { arenaLook, arenaSetFor } from '@/lib/games/doodle-duel/arena-look'
import { resizeCamera } from '@/lib/games/doodle-duel/camera-model'
import type { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import { TIERS, TierGovernor, TierName, governFrame, newTierGovernor, tierForQuality } from '@/lib/games/doodle-duel/render-tiers'
import type { MutableRefObject } from 'react'
import type { Runtime } from '../scene/runtime'
import { createArena } from './arenas/arena-layer'
import { ArenaTextures, destroyArenaTextures, loadArenaTextures } from './arenas/arena-tex'
import { destroyTextures, loadEnvAtlas, loadTextures } from './assets'
import { createFrameCamera, placeCamera, shakeOffset } from './camera'
import { Engine, applyLook, applyTier, createEngine } from './engine'
import { createBurstsLayer } from './fx/bursts-layer'
import { createInkSigilLayer } from './fx/ink-sigil-layer'
import { FxBatch } from './fx/fx-batch'
import { createWeatherLayer } from './fx/weather-layer'
import { createStatusLayer } from './fx/status-layer'
import { createWindUpLayer } from './fx/windup-layer'
import { createHandLayer } from './hand/hand-layer'
import { createHudPlatesLayer } from './hud/hud-plates-layer'
import { buildPalette, destroyPalette } from './mats'
import { createOpponentsLayer } from './opponents/opponents-layer'
import { installPerf } from './perf'
import { Prewarm, createPrewarm } from './prewarm'
import { createTabletsLayer } from './tablets/tablets-layer'
import type { LayerFactory, PcContext, SceneLayer } from './types'
import { createItemMeshes } from './weapons/stand-ins'
import { createProjectilesLayer } from './weapons/projectiles-layer'

/** Layers in update order (the arena is built first, separately, because it needs the fighters' spread). */
const LAYERS: LayerFactory[] = [createOpponentsLayer, createStatusLayer, createWindUpLayer, createInkSigilLayer, createProjectilesLayer, createBurstsLayer, createWeatherLayer, createHandLayer, createTabletsLayer, createHudPlatesLayer]

export interface PcSceneOpts {
  arena: ArenaId
  glove: GloveSpec
  quality: 'high' | 'low'
  rt: MutableRefObject<Runtime>
  onTick: MutableRefObject<(dtMs: number, now: number) => void>
  signal: AbortSignal
}

export interface PcScene {
  /** CSS size of the canvas changed (or the DPR): resize the drawing buffer. */
  resize(width: number, height: number): void
  destroy(): void
}

function deviceHints() {
  const s = typeof screen !== 'undefined' ? Math.min(screen.width, screen.height) : 390
  return { cores: navigator.hardwareConcurrency || 4, dpr: window.devicePixelRatio || 1, shortSide: s }
}

/** True when this browser can make a WebGL2 context at all (checked before trying the engine). */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    const ok = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return ok
  } catch {
    return false
  }
}

/** Build the whole scene on this canvas. Rejects (and frees everything) if WebGL or the assets fail. */
export async function createPcScene(canvas: HTMLCanvasElement, opts: PcSceneOpts): Promise<PcScene> {
  const { rt, onTick, signal } = opts
  const noFx = window.location.search.includes('nofx')
  const forcedTier = /[?&]tier=(low|mid|high)\b/.exec(window.location.search)?.[1] as TierName | undefined
  const tier: TierName = forcedTier ?? tierForQuality(opts.quality, deviceHints())
  const deviceDpr = window.devicePixelRatio || 1
  const gov: TierGovernor = newTierGovernor(tier, deviceDpr)
  const engine: Engine = createEngine(canvas, { tier, noFx })
  const { app, device } = engine
  device.maxPixelRatio = gov.meter.dpr
  const look = arenaLook(opts.arena)
  const owned: { destroy(): void }[] = []
  let layers: SceneLayer[] = []
  let alive = true
  let env: pc.Texture | null = null
  let texLoaded: Awaited<ReturnType<typeof loadTextures>> | null = null
  let arenaTex: ArenaTextures | null = null
  const set = arenaSetFor(opts.arena, window.location.search)
  const destroyAll = () => {
    if (!alive) return
    alive = false
    app.off('update')
    for (const l of layers) {
      try {
        l.destroy()
      } catch {
        // A layer failing to clean up must not keep the rest alive.
      }
    }
    layers = []
    for (const o of owned) o.destroy()
    if (texLoaded) destroyTextures(texLoaded)
    if (arenaTex) destroyArenaTextures(arenaTex)
    env?.destroy()
    // PlayCanvas frees its GPU objects but keeps the WebGL context alive until the canvas is
    // garbage-collected; let it go now, or a few matches in one tab pile up "active" contexts
    // (Chrome then drops the oldest with a "Too many active WebGL contexts" warning).
    const gl = device instanceof pc.WebglGraphicsDevice ? device.gl : null
    app.destroy()
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  try {
    const aniso = TIERS[tier].shadows ? 8 : 4
    const [envAtlas, tex, atex] = await Promise.all([loadEnvAtlas(device, look.tod, signal, set === 'courtyard' ? undefined : look.env.hdri), loadTextures(device, signal, aniso), loadArenaTextures(device, set, aniso, signal)])
    env = envAtlas
    texLoaded = tex
    arenaTex = atex
    if (signal.aborted) throw new DOMException('aborted', 'AbortError')
    applyLook(engine, look, env)
    const world = new pc.Entity('world')
    app.root.addChild(world)
    const palette = buildPalette(device)
    owned.push({ destroy: () => destroyPalette(palette) })
    const items = createItemMeshes(device, palette)
    owned.push(items)
    const fx = new FxBatch(device, world, 2400)
    const solid = new FxBatch(device, world, 3000, 'normal')
    owned.push(fx, solid)
    const fc = createFrameCamera()
    const ctx: PcContext = {
      app,
      device,
      world,
      camera: engine.camera,
      cam: fc,
      palette,
      tex,
      items,
      fx,
      solid,
      masks: { world: 1, character: 3 },
      quality: tier,
      tier: TIERS[tier],
      arena: opts.arena,
      look,
      glove: opts.glove,
      reducedMotion: () => rt.current.reducedMotion,
      track: <T extends { destroy(): void }>(res: T) => {
        owned.push(res)
        return res
      },
      stats: { tris: 0 },
      sky: engine.sky,
      frame: engine.frame,
    }
    fx.density = ctx.tier.particles
    solid.density = ctx.tier.particles
    // The courtyard is sized to the fighters' spread (party seats reach x ±5.6).
    const st = rt.current.state
    const circle = !!st.circle
    const maxAbsX = st.fighters.reduce((m, f) => Math.max(m, Math.abs(f.body.x)), 0) + (circle ? 0 : 1)
    layers.push(createArena(ctx, maxAbsX, circle, atex, set))
    for (const make of LAYERS) layers.push(make(ctx))
    // Compile the weapon shaders behind the loading screen / countdown, not on the first cast.
    let warm: Prewarm | null = createPrewarm(ctx)
    owned.push({ destroy: () => warm?.destroy() })
    const perf = installPerf(app, () => ({ dpr: gov.meter.dpr, tier: gov.tier }))
    owned.push(perf)
    const shake = { t: 0 }
    let started = false
    app.on('update', (dtS: number) => {
      if (!alive) return
      const r = rt.current
      const dtMs = Math.min(100, dtS * 1000)
      const now = performance.now()
      const w = canvas.clientWidth || 390
      const h = canvas.clientHeight || 844
      r.cam = resizeCamera(r.cam, w, h)
      // Only start the game clock once the first frame can be drawn (the loading screen covers asset loading).
      onTick.current(started ? dtMs : 0, now)
      started = true
      const quake = r.state.hazard?.id === 'quake'
      placeCamera(engine.camera, r.cam, shakeOffset(shake, dtS, now, r.shakeUntil, quake, r.reducedMotion), fc)
      fx.begin(fc.pos, fc.right, fc.up)
      solid.begin(fc.pos, fc.right, fc.up)
      const dt = Math.min(0.1, dtS)
      for (const l of layers) l.update(r, dt, now)
      fx.end(dt)
      solid.end(dt)
      if (warm?.step()) {
        warm.destroy()
        warm = null
      }
      perf.frame(dtMs)
      // Adaptive resolution; a tier step down when even the lowest resolution is too slow.
      const step = forcedTier ? { dpr: gov.meter.dpr, tierChanged: false } : governFrame(gov, dtMs, deviceDpr)
      if (Math.abs(device.maxPixelRatio - step.dpr) > 1e-3) {
        device.maxPixelRatio = step.dpr
        app.resizeCanvas(w, h)
      }
      if (step.tierChanged) {
        applyTier(engine, gov.tier)
        ctx.tier = TIERS[gov.tier]
        fx.density = ctx.tier.particles
        solid.density = ctx.tier.particles
      }
    })
    app.resizeCanvas(canvas.clientWidth || 390, canvas.clientHeight || 844)
    app.start()
    return {
      resize(width: number, height: number) {
        if (!alive) return
        app.resizeCanvas(width, height)
      },
      destroy: destroyAll,
    }
  } catch (err) {
    destroyAll()
    throw err
  }
}
