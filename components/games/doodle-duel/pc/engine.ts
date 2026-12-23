// PlayCanvas application, lights, sky, post-processing and quality tiers.
// ACES tonemapping + sRGB output, image-based lighting from a tiny HDRI, one
// shadow-casting sun (or moon), character-only fill / rim lights (mask 2),
// bloom + vignette + grading through CameraFrame, and an analytic sky.

import * as pc from 'playcanvas'
import { TIERS, TierName } from '@/lib/games/doodle-duel/render-tiers'
import type { ArenaLook, TimeOfDay } from '@/lib/games/doodle-duel/arena-look'

interface TodLook {
  envIntensity: number
  exposure: number
  sun: { azimuth: number; elevation: number; intensity: number }
  moon?: { euler: [number, number, number]; intensity: number }
  sky: { turbidity: number; rayleigh: number; luminance: number; cloudCoverage: number; cloudBrightness: number }
  haze: number
  fill: number
  fillTint: [number, number, number]
  rim: number
  bloom: number
  grade: { saturation: number; contrast: number }
  lanterns: number
}

/** Time-of-day looks (the demo's day / dusk / night), tinted per arena by ArenaLook. */
export const TOD: Record<TimeOfDay, TodLook> = {
  day: {
    envIntensity: 0.62,
    exposure: 0.95,
    sun: { azimuth: 140, elevation: 46, intensity: 4.4 },
    sky: { turbidity: 3.0, rayleigh: 1.9, luminance: 0.72, cloudCoverage: 0.42, cloudBrightness: 0.7 },
    haze: 0.0009,
    fill: 0.8,
    fillTint: [0.78, 0.84, 1],
    rim: 1.0,
    bloom: 0.018,
    grade: { saturation: 1.1, contrast: 1.08 },
    lanterns: 0,
  },
  dusk: {
    envIntensity: 0.5,
    exposure: 1.0,
    sun: { azimuth: 196, elevation: 6, intensity: 6.5 },
    sky: { turbidity: 5, rayleigh: 2.0, luminance: 0.65, cloudCoverage: 0.42, cloudBrightness: 0.9 },
    haze: 0.0012,
    fill: 1.5,
    fillTint: [0.78, 0.84, 1],
    rim: 2.4,
    bloom: 0.018,
    grade: { saturation: 1.12, contrast: 1.06 },
    lanterns: 0.8,
  },
  night: {
    envIntensity: 0.35,
    exposure: 1.05,
    moon: { euler: [-38, 150, 0], intensity: 1.0 },
    sun: { azimuth: 200, elevation: -20, intensity: 1.0 },
    sky: { turbidity: 2.0, rayleigh: 1.5, luminance: 1.0, cloudCoverage: 0.3, cloudBrightness: 0.25 },
    haze: 0.0016,
    fill: 1.0,
    fillTint: [1.0, 0.8, 0.6],
    rim: 0.8,
    bloom: 0.03,
    grade: { saturation: 0.94, contrast: 1.1 },
    lanterns: 2.4,
  },
}

export interface Engine {
  app: pc.Application
  device: pc.GraphicsDevice
  camera: pc.Entity
  sun: pc.Entity
  fill: pc.Entity
  rim: pc.Entity
  frame: pc.CameraFrame | null
  sky: pc.DynamicSkyEffect | null
  tier: TierName
  tod: TimeOfDay
  /** The arena's bloom multiplier (kept across tier changes). */
  bloomScale: number
}

export interface EngineOpts {
  tier: TierName
  /** ?nofx: no CameraFrame (no bloom / vignette / sky effect). */
  noFx: boolean
}

