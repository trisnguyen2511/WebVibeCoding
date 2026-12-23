// "Phố Tết" — an old-quarter street at Tết dawn: brick paving, a row of tall
// narrow shophouses (ochre / cream / terracotta) with green shutters, lit
// upstairs windows, balconies and dark tiled roofs, red lanterns and a
// "CHÚC MỪNG NĂM MỚI" banner across the street, a yellow mai tree and a pink
// peach-blossom tree in glazed pots, red couplet scrolls on stands, stacks of
// bánh chưng, strings of red firecrackers and fireworks blooming in the sky.

import * as pc from 'playcanvas'
import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import type { PcContext } from '../types'
import { ArenaBuildOpts, ArenaSet, ClothRun, Kit, aoNear, canopyTree, festoon, gableRoof, ground, hdr, lin, panel, silkLantern } from './kit'
import { coupletScroll, litWindow, paintedBoard } from './signs'

const WALLS = ['#d9a441', '#eed27a', '#c2703d', '#f1e2b8', '#e0b04f', '#cf8a4a']
const MAI = ['#facc15', '#fde047', '#eab308', '#f59e0b', '#fde047']
const DAO = ['#f9a8d4', '#f472b6', '#fbcfe8', '#ec4899']

/** Firework bursts in the sky (pure function of time; drawn into the additive FX batch). */
const SHELLS: { x: number; y: number; z: number; c: [number, number, number]; period: number; off: number }[] = [
  { x: -14, y: 22, z: -48, c: [3, 0.5, 0.4], period: 3.6, off: 0 },
  { x: 10, y: 26, z: -55, c: [3, 2.4, 0.5], period: 4.2, off: 1.3 },
  { x: 22, y: 18, z: -42, c: [0.6, 2.6, 1.2], period: 3.9, off: 2.4 },
  { x: -26, y: 28, z: -60, c: [2.6, 0.8, 2.6], period: 4.6, off: 3.1 },
  { x: 2, y: 32, z: -70, c: [3, 1.6, 0.4], period: 5.1, off: 0.7 },
]

