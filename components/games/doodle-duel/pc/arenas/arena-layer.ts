// Arena layer: builds the arena's own set (./index.ts; the academy courtyard is
// the fallback), the glowing rune circle under the duel opponent (the old
// scene's gameplay marker, in the arena's rune colour), the hazard moods and
// the arena's ambient motes:
//   night (cúp điện) → exposure drops, lanterns + pools light up, a small torch
//                       glow follows your index finger (the hazard's "only see
//                       around your finger");
//   rain              → darker, lanterns on (rain itself: ../fx/weather-layer.ts);
//   fog               → the sky's haze pulls in to ~11 m (incoming-attack rings
//                       and FX stay unfogged — the counterplay).
// The sky effect's haze replaces Scene#fog, so fog is driven through it.

import * as pc from 'playcanvas'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import type { ArenaSetId } from '@/lib/games/doodle-duel/arena-look'
import { AMBIENT_MAX, approach, fogHazeDensity, fxHazardFromQuery, hazardMood, motionScale, particleCount } from '@/lib/games/doodle-duel/arena-weather'
import { TOD } from '../engine'
import { makeTexture } from '../assets'
import { MeshBuilder, lerp } from '../geo'
import { glowMaterial, runeCircleCanvas } from '../mats'
import { burstHash } from '../fx/bursts-layer'
import type { PcContext, SceneLayer } from '../types'
import type { Runtime } from '../../scene/runtime'
import type { ArenaTextures } from './arena-tex'
import { ARENA_BUILDERS } from './index'
import { buildCourtyard, courtyardWidth } from './courtyard'
import type { ArenaSet } from './kit'

const FOG_HAZE: [number, number, number] = [0x9b / 255, 0x93 / 255, 0xa8 / 255]
const NIGHT: [number, number, number] = [0x05 / 255, 0x04 / 255, 0x0c / 255]

interface Mote {
  x: number
  y: number
  z: number
  s: number
}

/**
 * Build with the fighters' spread known at the start (`maxAbsX`: furthest fighter from the
 * centre line, strafe included; `circle`: party circle).
 */
