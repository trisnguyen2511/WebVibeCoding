// "Chợ Đêm" — a night-market street: wet asphalt with a painted kerb line,
// food stalls down both sides and across the back (striped awnings, glowing
// bulbs, neon name boards, counters piled with fruit and steaming pots, red
// stools), shophouse facades with lit windows behind them, criss-crossing
// festoon strings and red lanterns overhead, a neon gate behind the opponent
// and the city skyline glowing beyond.

import * as pc from 'playcanvas'
import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import { makeTexture } from '../assets'
import type { PcContext } from '../types'
import { ArenaBuildOpts, ArenaSet, AtlasItem, AtlasRect, Kit, festoon, ground, hdr, lin, panel, silkLantern, skyline, stool, windowsCanvas } from './kit'
import { litWindow, neonSign, stripes } from './signs'

interface Stall {
  x: number
  z: number
  /** Facing (deg): 90 = towards +x, -90 = towards -x, 0 = towards the camera. */
  yaw: number
  awning: number
  sign: number
  goods: string[]
}

const NAMES: [string, string][] = [
  ['PHỞ', '#ff5a7a'],
  ['BÁNH MÌ', '#ffd23f'],
  ['CHÈ', '#3fd8ff'],
  ['NƯỚC MÍA', '#7cff9e'],
  ['ỐC LUỘC', '#ff9f3f'],
  ['BẮP XÀO', '#ffe66b'],
  ['TRÀ SỮA', '#d58cff'],
  ['XIÊN NƯỚNG', '#ff6b3f'],
  ['KEM', '#9fe8ff'],
  ['BÁNH TRÁNG', '#ff8ad8'],
  ['SINH TỐ', '#8affc1'],
]
const AWNINGS: [string, string][] = [
  ['#dc2626', '#fafafa'],
  ['#2563eb', '#fafafa'],
  ['#16a34a', '#fef3c7'],
  ['#eab308', '#fafafa'],
  ['#db2777', '#fafafa'],
  ['#ea580c', '#fef3c7'],
]

