// Weather hazards — port of scene/effects.tsx Weather: rain (fades in with
// the hazard), wind-blown leaves and the buzzing mosquitoes you swat
// (rt.mosquitoes). Drawn with the shared FX batches (no extra draw calls).

import { burstHash } from './bursts-layer'
import type { Runtime } from '../../scene/runtime'
import type { PcContext, SceneLayer } from '../types'

const DROPS = 700
const LEAVES = 70

export function createWeatherLayer(ctx: PcContext): SceneLayer {
  const drops = Array.from({ length: DROPS }, (_, i) => ({ x: (burstHash(i) - 0.5) * 12, y: burstHash(i + 0.3) * 7, z: 2 - burstHash(i + 0.7) * 16 }))
  const leaves = Array.from({ length: LEAVES }, (_, i) => ({ x: (burstHash(i) - 0.5) * 12, y: 0.2 + burstHash(i + 1) * 3.5, z: 1 - burstHash(i + 2) * 13, r: burstHash(i + 3) * 6 }))
  let rain = 0
  let t = 0
  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const state = rt.state
      const on = state.hazard?.id === 'rain'
      rain += ((on ? 1 : 0) - rain) * Math.min(1, dt * 2)
      if (rain > 0.02) {
        const n = Math.floor(DROPS * rain * Math.max(0.4, ctx.tier.particles))
        for (let i = 0; i < DROPS; i++) {
          const d = drops[i]
          d.y -= dt * 11
          d.x -= dt * 1.2
          if (d.y < 0) {
            d.y += 7
            d.x = (burstHash(i + d.z) - 0.5) * 12
          }
          if (i < n) ctx.solid.segment(d.x, d.y, d.z, d.x + 0.032, d.y + 0.32, d.z, 0.006, 0.58, 0.64, 0.98)
        }
      }
      if (state.hazard?.id === 'wind') {
        const dir = state.windDir || 1
        for (let i = 0; i < LEAVES; i++) {
          const l = leaves[i]
          l.x += dir * dt * (5 + burstHash(i) * 3)
          l.y += Math.sin(performance.now() / 300 + i) * dt * 0.6
          l.r += dt * 6
          if (Math.abs(l.x) > 7) l.x = -dir * 7
          const sx = 0.06 * Math.abs(Math.cos(l.r))
          ctx.solid.quad(l.x, l.y, l.z, Math.max(0.01, sx), 0.035, 'dot', 0.23, 0.6, 0.02)
        }
      }
      const list = rt.mosquitoes
      for (let i = 0; i < Math.min(10, list.length); i++) {
        const mq = list[i]
        const p = mq.pos
        ctx.solid.quad(p.x, p.y, p.z, 0.014, 0.01, 'dot', 0.01, 0.01, 0.01)
        const flap = Math.abs(Math.sin(t * 80 + mq.phase)) * 0.6 + 0.4
        const R = ctx.fx.right
        for (const s of [-1, 1]) ctx.solid.quad(p.x + R.x * s * 0.02, p.y + 0.008, p.z + R.z * s * 0.02, 0.016, 0.006 * flap, 'dot', 0.78, 0.78, 0.8)
      }
    },
    destroy() {},
  }
}