export function createArena(ctx: PcContext, maxAbsX: number, circle: boolean, tex: ArenaTextures = {}, setId: ArenaSetId = ctx.arena): SceneLayer {
  const colX = courtyardWidth(maxAbsX)
  const endZ = circle ? -16 : -21
  let set: ArenaSet
  try {
    set = setId === 'courtyard' ? buildCourtyard(ctx, { colX, endZ }) : ARENA_BUILDERS[setId](ctx, { colX, endZ, tex })
  } catch (err) {
    // A broken set must never block a match: show the approved courtyard instead.
    console.error('[pc] arena set failed, using the courtyard', err)
    set = buildCourtyard(ctx, { colX, endZ })
  }

  // Rune circle under the duel opponent (radius 1.3), slowly turning.
  const runeTex = makeTexture(ctx.device, runeCircleCanvas(), { repeat: false, name: 'rune' })
  const r = ctx.look.rune
  const runeMat = glowMaterial('rune', runeTex, new pc.Color(r[0] * 0.45, r[1] * 0.45, r[2] * 0.45), { intensity: 1 })
  const gb = new MeshBuilder()
  gb.plane(2.6, 2.6, 1, 1, 1)
  for (let i = 0; i < gb.vcount; i++) {
    gb.uv[i * 2] = gb.uv1[i * 2]
    gb.uv[i * 2 + 1] = gb.uv1[i * 2 + 1]
  }
  const { mesh: runeMesh } = gb.build(ctx.device, { tangents: false })
  const rune = new pc.Entity('rune')
  rune.addComponent('render', { meshInstances: [new pc.MeshInstance(runeMesh, runeMat)], castShadows: false, receiveShadows: false })
  rune.setLocalPosition(0, 0.025, circle ? 0 : -DUEL_CONFIG.world.arenaLength)
  rune.enabled = !circle
  ctx.world.addChild(rune)

  // Torch glow at your fingertip during the blackout.
  const torch = new pc.Entity('torch')
  torch.addComponent('light', { type: 'omni', color: new pc.Color(1, 0.78, 0.5), intensity: 0, range: 1.6, castShadows: false, falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED, mask: 3 })
  ctx.world.addChild(torch)

  const scene = ctx.app.scene
  const sky = ctx.sky
  const frame = ctx.frame
  const L = TOD[ctx.look.tod]
  const baseExposure = scene.exposure
  const baseHaze = sky ? sky.hazeDensity : 0
  const baseHazeHeight = sky ? sky.hazeHeight : 1
  const baseFog = { start: ctx.look.fog.start, end: ctx.look.fog.end, color: ctx.look.fog.color }
  const fogCol = new pc.Color()
  let night = 0
  let fogK = 0
  let lastHaze = baseHaze
  let t = 0
  set.setLanternGlow(L.lanterns)

  // Ambient motes (snow, petals, fireflies, embers, dust motes) around the lane.
  const forcedHazard = typeof location !== 'undefined' ? fxHazardFromQuery(location.search) : null
  const kind = ctx.look.env.ambient
  const maxMotes = AMBIENT_MAX[kind]
  const motes: Mote[] = []
  for (let i = 0; i < maxMotes; i++) motes.push({ x: (burstHash(i + 0.11) - 0.5) * 16, y: burstHash(i + 0.37) * 9, z: 2 - burstHash(i + 0.73) * 30, s: 0.6 + burstHash(i + 0.91) * 0.8 })
  const ambientN = particleCount(maxMotes, 1, ctx.tier.particles, false)

  const drawMotes = (dt: number, reduced: boolean, windK: number, dir: number) => {
    if (!maxMotes) return
    const n = Math.min(maxMotes, reduced ? Math.floor(ambientN * 0.5) : ambientN)
    const ms = motionScale(reduced)
    for (let i = 0; i < n; i++) {
      const m = motes[i]
      const ph = i * 1.7
      switch (kind) {
        case 'snow': {
          m.y -= dt * (0.55 + (i % 5) * 0.1) * ms
          m.x += (Math.sin(t * 0.8 + ph) * 0.15 + windK * dir * 2.5) * dt * ms
          if (m.y < 0) m.y += 9
          ctx.solid.quad(m.x, m.y, m.z, 0.022 * m.s, 0.022 * m.s, 'dot', 0.95, 0.97, 1)
          break
        }
        case 'petals-red':
        case 'petals-gold': {
          m.y -= dt * (0.32 + (i % 4) * 0.06) * ms
          m.x += (Math.sin(t * 1.3 + ph) * 0.35 + windK * dir * 3) * dt * ms
          m.z += Math.cos(t * 0.9 + ph) * 0.2 * dt * ms
          if (m.y < 0) m.y += 9
          const flip = Math.abs(Math.sin(t * 3 * ms + ph))
          if (kind === 'petals-red') ctx.solid.quad(m.x, m.y, m.z, 0.04 * m.s * (0.35 + 0.65 * flip), 0.03 * m.s, 'dot', 0.78, 0.07, 0.04)
          else ctx.solid.quad(m.x, m.y, m.z, 0.035 * m.s * (0.35 + 0.65 * flip), 0.028 * m.s, 'dot', 1, 0.72, 0.06)
          break
        }
        case 'fireflies': {
          const x = m.x + Math.sin(t * 0.5 * ms + ph) * 0.6
          const y = 0.4 + (m.y / 9) * 3 + Math.sin(t * 0.7 * ms + ph * 2) * 0.3
          const k = reduced ? 0.8 : 0.5 + 0.5 * Math.sin(t * 2.4 + ph * 3)
          ctx.fx.quad(x, y, m.z, 0.035 * m.s, 0.035 * m.s, 'dot', 2.2 * k, 2 * k, 0.6 * k)
          break
        }
        case 'embers': {
          m.y += dt * (0.25 + (i % 3) * 0.1) * ms
          if (m.y > 6) m.y = 0
          const k = (1 - m.y / 6) * (0.6 + 0.4 * Math.sin(t * 5 + ph))
          ctx.fx.quad(m.x + Math.sin(t * 0.9 + ph) * 0.3, m.y, m.z, 0.014 * m.s, 0.014 * m.s, 'dot', 2.6 * k, 1.1 * k, 0.3 * k)
          break
        }
        case 'motes': {
          const x = m.x + Math.sin(t * 0.2 * ms + ph) * 0.5
          const y = 0.5 + (m.y / 9) * 4 + Math.sin(t * 0.3 * ms + ph) * 0.2
          ctx.fx.quad(x, y, m.z, 0.012 * m.s, 0.012 * m.s, 'dot', 0.9, 0.75, 0.5)
          break
        }
        default:
          break
      }
    }
  }

  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const reduced = rt.reducedMotion
      const hz = rt.state.hazard?.id ?? forcedHazard
      const mood = hazardMood(hz)
      night = approach(night, mood.night, dt, 1.6)
      fogK = approach(fogK, mood.fog, dt, 1.3)
      scene.exposure = baseExposure * lerp(1, 0.38, night)
      if (sky && frame) {
        const want = fogHazeDensity(baseHaze, fogK)
        if (Math.abs(want - lastHaze) > 1e-5) {
          lastHaze = want
          sky.hazeDensity = want
          sky.hazeHeight = lerp(baseHazeHeight, 6, fogK)
          frame.update()
        }
      }
      // ?nofx path: plain linear fog (same targets as the old Atmosphere).
      scene.fog.start = lerp(baseFog.start, 1.5, fogK)
      scene.fog.end = lerp(baseFog.end, 11, fogK)
      const c = baseFog.color
      scene.fog.color = fogCol.set(lerp(lerp(c[0], NIGHT[0], night), FOG_HAZE[0], fogK * 0.8), lerp(lerp(c[1], NIGHT[1], night), FOG_HAZE[1], fogK * 0.8), lerp(lerp(c[2], NIGHT[2], night), FOG_HAZE[2], fogK * 0.8), 1)
      set.setLanternGlow(Math.max(L.lanterns, night * 2.4))
      // Torch at the index fingertip while the lights are out.
      const tl = torch.light
      const tip = rt.hand.visible ? rt.hand.joints[8] : undefined
      if (tl) {
        tl.intensity = tip ? night * 2.2 : 0
        if (tip) torch.setLocalPosition(tip.x, tip.y + 0.05, tip.z + 0.05)
      }
      const wind = hz === 'wind' ? 2.2 : 1
      set.update(dt, wind, reduced)
      drawMotes(dt, reduced, hz === 'wind' ? 1 : 0, rt.state.windDir || 1)
      if (!reduced) rune.rotateLocal(0, dt * 14, 0)
      runeMat.emissiveIntensity = 0.9 + Math.sin(t * 1.4) * 0.15 + night * 0.4
      runeMat.update()
    },
    destroy() {
      set.destroy()
      rune.destroy()
      torch.destroy()
      runeMesh.destroy()
      runeMat.destroy()
      runeTex.destroy()
      scene.exposure = baseExposure
      motes.length = 0
    },
  }
}
