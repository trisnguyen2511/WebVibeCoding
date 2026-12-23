// Status visuals (port of scene/status-fx.tsx), so you can SEE what is on a
// fighter and for how long:
//   stun   → yellow stars orbiting above the head (+ a dizzy swirl)
//   chill  → icy frost shell over the robe + orbiting ice shards + frost motes
//   soaked → water drops trickling down the robe, dripping off the hem
//   stink  → green-brown fumes and wavy stink lines rising (mắm tôm)
//   spicy  → flames puffing by the ears + heat sparks
//   haste  → cyan speed lines streaking off both sides
//   regen  → green plus signs floating up
//   webbed → sticky web strands across the body
// Opponents get them in 3D on their model (follows the boss scale). YOU get
// them as a screen-edge overlay (camera space, kept clear of the tablets and
// HUD): stars circling the top of the view, drips down the edges, green haze,
// heat licks, speed lines, rising pluses, web in the corners. (Chill on you is
// the DOM frost vignette in battle.tsx.) Each one shows exactly while its
// status runs and shrinks over its last moments (statusFxStrength). Reduced
// motion freezes them in a readable pose. No per-frame allocation.
//
// Test hook: `?fxdemo=stun,chill,…` shows those statuses on everyone (visual only).

import * as pc from 'playcanvas'
import { Fighter, getFighter } from '@/lib/games/doodle-duel/engine'
import { STATUS_FX, STATUS_FX_ORDER, statusFxStrength } from '@/lib/games/doodle-duel/status-visuals'
import type { StatusId } from '@/lib/games/doodle-duel/weapons'
import { motionScale } from '@/lib/games/doodle-duel/arena-weather'
import { PLAYER_ID, Runtime } from '../../scene/runtime'
import { MeshBuilder } from '../geo'
import { ORIN_LOOKS } from '../opponents/looks'
import { foeIds } from '../opponents/opponents-layer'
import type { PcContext, SceneLayer } from '../types'

// Model layout (local units at scale 1): head ≈ y 1.68, robe y 0.12–1.4.
const ROBE_TOP_Y = 1.4
const ROBE_BOTTOM_Y = 0.12
const ROBE_TOP_R = 0.24
const ROBE_BOTTOM_R = 0.55
const MAX_SHELLS = 6

const ALL: readonly StatusId[] = STATUS_FX_ORDER

function parseDemo(search: string): Set<StatusId> {
  const out = new Set<StatusId>()
  const m = /[?&]fxdemo=([^&]+)/.exec(search)
  if (!m) return out
  for (const s of decodeURIComponent(m[1]).split(',')) {
    const id = ALL.find((a) => a === s.trim())
    if (id) out.add(id)
  }
  return out
}

const robeR = (y: number) => {
  const t = Math.max(0, Math.min(1, (y - ROBE_BOTTOM_Y) / (ROBE_TOP_Y - ROBE_BOTTOM_Y)))
  return ROBE_BOTTOM_R + (ROBE_TOP_R - ROBE_BOTTOM_R) * t
}

