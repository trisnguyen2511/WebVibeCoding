// Wind-up tell extras (port of scene/wind-up-tell.tsx's readability aids; the
// filling ring + weapon icon + whoosh above the attacker's head live with the
// figure in ../opponents/opponents-layer.ts):
//   · a ground ring under the attacker that fills clockwise in the threat
//     colour, so the tell reads even when the head ring sits against a bright
//     sky or behind FX;
//   · in the last quarter of an ATTACK wind-up, chevrons race along the floor
//     from the attacker towards you and the screen edges pulse — "dodge NOW";
//   · an attacker outside the view (party circle, strafing) gets a pulsing
//     arrow on the screen edge pointing at it, with its own fill ring.
// Reduced motion: no pulsing / racing, the same information stays (fill,
// colour, arrow). No per-frame allocation.

import { getFighter } from '@/lib/games/doodle-duel/engine'
import { getWindUp, windUpProgress } from '@/lib/games/doodle-duel/telegraph'
import { WINDUP_URGENT, offscreenArrow, windUpFill, windUpPulse } from '@/lib/games/doodle-duel/arena-weather'
import { PLAYER_ID, Runtime } from '../../scene/runtime'
import { foeIds, windUpRgb } from '../opponents/opponents-layer'
import type { PcContext, SceneLayer } from '../types'

const SEG = 40
const GROUND_R = 0.85

