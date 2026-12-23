// Weather hazards — port of scene/effects.tsx Weather, at demo quality:
//   rain     → wind-slanted streaks, splash rings popping on the ground and a
//              low wet mist (the arena darkens + lanterns come on: arena-layer)
//   wind     → tumbling leaves, dust streaks skimming the floor, gust lines
//   fog      → low drifting fog banks on top of the sky haze (arena-layer)
//   quake    → dust and grit sifting down, dust puffs kicked up at the floor
//              (stronger while the screen shakes)
//   mosquito → the buzzing mosquitoes you swat (rt.mosquitoes), dark bodies
//              with blurred wings and a faint halo so they read on any sky
// Each fades in / out with its hazard. Counts scale with the render tier and
// halve with reduced motion (which also slows everything down). Drawn with the
// shared FX batches (no extra draw calls); no per-frame allocation.

import { approach, fxHazardFromQuery, motionScale, particleCount } from '@/lib/games/doodle-duel/arena-weather'
import { burstHash } from './bursts-layer'
import type { Runtime } from '../../scene/runtime'
import type { PcContext, SceneLayer } from '../types'

const DROPS = 700
const SPLASHES = 60
const LEAVES = 80
const DUST = 40
const FOG_BANKS = 14
const GRIT = 160

interface P {
  x: number
  y: number
  z: number
  r: number
}

const mk = (n: number, f: (i: number) => P): P[] => {
  const out: P[] = []
  for (let i = 0; i < n; i++) out.push(f(i))
  return out
}

const DEMO_MQ = { x: 0, y: 0, z: 0 }
/** ?fxhazard=mosquito: a few mosquitoes buzzing in front of you (visual only). */
function demoMq(i: number, t: number) {
  DEMO_MQ.x = Math.sin(t * 1.3 + i * 2.1) * 0.9
  DEMO_MQ.y = 1.4 + Math.sin(t * 2.1 + i) * 0.35
  DEMO_MQ.z = -1.6 - (i % 3) * 0.6 + Math.cos(t * 1.7 + i) * 0.3
  return DEMO_MQ
}

