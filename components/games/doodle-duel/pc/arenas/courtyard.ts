// "Trường Vẽ Phép" — a terrace courtyard of the magic school. Everything is
// generated here and merged per material: floor, stone arcade, gardens, props
// (palette), foliage, banners (animated cloth), lantern light pools and a hazy
// distant castle. ~12 draw calls for the whole environment.
//
// The arcade width follows the fighters (party circles and 4-dummy lineups
// stand wider than a duel), so nobody ever stands inside a column.

import * as pc from 'playcanvas'
import { MeshBuilder, V3, clamp, lerp, rng, smooth } from '../geo'
import { PAL, bannerCanvas, cloudCanvas, glowMaterial, paletteMaterial, pbrMaterial, softSpotCanvas } from '../mats'
import { makeTexture } from '../assets'
import type { PcContext } from '../types'
import { MeshStreams, writeMoving } from '../mesh-streams'
import { boundsOf, gridNormals } from './kit'
import type { TimeOfDay } from '@/lib/games/doodle-duel/arena-look'

export interface CourtyardOpts {
  /** Half-width of the open floor between the arcades (m). Duel: 3.4. */
  colX: number
  /** Far end of the courtyard (balustrade), m (negative). */
  endZ: number
}

export interface Courtyard {
  root: pc.Entity
  /** Lantern positions (world). */
  lanterns: V3[]
  /** 0..n: lantern glass + light pools. */
  setLanternGlow(k: number): void
  update(dt: number, wind: number, reduced: boolean): void
  destroy(): void
}

const CLOUD_TINT: Record<TimeOfDay, [number, number, number, number]> = {
  day: [1.0, 1.0, 1.02, 0.85],
  dusk: [1.25, 0.78, 0.62, 0.9],
  night: [0.12, 0.14, 0.22, 0.6],
}

