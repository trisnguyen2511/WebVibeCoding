// "Bãi Biển" — a midday beach: rippled sand that darkens into wet sand at the
// shoreline, a glossy sea with rolling foam lines out to the horizon, leaning
// coconut palms, striped umbrellas with deck chairs and towels, a sandcastle,
// driftwood and shells, far green islands with a lighthouse, and gulls
// wheeling overhead.

import * as pc from 'playcanvas'
import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import type { PcContext } from '../types'
import { MeshStreams, writeMoving } from '../mesh-streams'
import { ArenaBuildOpts, ArenaSet, Kit, ground, lin, palm } from './kit'

const UMBRELLAS: [number, number, string, string][] = [
  [-2.7, -9.6, '#ef4444', '#fafafa'],
  [3.0, -7.4, '#2563eb', '#fde047'],
  [-3.9, -13.2, '#16a34a', '#fafafa'],
  [4.3, -12.4, '#f97316', '#fafafa'],
]

export function buildBeach(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'beach', 31)
  const R = k.R
  const shoreZ = Math.max(opts.endZ + 6, -15)

  // ── sand: dunes at the sides, wet band at the shore ──
  const fb = new MeshBuilder()
  const height = (x: number, z: number) => {
    const side = smooth(4, 12, Math.abs(x)) * 0.9
    const rip = Math.sin(x * 2.3 + z * 0.7) * 0.012 + Math.sin(z * 3.1 - x * 0.4) * 0.01
    return side * (0.6 + 0.4 * Math.sin(x * 0.4 + z * 0.3)) + rip - smooth(shoreZ + 2, shoreZ - 1.5, z) * 0.1
  }
  ground(fb, -18, 18, shoreZ - 1.6, 4, 0.5, 1.6, () => 1, [1, 1, 1, 1], height)
  fb.shade(0, (p) => {
    const wet = smooth(shoreZ + 2.4, shoreZ + 0.2, p[2])
    const k2 = lerp(1, 0.62, wet)
    return [k2, k2 * 0.97, k2 * 0.92, 1]
  })
  k.add('sand', fb, k.pbr('sand', opts.tex.sand, { fallback: ctx.tex.floor, tiling: 1, bumpiness: 1 }), { shadows: false, tangents: true })

  // ── sea ──
  const sb = new MeshBuilder()
  sb.setTransform([0, -0.06, shoreZ - 1.4 - 150])
  sb.plane(500, 300, 8, 8, 3)
  const seaMat = k.own(new pc.StandardMaterial())
  seaMat.name = 'sea'
  seaMat.useMetalness = true
  seaMat.metalness = 0.1
  seaMat.gloss = 0.9
  seaMat.diffuse = new pc.Color(0.03, 0.26, 0.42)
  const water = opts.tex.water
  if (water) {
    seaMat.normalMap = water.normal
    seaMat.normalMapTiling = new pc.Vec2(60, 36)
    seaMat.bumpiness = 0.55
  }
  seaMat.update()
  k.add('sea', sb, seaMat, { shadows: false, receive: false, tangents: true })

  // ── foam lines (soft additive strips rolling in) ──
  const foamB = new MeshBuilder()
  const foamLines = 4
  for (let i = 0; i < foamLines; i++) {
    foamB.color = [1, 1, 1, 1]
    foamB.identity()
    foamB.grid(60, 1, (u, v) => {
      const x = (u - 0.5) * 60
      return [x, -0.03, -(v - 0.5) * 0.7 + Math.sin(x * 0.35 + i * 2) * 0.25]
    })
  }
  const foamMat = k.glow('foam', false, 0.55, { fog: true, additive: true })
  const foam = k.add('foam', foamB, foamMat, { shadows: false, receive: false, dynamic: true })

  // ── palms ──
  const pb = new MeshBuilder()
  const leaf = new MeshBuilder()
  const palms: [number, number, number, number, number][] = [
    [-4.2, -11.5, 5.5, 0.3, 30],
    [4.4, -10, 5, 0.35, 150],
    [-3.2, -5, 4.6, 0.25, -10],
    [3.4, -3.5, 5.2, 0.3, 190],
    [-9, -15, 6, 0.2, 60],
    [10, -14, 6.4, 0.25, 120],
    [-12, -7, 5.8, 0.2, 10],
    [12.5, -6, 6, 0.25, 170],
  ]
  for (const [x, z, h, lean, yaw] of k.low ? palms.slice(0, 6) : palms) palm(pb, leaf, R, x, z, h, lean, yaw)

  // ── umbrellas, chairs, towels ──
  const cloth = new MeshBuilder()
  for (const [x, z, a, b] of UMBRELLAS) {
    pb.pal = PAL.white
    pb.color = lin('#f5f5f4')
    pb.setTransform([x, 0, z], [4, 0, -6])
    pb.cylinder(0.03, 0.03, 2.3, { seg: 6 })
    const segs = 8
    for (let s = 0; s < segs; s++) {
      cloth.color = lin(s % 2 ? b : a)
      const a0 = (s / segs) * Math.PI * 2
      const a1 = ((s + 1) / segs) * Math.PI * 2
      cloth.identity()
      cloth.grid(3, 3, (u, v) => {
        const ang = lerp(a0, a1, u)
        const r = v * 1.15
        return [x + 0.1 + Math.cos(ang) * r, 2.3 - v * v * 0.42 + Math.sin(u * Math.PI) * v * 0.04, z + Math.sin(ang) * r]
      }, { doubleSided: true })
    }
    // deck chair
    const cx = x + (x < 0 ? 0.9 : -0.9)
    const cz = z + 0.8
    pb.pal = PAL.white
    pb.color = lin('#c08a4a')
    pb.setTransform([cx, 0.25, cz], [0, x < 0 ? -20 : 20, 0])
    pb.box(0.6, 0.04, 1.0)
    pb.setTransform([cx + (x < 0 ? 0.1 : -0.1), 0.55, cz - 0.5], [-55, x < 0 ? -20 : 20, 0])
    pb.box(0.6, 0.04, 0.7)
    cloth.color = lin(a)
    cloth.setTransform([cx, 0.275, cz], [0, x < 0 ? -20 : 20, 0])
    cloth.box(0.5, 0.01, 0.9)
    // towel
    cloth.color = lin(b === '#fafafa' ? '#38bdf8' : '#f472b6')
    cloth.setTransform([x + (x < 0 ? 1.2 : -1.1), 0.012 + height(x, z), z - 0.9], [0, 25, 0])
    cloth.box(0.75, 0.01, 1.6)
  }
  cloth.identity()

  // ── sandcastle + bucket + driftwood + shells ──
  const cx = 1.9
  const cz = -11.4
  pb.pal = PAL.white
  pb.color = lin('#d6b27a')
  pb.setTransform([cx, 0.2, cz])
  pb.box(0.8, 0.4, 0.6)
  for (const [dx, dz] of [
    [-0.36, -0.26],
    [0.36, -0.26],
    [-0.36, 0.26],
    [0.36, 0.26],
  ]) {
    pb.setTransform([cx + dx, 0, cz + dz])
    pb.cylinder(0.13, 0.11, 0.55, { seg: 10, capTop: true })
    pb.setTransform([cx + dx, 0.55, cz + dz])
    pb.cylinder(0.12, 0.01, 0.22, { seg: 10 })
  }
  pb.setTransform([cx, 0.4, cz])
  pb.cylinder(0.18, 0.16, 0.35, { seg: 12, capTop: true })
  pb.color = lin('#ef4444')
  pb.setTransform([cx, 0.75, cz])
  pb.cylinder(0.008, 0.008, 0.3, { seg: 3 })
  pb.setTransform([cx + 0.07, 0.98, cz], [0, 0, 0])
  pb.box(0.14, 0.08, 0.005)
  pb.pal = PAL.item
  pb.color = lin('#facc15')
  pb.setTransform([cx + 0.75, 0, cz + 0.3])
  pb.cylinder(0.12, 0.15, 0.22, { seg: 12, capBottom: true })
  pb.color = lin('#3b82f6')
  pb.setTransform([cx + 0.6, 0.03, cz + 0.6], [0, 30, 80])
  pb.box(0.06, 0.35, 0.03)
  pb.pal = PAL.white
  pb.color = lin('#9b8064')
  pb.identity()
  pb.tube(
    [
      [-3, 0.06, -12.4],
      [-2.2, 0.1, -12.6],
      [-1.4, 0.07, -12.3],
    ],
    0.07,
    { seg: 6 }
  )
  for (let i = 0; i < 14; i++) {
    pb.color = lin(['#fde2e4', '#fef3c7', '#f5d0c5'][i % 3])
    const x = (R() - 0.5) * 9
    const z = shoreZ + 0.4 + R() * 6
    pb.setTransform([x, height(x, z), z], [0, R() * 360, 0], [1, 0.4, 1])
    pb.sphere(0.04 + R() * 0.03, { seg: 6, rings: 4 })
  }

  // ── far islands + lighthouse ──
  const far = new MeshBuilder()
  far.pal = PAL.white
  for (const [x, z, r, h, c] of [
    [-60, -140, 30, 8, '#4f7a6a'],
    [-20, -175, 18, 5, '#5d8676'],
    [55, -150, 40, 11, '#45705f'],
    [110, -210, 50, 9, '#6a8f84'],
  ] as [number, number, number, number, string][]) {
    far.color = lin(c)
    far.setTransform([x, -0.5, z], [0, 0, 0], [1, h / r, 0.6])
    far.lathe(
      Array.from({ length: 8 }, (_, i) => {
        const t = i / 7
        return [r * Math.cos((t * Math.PI) / 2), r * Math.sin((t * Math.PI) / 2)] as [number, number]
      }),
      { seg: 18, wobble: (a) => 1 + 0.12 * Math.sin(a * 5 + x) }
    )
  }
  far.color = lin('#fafafa')
  far.setTransform([49, 10.5, -148])
  far.cylinder(1.1, 0.8, 6, { seg: 10, capTop: true })
  far.color = lin('#dc2626')
  for (const y of [11.5, 13.5]) {
    far.setTransform([49, y, -148])
    far.cylinder(1.03, 0.95, 0.7, { seg: 10 })
  }
  far.setTransform([49, 16.5, -148])
  far.cylinder(0.9, 0.1, 1.2, { seg: 10 })
  far.identity()
  const farMat = k.props('far')
  farMat.useFog = false
  farMat.update()
  k.add('far', far, farMat, { shadows: false, receive: false })
  const beacon = new MeshBuilder()
  beacon.color = [4, 3.6, 2.4, 1]
  beacon.setTransform([49, 15.6, -147])
  beacon.sphere(0.6, { seg: 8, rings: 5 })
  k.add('beacon', beacon, k.glow('beacon', true, 1), { shadows: false })

  k.add('props', pb, k.props('props'))
  k.add('palms', leaf, k.props('palm-leaf'))
  const clothMat = k.own(new pc.StandardMaterial())
  clothMat.name = 'beach-cloth'
  clothMat.diffuseVertexColor = true
  clothMat.useMetalness = true
  clothMat.metalness = 0
  clothMat.gloss = 0.3
  clothMat.normalMap = ctx.tex.weave.normal
  clothMat.normalMapTiling = new pc.Vec2(5, 5)
  clothMat.bumpiness = 0.3
  clothMat.cull = pc.CULLFACE_NONE
  clothMat.update()
  k.add('cloth', cloth, clothMat)

  // foam animation buffers (no per-frame allocation)
  const foamBase = new Float32Array(foamB.p)
  const foamOut = new Float32Array(foamBase.length)
  const foamCol = new Float32Array(foamB.c)
  const foamSlot: { streams?: MeshStreams | null } = {}
  const perLine = foamBase.length / 3 / foamLines
  let t = 0
  const gulls: V3[] = [
    [-6, 9, -26],
    [4, 11, -32],
    [10, 8, -22],
    [-12, 12, -36],
  ]
  return {
    root: k.root,
    lanterns: [],
    setLanternGlow: (v) => k.setLanternGlow(v),
    update(dt, wind, reduced) {
      t += dt * (reduced ? 0.35 : 1)
      k.update(dt, wind, reduced)
      if (foam) {
        foamOut.set(foamBase)
        for (let i = 0; i < foamLines; i++) {
          const ph = ((t * 0.09 + i / foamLines) % 1 + 1) % 1
          const z = lerp(shoreZ - 22, shoreZ - 1.2, ph)
          const a = Math.sin(ph * Math.PI) * (ph > 0.85 ? (1 - ph) / 0.15 : 1)
          for (let q = 0; q < perLine; q++) {
            const vi = i * perLine + q
            foamOut[vi * 3 + 2] += z
            const c = a * (0.5 + 0.5 * ph)
            foamCol[vi * 4] = c
            foamCol[vi * 4 + 1] = c
            foamCol[vi * 4 + 2] = c
          }
        }
        writeMoving(foamSlot, foam.mesh, foamOut, null, foamCol)
      }
      if (water) {
        seaMat.normalMapOffset.set(t * 0.004, t * 0.006)
        seaMat.update()
      }
      // gulls: little Vs wheeling over the water
      for (let i = 0; i < gulls.length; i++) {
        const [gx, gy, gz] = gulls[i]
        const a = t * 0.25 + i * 1.7
        const x = gx + Math.cos(a) * 4
        const z = gz + Math.sin(a) * 3
        const y = gy + Math.sin(t * 0.7 + i) * 0.6
        const flap = Math.sin(t * 5 + i * 2) * 0.25
        ctx.solid.segment(x - 0.55, y + 0.12 + flap, z, x, y, z, 0.05, 0.2, 0.2, 0.22)
        ctx.solid.segment(x, y, z, x + 0.55, y + 0.12 + flap, z, 0.05, 0.2, 0.2, 0.22)
      }
    },
    destroy: () => k.destroy(),
  }
}