export function createStatusLayer(ctx: PcContext): SceneLayer {
  const demo = typeof location !== 'undefined' ? parseDemo(location.search) : new Set<StatusId>()
  const fx = ctx.fx
  const solid = ctx.solid

  // Frost shell: a translucent icy robe-shaped lathe, one shared mesh, an entity per foe.
  const sb = new MeshBuilder()
  sb.lathe(
    [
      [0.001, 2.0],
      [0.2, 1.95],
      [0.3, 1.72],
      [0.27, 1.5],
      [0.3, 1.38],
      [0.46, 0.7],
      [0.62, 0.1],
      [0.6, 0.02],
    ],
    { seg: 18, uvMode: 'unit' }
  )
  const shellMesh = sb.build(ctx.device, { tangents: false }).mesh
  shellMesh.incRefCount()
  const shellMat = new pc.StandardMaterial()
  shellMat.name = 'frost-shell'
  shellMat.useMetalness = true
  shellMat.metalness = 0
  shellMat.gloss = 0.9
  shellMat.diffuse = new pc.Color(0.55, 0.8, 1)
  shellMat.emissive = new pc.Color(0.25, 0.55, 0.9)
  shellMat.emissiveIntensity = 0.6
  shellMat.opacity = 0.32
  shellMat.blendType = pc.BLEND_NORMAL
  shellMat.depthWrite = false
  shellMat.cull = pc.CULLFACE_BACK
  shellMat.update()
  const shells: pc.Entity[] = []
  for (let i = 0; i < MAX_SHELLS; i++) {
    const e = new pc.Entity('frost-shell')
    e.addComponent('render', { meshInstances: [new pc.MeshInstance(shellMesh, shellMat)], castShadows: false, receiveShadows: false })
    e.enabled = false
    ctx.world.addChild(e)
    shells.push(e)
  }

  let t = 0

  // Every status shape is drawn solid (alpha batch: reads on bright day skies and sand)
  // with a soft additive glow behind it (pops at night).
  const c1 = (v: number) => (v > 1 ? 1 : v)
  const q = (x: number, y: number, z: number, sx: number, sy: number, cell: 'dot' | 'star' | 'ring' | 'streak', r: number, g: number, b: number) => {
    solid.quad(x, y, z, sx, sy, cell, c1(r), c1(g), c1(b))
    fx.quad(x, y, z, sx * 1.8, sy * 1.8, 'dot', r * 0.22, g * 0.22, b * 0.22)
  }
  const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, r: number, g: number, b: number) => {
    solid.segment(ax, ay, az, bx, by, bz, w, c1(r), c1(g), c1(b))
    fx.segment(ax, ay, az, bx, by, bz, w * 2.4, r * 0.25, g * 0.25, b * 0.25)
  }

  const strength = (f: Fighter, id: StatusId, now: number) => (demo.has(id) ? 1 : statusFxStrength(f.status[id], now))

  /** 3D statuses on one opponent. */
  const drawFoe = (f: Fighter, now: number, sc: number, shell: pc.Entity | undefined, reduced: boolean) => {
    const hx = f.body.x
    const hz = f.body.z
    const tt = reduced ? 0.6 : t
    const ms = motionScale(reduced)
    let chilled = 0
    for (let i = 0; i < STATUS_FX_ORDER.length; i++) {
      const id = STATUS_FX_ORDER[i]
      const s = strength(f, id, now)
      if (s <= 0) continue
      switch (STATUS_FX[id]) {
        case 'stars': {
          const y = 2.14 * sc
          for (let k = 0; k < 4; k++) {
            const a = tt * 3 * ms + (k / 4) * Math.PI * 2
            const r = 0.36 * sc
            const bob = Math.sin(tt * 6 + k) * 0.03
            q(hx + Math.cos(a) * r, y + bob, hz + Math.sin(a) * r, 0.15 * s * sc, 0.15 * s * sc, 'star', 1, 0.85, 0.15)
          }
          // dizzy swirl ring
          fx.quadAxes(hx, y - 0.02, hz, 0.44 * sc * s, 0, 0, 0, 0, 0.44 * sc * s, 'ring', 0.9, 0.75, 0.15)
          break
        }
        case 'frost': {
          chilled = s
          for (let k = 0; k < 3; k++) {
            const a = tt * 0.9 * ms + (k / 3) * Math.PI * 2
            const y = (0.7 + k * 0.45) * sc
            q(hx + Math.cos(a) * 0.62 * sc, y, hz + Math.sin(a) * 0.62 * sc, 0.1 * s, 0.14 * s, 'star', 0.6, 0.85, 1)
          }
          for (let k = 0; k < 8; k++) {
            const loop = (tt * 0.25 * ms + k / 8) % 1
            const a = k * 2.4 + tt * 0.3 * ms
            fx.quad(hx + Math.cos(a) * 0.5 * sc, (0.2 + loop * 1.9) * sc, hz + Math.sin(a) * 0.5 * sc, 0.025 * s, 0.025 * s, 'dot', 1.4 * (1 - loop), 2 * (1 - loop), 2.6 * (1 - loop))
          }
          break
        }
        case 'drips': {
          for (let k = 0; k < 12; k++) {
            const loop = (tt * 0.55 * ms + k / 12 + (k % 3) * 0.13) % 1
            const y = (ROBE_TOP_Y - loop * (ROBE_TOP_Y - ROBE_BOTTOM_Y + 0.1)) * sc
            const a = (k / 12) * Math.PI * 2 + 0.4
            const r = (robeR(y / sc) + 0.03) * sc
            solid.quad(hx + Math.cos(a) * r, y, hz + Math.sin(a) * r, 0.035 * s, 0.065 * s, 'dot', 0.35, 0.65, 1)
          }
          // splash ring at the hem
          fx.quadAxes(hx, 0.03, hz, 0.7 * sc * s, 0, 0, 0, 0, 0.7 * sc * s, 'ring', 0.2, 0.45, 0.9)
          break
        }
        case 'fumes': {
          for (let k = 0; k < 4; k++) {
            const loop = (tt * 0.35 * ms + k / 4) % 1
            const a = k * 1.7 + tt * 0.4 * ms
            const sz = (0.16 + loop * 0.22) * s * sc
            solid.quad(hx + Math.cos(a) * 0.4 * sc + Math.sin(tt * 2 + k) * 0.06, (1.0 + loop * 1.4) * sc, hz + Math.sin(a) * 0.4 * sc, sz, sz, 'dot', 0.42 * (1 - loop) + 0.25, 0.48 * (1 - loop) + 0.22, 0.12 + 0.1 * loop)
          }
          for (let k = 0; k < 3; k++) {
            const x0 = hx + (k - 1) * 0.3 * sc
            const loop = (tt * 0.5 * ms + k / 3) % 1
            const y0 = (1.6 + loop * 0.8) * sc
            for (let q = 0; q < 4; q++) {
              const ya = y0 + q * 0.09 * sc
              const yb = ya + 0.09 * sc
              const xa = x0 + Math.sin(ya * 18 + tt * 4) * 0.05
              const xb = x0 + Math.sin(yb * 18 + tt * 4) * 0.05
              const k2 = (1 - loop) * s
              fx.segment(xa, ya, hz + 0.2, xb, yb, hz + 0.2, 0.016, 0.7 * k2, 1.6 * k2, 0.25 * k2)
            }
          }
          break
        }
        case 'flames': {
          for (const side of [-1, 1]) {
            for (let k = 0; k < 4; k++) {
              const loop = (tt * 1.6 * ms + k / 4 + (side > 0 ? 0.5 : 0)) % 1
              const x = hx + side * (0.2 + loop * 0.12) * sc
              const y = (1.7 + loop * 0.35) * sc
              const z = hz + 0.05
              const w = 0.07 * (1 - loop) * s * sc
              q(x, y, z, w, w * 1.6, 'dot', 3.2, 1.2 * (1 - loop) + 0.3, 0.15)
            }
            q(hx + side * 0.2 * sc, 1.72 * sc, hz + 0.05, 0.04 * s, 0.05 * s, 'dot', 3, 2.6, 1)
          }
          break
        }
        case 'speed-lines': {
          for (let k = 0; k < 6; k++) {
            const side = k % 2 ? 1 : -1
            const loop = (tt * 2.2 * ms + k / 6) % 1
            const y = (0.4 + (k / 6) * 1.4) * sc
            const x = hx + side * (0.55 + loop * 0.7) * sc
            if (loop < 0.8) seg(x, y, hz, x + side * 0.45 * sc, y, hz, 0.022 * s, 0.45, 0.9, 1)
          }
          break
        }
        case 'plus': {
          for (let k = 0; k < 4; k++) {
            const loop = (tt * 0.5 * ms + k / 4) % 1
            const a = k * 1.9
            const x = hx + Math.cos(a) * 0.45 * sc
            const y = (0.7 + loop * 1.6) * sc
            const z = hz + Math.sin(a) * 0.45 * sc
            const r = 0.13 * s * sc
            const g = 1 - loop * 0.6
            seg(x - r, y, z, x + r, y, z, 0.02 * s, 0.4 * g, 2.8 * g, 0.7 * g)
            seg(x, y - r, z, x, y + r, z, 0.02 * s, 0.4 * g, 2.8 * g, 0.7 * g)
          }
          break
        }
        case 'web': {
          // radial strands + three sagging rings across the front of the body
          const cx = hx
          const cy = 1.0 * sc
          const cz = hz + 0.45
          const R = fx.right
          const U = fx.up
          const N = 8
          for (let k = 0; k < N; k++) {
            const a = (k / N) * Math.PI * 2 + 0.2
            const rx = Math.cos(a) * 0.75 * sc * s
            const ry = Math.sin(a) * 0.9 * sc * s
            solid.segment(cx, cy, cz, cx + R.x * rx + U.x * ry, cy + R.y * rx + U.y * ry, cz + R.z * rx + U.z * ry, 0.007, 0.92, 0.92, 0.95)
          }
          for (let ring = 1; ring <= 3; ring++) {
            const rr = ring / 3
            for (let k = 0; k < N; k++) {
              const a0 = (k / N) * Math.PI * 2 + 0.2
              const a1 = ((k + 1) / N) * Math.PI * 2 + 0.2
              const x0 = Math.cos(a0) * 0.75 * sc * s * rr
              const y0 = Math.sin(a0) * 0.9 * sc * s * rr
              const x1 = Math.cos(a1) * 0.75 * sc * s * rr * 0.92
              const y1 = Math.sin(a1) * 0.9 * sc * s * rr * 0.92
              solid.segment(cx + R.x * x0 + U.x * y0, cy + R.y * x0 + U.y * y0, cz + R.z * x0 + U.z * y0, cx + R.x * x1 + U.x * y1, cy + R.y * x1 + U.y * y1, cz + R.z * x1 + U.z * y1, 0.006, 0.88, 0.88, 0.92)
            }
          }
          break
        }
      }
    }
    if (shell) {
      shell.enabled = chilled > 0
      if (chilled > 0) {
        shell.setLocalPosition(hx, 0, hz)
        const k = sc * (0.98 + chilled * 0.04)
        shell.setLocalScale(k, sc, k)
      }
    }
  }

  // ── player screen-edge overlay ──
  const D = 0.2 // metres in front of the camera
  const cam = ctx.cam
  /** Screen point (ndc-ish: x −1..1 left→right, y −1..1 bottom→top) at depth D → world. */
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
  /** Size in "screen heights" → world. */
  const px = (h: number) => h * halfH

  const drawPlayer = (f: Fighter, now: number, reduced: boolean) => {
    halfH = D * Math.tan(((cam.fovV || 60) * Math.PI) / 360)
    halfW = halfH * (cam.aspect || 0.5)
    const tt = reduced ? 0.6 : t
    const ms = motionScale(reduced)
    for (let i = 0; i < STATUS_FX_ORDER.length; i++) {
      const id = STATUS_FX_ORDER[i]
      const s = strength(f, id, now)
      if (s <= 0) continue
      switch (STATUS_FX[id]) {
        case 'stars': {
          // a ring of stars circling the top of the view
          for (let k = 0; k < 6; k++) {
            const a = tt * 2.2 * ms + (k / 6) * Math.PI * 2
            at(Math.cos(a) * 0.55, 0.62 + Math.sin(a) * 0.08)
            const z = 0.75 + 0.25 * Math.sin(a)
            q(ox, oy, oz, px(0.09) * s * z, px(0.09) * s * z, 'star', 1, 0.85 * z, 0.15)
          }
          for (const sx of [-1, 1]) {
            at(sx * 1.05, 0.9)
            fx.quad(ox, oy, oz, px(0.35) * s, px(0.35) * s, 'dot', 0.35, 0.28, 0.02)
          }
          break
        }
        case 'frost':
          break // DOM frost vignette in battle.tsx
        case 'drips': {
          for (let k = 0; k < 14; k++) {
            const side = k % 2 ? 1 : -1
            const loop = (tt * 0.35 * ms + k / 14 + (k % 3) * 0.17) % 1
            at(side * (0.9 + (k % 3) * 0.035), 0.85 - loop * 1.2)
            q(ox, oy, oz, px(0.016) * s, px(0.034) * s, 'dot', 0.45, 0.72, 1)
          }
          for (const sx of [-1, 1]) {
            at(sx * 1.0, 0.2)
            solid.quad(ox, oy, oz, px(0.12) * s, px(0.7) * s, 'dot', 0.4, 0.62, 0.85)
          }
          break
        }
        case 'fumes': {
          for (let k = 0; k < 6; k++) {
            const side = k % 2 ? 1 : -1
            const loop = (tt * 0.12 * ms + k / 6) % 1
            at(side * (0.95 - loop * 0.15), -0.3 + loop * 1.1)
            const sz = px(0.12 + loop * 0.1) * s
            solid.quad(ox, oy, oz, sz, sz, 'dot', 0.48, 0.52, 0.16)
          }
          break
        }
        case 'flames': {
          for (let k = 0; k < 10; k++) {
            const side = k % 2 ? 1 : -1
            const loop = (tt * 1.1 * ms + k / 10) % 1
            at(side * (0.97 - loop * 0.05), -0.32 + (k / 10) * 0.9 + loop * 0.12)
            const w = px(0.03) * (1 - loop) * s
            q(ox, oy, oz, w, w * 1.7, 'dot', 2.6, 0.9 * (1 - loop) + 0.2, 0.1)
          }
          for (const sx of [-1, 1]) {
            at(sx * 1.02, 0.1)
            fx.quad(ox, oy, oz, px(0.1) * s, px(0.6) * s, 'dot', 0.5, 0.12, 0.02)
          }
          break
        }
        case 'speed-lines': {
          for (let k = 0; k < 10; k++) {
            const side = k % 2 ? 1 : -1
            const loop = (tt * 1.8 * ms + k / 10) % 1
            const y = -0.3 + (k / 10) * 1.1
            at(side * (1.0 - loop * 0.25), y)
            const ax = ox
            const ay = oy
            const az = oz
            at(side * (1.0 - loop * 0.25 - 0.12), y)
            if (loop < 0.8) seg(ax, ay, az, ox, oy, oz, px(0.005) * s, 0.45, 0.9, 1)
          }
          break
        }
        case 'plus': {
          for (let k = 0; k < 6; k++) {
            const side = k % 2 ? 1 : -1
            const loop = (tt * 0.3 * ms + k / 6) % 1
            at(side * (0.86 + (k % 3) * 0.04), -0.3 + loop * 1.1)
            const r = px(0.045) * s
            const g = 1 - loop * 0.6
            const cx = ox
            const cy = oy
            const cz = oz
            seg(cx - cam.right.x * r, cy - cam.right.y * r, cz - cam.right.z * r, cx + cam.right.x * r, cy + cam.right.y * r, cz + cam.right.z * r, r * 0.3, 0.4 * g, 2.6 * g, 0.7 * g)
            seg(cx - cam.up.x * r, cy - cam.up.y * r, cz - cam.up.z * r, cx + cam.up.x * r, cy + cam.up.y * r, cz + cam.up.z * r, r * 0.3, 0.4 * g, 2.6 * g, 0.7 * g)
          }
          break
        }
        case 'web': {
          // web fans in the two top corners
          for (const sx of [-1, 1]) {
            const N = 6
            for (let k = 0; k <= N; k++) {
              const a = (k / N) * (Math.PI / 2)
              at(sx * 1.05, 1.0)
              const ax = ox
              const ay = oy
              const az = oz
              at(sx * (1.05 - Math.cos(a) * 0.75 * s), 1.0 - Math.sin(a) * 0.45 * s)
              solid.segment(ax, ay, az, ox, oy, oz, px(0.0025), 0.92, 0.92, 0.95)
            }
            for (let ring = 1; ring <= 3; ring++) {
              const rr = (ring / 3) * s
              for (let k = 0; k < N; k++) {
                const a0 = (k / N) * (Math.PI / 2)
                const a1 = ((k + 1) / N) * (Math.PI / 2)
                at(sx * (1.05 - Math.cos(a0) * 0.75 * rr), 1.0 - Math.sin(a0) * 0.45 * rr)
                const ax = ox
                const ay = oy
                const az = oz
                at(sx * (1.05 - Math.cos(a1) * 0.75 * rr * 0.94), 1.0 - Math.sin(a1) * 0.45 * rr * 0.94)
                solid.segment(ax, ay, az, ox, oy, oz, px(0.0022), 0.88, 0.88, 0.92)
              }
            }
          }
          break
        }
      }
    }
  }

  return {
    update(rt: Runtime, dt: number) {
      t += dt
      const state = rt.state
      const now = state.time
      const reduced = rt.reducedMotion
      const ids = foeIds(state)
      const sc = state.circle ? 1 : ORIN_LOOKS[rt.look].scale
      let used = 0
      for (let i = 0; i < ids.length; i++) {
        const f = getFighter(state, ids[i])
        if (!f || f.hp <= 0) continue
        drawFoe(f, now, sc, shells[used], reduced)
        if (used < MAX_SHELLS) used++
      }
      for (let i = used; i < MAX_SHELLS; i++) shells[i].enabled = false
      const me = getFighter(state, PLAYER_ID)
      if (me && me.hp > 0) drawPlayer(me, now, reduced)
    },
    destroy() {
      for (const e of shells) e.destroy()
      shells.length = 0
      shellMesh.decRefCount()
      shellMesh.destroy()
      shellMat.destroy()
    },
  }
}