export function buildNightMarket(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'night-market', 23)
  const R = k.R
  const W = opts.colX + 1.6
  const backZ = Math.max(opts.endZ + 4, -17)
  const lanterns: V3[] = []

  // ── atlas: stall names, awnings, windows ──
  const items: AtlasItem[] = [...NAMES.map(([t, c]) => neonSign(t, c)), ...AWNINGS.map(([a, b]) => stripes(a, b)), litWindow('#ffd38a', '#2a1a14'), litWindow('#ffb070', '#1a2a24'), neonSign('CHỢ ĐÊM', '#3fd8ff', 512, 110, '#120a2a')]
  const { tex: atlasTex, rects } = k.atlas('market-atlas', items)
  const signR = (i: number): AtlasRect => rects[i % NAMES.length]
  const awnR = (i: number): AtlasRect => rects[NAMES.length + (i % AWNINGS.length)]
  const winR = [rects[NAMES.length + AWNINGS.length], rects[NAMES.length + AWNINGS.length + 1]]
  const gateR = rects[NAMES.length + AWNINGS.length + 2]

  // ── road ──
  const fb = new MeshBuilder()
  const roadX = W + 3
  ground(fb, -roadX, roadX, backZ - 4, 3.2, 0.6, 2.2, (x, z) => {
    let ao = lerp(0.5, 1, smooth(0, 1.2, W + 0.6 - Math.abs(x)))
    ao *= lerp(0.6, 1, smooth(0, 1.2, z - (backZ - 2.5)))
    return ao
  })
  k.add('road', fb, k.pbr('road', opts.tex.asphalt, { fallback: ctx.tex.floor, tiling: 1, bumpiness: 0.7 }), { shadows: false, tangents: true })

  // ── shophouse facades behind the stalls (plaster, tinted) ──
  const wb = new MeshBuilder()
  const facade = ['#c9a063', '#b46a4a', '#d8c79a', '#8e6b5a', '#c98a4a', '#9a8a6a']
  const pr = new MeshBuilder() // print (lit windows, awnings, signs)
  const houses: { x: number; z: number; w: number; h: number; yaw: number }[] = []
  for (const s of [-1, 1]) {
    let z = 2
    let i = 0
    while (z > backZ - 1) {
      const w = 3 + R() * 1.5
      houses.push({ x: s * (W + 2.4), z: z - w / 2, w, h: 5 + R() * 3.5, yaw: s < 0 ? 90 : -90 })
      z -= w + 0.05
      i++
      if (i > 8) break
    }
  }
  for (let x = -W - 2; x < W + 2; ) {
    const w = 3.2 + R() * 1.6
    houses.push({ x: x + w / 2, z: backZ - 3.6, w, h: 6 + R() * 4, yaw: 0 })
    x += w + 0.05
  }
  houses.forEach((h, i) => {
    const from = wb.vcount
    wb.color = lin(facade[i % facade.length])
    wb.setTransform([h.x, h.h / 2, h.z], [0, h.yaw, 0])
    wb.box(h.w, h.h, 2, 2)
    wb.shade(from, (p) => [1, 1, 1, lerp(0.5, 1, smooth(0, 2.2, p[1]))])
    // balcony slab
    wb.color = lin('#bdb3a3')
    wb.setTransform([h.x, 3.2, h.z], [0, h.yaw, 0])
    wb.setTransform([h.x + Math.sin((h.yaw * Math.PI) / 180) * 1.15, 3.2, h.z + Math.cos((h.yaw * Math.PI) / 180) * 1.15], [0, h.yaw, 0])
    wb.box(h.w * 0.9, 0.12, 0.6, 2)
    // two lit upstairs windows on each facade
    const fx = Math.sin((h.yaw * Math.PI) / 180)
    const fz = Math.cos((h.yaw * Math.PI) / 180)
    const rx = Math.cos((h.yaw * Math.PI) / 180)
    const rz = -Math.sin((h.yaw * Math.PI) / 180)
    for (const o of [-0.25, 0.25]) {
      const cx = h.x + fx * 1.02 + rx * o * h.w
      const cz = h.z + fz * 1.02 + rz * o * h.w
      panel(pr, [cx, 4.4, cz], 0.9, 1.25, h.yaw, winR[(i + (o > 0 ? 1 : 0)) % 2], [1, 1, 1, 1])
    }
  })
  wb.color = [1, 1, 1, 1]
  k.add('facades', wb, k.pbr('facades', opts.tex.plaster, { fallback: ctx.tex.wall, tiling: 1, bumpiness: 0.5 }), { tangents: true })

  // ── stalls ──
  const pb = new MeshBuilder()
  const lamp = new MeshBuilder()
  const neon = new MeshBuilder()
  const stalls: Stall[] = []
  const sideZ = [-1.6, -4.4, -7.2, -10.0, -12.8]
  sideZ.forEach((z, i) => {
    stalls.push({ x: -(W - 0.75), z: z - (i % 2) * 0.4, yaw: 90, awning: i, sign: i, goods: ['#f97316', '#facc15', '#22c55e', '#ef4444'] })
    stalls.push({ x: W - 0.75, z: z - 1.3 + (i % 2) * 0.4, yaw: -90, awning: i + 3, sign: i + 5, goods: ['#fde68a', '#f472b6', '#a3e635', '#fb923c'] })
  })
  for (let i = 0; i < 4; i++) stalls.push({ x: -3.3 + i * 2.2, z: backZ + 0.6, yaw: 0, awning: i + 1, sign: i + 2, goods: ['#facc15', '#ef4444', '#22c55e', '#fde68a'] })
  const glowPools: { x: number; z: number; r: number }[] = []
  for (const st of stalls) {
    const a = (st.yaw * Math.PI) / 180
    const fx = Math.sin(a)
    const fz = Math.cos(a)
    const rx = Math.cos(a)
    const rz = -Math.sin(a)
    const at = (u: number, f: number, y: number): V3 => [st.x + rx * u + fx * f, y, st.z + rz * u + fz * f]
    // poles
    pb.pal = PAL.steel
    pb.color = lin('#9ca3af')
    for (const u of [-0.95, 0.95])
      for (const f of [-0.5, 0.6]) {
        pb.setTransform(at(u, f, 0))
        pb.cylinder(0.03, 0.03, 2.3, { seg: 5 })
      }
    // counter + goods
    pb.pal = PAL.white
    pb.color = lin('#6b3a1e')
    pb.setTransform(at(0, 0.45, 0.45), [0, st.yaw, 0])
    pb.box(1.9, 0.9, 0.55)
    pb.color = lin('#c9b48a')
    pb.setTransform(at(0, 0.45, 0.92), [0, st.yaw, 0])
    pb.box(2.0, 0.05, 0.62)
    st.goods.forEach((c, j) => {
      pb.pal = PAL.item
      pb.color = lin(c)
      for (let q = 0; q < 3; q++) {
        pb.setTransform(at(-0.7 + j * 0.45 + (q - 1) * 0.11, 0.38 + (q % 2) * 0.1, 1.0 + (q === 1 ? 0.07 : 0)))
        pb.sphere(0.065, { seg: 8, rings: 5 })
      }
    })
    // a steel pot on a burner
    pb.pal = PAL.steel
    pb.color = lin('#c4c7cc')
    pb.setTransform(at(0.62, 0.3, 0.95))
    pb.cylinder(0.17, 0.15, 0.24, { seg: 12, capBottom: true })
    // back shelf with jars
    pb.pal = PAL.white
    pb.color = lin('#4a2a16')
    pb.setTransform(at(0, -0.45, 1.1), [0, st.yaw, 0])
    pb.box(1.8, 0.04, 0.3)
    for (let j = 0; j < 5; j++) {
      pb.pal = PAL.item
      pb.color = lin(['#fca5a5', '#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8'][j])
      pb.setTransform(at(-0.7 + j * 0.35, -0.45, 1.12))
      pb.cylinder(0.07, 0.07, 0.2, { seg: 8, capTop: true })
    }
    // striped awning (print, scalloped)
    const aw = awnR(st.awning)
    const pa: V3 = at(0, 0.25, 2.3)
    pr.color = [1, 1, 1, 1]
    panel(pr, [pa[0] + fx * 0.25, pa[1] + 0.05, pa[2] + fz * 0.25], 2.15, 1.35, st.yaw, aw, [1, 1, 1, 1], -62)
    panel(pr, [pa[0] + fx * 0.25, pa[1] + 0.05, pa[2] + fz * 0.25], 2.15, 1.35, st.yaw + 180, aw, [0.6, 0.6, 0.6, 1], 62)
    // hanging bulb + lamp glow
    lamp.color = hdr('#ffd9a0', 3)
    lamp.setTransform(at(0, 0.45, 1.95))
    lamp.sphere(0.06, { seg: 8, rings: 5 })
    pb.pal = PAL.black
    pb.color = [0.2, 0.2, 0.2, 1]
    pb.setTransform(at(0, 0.45, 2.0))
    pb.cylinder(0.005, 0.005, 0.32, { seg: 3 })
    lanterns.push(at(0, 0.6, 1.9))
    glowPools.push({ x: at(0, 0.9, 0)[0], z: at(0, 0.9, 0)[2], r: 1.4 })
    // neon name board above
    const sb = at(0, -0.5, 2.85)
    neon.color = hdr(NAMES[st.sign % NAMES.length][1], 0.5)
    neon.setTransform([sb[0] - fx * 0.02, sb[1], sb[2] - fz * 0.02], [0, st.yaw, 0])
    neon.box(1.58, 0.5, 0.04)
    panel(pr, [sb[0] + fx * 0.012, sb[1], sb[2] + fz * 0.012], 1.5, 0.42, st.yaw, signR(st.sign), [1, 1, 1, 1])
  }
  // stools + low tables in the lane edges
  for (const [x, z, r] of [
    [-W + 2.0, -2.6, 20],
    [-W + 2.2, -3.3, -30],
    [W - 2.0, -5.6, 50],
    [W - 2.1, -6.4, 0],
    [-W + 2.0, -8.6, 10],
  ]) stool(pb, x, z, r)
  for (const [x, z] of [
    [-W + 2.5, -3.0],
    [W - 2.6, -6.0],
  ]) {
    pb.pal = PAL.item
    pb.color = lin('#e5e7eb')
    pb.setTransform([x, 0.36, z])
    pb.box(0.5, 0.03, 0.5)
    pb.setTransform([x, 0.18, z])
    pb.box(0.4, 0.36, 0.4)
  }
  // painted kerb lines
  pb.pal = PAL.white
  pb.color = lin('#e8b923')
  for (const s of [-1, 1]) {
    pb.setTransform([s * (W - 1.85), 0.004, (backZ + 3) / 2])
    pb.box(0.08, 0.008, 3 - backZ - 2)
  }

  // ── neon gate behind the opponent ──
  const gz = backZ + 2.6
  pb.pal = PAL.iron
  pb.color = lin('#27272a')
  for (const x of [-3.3, 3.3]) {
    pb.setTransform([x, 2.25, gz])
    pb.box(0.2, 4.5, 0.2)
  }
  pb.setTransform([0, 4.45, gz])
  pb.box(6.8, 0.16, 0.16)
  neon.color = hdr('#ff4fb0', 3)
  const arc: V3[] = []
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI - (i / 24) * Math.PI
    arc.push([Math.cos(a) * 3.3, 4.5 + Math.sin(a) * 0.7, gz])
  }
  neon.identity()
  neon.tube(arc, 0.045, { seg: 5 })
  neon.color = hdr('#3fd8ff', 0.6)
  neon.setTransform([0, 4.95, gz - 0.03])
  neon.box(3.3, 0.8, 0.05)
  panel(pr, [0, 4.95, gz + 0.005], 3.15, 0.68, 0, gateR, [1, 1, 1, 1])

  // ── overhead strings + lanterns ──
  const bulbs = [hdr('#ffd9a0', 1.8), hdr('#ff9f8a', 1.8), hdr('#ffe08a', 1.8), hdr('#f0abfc', 1.6)]
  for (const z of [-2.5, -5.4, -8.3, -11.2]) festoon(pb, neon, [-W + 0.6, 3.6, z], [W - 0.6, 3.7, z - 0.4], 0.5, bulbs, 0.4)
  festoon(pb, neon, [-W + 0.6, 3.6, -2.5], [W - 0.6, 3.7, -8.3], 0.8, bulbs, 0.5)
  festoon(pb, neon, [W - 0.6, 3.6, -2.5], [-W + 0.6, 3.7, -8.3], 0.8, bulbs, 0.5)
  for (const [x, z] of [
    [-2.6, -5.4],
    [-0.9, -5.5],
    [0.9, -5.6],
    [2.6, -5.7],
    [-2.1, -11.2],
    [2.1, -11.4],
  ]) {
    silkLantern(pb, lamp, x, 3.35, z, 0.9, hdr('#ff3b1f', 2.2), 0.2)
    lanterns.push([x, 2.9, z])
  }

  k.add('props', pb, k.props('props'))
  k.add('lamps', lamp, k.glow('lamps', true, 0.55, { fog: true }), { shadows: false })
  const neonMat = k.glow('neon', false, 1, { fog: true })
  k.add('neon', neon, neonMat, { shadows: false })
  const printMat = k.print('print', atlasTex, 0.5, { cull: pc.CULLFACE_NONE, alpha: true })
  k.add('print', pr, printMat, { shadows: false })
  k.pools(glowPools, [1, 0.62, 0.32], 0.4)
  k.pointLight([-W + 1, 2.4, -4.5], [1, 0.65, 0.38], 6, 1.5)
  k.pointLight([W - 1, 2.4, -8], [1, 0.6, 0.4], 6, 1.5)

  // ── city skyline ──
  const winTex = k.own(makeTexture(ctx.device, windowsCanvas(19, ['#ffd38a', '#ffe7b8', '#7dd3fc', '#f0abfc', '#ffd38a'], 0.48), { srgb: true, name: 'windows' }))
  const cityMat = k.own(new pc.StandardMaterial())
  cityMat.name = 'city'
  cityMat.useMetalness = true
  cityMat.metalness = 0.2
  cityMat.gloss = 0.4
  cityMat.diffuse = new pc.Color(0.03, 0.03, 0.05)
  cityMat.emissiveMap = winTex
  cityMat.emissiveVertexColor = true
  cityMat.emissive = new pc.Color(1, 1, 1)
  cityMat.emissiveIntensity = 1.0
  cityMat.update()
  const sky = new MeshBuilder()
  skyline(sky, R, [
    { count: 16, dist: 45, spread: 2.2, hMin: 14, hMax: 34, base: 0 },
    { count: k.low ? 0 : 24, dist: 90, spread: 2.4, hMin: 25, hMax: 70, base: 0 },
  ])
  k.add('city', sky, cityMat, { shadows: false, receive: false })

  // steam over the pots
  const steam = stalls.map((st) => {
    const a = (st.yaw * Math.PI) / 180
    return [st.x + Math.cos(a) * 0.62 + Math.sin(a) * 0.3, st.z - Math.sin(a) * 0.62 + Math.cos(a) * 0.3] as [number, number]
  })
  let t = 0
  return {
    root: k.root,
    lanterns,
    setLanternGlow: (v) => k.setLanternGlow(v),
    update(dt, wind, reduced) {
      t += dt
      k.update(dt, wind, reduced)
      if (!reduced) {
        neonMat.emissiveIntensity = 1 + Math.sin(t * 2.4) * 0.1 + (Math.sin(t * 13.7) > 0.985 ? -0.5 : 0)
        neonMat.update()
      }
      const ms = reduced ? 0.35 : 1
      for (let i = 0; i < steam.length; i++) {
        const [sx, sz] = steam[i]
        for (let q = 0; q < 3; q++) {
          const ph = ((t * 0.45 * ms + q / 3 + i * 0.37) % 1 + 1) % 1
          const s = 0.08 + ph * 0.22
          const a = (1 - ph) * 0.55
          ctx.solid.quad(sx + Math.sin(t + q + i) * 0.05 + ph * 0.15 * wind, 1.25 + ph * 1.1, sz, s, s, 'dot', 0.75 * a + 0.2, 0.75 * a + 0.2, 0.8 * a + 0.2)
        }
      }
    },
    destroy: () => k.destroy(),
  }
}