export function createWindUpLayer(ctx: PcContext): SceneLayer {
  const fx = ctx.fx
  const cam = ctx.cam
  let t = 0

  // camera-space helpers (depth D in front of the camera)
  const D = 0.2
  let ox = 0
  let oy = 0
  let oz = 0
  let halfH = 0
  let halfW = 0
  const at = (sx: number, sy: number) => {
    ox = cam.pos.x + cam.forward.x * D + cam.right.x * sx * halfW + cam.up.x * sy * halfH
    oy = cam.pos.y + cam.forward.y * D + cam.right.y * sx * halfW + cam.up.y * sy * halfH
    oz = cam.pos.z + cam.forward.z * D + cam.right.z * sx * halfW + cam.up.z * sy * halfH
  }

  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const state = rt.state
      const reduced = rt.reducedMotion
      const me = getFighter(state, PLAYER_ID)
      halfH = D * Math.tan(((cam.fovV || 60) * Math.PI) / 360)
      halfW = halfH * (cam.aspect || 0.5)
      const tanV = Math.tan(((cam.fovV || 60) * Math.PI) / 360)
      const tanH = tanV * (cam.aspect || 0.5)
      let edgePulse = 0
      const ids = foeIds(state)
      for (let i = 0; i < ids.length; i++) {
        const f = getFighter(state, ids[i])
        if (!f || f.hp <= 0) continue
        const w = getWindUp(state, f.id)
        if (!w) continue
        const p = windUpProgress(w, state.time)
        const col = windUpRgb(w, p)
        const attack = w.tone === 'attack'
        const pulse = windUpPulse(p, attack, t, reduced)
        const fx0 = f.body.x
        const fz0 = f.body.z
        // ── ground ring ──
        const r = GROUND_R * pulse
        const lit = windUpFill(p, SEG)
        for (let s = 0; s < SEG; s++) {
          const a0 = -Math.PI / 2 + (s / SEG) * Math.PI * 2
          const a1 = -Math.PI / 2 + ((s + 1) / SEG) * Math.PI * 2
          const k = s < lit ? 2.2 : 0.35
          fx.segment(fx0 + Math.cos(a0) * r, 0.035, fz0 + Math.sin(a0) * r, fx0 + Math.cos(a1) * r, 0.035, fz0 + Math.sin(a1) * r, 0.035, col[0] * k, col[1] * k, col[2] * k)
        }
        fx.quadAxes(fx0, 0.03, fz0, r * 1.1, 0, 0, 0, 0, r * 1.1, 'dot', col[0] * 0.3, col[1] * 0.3, col[2] * 0.3)
        // ── urgent attack: chevrons racing to you + edge pulse ──
        if (attack && p > WINDUP_URGENT && me) {
          const u = (p - WINDUP_URGENT) / (1 - WINDUP_URGENT)
          edgePulse = Math.max(edgePulse, u)
          const dx = me.body.x - fx0
          const dz = me.body.z - fz0
          const L = Math.hypot(dx, dz) || 1
          const ux = dx / L
          const uz = dz / L
          const nx = -uz
          const nz = ux
          const n = 5
          for (let c = 0; c < n; c++) {
            const ph = reduced ? c / n : (t * 1.6 + c / n) % 1
            const d = 1.1 + ph * (L - 2.2)
            const px = fx0 + ux * d
            const pz = fz0 + uz * d
            const k = (reduced ? 1.2 : 2.4 * Math.sin(ph * Math.PI)) * (0.5 + u * 0.5)
            const wv = 0.32
            fx.segment(px - nx * wv - ux * 0.22, 0.04, pz - nz * wv - uz * 0.22, px, 0.04, pz, 0.03, col[0] * k, col[1] * k, col[2] * k)
            fx.segment(px, 0.04, pz, px + nx * wv - ux * 0.22, 0.04, pz + nz * wv - uz * 0.22, 0.03, col[0] * k, col[1] * k, col[2] * k)
          }
        }
        // ── off-screen arrow ──
        const vx = fx0 - cam.pos.x
        const vy = 1.4 - cam.pos.y
        const vz = fz0 - cam.pos.z
        const zc = vx * cam.forward.x + vy * cam.forward.y + vz * cam.forward.z
        const xc = vx * cam.right.x + vy * cam.right.y + vz * cam.right.z
        const yc = vx * cam.up.x + vy * cam.up.y + vz * cam.up.z
        const behind = zc <= 0.05
        const zz = Math.max(0.05, Math.abs(zc))
        const dir = offscreenArrow(xc / (zz * tanH), yc / (zz * tanV), behind, 0.92)
        if (dir) {
          // keep clear of the HUD (top) and tablets (bottom)
          const ex = dir.x * 0.86
          const ey = Math.max(-0.3, Math.min(0.7, dir.y * 0.86))
          const k = (attack && p > WINDUP_URGENT ? 3 : 2) * pulse
          const S = 0.06 * pulse
          at(ex, ey)
          const tipx = ox
          const tipy = oy
          const tipz = oz
          at(ex - dir.x * S * 2.2 - dir.y * S * 1.2 * (halfH / halfW), ey - dir.y * S * 2.2 * (halfW / halfH) + dir.x * S * 1.2)
          fx.segment(tipx, tipy, tipz, ox, oy, oz, halfH * 0.012, col[0] * k, col[1] * k, col[2] * k)
          at(ex - dir.x * S * 2.2 + dir.y * S * 1.2 * (halfH / halfW), ey - dir.y * S * 2.2 * (halfW / halfH) - dir.x * S * 1.2)
          fx.segment(tipx, tipy, tipz, ox, oy, oz, halfH * 0.012, col[0] * k, col[1] * k, col[2] * k)
          // fill ring behind the arrow
          at(ex - dir.x * S * 3.4, ey - dir.y * S * 3.4 * (halfW / halfH))
          const cx = ox
          const cy = oy
          const cz = oz
          const rr = halfH * 0.07
          for (let s = 0; s < 24; s++) {
            const a0 = Math.PI / 2 - (s / 24) * Math.PI * 2
            const a1 = Math.PI / 2 - ((s + 1) / 24) * Math.PI * 2
            const kk = s < windUpFill(p, 24) ? 2.2 : 0.3
            const x0 = Math.cos(a0) * rr
            const y0 = Math.sin(a0) * rr
            const x1 = Math.cos(a1) * rr
            const y1 = Math.sin(a1) * rr
            fx.segment(cx + cam.right.x * x0 + cam.up.x * y0, cy + cam.right.y * x0 + cam.up.y * y0, cz + cam.right.z * x0 + cam.up.z * y0, cx + cam.right.x * x1 + cam.up.x * y1, cy + cam.right.y * x1 + cam.up.y * y1, cz + cam.right.z * x1 + cam.up.z * y1, rr * 0.12, col[0] * kk, col[1] * kk, col[2] * kk)
          }
        }
      }
      // screen edges pulse red in the last moments of an attack
      if (edgePulse > 0) {
        const k = reduced ? 0.35 : (0.25 + 0.35 * Math.abs(Math.sin(t * 13))) * edgePulse
        for (const sx of [-1, 1]) {
          at(sx * 1.02, 0.15)
          fx.quad(ox, oy, oz, halfH * 0.1, halfH * 0.75, 'dot', 1.6 * k, 0.15 * k, 0.1 * k)
        }
      }
    },
    destroy() {},
  }
}