export function createWeatherLayer(ctx: PcContext): SceneLayer {
  const drops = mk(DROPS, (i) => ({ x: (burstHash(i) - 0.5) * 12, y: burstHash(i + 0.3) * 7, z: 2 - burstHash(i + 0.7) * 16, r: 0 }))
  const splashes = mk(SPLASHES, (i) => ({ x: (burstHash(i + 5) - 0.5) * 7, y: 0, z: -1 - burstHash(i + 6) * 12, r: burstHash(i + 7) }))
  const leaves = mk(LEAVES, (i) => ({ x: (burstHash(i) - 0.5) * 12, y: 0.2 + burstHash(i + 1) * 3.5, z: 1 - burstHash(i + 2) * 13, r: burstHash(i + 3) * 6 }))
  const dust = mk(DUST, (i) => ({ x: (burstHash(i + 11) - 0.5) * 12, y: 0.05 + burstHash(i + 12) * 0.5, z: -0.5 - burstHash(i + 13) * 12, r: burstHash(i + 14) }))
  const banks = mk(FOG_BANKS, (i) => ({ x: (burstHash(i + 21) - 0.5) * 14, y: 0.3 + burstHash(i + 22) * 0.9, z: -2 - burstHash(i + 23) * 16, r: burstHash(i + 24) }))
  const grit = mk(GRIT, (i) => ({ x: (burstHash(i + 31) - 0.5) * 9, y: burstHash(i + 32) * 6, z: -1 - burstHash(i + 33) * 12, r: burstHash(i + 34) }))
  const forced = typeof location !== 'undefined' ? fxHazardFromQuery(location.search) : null
  let rain = 0
  let wind = 0
  let fog = 0
  let quake = 0
  let t = 0
  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const state = rt.state
      const reduced = rt.reducedMotion
      const ms = motionScale(reduced)
      const dens = ctx.tier.particles
      const hz = state.hazard?.id ?? forced
      rain = approach(rain, hz === 'rain' ? 1 : 0, dt, 2)
      wind = approach(wind, hz === 'wind' ? 1 : 0, dt, 2)
      fog = approach(fog, hz === 'fog' ? 1 : 0, dt, 1.2)
      quake = approach(quake, hz === 'quake' ? 1 : 0, dt, 3)
      const ax = state.windAxis?.x ?? 1
      const az = state.windAxis?.z ?? 0
      const dir = state.windDir || 1
      const R = ctx.fx.right
      const solid = ctx.solid
      const fx = ctx.fx

      // ── rain ──
      const nRain = particleCount(DROPS, rain, Math.max(0.4, dens), reduced)
      if (nRain > 0) {
        const fall = 11 * ms
        const slant = 1.2 + wind * 2
        for (let i = 0; i < nRain; i++) {
          const d = drops[i]
          d.y -= dt * fall
          d.x -= dt * slant * 0.6
          if (d.y < 0) {
            d.y += 7
            d.x = (burstHash(i + d.z + t) - 0.5) * 12
          }
          solid.segment(d.x, d.y, d.z, d.x + 0.04 * slant, d.y + 0.42, d.z, 0.009, 0.72, 0.78, 1)
        }
        const nSplash = particleCount(SPLASHES, rain, dens, reduced)
        for (let i = 0; i < nSplash; i++) {
          const s = splashes[i]
          s.r += dt * 2.2 * ms
          if (s.r >= 1) {
            s.r -= 1
            s.x = (burstHash(i + t * 3.1) - 0.5) * 7
            s.z = -1 - burstHash(i + t * 1.7) * 12
          }
          const k = (1 - s.r) * rain
          const sz = 0.03 + s.r * 0.12
          fx.quadAxes(s.x, 0.02, s.z, sz, 0, 0, 0, 0, sz, 'ring', 0.5 * k, 0.6 * k, 0.8 * k)
          if (s.r < 0.25) solid.quad(s.x, 0.03 + s.r * 0.3, s.z, 0.012, 0.03, 'dot', 0.7, 0.78, 1)
        }
        for (let i = 0; i < 6; i++) {
          const x = Math.sin(t * 0.07 * ms + i * 2.1) * 4
          const sz = 1.6 * rain
          solid.quad(x, 0.25, -2 - i * 2.4, sz, sz * 0.25, 'dot', 0.55, 0.6, 0.68)
        }
      }

      // ── wind ──
      const nLeaves = particleCount(LEAVES, wind, dens, reduced)
      for (let i = 0; i < nLeaves; i++) {
        const l = leaves[i]
        const v = dt * (5 + burstHash(i) * 3) * ms * dir
        l.x += ax * v
        l.z += az * v * 0.3
        l.y += Math.sin(t * 3.3 + i) * dt * 0.6 * ms
        l.r += dt * 6 * ms
        if (Math.abs(l.x) > 7) l.x = -Math.sign(l.x) * 7
        const flip = Math.abs(Math.cos(l.r))
        const c = i % 3
        solid.quad(l.x, l.y, l.z, Math.max(0.016, 0.095 * flip), 0.06, 'dot', c === 0 ? 0.23 : c === 1 ? 0.55 : 0.75, c === 0 ? 0.6 : c === 1 ? 0.45 : 0.32, c === 0 ? 0.04 : 0.06)
      }
      const nDust = particleCount(DUST, wind, dens, reduced)
      for (let i = 0; i < nDust; i++) {
        const d = dust[i]
        d.x += ax * dir * dt * (7 + d.r * 4) * ms
        if (Math.abs(d.x) > 7) d.x = -Math.sign(d.x) * 7
        const k = 0.6 * wind
        solid.segment(d.x, d.y, d.z, d.x - ax * dir * (0.4 + d.r * 0.6), d.y + 0.02, d.z - az * dir * 0.3, 0.015 + d.r * 0.02, 0.78 * k + 0.3, 0.7 * k + 0.28, 0.55 * k + 0.22)
      }
      if (wind > 0.05 && !reduced) {
        for (let i = 0; i < 5; i++) {
          const ph = (t * 0.8 + i / 5) % 1
          const x = -dir * 6 + dir * ph * 12
          const y = 1 + i * 0.55
          const z = -3 - i * 2.2
          const k = Math.sin(ph * Math.PI) * 0.5 * wind
          fx.segment(x, y, z, x - dir * 1.6, y + 0.05, z, 0.01, k, k, k * 1.1)
        }
      }

      // ── fog banks ──
      const nFog = particleCount(FOG_BANKS, fog, Math.max(0.6, dens), reduced)
      for (let i = 0; i < nFog; i++) {
        const b = banks[i]
        b.x += dt * (0.25 + b.r * 0.2) * ms
        if (b.x > 8) b.x -= 16
        const sz = (2.2 + b.r * 1.5) * fog
        solid.quad(b.x, b.y, b.z, sz, sz * 0.32, 'dot', 0.72, 0.7, 0.78)
      }

      // ── quake ──
      if (quake > 0.02) {
        const shaking = performance.now() < rt.shakeUntil ? 1 : 0.35
        const nGrit = particleCount(GRIT, quake * shaking, dens, reduced)
        for (let i = 0; i < nGrit; i++) {
          const g = grit[i]
          g.y -= dt * (2.5 + g.r * 3) * ms
          if (g.y < 0) {
            g.y += 6
            g.x = (burstHash(i + t * 1.3) - 0.5) * 9
          }
          const big = i % 7 === 0
          solid.quad(g.x + Math.sin(t * 9 + i) * 0.01, g.y, g.z, big ? 0.02 : 0.008, big ? 0.02 : 0.012, 'dot', 0.45, 0.4, 0.34)
        }
        for (let i = 0; i < 8; i++) {
          const ph = (t * 0.6 * ms + i / 8) % 1
          const x = (burstHash(i + Math.floor(t * 0.6 + i / 8) * 1.7) - 0.5) * 6
          const z = -1.5 - burstHash(i + 40) * 10
          const sz = (0.2 + ph * 0.6) * quake * shaking
          const k = 1 - ph
          solid.quad(x, 0.1 + ph * 0.35, z, sz, sz * 0.6, 'dot', 0.5 * k + 0.3, 0.45 * k + 0.28, 0.38 * k + 0.24)
        }
      }

      // ── mosquitoes ──
      const list = rt.mosquitoes
      const demo = forced === 'mosquito' && list.length === 0
      const nm = demo ? 6 : Math.min(10, list.length)
      for (let i = 0; i < nm; i++) {
        const p = demo ? demoMq(i, t) : list[i].pos
        const phase = demo ? i * 1.7 : list[i].phase
        fx.quad(p.x, p.y, p.z, 0.07, 0.07, 'dot', 0.14, 0.12, 0.1)
        solid.quad(p.x, p.y, p.z, 0.022, 0.015, 'dot', 0.02, 0.02, 0.02)
        solid.segment(p.x, p.y - 0.004, p.z, p.x, p.y - 0.03, p.z, 0.002, 0.05, 0.05, 0.05)
        const flap = reduced ? 0.7 : Math.abs(Math.sin(t * 80 + phase)) * 0.6 + 0.4
        solid.quad(p.x - R.x * 0.022, p.y + 0.009, p.z - R.z * 0.022, 0.026, 0.01 * flap, 'dot', 0.8, 0.8, 0.84)
        solid.quad(p.x + R.x * 0.022, p.y + 0.009, p.z + R.z * 0.022, 0.026, 0.01 * flap, 'dot', 0.8, 0.8, 0.84)
      }
    },
    destroy() {
      drops.length = 0
      splashes.length = 0
      leaves.length = 0
      dust.length = 0
      banks.length = 0
      grit.length = 0
    },
  }
}
