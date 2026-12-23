// "Sân Trường" — a schoolyard in early summer: a concrete court with painted
// lines, a two-storey yellow classroom block with white columns, corridor
// railings, blue doors and a red tiled roof behind the opponent, the school
// sign "TRƯỜNG VẼ PHÉP" over the entrance, a flag pole with the school flag, flame-red phượng
// trees shedding petals, the school drum on its stand, a chalkboard with the
// duel's glyphs ("Bài 1: Vẽ cho đẹp!") and stone benches.

import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import type { PcContext } from '../types'
import { ArenaBuildOpts, ArenaSet, ClothRun, Kit, aoNear, canopyTree, gableRoof, ground, lin, panel } from './kit'
import { chalkboard, paintedBoard } from './signs'
import * as pc from 'playcanvas'

export function buildSchool(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'school', 61)
  const R = k.R
  const backZ = Math.max(opts.endZ + 6, -14)
  const bz = backZ - 3.2 // building front face
  const BW = 22
  const BD = 3.4
  const FH = 3.3

  const { tex: atlas, rects } = k.atlas('school-atlas', [paintedBoard('TRƯỜNG VẼ PHÉP', '#1e3a8a', '#fde047', 512, 96), chalkboard()])
  const [signR, boardR] = rects

  // ── court ──
  const gb = new MeshBuilder()
  ground(gb, -16, 16, bz - BD - 2, 4, 0.6, 2.5, (x, z) => {
    let ao = lerp(0.55, 1, smooth(0, 1.2, z - bz))
    ao *= aoNear(x, z, -4.2, -8.5, 2.4, 0.7) * aoNear(x, z, 4.4, -14.5, 2.6, 0.7)
    return ao
  })
  k.add('court', gb, k.pbr('court', opts.tex.concrete, { fallback: ctx.tex.floor, tiling: 1, bumpiness: 0.6 }), { shadows: false, tangents: true })

  // ── classroom block (plaster, yellow) ──
  const wb = new MeshBuilder()
  const yellow = lin('#ffc83a')
  const white = lin('#f4efe4')
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number, c: [number, number, number, number]) => {
    const f = wb.vcount
    wb.color = c
    wb.setTransform([x, y, z])
    wb.box(w, h, d, 2)
    wb.shade(f, (p) => [1, 1, 1, lerp(0.6, 1, smooth(0, 1, p[1] - y + h / 2))])
  }
  // back wall + floors
  wall(0, FH, bz - BD + 0.15, BW, FH * 2, 0.3, yellow)
  for (const s of [-1, 1]) wall(s * (BW / 2 - 0.15), FH, bz - BD / 2, 0.3, FH * 2, BD, yellow)
  wall(0, FH, bz - 0.1, BW + 0.3, 0.28, 0.3, white) // corridor slab edge
  wall(0, FH - 0.14, bz - BD / 2, BW, 0.12, BD, white)
  wall(0, 2 * FH, bz - BD / 2 + 0.2, BW + 0.3, 0.3, BD + 0.5, white) // eave beam
  // columns
  for (let i = 0; i <= 8; i++) {
    const x = -BW / 2 + 0.3 + i * ((BW - 0.6) / 8)
    wall(x, FH, bz - 0.15, 0.36, FH * 2, 0.36, white)
  }
  // central entrance block (projects forward) carrying the sign
  wall(0, FH + 0.6, bz + 0.5, 3.6, FH * 2 + 1.2, 1.2, yellow)
  wall(0, FH * 2 + 1.25, bz + 0.5, 3.9, 0.15, 1.4, white)
  wb.color = [1, 1, 1, 1]
  k.add('school', wb, k.pbr('school-walls', opts.tex.plaster, { fallback: ctx.tex.wall, tiling: 1, bumpiness: 0.5 }), { tangents: true })

  // ── roof (red tiles) ──
  const rb = new MeshBuilder()
  rb.color = lin('#c0392b')
  gableRoof(rb, 0, 2 * FH + 0.15, bz - BD / 2, BW, BD + 0.6, 1.6, 0.4, 1.2)
  rb.color = lin('#b5362a')
  rb.identity()
  gableRoof(rb, 0, FH * 2 + 1.3, bz + 0.5, 3.8, 1.6, 0.9, 0.2, 1.2)
  rb.color = [1, 1, 1, 1]
  k.add('roof', rb, k.pbr('roof', ctx.tex.roof, { tiling: 1, bumpiness: 0.8 }), { tangents: true })

  // ── props ──
  const pb = new MeshBuilder()
  const leaf = new MeshBuilder()
  const pr = new MeshBuilder()
  pb.pal = PAL.white
  // doors + windows along both floors
  for (let f = 0; f < 2; f++)
    for (let i = 0; i < 8; i++) {
      const x = -BW / 2 + 0.3 + (i + 0.5) * ((BW - 0.6) / 8)
      if (Math.abs(x) < 2) continue
      const y = f * FH
      pb.color = lin('#2f6fb0')
      pb.setTransform([x - 0.55, y + 1.05, bz - BD + 0.31])
      pb.box(0.85, 2.0, 0.04)
      pb.color = lin('#a7d3f0')
      pb.setTransform([x + 0.6, y + 1.55, bz - BD + 0.31])
      pb.box(0.95, 0.9, 0.03)
      pb.color = lin('#2f6fb0')
      pb.setTransform([x + 0.6, y + 1.55, bz - BD + 0.33])
      pb.box(0.05, 0.95, 0.03)
    }
  // upstairs corridor railing (green balusters)
  pb.color = lin('#3f7d4f')
  pb.setTransform([0, FH + 0.95, bz - 0.05])
  pb.box(BW, 0.08, 0.1)
  for (let x = -BW / 2 + 0.4; x < BW / 2 - 0.3; x += 0.32) {
    if (Math.abs(x) < 1.9) continue
    pb.setTransform([x, FH + 0.5, bz - 0.05])
    pb.box(0.04, 0.85, 0.04)
  }
  // entrance doorway
  pb.color = lin('#5b3b22')
  pb.setTransform([0, 1.15, bz + 1.11])
  pb.box(1.8, 2.3, 0.04)
  // sign board
  panel(pr, [0, FH * 2 - 0.1, bz + 1.13], 3.3, 0.62, 0, signR)
  // flag pole + flag
  pb.pal = PAL.steel
  pb.color = lin('#d4d4d8')
  pb.setTransform([-5.2, 0, bz + 2.4])
  pb.cylinder(0.05, 0.035, 8, { seg: 8 })
  pb.pal = PAL.white
  pb.color = lin('#9ca3af')
  pb.setTransform([-5.2, 0, bz + 2.4])
  pb.cylinder(0.5, 0.55, 0.3, { seg: 12, capTop: true })
  // school drum on its stand
  const dx = -2.9
  const dz = backZ - 0.8
  pb.color = lin('#5b3b22')
  for (const s of [-1, 1]) {
    pb.setTransform([dx + s * 0.55, 0, dz])
    pb.cylinder(0.05, 0.05, 1.6, { seg: 6 })
  }
  pb.setTransform([dx, 1.55, dz])
  pb.box(1.3, 0.08, 0.08)
  pb.color = lin('#b91c1c')
  pb.setTransform([dx, 1.0, dz], [0, 17, 90])
  pb.lathe(
    [
      [0.001, -0.45],
      [0.42, -0.45],
      [0.5, -0.2],
      [0.52, 0],
      [0.5, 0.2],
      [0.42, 0.45],
      [0.001, 0.45],
    ],
    { seg: 18 }
  )
  pb.color = lin('#e9d8a6')
  for (const s of [-1, 1]) {
    pb.setTransform([dx + Math.cos((17 * Math.PI) / 180) * s * 0.46, 1.0, dz - Math.sin((17 * Math.PI) / 180) * s * 0.46], [0, 17, 90])
    pb.cylinder(0.43, 0.43, 0.015, { seg: 18, capTop: true, capBottom: true })
  }
  pb.pal = PAL.gold
  pb.color = lin('#d6a64a')
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    pb.setTransform([dx + Math.cos((17 * Math.PI) / 180) * 0.44, 1.0 + Math.sin(a) * 0.4, dz - Math.sin((17 * Math.PI) / 180) * 0.44 + Math.cos(a) * 0.4])
    pb.sphere(0.02, { seg: 4, rings: 3 })
  }
  // chalkboard on an easel stand
  const cx = 2.9
  const cz = backZ + 0.4
  pb.pal = PAL.white
  pb.color = lin('#6b4a2f')
  pb.setTransform([cx, 1.25, cz], [0, -17, 0])
  pb.box(2.1, 1.2, 0.08)
  for (const s of [-1, 1]) {
    pb.setTransform([cx + s * 0.95, 0, cz - s * 0.29], [-8, -17, 0])
    pb.box(0.07, 1.9, 0.07)
  }
  panel(pr, [cx + Math.sin((-17 * Math.PI) / 180) * 0.045, 1.25, cz + Math.cos((-17 * Math.PI) / 180) * 0.045], 1.95, 1.05, -17, boardR)
  // stone benches
  for (const [x, z, rot] of [
    [-3.6, -3.5, 80],
    [2.8, backZ + 1.4, 9],
    [3.4, -6.5, -80],
  ]) {
    pb.color = lin('#a8a29e')
    pb.setTransform([x, 0.42, z], [0, rot, 0])
    pb.box(1.4, 0.1, 0.42)
    for (const s of [-1, 1]) {
      const a = (rot * Math.PI) / 180
      pb.setTransform([x + Math.cos(a) * s * 0.5, 0.2, z - Math.sin(a) * s * 0.5], [0, rot, 0])
      pb.box(0.14, 0.4, 0.36)
    }
  }
  // court lines
  pb.color = lin('#f8fafc')
  for (const [x, z, w, d] of [
    [0, -6, 6, 0.06],
    [-3, -9.5, 0.06, 7],
    [3, -9.5, 0.06, 7],
    [0, -13, 6, 0.06],
  ]) {
    pb.setTransform([x, 0.004, z])
    pb.box(w, 0.006, d)
  }
  pb.identity()
  pb.color = lin('#f8fafc')
  const circle: V3[] = []
  for (let i = 0; i <= 32; i++) circle.push([Math.cos((i / 32) * Math.PI * 2) * 1.8, 0.008, -9.5 + Math.sin((i / 32) * Math.PI * 2) * 1.8])
  pb.tube(circle, 0.03, { seg: 3 })
  // phượng trees (red crowns), tree guard rings
  const phuong = [lin('#e0301e'), lin('#f0441f'), lin('#c81e1e'), lin('#ff5a2a'), lin('#4f8a3a')]
  for (const [x, z, s] of [
    [-4.4, -8.5, 0.95],
    [4.4, -14.5, 1.1],
    [-6.2, -15, 1.0],
    [7, -6, 1.0],
  ]) {
    canopyTree(pb, leaf, R, x, z, s, phuong.map((c) => [c[0] * 1.6, c[1] * 1.4, c[2] * 1.4, 1]), { clumps: 18, spread: 2.4, top: 3.3, trunk: '#5a4636', clumpR: 0.7 })
    pb.pal = PAL.white
    pb.color = lin('#9ca3af')
    pb.setTransform([x, 0, z])
    pb.lathe(
      [
        [0.75, 0],
        [0.75, 0.3],
        [0.62, 0.3],
        [0.62, 0],
      ],
      { seg: 16 }
    )
  }
  k.add('props', pb, k.props('props'))
  k.add('phuong', leaf, k.pbr('phuong', ctx.tex.grass, { tiling: 1.2, bumpiness: 0.5 }))
  k.add('print', pr, k.print('school-print', atlas, 0))

  // school flag (blue, flapping)
  const fl = new MeshBuilder()
  fl.pal = PAL.white
  fl.color = lin('#2f6fb0')
  const info = fl.grid(8, 5, (u, v) => [-5.15 + u * 1.5, 7.9 - v * 1.0, bz + 2.4], { doubleSided: true })
  const run: ClothRun = { info, ax: 0, az: 1, amp: 0.18, phase: 0, mode: 'flag' }
  const flagMat = k.props('flag')
  flagMat.cull = pc.CULLFACE_NONE
  flagMat.update()
  k.cloth('flag', fl, flagMat, [run])

  return {
    root: k.root,
    lanterns: [],
    setLanternGlow: (v) => k.setLanternGlow(v),
    update: (dt, wind, reduced) => k.update(dt, wind, reduced),
    destroy: () => k.destroy(),
  }
}