/** Throws if no WebGL device can be created (the caller falls back to the old renderer). */
export function createEngine(canvas: HTMLCanvasElement, { tier, noFx }: EngineOpts): Engine {
  const app = new pc.Application(canvas, {
    graphicsDeviceOptions: { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' },
  })
  app.setCanvasFillMode(pc.FILLMODE_NONE)
  app.setCanvasResolution(pc.RESOLUTION_AUTO)
  app.maxDeltaTime = 0.1
  const device = app.graphicsDevice

  app.scene.ambientLight = new pc.Color(0, 0, 0)
  app.scene.skyboxIntensity = 1
  app.scene.skyboxMip = 0
  const worldLayer = app.scene.layers.getLayerByName('World')
  if (worldLayer) worldLayer.opaqueSortMode = pc.SORTMODE_FRONT2BACK

  const camera = new pc.Entity('camera')
  camera.addComponent('camera', {
    fov: 72,
    nearClip: 0.03,
    farClip: 500,
    clearColor: new pc.Color(0.05, 0.05, 0.08),
    toneMapping: pc.TONEMAP_ACES,
    gammaCorrection: pc.GAMMA_SRGB,
  })
  app.root.addChild(camera)

  const sun = new pc.Entity('sun')
  sun.addComponent('light', {
    type: 'directional',
    color: new pc.Color(1, 0.8, 0.6),
    intensity: 2.5,
    castShadows: true,
    shadowResolution: 2048,
    shadowDistance: 24,
    numCascades: 1,
    shadowBias: 0.25,
    normalOffsetBias: 0.06,
    shadowType: pc.SHADOW_PCF3_32F,
    shadowIntensity: 0.9,
  })
  app.root.addChild(sun)
  // Character-only fill (mask 2): keeps the duellists, glove and tablets readable against the sun.
  const fill = new pc.Entity('fill')
  fill.addComponent('light', { type: 'directional', color: new pc.Color(0.78, 0.84, 1.0), intensity: 1.2, castShadows: false, mask: 2 })
  fill.setEulerAngles(58, -28, 0)
  app.root.addChild(fill)
  // Warm back rim (mask 2): separates silhouettes from the scene.
  const rim = new pc.Entity('rim')
  rim.addComponent('light', { type: 'directional', color: new pc.Color(1.0, 0.72, 0.45), intensity: 2, castShadows: false, mask: 2 })
  rim.setEulerAngles(-62, 25, 0)
  app.root.addChild(rim)

  let frame: pc.CameraFrame | null = null
  let sky: pc.DynamicSkyEffect | null = null
  const camComp = camera.camera
  if (!noFx && camComp) {
    frame = new pc.CameraFrame(app, camComp)
    frame.rendering.toneMapping = pc.TONEMAP_ACES
    frame.rendering.sharpness = 0
    frame.bloom.intensity = 0.018
    frame.bloom.threshold = 1.6
    frame.bloom.blurLevel = 7
    frame.vignette.intensity = 0.32
    frame.vignette.inner = 0.55
    frame.vignette.outer = 1.3
    frame.vignette.curvature = 0.7
    frame.grading.enabled = true
    sky = new pc.DynamicSkyEffect(device)
    sky.light = sun.light ?? null
    sky.lighting = false
    sky.cloudType = pc.CLOUDTYPE_FLAT
    sky.haze = true
    sky.hazeDensity = 0.006
    sky.hazeHeight = 60
    sky.hazeBaseHeight = -2
    sky.starBrightness = 0.08
    sky.moonSize = 1.4
    sky.moonGlow = 3
    sky.moonDirection = new pc.Vec3(-0.35, 0.45, -1)
    sky.cloudSize = 2600
    sky.cloudHeight = 900
    sky.windSpeed = 6
    sky.windDirection = 70
    frame.addEffect(sky)
    frame.update()
  }
  const e: Engine = { app, device, camera, sun, fill, rim, frame, sky, tier, tod: 'dusk', bloomScale: 1 }
  applyTier(e, tier)
  return e
}

export function applyTier(e: Engine, name: TierName) {
  e.tier = name
  const t = TIERS[name]
  const l = e.sun.light
  if (l) {
    l.castShadows = t.shadows
    if (t.shadows) l.shadowResolution = t.shadowRes
  }
  if (e.frame) {
    e.frame.rendering.samples = t.samples
    e.frame.bloom.intensity = t.bloom ? TOD[e.tod].bloom * e.bloomScale : 0
    e.frame.update()
  }
  if (e.sky) e.sky.cloudType = t.clouds ? pc.CLOUDTYPE_FLAT : pc.CLOUDTYPE_NONE
}

/** Time of day + the arena's own environment (sun / moon placement, haze, stars, clouds) and tints. `env` is the prefiltered HDRI atlas. */
export function applyLook(e: Engine, look: ArenaLook, env: pc.Texture | null) {
  e.tod = look.tod
  const L = TOD[look.tod]
  const A = look.env
  const s = e.app.scene
  if (env) s.envAtlas = env
  s.skyboxIntensity = L.envIntensity * A.envIntensity
  s.exposure = L.exposure * A.exposure
  const fl = e.fill.light
  if (fl) {
    fl.color = new pc.Color(L.fillTint[0], L.fillTint[1], L.fillTint[2])
    fl.intensity = L.fill
  }
  const rl = e.rim.light
  if (rl) {
    rl.intensity = L.rim
    rl.color = new pc.Color(look.sun[0] * 0.6 + 0.4, look.sun[1] * 0.5 + 0.3, look.sun[2] * 0.4 + 0.25)
  }
  const sl = e.sun.light
  const sky = e.sky
  if (L.moon) {
    if (sky) sky.light = null
    e.sun.setEulerAngles(L.moon.euler[0], L.moon.euler[1], L.moon.euler[2])
    if (sl) {
      sl.color = new pc.Color(0.8 * look.sun[0] + 0.2, 0.85 * look.sun[1] + 0.15, 1.0 * look.sun[2])
      sl.intensity = L.moon.intensity * look.sunScale
    }
  } else {
    if (sky && sl) sky.light = sl
    if (sl) {
      sl.color = new pc.Color(look.sun[0], look.sun[1] * 0.92, look.sun[2] * 0.8)
      sl.intensity = L.sun.intensity * look.sunScale * 0.55
    }
    if (!sky) {
      // No sky effect (?nofx): point the sun ourselves.
      e.sun.setEulerAngles(90 - A.sun.elevation, A.sun.azimuth, 0)
    }
  }
  if (sky) {
    sky.azimuth = A.sun.azimuth
    sky.elevation = A.sun.elevation
    sky.sunIntensity = L.sun.intensity
    sky.turbidity = A.sky?.turbidity ?? L.sky.turbidity
    sky.rayleigh = A.sky?.rayleigh ?? L.sky.rayleigh
    sky.luminance = A.sky?.luminance ?? L.sky.luminance
    sky.cloudCoverage = A.clouds
    sky.cloudBrightness = L.sky.cloudBrightness
    sky.cloudSunDimming = 0
    sky.hazeDensity = A.haze.density
    sky.hazeHeight = A.haze.height
    sky.hazeBaseHeight = A.haze.base
    sky.starBrightness = A.stars
    const m = A.moon
    if (m) {
      sky.moonDirection = new pc.Vec3(m.dir[0], m.dir[1], m.dir[2])
      sky.moonSize = m.size
      sky.moonGlow = m.glow
      sky.moonColor = new pc.Color(m.color[0], m.color[1], m.color[2])
    }
  }
  if (e.frame) {
    const g = e.frame.grading
    g.saturation = L.grade.saturation
    g.contrast = L.grade.contrast
    g.tint = new pc.Color(look.grade[0], look.grade[1], look.grade[2])
    if (TIERS[e.tier].bloom) e.frame.bloom.intensity = L.bloom * A.bloom
    e.frame.update()
  }
  e.bloomScale = A.bloom
  // Distance fog in the arena's own colour (used with ?nofx; with the sky effect its haze replaces the fog).
  s.fog.type = pc.FOG_LINEAR
  s.fog.color = new pc.Color(look.fog.color[0], look.fog.color[1], look.fog.color[2])
  s.fog.start = look.fog.start
  s.fog.end = look.fog.end
}
