// "Sân Thượng Hoàng Hôn" — a Saigon rooftop at sunset: terracotta tiles, a
// cream parapet, a steel water tank on its stand, a stairwell hut with an
// antenna and AC units, potted bougainvillea, red plastic stools, a laundry
// line flapping in the breeze, festoon lights and red silk lanterns over the
// lane, and the whole city lighting up beyond the parapet (window-lit towers
// in three hazed rings, neon signs), the sun sinking behind it.

import * as pc from 'playcanvas'
import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import { makeTexture } from '../assets'
import type { PcContext } from '../types'
import { ArenaBuildOpts, ArenaSet, ClothRun, Kit, aoNear, blob, festoon, ground, hdr, lin, pottedPlant, silkLantern, skyline, stool, windowsCanvas } from './kit'

export function buildRooftop(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'rooftop', 11)
  const R = k.R
  const W = opts.colX + 1.6
  const backZ = Math.max(opts.endZ + 5, -17)
  const lanterns: V3[] = []

  // ── floor: terracotta tiles, soft AO along the parapet ──
  const fb = new MeshBuilder()
  ground(fb, -W, W, backZ, 3.2, 0.5, 1.2, (x, z) => {
    let ao = lerp(0.55, 1, smooth(0, 0.9, W - Math.abs(x)))
    ao *= lerp(0.55, 1, smooth(0, 0.9, z - backZ))
    ao *= aoNear(x, z, -W + 1.2, backZ + 1.6, 1.6, 0.5)
    ao *= aoNear(x, z, W - 1.3, backZ + 1.3, 1.8, 0.5)
    return ao
  })
  k.add('floor', fb, k.pbr('floor', opts.tex.terracotta, { fallback: ctx.tex.floor, tiling: 1, bumpiness: 0.9 }), { shadows: false, tangents: true })

  // ── parapet + stairwell hut (plaster) ──
  const wb = new MeshBuilder()
  const wallAO = (from: number) => wb.shade(from, (p) => [1, 1, 1, lerp(0.55, 1, smooth(0, 0.7, p[1]))])
  const cream = lin('#e3d7c3')
  wb.color = cream
  for (const s of [-1, 1]) {
    let f = wb.vcount
    wb.setTransform([s * W, 0.48, (backZ + 3.2) / 2])
    wb.box(0.26, 0.96, 3.2 - backZ, 2)
    wallAO(f)
    f = wb.vcount
    wb.color = lin('#bfb3a2')
    wb.setTransform([s * W, 1.0, (backZ + 3.2) / 2])
    wb.box(0.38, 0.08, 3.2 - backZ + 0.1, 2)
    wb.color = cream
    wallAO(f)
  }
  {
    let f = wb.vcount
    wb.setTransform([0, 0.48, backZ])
    wb.box(2 * W, 0.96, 0.26, 2)
    wallAO(f)
    f = wb.vcount
    wb.color = lin('#bfb3a2')
    wb.setTransform([0, 1.0, backZ])
    wb.box(2 * W + 0.38, 0.08, 0.38, 2)
    wallAO(f)
    // decorative breeze blocks (gạch bông gió) along the back parapet
    wb.color = lin('#d9ccb6')
    for (let x = -W + 0.6; x < W - 0.4; x += 0.5) {
      f = wb.vcount
      wb.setTransform([x, 0.62, backZ + 0.14])
      wb.box(0.36, 0.36, 0.04, 1)
      wallAO(f)
    }
  }
  // stairwell hut at the back right
  const hut = { x: W - 1.35, z: backZ + 1.4, w: 2.2, d: 2.2, h: 2.6 }
  wb.color = lin('#efe4cf')
  let fh = wb.vcount
  wb.setTransform([hut.x, hut.h / 2, hut.z])
  wb.box(hut.w, hut.h, hut.d, 2)
  wallAO(fh)
  fh = wb.vcount
  wb.color = lin('#c9bba5')
  wb.setTransform([hut.x, hut.h + 0.06, hut.z])
  wb.box(hut.w + 0.25, 0.12, hut.d + 0.25, 2)
  wallAO(fh)
  wb.color = [1, 1, 1, 1]
  k.add('walls', wb, k.pbr('walls', opts.tex.plaster, { fallback: ctx.tex.wall, tiling: 1, bumpiness: 0.6 }), { tangents: true })

  // ── props (palette, tinted) ──
  const pb = new MeshBuilder()
  const glowLamp = new MeshBuilder()
  const neon = new MeshBuilder()
  const leaf = new MeshBuilder()
  // hut door + window + AC units + antenna + dish
  pb.pal = PAL.white
  pb.color = lin('#2f5d8a')
  pb.setTransform([hut.x - hut.w / 2 - 0.01, 1.0, hut.z + 0.2], [0, 90, 0])
  pb.box(0.9, 2.0, 0.05)
  pb.color = lin('#8a7a66')
  pb.setTransform([hut.x - hut.w / 2 - 0.03, 1.0, hut.z + 0.2], [0, 90, 0])
  pb.box(1.02, 2.1, 0.03)
  for (let i = 0; i < 2; i++) {
    pb.color = lin('#d8d8d4')
    pb.setTransform([hut.x - 0.4 + i * 0.85, 0.32, hut.z + hut.d / 2 + 0.3])
    pb.box(0.75, 0.55, 0.32)
    pb.color = lin('#3c3c40')
    pb.setTransform([hut.x - 0.4 + i * 0.85, 0.32, hut.z + hut.d / 2 + 0.465])
    pb.cylinder(0.2, 0.2, 0.01, { seg: 12 })
  }
  pb.pal = PAL.steel
  pb.color = lin('#9a9a9e')
  pb.setTransform([hut.x + 0.5, hut.h + 0.12, hut.z - 0.4])
  pb.cylinder(0.02, 0.015, 2.4, { seg: 5 })
  for (let i = 0; i < 4; i++) {
    pb.setTransform([hut.x + 0.5, hut.h + 1.2 + i * 0.32, hut.z - 0.4], [0, 25, 90])
    pb.cylinder(0.01, 0.01, 1.1 - i * 0.18, { seg: 4 })
  }
  pb.color = lin('#e9e9ea')
  pb.setTransform([hut.x - 0.5, hut.h + 0.55, hut.z - 0.5], [55, 30, 0])
  pb.lathe(
    [
      [0.02, 0],
      [0.32, 0.08],
      [0.4, 0.14],
    ],
    { seg: 14 }
  )
  pb.color = lin('#6a6a6e')
  pb.setTransform([hut.x - 0.5, hut.h + 0.12, hut.z - 0.5])
  pb.cylinder(0.025, 0.025, 0.45, { seg: 5 })
  // water tank (stainless steel, lying on a steel stand)
  const tx = -W + 1.25
  const tz = backZ + 1.5
  pb.pal = PAL.steel
  pb.color = lin('#5a5550')
  for (const dx of [-0.6, 0.6]) {
    pb.setTransform([tx, 0.55, tz + dx])
    pb.box(1.3, 0.08, 0.1)
    for (const sx of [-0.55, 0.55]) {
      pb.setTransform([tx + sx, 0.28, tz + dx])
      pb.box(0.07, 0.56, 0.07)
    }
  }
  pb.color = lin('#d7d9dc')
  pb.setTransform([tx, 1.33, tz], [90, 0, 0])
  pb.lathe(
    [
      [0.001, -1.12],
      [0.5, -1.1],
      [0.72, -1.02],
      [0.76, -0.9],
      [0.76, 0.9],
      [0.72, 1.02],
      [0.5, 1.1],
      [0.001, 1.12],
    ],
    { seg: 24 }
  )
  pb.color = lin('#a9abb0')
  for (const dz of [-0.45, 0.45]) {
    pb.setTransform([tx, 1.33, tz + dz], [90, 0, 0])
    pb.lathe(
      [
        [0.765, -0.025],
        [0.785, 0],
        [0.765, 0.025],
      ],
      { seg: 24 }
    )
  }
  pb.setTransform([tx, 2.1, tz])
  pb.cylinder(0.18, 0.18, 0.08, { seg: 12, capTop: true })
  // potted bougainvillea + plants along the parapets
  pb.pal = PAL.white
  const pots: [number, number, number, string][] = [
    [-W + 0.45, -4.2, 1, '#9a3412'],
    [-W + 0.45, -1.0, 0.9, '#7c2d12'],
    [W - 0.45, -6.5, 1.1, '#9a3412'],
    [W - 0.45, -2.4, 0.95, '#1e3a5f'],
    [W - 0.5, backZ + 3.4, 1.3, '#9a3412'],
    [-W + 0.5, backZ + 3.3, 1.2, '#7c2d12'],
  ]
  for (const [x, z, s, c] of pots) {
    pottedPlant(pb, leaf, R, x, z, s, c, [0.8, 1, 0.75, 1])
    // bougainvillea blossoms (magenta clumps)
    for (let i = 0; i < 3; i++) blob(leaf, R, [x + (R() - 0.5) * 0.3 * s, (0.75 + R() * 0.25) * s, z + (R() - 0.5) * 0.3 * s], 0.11 * s, [1.6, 0.25, 0.9, 1], 6)
  }
  // stools + a low table
  stool(pb, W - 1.4, -9.2, 20)
  stool(pb, W - 0.9, -8.4, -15, '#2b6cb0')
  stool(pb, -W + 1.1, -6.2, 40)
  pb.pal = PAL.item
  pb.color = lin('#c7c2b8')
  pb.setTransform([W - 1.25, 0.32, -8.8])
  pb.cylinder(0.32, 0.32, 0.03, { seg: 14, capTop: true, capBottom: true })
  pb.setTransform([W - 1.25, 0, -8.8])
  pb.cylinder(0.03, 0.03, 0.32, { seg: 5 })
  // poles holding the light strings (steel posts on the parapet)
  pb.pal = PAL.iron
  pb.color = lin('#3a3a40')
  const stringZ = [-5.2, -8.4, -11.6]
  const postH = 3.9
  for (const z of stringZ)
    for (const s of [-1, 1]) {
      pb.setTransform([s * W, 1.0, z])
      pb.cylinder(0.035, 0.03, postH - 1.0, { seg: 6 })
    }
  // laundry line poles + wire
  const lz = backZ + 3.0
  const lx0 = -W + 0.6
  const lx1 = -0.9
  for (const x of [lx0, lx1]) {
    pb.setTransform([x, 0, lz])
    pb.cylinder(0.025, 0.025, 2.35, { seg: 5 })
  }
  pb.color = lin('#2b2b2b')
  pb.setTransform([(lx0 + lx1) / 2, 2.3, lz], [0, 0, 90])
  pb.cylinder(0.005, 0.005, lx1 - lx0, { seg: 3 })
  pb.color = [1, 1, 1, 1]
  // festoon strings + lanterns
  const bulbs = [hdr('#ffd9a0', 3), hdr('#ff9f8a', 3), hdr('#a5f3fc', 2.6), hdr('#d8c4ff', 2.6)]
  for (const z of stringZ) festoon(pb, neon, [-W, postH, z], [W, postH, z], 0.55, bulbs, 0.42)
  festoon(pb, neon, [-W, postH, stringZ[0]], [W, postH, stringZ[1]], 0.7, bulbs, 0.5)
  for (const [x, z] of [
    [-2.3, -8.4],
    [2.4, -8.4],
    [-1.6, -5.2],
    [1.7, -5.2],
  ]) {
    const y = postH - 0.55 * 4 * ((x + W) / (2 * W)) * (1 - (x + W) / (2 * W)) - 0.02
    silkLantern(pb, glowLamp, x, y, z, 1, hdr('#ff3b1f', 2.2), 0.28)
    lanterns.push([x, y - 0.5, z])
  }
  k.add('props', pb, k.props('props'))
  k.add('foliage', leaf, k.pbr('foliage', ctx.tex.grass, { tiling: 1.5, bumpiness: 0.6 }))
  k.add('lamps', glowLamp, k.glow('lamps', true, 1, { fog: true }), { shadows: false })
  k.add('bulbs', neon, k.glow('bulbs', false, 1, { fog: true }), { shadows: false })
  k.pools(lanterns.map(([x, , z]) => ({ x: x * 0.9, z, r: 1.3 })), [1, 0.5, 0.25], 0.5)
  k.pointLight([0, 3.0, -7], [1, 0.6, 0.35], 7, 1.6)

  // ── laundry (animated cloth) ──
  const cb = new MeshBuilder()
  const runs: ClothRun[] = []
  const cols = ['#60a5fa', '#f472b6', '#fde047', '#4ade80', '#fafafa', '#f97316', '#a78bfa']
  let x = lx0 + 0.25
  let ci = 0
  while (x < lx1 - 0.3) {
    const w = 0.3 + R() * 0.25
    const h = 0.4 + R() * 0.4
    const x0 = x
    cb.color = lin(cols[ci++ % cols.length])
    const info = cb.grid(4, 6, (u, v) => [x0 + u * w, 2.29 - v * h, lz], { doubleSided: true })
    runs.push({ info, ax: 0, az: 1, amp: 0.1, phase: R() * 6, mode: 'hang' })
    x += w + 0.08
  }
  const clothMat = k.own(new pc.StandardMaterial())
  clothMat.name = 'laundry'
  clothMat.diffuseVertexColor = true
  clothMat.useMetalness = true
  clothMat.metalness = 0
  clothMat.gloss = 0.3
  clothMat.normalMap = ctx.tex.weave.normal
  clothMat.normalMapTiling = new pc.Vec2(6, 6)
  clothMat.bumpiness = 0.4
  clothMat.cull = pc.CULLFACE_NONE
  clothMat.update()
  k.cloth('laundry', cb, clothMat, runs)

  // ── the city: three hazed rings of window-lit towers + neon signs ──
  const winTex = k.own(makeTexture(ctx.device, windowsCanvas(7), { srgb: true, name: 'windows' }))
  const cityMat = k.own(new pc.StandardMaterial())
  cityMat.name = 'city'
  cityMat.useMetalness = true
  cityMat.metalness = 0.2
  cityMat.gloss = 0.4
  cityMat.diffuse = new pc.Color(0.05, 0.045, 0.07)
  cityMat.emissiveMap = winTex
  cityMat.emissiveVertexColor = true
  cityMat.emissive = new pc.Color(1, 1, 1)
  cityMat.emissiveIntensity = 1.3
  cityMat.update()
  const sky = new MeshBuilder()
  skyline(sky, R, [
    { count: 10, dist: 34, spread: 2.2, hMin: 8, hMax: 19, base: -16 },
    { count: 18, dist: 60, spread: 2.4, hMin: 14, hMax: 42, base: -16 },
    { count: k.low ? 0 : 26, dist: 110, spread: 2.5, hMin: 22, hMax: 80, base: -16 },
  ])
  k.add('city', sky, cityMat, { shadows: false, receive: false })
  const ns = new MeshBuilder()
  const signs: [V3, V3, string, number][] = [
    [[-14, 6, -34], [4.5, 0.7, 0.15], '#ff4fb0', 3.2],
    [[17, 9, -38], [0.6, 4.2, 0.15], '#3fd8ff', 3.2],
    [[6, 13, -58], [6, 1.1, 0.2], '#ffd23f', 2.8],
    [[-26, 16, -66], [1.0, 6, 0.2], '#ff5a3c', 2.8],
    [[30, 4, -30], [3.5, 0.6, 0.15], '#7cff9e', 2.6],
  ]
  for (const [p, s, c, i] of signs) {
    ns.color = hdr(c, i)
    ns.setTransform(p, [0, (-Math.atan2(p[0], -p[2]) * 180) / Math.PI, 0])
    ns.box(s[0], s[1], s[2])
  }
  // aircraft warning lights on the tallest towers
  ns.color = hdr('#ff2a1a', 4)
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i / 5 - 0.5) * 1.6
    ns.setTransform([Math.cos(a) * 100, 50 + (i % 3) * 8, Math.sin(a) * 100])
    ns.sphere(0.5, { seg: 6, rings: 4 })
  }
  const neonMat = k.glow('neon', false, 1, { fog: true })
  k.add('neon', ns, neonMat, { shadows: false, receive: false })

  let t = 0
  return {
    root: k.root,
    lanterns,
    setLanternGlow: (v) => k.setLanternGlow(v),
    update(dt, wind, reduced) {
      t += dt
      k.update(dt, wind, reduced)
      if (!reduced) {
        neonMat.emissiveIntensity = 1 + Math.sin(t * 2.1) * 0.08 + (Math.sin(t * 17) > 0.97 ? -0.4 : 0)
        neonMat.update()
      }
    },
    destroy: () => k.destroy(),
  }
}
