// Arena layer: builds the arena set, the glowing rune circle under the duel
// opponent (the old scene's gameplay marker, in the arena's rune colour), and
// the hazard moods — the night / rain hazards darken the scene and light the
// lanterns, the fog hazard pulls the fog in (same targets as the old Atmosphere).

import * as pc from 'playcanvas'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { TOD } from '../engine'
import { makeTexture } from '../assets'
import { MeshBuilder, lerp } from '../geo'
import { glowMaterial, runeCircleCanvas } from '../mats'
import type { PcContext, SceneLayer } from '../types'
import type { Runtime } from '../../scene/runtime'
import { ARENA_BUILDERS } from './index'
import { courtyardWidth } from './courtyard'

const FOG_HAZE: [number, number, number] = [0x9b / 255, 0x93 / 255, 0xa8 / 255]
const NIGHT: [number, number, number] = [0x05 / 255, 0x04 / 255, 0x0c / 255]

/**
 * Build with the fighters' spread known at the start (`maxAbsX`: furthest fighter from the
 * centre line, strafe included; `circle`: party circle).
 */
export function createArena(ctx: PcContext, maxAbsX: number, circle: boolean): SceneLayer {
  const colX = courtyardWidth(maxAbsX)
  const endZ = circle ? -16 : -21
  const set = ARENA_BUILDERS[ctx.arena](ctx, { colX, endZ })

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
  rune.setLocalPosition(0, 0.02, circle ? 0 : -DUEL_CONFIG.world.arenaLength)
  rune.enabled = !circle
  ctx.world.addChild(rune)

  const scene = ctx.app.scene
  const L = TOD[ctx.look.tod]
  const baseExposure = scene.exposure
  const baseFog = { start: ctx.look.fog.start, end: ctx.look.fog.end, color: ctx.look.fog.color }
  const fogCol = new pc.Color()
  let night = 0
  let fogK = 0
  let t = 0
  set.setLanternGlow(L.lanterns)

  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const reduced = rt.reducedMotion
      const hz = rt.state.hazard?.id
      const wantNight = hz === 'night' ? 1 : hz === 'rain' ? 0.45 : 0
      const wantFog = hz === 'fog' ? 1 : 0
      night += (wantNight - night) * Math.min(1, dt * 1.5)
      fogK += (wantFog - fogK) * Math.min(1, dt * 1.2)
      scene.exposure = baseExposure * lerp(1, 0.42, night)
      scene.fog.start = lerp(baseFog.start, 1.5, fogK)
      scene.fog.end = lerp(baseFog.end, 11, fogK)
      const c = baseFog.color
      let fr = lerp(c[0], NIGHT[0], night)
      let fg = lerp(c[1], NIGHT[1], night)
      let fb = lerp(c[2], NIGHT[2], night)
      fr = lerp(fr, FOG_HAZE[0], fogK * 0.8)
      fg = lerp(fg, FOG_HAZE[1], fogK * 0.8)
      fb = lerp(fb, FOG_HAZE[2], fogK * 0.8)
      scene.fog.color = fogCol.set(fr, fg, fb, 1)
      set.setLanternGlow(Math.max(L.lanterns, night * 2.4))
      const wind = hz === 'wind' ? 2.2 : 1
      set.update(dt, wind, reduced)
      if (!reduced) rune.rotateLocal(0, dt * 14, 0)
      runeMat.emissiveIntensity = 0.9 + Math.sin(t * 1.4) * 0.15
      runeMat.update()
    },
    destroy() {
      set.destroy()
      rune.destroy()
      runeMesh.destroy()
      runeMat.destroy()
      runeTex.destroy()
      scene.exposure = baseExposure
    },
  }
}