export function buildCourtyard(ctx: PcContext, opts: CourtyardOpts): Courtyard {
  const dev = ctx.device
  const tex = ctx.tex
  const root = new pc.Entity('courtyard')
  ctx.world.addChild(root)
  const R = rng(7)
  const owned: { destroy(): void }[] = []
  const own = <T extends { destroy(): void }>(r: T): T => {
    owned.push(r)
    return r
  }
  const add = (name: string, mb: MeshBuilder, mat: pc.Material, o: { shadows?: boolean; receive?: boolean; tangents?: boolean; dynamic?: boolean } = {}) => {
    const { mesh, tris } = mb.build(dev, { tangents: o.tangents ?? true, dynamic: o.dynamic })
    own(mesh)
    const mi = new pc.MeshInstance(mesh, mat)
    const e = new pc.Entity(name)
    e.addComponent('render', { meshInstances: [mi], castShadows: o.shadows ?? true, receiveShadows: o.receive ?? true })
    root.addChild(e)
    ctx.stats.tris += tris
    return { e, mesh, mi }
  }

  const colX = opts.colX
  const endZ = opts.endZ
  // Five arches along each side, evenly from z = -5.4 to just before the balustrade.
  const colZ: number[] = []
  for (let i = 0; i < 5; i++) colZ.push(lerp(-5.4, endZ + 2.8, i / 4))
  const floor = { x0: -colX - 1.6, x1: colX + 1.6, z0: endZ - 0.4, z1: 3.0 }

  // ── floor (baked AO in vertex alpha) ──
  const floorMat = own(pbrMaterial('floor', tex.floor, { tiling: 1, bumpiness: 0.9 }))
  const fb = new MeshBuilder()
  fb.setTransform([(floor.x0 + floor.x1) / 2, 0, (floor.z0 + floor.z1) / 2])
  const fw = floor.x1 - floor.x0
  const fd = floor.z1 - floor.z0
  fb.plane(fw, fd, Math.round(fw * 4), Math.round(fd * 4), 4)
  const floorAO = (x: number, z: number) => {
    let ao = 1
    const dEdge = colX - Math.abs(x)
    if (z < colZ[0] + 0.6) ao *= lerp(0.62, 1, smooth(0, 1.1, dEdge))
    for (const cz of colZ) ao *= lerp(0.55, 1, smooth(0.3, 1.2, Math.hypot(Math.abs(x) - colX, z - cz)))
    ao *= lerp(0.55, 1, smooth(0, 1.3, z - endZ))
    return ao
  }
  fb.shade(0, (p) => {
    const n = 0.5 + 0.5 * Math.sin(p[0] * 0.9 + p[2] * 0.37) * Math.cos(p[2] * 0.21 - p[0] * 0.4)
    const k = 0.9 + 0.12 * n
    return [k * 1.02, k, k * 0.97, floorAO(p[0], p[2])]
  })
  add('floor', fb, floorMat, { shadows: false })

  // ── stone arcade ──
  const stoneMat = own(pbrMaterial('stone', tex.wall, { tiling: 1, bumpiness: 0.8 }))
  const sb = new MeshBuilder()
  const stoneAO = (from: number) =>
    sb.shade(from, (p, n) => {
      let ao = lerp(0.5, 1, smooth(0, 1.3, p[1]))
      if (Math.abs(p[0]) > colX + 0.25 && p[1] < 5.6) ao *= 0.55
      if (n[1] < -0.5) ao *= 0.7
      return [1, 1, 1, ao]
    })
  const colProfile = (): [number, number][] => {
    const pts: [number, number][] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      pts.push([0.205 - 0.03 * t + 0.012 * Math.sin(t * Math.PI), 0.2 + t * 2.72])
    }
    return pts
  }
  for (const side of [-1, 1]) {
    const x = side * colX
    const zs = [...colZ, endZ + 0.25]
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i]
      const from = sb.vcount
      if (i === zs.length - 1) {
        sb.setTransform([x, 2.8, z])
        sb.box(0.7, 5.6, 0.7, 2)
      } else {
        sb.setTransform([x, 0.16, z])
        sb.box(0.66, 0.32, 0.66, 2)
        sb.setTransform([x, 0.32, z], [0, side > 0 ? 180 : 0, 0])
        sb.lathe(
          [
            [0.3, 0],
            [0.31, 0.05],
            [0.27, 0.1],
            [0.24, 0.13],
            [0.25, 0.17],
            [0.21, 0.2],
          ],
          { seg: 16, tile: 2 }
        )
        sb.lathe(colProfile(), { seg: 16, tile: 2 })
        sb.setTransform([x, 3.24, z], [0, side > 0 ? 180 : 0, 0])
        sb.lathe(
          [
            [0.19, 0],
            [0.2, 0.04],
            [0.24, 0.12],
            [0.3, 0.2],
            [0.33, 0.24],
          ],
          { seg: 16, tile: 2 }
        )
        sb.setTransform([x, 3.56, z])
        sb.box(0.7, 0.14, 0.7, 2)
      }
      stoneAO(from)
    }
    for (let i = 0; i < zs.length - 1; i++) {
      const za = zs[i]
      const zb = zs[i + 1]
      const zc = (za + zb) / 2
      const half = Math.abs(zb - za) / 2
      const rIn = half - 0.33
      const rOut = rIn + 0.26
      const spring = 3.63
      const depth = 0.6
      const from = sb.vcount
      sb.identity()
      const arcPt = (r: number, t: number, xo: number): V3 => {
        const a = Math.PI * t
        return [x + xo, spring + Math.sin(a) * r, zc + Math.cos(a) * r]
      }
      sb.grid(12, 1, (u, v) => arcPt(rIn, u, (v - 0.5) * depth), { us: 3, vs: 0.3 })
      for (const f of [-1, 1]) sb.grid(12, 1, (u, v) => arcPt(lerp(rIn, rOut, v), u, (f * depth) / 2), { flip: f < 0, us: 2.5, vs: 0.15 })
      const top = 5.3
      for (const f of [-1, 1]) {
        sb.grid(
          14,
          3,
          (u, v) => {
            const zz = lerp(za + 0.35 * Math.sign(zb - za), zb - 0.35 * Math.sign(zb - za), u)
            const dz = zz - zc
            const yb = Math.abs(dz) < rOut ? spring + Math.sqrt(Math.max(0, rOut * rOut - dz * dz)) : spring
            return [x + (f * depth) / 2, lerp(yb, top, v), zz]
          },
          { flip: f < 0, us: Math.abs(zb - za) / 2, vs: 0.8 }
        )
      }
      stoneAO(from)
    }
    const zMid = (zs[0] + zs[zs.length - 1]) / 2
    const len = Math.abs(zs[zs.length - 1] - zs[0]) + 0.8
    let from = sb.vcount
    sb.setTransform([x, 5.45, zMid])
    sb.box(0.72, 0.3, len, 2)
    sb.setTransform([x - side * 0.04, 5.68, zMid])
    sb.box(0.9, 0.16, len + 0.2, 2)
    sb.setTransform([x + side * 0.1, 6.0, zMid])
    sb.box(0.5, 0.5, len + 0.2, 2)
    stoneAO(from)
    from = sb.vcount
    sb.setTransform([x + side * 0.9, 0.06, zMid])
    sb.box(1.9, 0.12, len, 2)
    stoneAO(from)
  }
  {
    const z = endZ
    let from = sb.vcount
    sb.setTransform([0, 0.1, z])
    sb.box(2 * colX - 0.6, 0.2, 0.42, 2)
    sb.setTransform([0, 1.02, z])
    sb.box(2 * colX - 0.6, 0.12, 0.5, 2)
    for (let x = -colX + 0.55; x <= colX - 0.5; x += 0.3) {
      sb.setTransform([x, 0.2, z])
      sb.lathe(
        [
          [0.06, 0],
          [0.075, 0.08],
          [0.05, 0.16],
          [0.085, 0.42],
          [0.11, 0.52],
          [0.07, 0.66],
          [0.05, 0.72],
          [0.08, 0.76],
        ],
        { seg: 8, tile: 1 }
      )
    }
    for (const sx of [-1, 1]) {
      sb.setTransform([sx * (colX - 0.6), 0.65, z])
      sb.box(0.46, 1.3, 0.56, 2)
      sb.setTransform([sx * (colX - 0.6), 1.36, z])
      sb.box(0.56, 0.12, 0.66, 2)
    }
    stoneAO(from)
    from = sb.vcount
    sb.setTransform([0, -3.0, z - 0.4])
    sb.box(2 * colX + 7, 6.0, 0.6, 3)
    stoneAO(from)
  }
  const planters: [number, number][] = []
  for (const side of [-1, 1])
    for (let i = 0; i < colZ.length - 1; i++) {
      if (side < 0 && i === 0) continue
      const z = (colZ[i] + colZ[i + 1]) / 2
      const x = side * (colX - 0.55)
      const from = sb.vcount
      sb.setTransform([x, 0.28, z])
      sb.box(0.6, 0.56, 1.9, 2)
      sb.setTransform([x, 0.58, z])
      sb.box(0.7, 0.06, 2.0, 2)
      stoneAO(from)
      planters.push([x, z])
    }
  add('stone', sb, stoneMat)

  // ── gardens beyond the open arcades ──
  const gardenMat = own(pbrMaterial('garden', tex.grass, { tiling: 1, bumpiness: 0.5 }))
  const gb = new MeshBuilder()
  for (const side of [-1, 1]) {
    gb.setTransform([side * (colX + 6.1), -0.02, (endZ + 3) / 2])
    gb.plane(11, Math.abs(endZ) + 8, 6, 10, 1.6)
  }
  gb.shade(0, (p) => [1, 1, 1, lerp(0.55, 1, smooth(colX + 0.5, colX + 3, Math.abs(p[0])))])
  add('garden', gb, gardenMat, { shadows: false })

  // ── props (palette): lanterns, urns ──
  const propMat = own(paletteMaterial('props', ctx.palette, { emissive: 2.5 }))
  const pb = new MeshBuilder()
  const lanterns: V3[] = []
  const lantern = (lx: number, ly: number, lz: number) => {
    pb.pal = PAL.iron
    pb.setTransform([lx, ly, lz])
    pb.cylinder(0.008, 0.008, 0.35, { seg: 4 })
    pb.setTransform([lx, ly - 0.05, lz])
    pb.lathe(
      [
        [0.001, 0],
        [0.13, 0.02],
        [0.05, 0.12],
        [0.03, 0.16],
      ],
      { seg: 8, a0: Math.PI / 8 }
    )
    pb.pal = PAL.lanternGlass
    pb.setTransform([lx, ly - 0.34, lz])
    pb.lathe(
      [
        [0.07, 0],
        [0.095, 0.1],
        [0.095, 0.2],
        [0.08, 0.28],
      ],
      { seg: 8, a0: Math.PI / 8 }
    )
    pb.pal = PAL.iron
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4
      pb.setTransform([lx + Math.cos(a) * 0.1, ly - 0.2, lz + Math.sin(a) * 0.1])
      pb.cylinder(0.009, 0.009, 0.3, { seg: 4 })
    }
    pb.setTransform([lx, ly - 0.4, lz])
    pb.lathe(
      [
        [0.001, 0],
        [0.04, 0.02],
        [0.1, 0.06],
        [0.07, 0.07],
      ],
      { seg: 8, a0: Math.PI / 8 }
    )
  }
  for (const side of [-1, 1])
    for (let i = 0; i < colZ.length; i++) {
      const z = colZ[i]
      const x = side * (colX - 0.42)
      pb.pal = PAL.iron
      pb.setTransform([side * (colX - 0.22), 2.75, z], [0, 0, 90])
      pb.cylinder(0.025, 0.025, 0.35, { seg: 6 })
      lantern(x, 2.42, z)
      lanterns.push([x, 2.42, z])
    }
  for (const sx of [-1, 1]) {
    pb.pal = PAL.stoneLight
    pb.setTransform([sx * (colX - 0.6), 1.42, endZ])
    pb.lathe(
      [
        [0.12, 0],
        [0.16, 0.06],
        [0.24, 0.22],
        [0.2, 0.36],
        [0.12, 0.42],
        [0.16, 0.46],
        [0.001, 0.47],
      ],
      { seg: 12 }
    )
  }
  pb.shade(0, (p) => [1, 1, 1, lerp(0.6, 1, smooth(0, 1, p[1]))])
  add('props', pb, propMat)

  // ── foliage: bushes in planters + two framing trees ──
  const leafMat = own(pbrMaterial('foliage', tex.grass, { tiling: 1.5, bumpiness: 0.6 }))
  const lb = new MeshBuilder()
  const blob = (b: MeshBuilder, [x, y, z]: V3, r: number, tint: V3, seg = 12) => {
    const from = b.vcount
    const ph = R() * 10
    b.color = [tint[0], tint[1], tint[2], 1]
    b.setTransform([x, y, z], [0, R() * 360, 0], [1, 0.82, 1])
    b.sphere(r, { seg, rings: Math.max(6, Math.floor(seg * 0.6)), tile: 0.8, wobble: (a, t) => 1 + 0.09 * Math.sin(a * 5 + ph) * Math.sin(t * 9 + ph) + 0.05 * Math.sin(a * 11 + t * 7) })
    for (let i = from; i < b.vcount; i++) {
      const ny = b.n[i * 3 + 1]
      b.n[i * 3] *= 0.7
      b.n[i * 3 + 2] *= 0.7
      b.n[i * 3 + 1] = ny * 0.7 + 0.35
      const l = Math.hypot(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2])
      b.n[i * 3] /= l
      b.n[i * 3 + 1] /= l
      b.n[i * 3 + 2] /= l
      const py = (b.p[i * 3 + 1] - y) / r
      b.c[i * 4 + 3] = lerp(0.45, 1, smooth(-1, 0.6, py))
      const lift = lerp(0.82, 1.3, smooth(-0.3, 0.9, ny))
      b.c[i * 4] *= lift
      b.c[i * 4 + 1] *= lift
      b.c[i * 4 + 2] *= lift * 0.92
    }
    b.color = [1, 1, 1, 1]
  }
  for (const [x, z] of planters)
    for (let k = 0; k < 3; k++) {
      const r = 0.32 + R() * 0.12
      blob(lb, [x + (R() - 0.5) * 0.15, 0.62 + r * 0.5, z + (k - 1) * 0.55 + (R() - 0.5) * 0.1], r, [0.85 + R() * 0.3, 1, 0.8 + R() * 0.3], 10)
    }
  const trunks = new MeshBuilder()
  for (const [tx, tz, s] of [
    [-colX - 1.5, endZ - 2.6, 1.15],
    [colX + 2.0, endZ - 1.8, 1.0],
  ]) {
    trunks.pal = PAL.bark
    const path: V3[] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      path.push([tx + Math.sin(t * 2.2) * 0.35 * s * Math.sign(-tx), -3 + t * 8.5 * s, tz + Math.sin(t * 3) * 0.2])
    }
    trunks.identity()
    trunks.tube(path, (t) => lerp(0.32, 0.12, t) * s, { seg: 8 })
    for (let b = 0; b < 4; b++) {
      const a = b * 1.7 + 0.4
      const sy = (2.4 + b * 0.8) * s
      const bp: V3[] = []
      for (let i = 0; i <= 4; i++) {
        const t = i / 4
        bp.push([tx + Math.cos(a) * t * 1.8 * s, sy + t * 1.2 * s, tz + Math.sin(a) * t * 1.4 * s])
      }
      trunks.tube(bp, (t) => lerp(0.1, 0.03, t) * s, { seg: 6 })
    }
    const top = 5.6 * s
    const tiers: [number, number, number, number][] = [
      [0, 1.9, 6, 0.95],
      [1.3, 1.35, 5, 0.8],
      [2.4, 0.7, 3, 0.6],
    ]
    for (const [dy, spread, count, rad] of tiers)
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + R() * 0.8 + dy
        const rr = spread * (0.55 + R() * 0.45) * s
        const r = rad * (0.8 + R() * 0.4) * s
        blob(lb, [tx + Math.cos(a) * rr, top + dy * s + (R() - 0.5) * 0.5, tz + Math.sin(a) * rr * 0.85], r, [0.85 + R() * 0.2, 1, 0.65 + R() * 0.15], 10)
      }
  }
  trunks.shade(0, (p) => [1, 1, 1, lerp(0.5, 1, smooth(-3, 4, p[1]))])
  add('foliage', lb, leafMat)
  add('trunks', trunks, propMat)

  // ── banners (animated cloth) ──
  const bannerTex = own(makeTexture(dev, bannerCanvas(), { srgb: true, repeat: false, name: 'banner' }))
  const bannerMat = own(new pc.StandardMaterial())
  bannerMat.name = 'banner'
  bannerMat.diffuseMap = bannerTex
  bannerMat.useMetalness = true
  bannerMat.metalness = 0
  bannerMat.gloss = 0.35
  bannerMat.normalMap = tex.weave.normal
  bannerMat.normalMapTiling = new pc.Vec2(5, 10)
  bannerMat.bumpiness = 0.5
  bannerMat.useSheen = true
  bannerMat.sheen = new pc.Color(0.45, 0.32, 0.7)
  bannerMat.sheenGloss = 0.4
  bannerMat.cull = pc.CULLFACE_NONE
  bannerMat.update()
  const bb = new MeshBuilder()
  const banners: { base: number; cols: number; rows: number; side: number; phase: number }[] = []
  for (const side of [-1, 1])
    for (let i = 1; i < colZ.length; i++) {
      const z = colZ[i]
      const x = side * (colX - 0.38)
      const g = bb.grid(5, 10, (u, v) => [x, 5.3 - v * 1.75, z + (u - 0.5) * 0.78], { flip: side > 0, us: 1, vs: 1 })
      banners.push({ ...g, side, phase: R() * 6 })
    }
  const banner = add('banners', bb, bannerMat, { dynamic: true, tangents: false })
  banner.mesh.aabb = boundsOf(bb.p, 1)
  const basePos = new Float32Array(bb.p)
  const out = new Float32Array(basePos.length)
  const nrm = new Float32Array(bb.n)
  const bannerSlot: { streams?: MeshStreams | null } = {}

  // ── lantern light pools on the floor (one additive draw) ──
  const poolTex = own(makeTexture(dev, softSpotCanvas(128, [[0, 0.9], [0.35, 0.35], [1, 0]]), { repeat: false, name: 'pool' }))
  const poolMat = own(glowMaterial('pools', poolTex, new pc.Color(1.0, 0.62, 0.28), { intensity: 0 }))
  const plb = new MeshBuilder()
  for (const [x, , z] of lanterns) {
    plb.setTransform([x * 0.86, 0.02, z])
    plb.plane(2.6, 2.6, 1, 1, 1)
  }
  for (let i = 0; i < plb.vcount; i++) {
    plb.uv[i * 2] = plb.uv1[i * 2]
    plb.uv[i * 2 + 1] = plb.uv1[i * 2 + 1]
  }
  add('pools', plb, poolMat, { shadows: false, receive: false, tangents: false })

  // ── distant castle, hills, ridges and cloud cards (not fogged: the sky haze covers them) ──
  const farMat = own(pbrMaterial('far', tex.wall, { tiling: 3, bumpiness: 0.3 }))
  farMat.useFog = false
  farMat.update()
  const farRoof = own(pbrMaterial('farRoof', { albedo: tex.roof.albedo }, { tiling: 1 }))
  farRoof.diffuseMap = null
  farRoof.diffuse = new pc.Color(0.42, 0.2, 0.15)
  farRoof.useFog = false
  farRoof.update()
  const cb = new MeshBuilder()
  const crb = new MeshBuilder()
  const castle: [number, number, number, number, number][] = [
    [-30, -150, 7, 46, 18],
    [-12, -170, 9, 62, 24],
    [8, -160, 6, 40, 16],
    [26, -145, 7.5, 50, 20],
    [44, -175, 5, 34, 14],
    [-50, -185, 5, 30, 12],
  ]
  for (const [x, z, r, h, rh] of castle) {
    cb.setTransform([x, -20, z])
    cb.lathe(
      [
        [r, 0],
        [r, h],
        [r * 1.15, h + 1.2],
        [r * 1.15, h + 2.8],
      ],
      { seg: 12, tile: 3 }
    )
    crb.setTransform([x, -20 + h + 2.8, z])
    crb.lathe(
      [
        [r * 1.25, 0],
        [r * 0.9, rh * 0.35],
        [0.4, rh],
        [0.001, rh + 3],
      ],
      { seg: 12, tile: 2.5 }
    )
  }
  cb.setTransform([-9, 2, -165])
  cb.box(60, 44, 14, 4)
  cb.setTransform([0, 18, -168])
  cb.box(26, 30, 18, 4)
  crb.setTransform([0, 33, -168])
  crb.lathe(
    [
      [16, 0],
      [0.5, 12],
    ],
    { seg: 4, a0: Math.PI / 4, tile: 3, ellipse: [0.95, 0.8] }
  )
  cb.shade(0, () => [0.95, 0.9, 0.85, 1])
  const hb = new MeshBuilder()
  hb.pal = PAL.leaf
  for (const [x, z, r, h] of [
    [-60, -150, 70, 22],
    [20, -140, 80, 18],
    [90, -220, 120, 40],
    [-120, -240, 130, 46],
    [0, -320, 200, 60],
    [-30, -60, 40, -2],
    [30, -60, 40, -2],
  ]) {
    hb.setTransform([x, -22, z])
    hb.lathe(
      [
        [r, 0],
        [r * 0.75, h * 0.45],
        [r * 0.4, h * 0.85],
        [0.001, h],
      ],
      { seg: 16, tile: 30, wobble: (a) => 1 + 0.12 * Math.sin(a * 3 + x) }
    )
  }
  for (let i = 0; i < 20; i++) {
    const x = (R() - 0.5) * 60
    const z = endZ - 9 - R() * 60
    blob(hb, [x, -9 + R() * 2, z], 3 + R() * 3, [0.7, 0.9, 0.6], 8)
  }
  add('castle', cb, farMat, { shadows: false })
  add('castleRoofs', crb, farRoof, { shadows: false })
  const farLeafMat = own(pbrMaterial('foliage-far', { albedo: tex.grass.albedo }, { tiling: 1 }))
  farLeafMat.gloss = 0.25
  farLeafMat.useFog = false
  farLeafMat.update()
  add('hills', hb, farLeafMat, { shadows: false, tangents: false })
  const ridgeMat = own(new pc.StandardMaterial())
  ridgeMat.name = 'ridges'
  ridgeMat.diffuseVertexColor = true
  ridgeMat.useMetalness = true
  ridgeMat.metalness = 0
  ridgeMat.gloss = 0.1
  ridgeMat.cull = pc.CULLFACE_NONE
  ridgeMat.useFog = false
  ridgeMat.update()
  const rb = new MeshBuilder()
  for (const [dist, hgt, col, ph] of [
    [260, 46, [0.5, 0.5, 0.58], 0],
    [380, 78, [0.62, 0.62, 0.74], 2.1],
  ] as [number, number, V3, number][]) {
    rb.color = [col[0], col[1], col[2], 1]
    rb.identity()
    rb.grid(
      40,
      1,
      (u, v) => {
        const a = (u - 0.5) * 2.3
        const h = v * hgt * (0.55 + 0.3 * Math.sin(u * 17 + ph) + 0.15 * Math.sin(u * 41 + ph * 3))
        return [Math.sin(a) * dist, -24 + h, -Math.cos(a) * dist]
      },
      { flip: true }
    )
  }
  add('ridges', rb, ridgeMat, { shadows: false, receive: false, tangents: false })
  const cloudTex = own(makeTexture(dev, cloudCanvas(), { repeat: false, name: 'cloud' }))
  const cloudMat = own(new pc.StandardMaterial())
  cloudMat.name = 'clouds'
  cloudMat.useLighting = false
  cloudMat.useFog = false
  cloudMat.useSkybox = false
  cloudMat.diffuse = new pc.Color(0, 0, 0)
  cloudMat.emissiveMap = cloudTex
  cloudMat.opacityMap = cloudTex
  cloudMat.opacityMapChannel = 'a'
  cloudMat.blendType = pc.BLEND_NORMAL
  cloudMat.depthWrite = false
  cloudMat.cull = pc.CULLFACE_NONE
  const ct = CLOUD_TINT[ctx.look.tod]
  cloudMat.emissive = new pc.Color(ct[0], ct[1], ct[2])
  cloudMat.opacity = ct[3]
  cloudMat.update()
  const clb = new MeshBuilder()
  for (const [ax, y, d, w] of [
    [-0.55, 34, 300, 120],
    [-0.18, 52, 340, 150],
    [0.2, 40, 320, 110],
    [0.5, 58, 360, 160],
    [0.05, 26, 280, 90],
  ]) {
    clb.identity()
    const cx = Math.sin(ax) * d
    const cz = -Math.cos(ax) * d
    clb.grid(1, 1, (u, v) => [cx + Math.cos(ax) * (u - 0.5) * w, y + (0.5 - v) * w * 0.36, cz + Math.sin(ax) * (u - 0.5) * w], { flip: true })
  }
  add('clouds', clb, cloudMat, { shadows: false, receive: false, tangents: false })

  let t = 0
  return {
    root,
    lanterns,
    setLanternGlow(k: number) {
      propMat.emissiveIntensity = 2.5 * Math.max(0.15, k)
      propMat.update()
      poolMat.emissiveIntensity = Math.max(0, k - 0.5) * 0.45
      poolMat.update()
    },
    update(dt: number, wind: number, reduced: boolean) {
      t += dt
      if (reduced) return
      out.set(basePos)
      for (const b of banners) {
        for (let j = 0; j < b.rows; j++)
          for (let i = 0; i < b.cols; i++) {
            const k = (b.base + j * b.cols + i) * 3
            const v = j / (b.rows - 1)
            const u = i / (b.cols - 1)
            const s = Math.sin(t * 1.6 + b.phase + v * 2.4 + u * 1.3) * 0.08 * v * v * wind + Math.sin(t * 0.7 + b.phase) * 0.04 * v * wind
            out[k] = basePos[k] - b.side * (s + 0.03 * v)
            out[k + 2] = basePos[k + 2] + Math.sin(t * 1.1 + b.phase + v * 3) * 0.03 * v * wind
          }
      }
      for (const b of banners) gridNormals(out, nrm, b)
      writeMoving(bannerSlot, banner.mesh, out, nrm)
    },
    destroy() {
      root.destroy()
      for (const r of owned) r.destroy()
      owned.length = 0
    },
  }
}

/** Arcade half-width that keeps every fighter (lineups, party circles) clear of the columns. */
export function courtyardWidth(maxAbsX: number): number {
  return Math.max(3.4, clamp(maxAbsX + 1.5, 3.4, 8))
}