export function buildTet(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'tet', 71)
  const R = k.R
  const backZ = Math.max(opts.endZ + 6, -14)
  const rowZ = backZ - 4.2
  const lanterns: V3[] = []

  const { tex: atlas, rects } = k.atlas('tet-atlas', [paintedBoard('CHÚC MỪNG NĂM MỚI', '#b91c1c', '#fde047', 512, 96, '#facc15'), coupletScroll(3), coupletScroll(9), litWindow('#ffd38a', '#14532d'), litWindow('#ffb45a', '#14532d')])
  const [bannerR, scrollA, scrollB, winA, winB] = rects

  // ── brick street ──
  const gb = new MeshBuilder()
  ground(gb, -14, 14, rowZ - 1, 4, 0.6, 1.4, (x, z) => lerp(0.55, 1, smooth(0, 1.4, z - rowZ - 1)) * aoNear(x, z, -3.6, backZ + 0.4, 1.4, 0.7))
  k.add('street', gb, k.pbr('street', opts.tex.brick, { fallback: ctx.tex.floor, tiling: 1, bumpiness: 0.8 }), { shadows: false, tangents: true })

  // ── shophouse row + side houses ──
  const wb = new MeshBuilder()
  const rb = new MeshBuilder()
  const pb = new MeshBuilder()
  const pr = new MeshBuilder()
  const lamp = new MeshBuilder()
  const neon = new MeshBuilder()
  const houses: { x: number; z: number; w: number; h: number; yaw: number }[] = []
  for (let x = -15; x < 15; ) {
    const w = 3.2 + R() * 1.4
    houses.push({ x: x + w / 2, z: rowZ - 1, w, h: 6 + R() * 2.6, yaw: 0 })
    x += w + 0.06
  }
  for (const s of [-1, 1])
    for (let z = 1; z > rowZ + 1; ) {
      const w = 3.4 + R() * 1.2
      houses.push({ x: s * 6.4, z: z - w / 2, w, h: 6 + R() * 2.5, yaw: s < 0 ? 90 : -90 })
      z -= w + 0.06
    }
  houses.forEach((h, i) => {
    const a = (h.yaw * Math.PI) / 180
    const fx = Math.sin(a)
    const fz = Math.cos(a)
    const rx = Math.cos(a)
    const rz = -Math.sin(a)
    const at = (u: number, f: number, y: number): V3 => [h.x + rx * u + fx * f, y, h.z + rz * u + fz * f]
    const f0 = wb.vcount
    wb.color = lin(WALLS[i % WALLS.length])
    wb.setTransform([h.x, h.h / 2, h.z], [0, h.yaw, 0])
    wb.box(h.w, h.h, 2, 2)
    wb.shade(f0, (p) => [1, 1, 1, lerp(0.55, 1, smooth(0, 2, p[1]))])
    // balcony
    wb.color = lin('#efe6d2')
    wb.setTransform(at(0, 1.3, 3.3), [0, h.yaw, 0])
    wb.box(h.w * 0.85, 0.14, 0.6, 2)
    // tiled roof
    rb.color = lin('#6b2e1f')
    const c = at(0, 0, h.h)
    if (h.yaw === 0) gableRoof(rb, c[0], c[1], c[2], h.w, 2, 0.9, 0.18, 1)
    else {
      rb.setTransform([0, 0, 0])
      rb.identity()
      const g0 = rb.vcount
      gableRoof(rb, 0, 0, 0, h.w, 2, 0.9, 0.18, 1)
      for (let v = g0; v < rb.vcount; v++) {
        const px = rb.p[v * 3]
        const pz = rb.p[v * 3 + 2]
        rb.p[v * 3] = c[0] + rx * px + fx * pz
        rb.p[v * 3 + 1] += c[1]
        rb.p[v * 3 + 2] = c[2] + rz * px + fz * pz
        const nx = rb.n[v * 3]
        const nz = rb.n[v * 3 + 2]
        rb.n[v * 3] = rx * nx + fx * nz
        rb.n[v * 3 + 2] = rz * nx + fz * nz
      }
    }
    // upstairs window + shutters, shop front
    panel(pr, at(0, 1.02, h.h - 1.5), 1.1, 1.0, h.yaw, i % 2 ? winA : winB)
    pb.pal = PAL.white
    pb.color = lin('#166534')
    for (const s of [-1, 1]) {
      pb.setTransform(at(s * 0.82, 1.04, h.h - 1.5), [0, h.yaw + s * 25, 0])
      pb.box(0.48, 1.05, 0.03)
    }
    // balcony railing
    pb.color = lin('#1f2937')
    pb.setTransform(at(0, 1.55, 3.75), [0, h.yaw, 0])
    pb.box(h.w * 0.85, 0.05, 0.04)
    for (let u = -h.w * 0.4; u <= h.w * 0.4; u += 0.22) {
      pb.setTransform(at(u, 1.55, 3.55), [0, h.yaw, 0])
      pb.box(0.025, 0.42, 0.025)
    }
    // shop front: dark opening with warm glow + folding doors
    lamp.color = hdr('#ff9a4a', 0.9)
    lamp.setTransform(at(0, 1.005, 1.25), [0, h.yaw, 0])
    lamp.box(h.w * 0.62, 2.3, 0.02)
    pb.color = lin('#7c2d12')
    for (const s of [-1, 1]) {
      pb.setTransform(at(s * h.w * 0.36, 1.02, 1.25), [0, h.yaw, 0])
      pb.box(0.12, 2.4, 0.05)
    }
    // a red lantern pair at each shop
    for (const s of [-1, 1]) {
      const p = at(s * h.w * 0.3, 1.5, 2.9)
      silkLantern(pb, lamp, p[0], p[1], p[2], 0.65, hdr('#ff3b1f', 2.2), 0.15)
    }
    if (h.yaw === 0 && Math.abs(h.x) < 7) lanterns.push(at(0, 1.6, 2.4))
  })
  wb.color = [1, 1, 1, 1]
  k.add('houses', wb, k.pbr('houses', opts.tex.plaster, { fallback: ctx.tex.wall, tiling: 1, bumpiness: 0.5 }), { tangents: true })
  k.add('roofs', rb, k.pbr('roofs', ctx.tex.roof, { tiling: 1, bumpiness: 0.8 }), { tangents: true })

  // ── banner across the street (cloth) ──
  const bb = new MeshBuilder()
  bb.pal = PAL.white
  const bannerZ = backZ - 1.4
  const bannerInfo = bb.grid(10, 2, (u, v) => [lerp(-2.8, 2.8, u), 4.6 - v * 0.95 - Math.sin(u * Math.PI) * 0.12, bannerZ], { us: 1, vs: 1 })
  for (let i = 0; i < bb.vcount; i++) {
    const u = (i % 11) / 10
    const v = Math.floor(i / 11) / 2
    bb.uv[i * 2] = lerp(bannerR.u0, bannerR.u1, u)
    bb.uv[i * 2 + 1] = lerp(bannerR.v0, bannerR.v1, v)
  }
  const bannerRun: ClothRun = { info: bannerInfo, ax: 0, az: 1, amp: 0.08, phase: 0.4, mode: 'hang' }
  const bannerMat = k.print('banner', atlas, 0.25, { cull: pc.CULLFACE_NONE })
  k.cloth('banner', bb, bannerMat, [bannerRun])
  pb.pal = PAL.iron
  pb.color = lin('#3a2a22')
  for (const x of [-2.9, 2.9]) {
    pb.setTransform([x, 0, bannerZ])
    pb.cylinder(0.05, 0.05, 4.8, { seg: 6 })
  }

  // ── mai + đào in glazed pots ──
  const leaf = new MeshBuilder()
  const blossom = (x: number, z: number, s: number, palette: string[]) => {
    pb.pal = PAL.white
    pb.color = lin('#1e3a8a')
    pb.setTransform([x, 0, z], [0, 0, 0], [s * 1.4, s * 1.4, s * 1.4])
    pb.lathe(
      [
        [0.25, 0],
        [0.38, 0.12],
        [0.42, 0.42],
        [0.36, 0.55],
        [0.4, 0.6],
      ],
      { seg: 16, capBottom: false }
    )
    pb.identity()
    canopyTree(pb, leaf, R, x, z, s, palette.map((c) => { const l = lin(c); return [l[0] * 1.5, l[1] * 1.5, l[2] * 1.5, 1] }), { clumps: 22, spread: 1.9, top: 2.4, clumpR: 0.42, trunk: '#4a3526' })
  }
  blossom(-3.6, backZ + 0.4, 0.8, MAI)
  blossom(3.8, backZ - 1.6, 0.85, DAO)

  // ── couplet scrolls on stands ──
  for (const [x, s] of [
    [-2.4, 1],
    [2.4, -1],
  ]) {
    const z = backZ + 1.3
    pb.pal = PAL.white
    pb.color = lin('#5b3b22')
    pb.setTransform([x, 2.05, z], [0, s * 20, 0])
    pb.box(0.7, 0.05, 0.05)
    pb.setTransform([x, 0, z - 0.1])
    pb.cylinder(0.025, 0.025, 2.1, { seg: 5 })
    panel(pr, [x, 1.25, z + 0.02], 0.5, 1.5, s * 20, s > 0 ? scrollA : scrollB)
  }

  // ── bánh chưng stacks ──
  for (const [x, z, rot] of [
    [-2.6, -4.6, 34],
    [2.5, -6.8, -23],
  ]) {
    for (let i = 0; i < 5; i++) {
      const lx = i < 3 ? (i - 1) * 0.36 : (i - 3.5) * 0.36
      const ly = i < 3 ? 0.12 : 0.36
      const a = (rot * Math.PI) / 180
      pb.pal = PAL.leaf
      pb.color = [1.3, 1.5, 1.1, 1]
      pb.setTransform([x + Math.cos(a) * lx, ly, z - Math.sin(a) * lx], [0, rot, 0])
      pb.box(0.32, 0.22, 0.32)
      pb.pal = PAL.white
      pb.color = lin('#f5e6c4')
      pb.box(0.33, 0.23, 0.03)
      pb.box(0.03, 0.23, 0.33)
    }
    // low tray table
    pb.color = lin('#9a3412')
    pb.setTransform([x, 0.0, z])
    pb.cylinder(0.75, 0.75, 0.01, { seg: 18, capTop: true })
  }

  // ── firecracker strings (red cylinders hanging from the balconies) ──
  for (const [x, z] of [
    [-5.2, -3],
    [5.2, -5.5],
    [-1.6, rowZ + 1.4],
    [1.8, rowZ + 1.4],
  ]) {
    for (let i = 0; i < 14; i++) {
      const y = 3.2 - i * 0.12
      for (const s of [-1, 1]) {
        pb.pal = PAL.item
        pb.color = lin(i % 4 ? '#dc2626' : '#facc15')
        pb.setTransform([x + s * 0.045, y, z], [0, 0, s * 35])
        pb.cylinder(0.02, 0.02, 0.1, { seg: 6, capTop: true, capBottom: true })
      }
    }
  }

  // ── strings of lights ──
  festoon(pb, neon, [-5.4, 3.9, -4], [5.4, 3.9, -4], 0.6, [hdr('#ef4444', 3), hdr('#facc15', 3)], 0.4)
  festoon(pb, neon, [-5.4, 3.7, -7.5], [5.4, 3.7, -7.5], 0.7, [hdr('#facc15', 3), hdr('#ef4444', 3), hdr('#f97316', 3)], 0.4)
  for (const [x, z] of [
    [-2.2, -4],
    [2.2, -4],
    [-1, -7.5],
    [1.1, -7.5],
  ]) {
    silkLantern(pb, lamp, x, 3.5, z, 0.9, hdr('#ff3b1f', 2.4), 0.12)
    lanterns.push([x, 3, z])
  }

  k.add('props', pb, k.props('props'))
  k.add('blossoms', leaf, k.pbr('blossoms', ctx.tex.grass, { tiling: 1.2, bumpiness: 0.4 }))
  k.add('print', pr, k.print('tet-print', atlas, 0.3, { cull: pc.CULLFACE_NONE }))
  k.add('lamps', lamp, k.glow('lamps', true, 0.7, { fog: true }), { shadows: false })
  k.add('bulbs', neon, k.glow('bulbs', false, 1, { fog: true }), { shadows: false })
  k.pools(lanterns.map(([x, , z]) => ({ x, z, r: 1.4 })), [1, 0.45, 0.2], 0.4)
  k.pointLight([0, 3, -6], [1, 0.5, 0.3], 7, 1.4)

  let t = 0
  return {
    root: k.root,
    lanterns,
    setLanternGlow: (v) => k.setLanternGlow(v),
    update(dt, wind, reduced) {
      t += dt
      k.update(dt, wind, reduced)
      // fireworks: rising trail, then a ring of sparks falling and fading
      for (const s of SHELLS) {
        const ph = ((t + s.off) % s.period) / s.period
        if (ph < 0.25) {
          const y = lerp(4, s.y, ph / 0.25)
          ctx.fx.segment(s.x, y - 1.2, s.z, s.x, y, s.z, 0.08, s.c[0] * 0.5, s.c[1] * 0.5, s.c[2] * 0.5)
          continue
        }
        const e = (ph - 0.25) / 0.75
        if (reduced && e > 0.4) continue
        const r = 6 * Math.sqrt(e)
        const fade = (1 - e) * (1 - e)
        const n = 18
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          const b = (i % 3) * 0.6
          const x = s.x + Math.cos(a) * r * Math.cos(b)
          const y = s.y + Math.sin(a) * r * Math.cos(b) - e * e * 4
          const z = s.z + Math.sin(b) * r * 0.6
          ctx.fx.quad(x, y, z, 0.35, 0.35, 'star', s.c[0] * fade, s.c[1] * fade, s.c[2] * fade)
        }
      }
    },
    destroy: () => k.destroy(),
  }
}
