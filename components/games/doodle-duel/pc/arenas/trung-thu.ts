// "Đêm Rằm Trung Thu" — a mid-autumn full-moon night in a village yard:
// a worn stone-paved yard, a communal đình behind the opponent (red lacquered
// columns, glowing doors, a sweeping tiled roof with upturned eaves and a
// pearl on the ridge), an old banyan with hanging roots and chú Cuội sitting
// at its foot, star lanterns on bamboo poles, a children's lantern parade
// circling the yard, a mâm cỗ table (pomelo, mooncakes, fruit), silk
// lanterns overhead, fireflies, and the great moon rising right of the duel.

import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import type { PcContext } from '../types'
import { ArenaBuildOpts, ArenaSet, Kit, aoNear, blob, festoon, ground, hdr, lin, ridges, silkLantern } from './kit'

/** Five-point star outline (xy plane) for the star lanterns. */
function starPath(r: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    out.push([Math.cos(a) * rr, Math.sin(a) * rr])
  }
  return out
}

export function buildTrungThu(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'trung-thu', 83)
  const R = k.R
  const backZ = Math.max(opts.endZ + 6, -14)
  const dz = backZ - 3.6 // đình front
  const lanterns: V3[] = []

  // ── packed earth / terracotta yard ──
  const gb = new MeshBuilder()
  ground(gb, -20, 20, -40, 4, 0.8, 1.5, (x, z) => aoNear(x, z, -4.6, backZ + 1.5, 3, 0.65) * lerp(0.6, 1, smooth(0, 1.5, z - dz)), [0.72, 0.66, 0.6, 1])
  k.add('yard', gb, k.pbr('yard', ctx.tex.floor, { tiling: 0.8, bumpiness: 0.7 }), { shadows: false, tangents: true })

  const pb = new MeshBuilder()
  const roof = new MeshBuilder()
  const lamp = new MeshBuilder()
  const neon = new MeshBuilder()
  const leaf = new MeshBuilder()

  // ── the đình ──
  const DW = 11
  const DD = 5
  pb.pal = PAL.white
  pb.color = lin('#8a8178')
  pb.setTransform([0, 0.25, dz - DD / 2])
  pb.box(DW + 1, 0.5, DD + 1.2)
  pb.color = lin('#6b625a')
  for (let i = 0; i < 3; i++) {
    pb.setTransform([0, 0.08 + i * 0.16, dz + 0.9 - i * 0.28])
    pb.box(3, 0.16, 0.3)
  }
  // back wall (dark wood) and glowing doors between the columns
  pb.color = lin('#3b2418')
  pb.setTransform([0, 2.0, dz - DD + 0.2])
  pb.box(DW, 3.2, 0.2)
  for (let i = 0; i < 5; i++) {
    const x = -DW / 2 + (i + 0.5) * (DW / 5)
    lamp.color = hdr('#ffb45a', 0.6)
    lamp.setTransform([x, 1.75, dz - 1.2])
    lamp.box(DW / 5 - 0.5, 2.4, 0.04)
    pb.color = lin('#5b2418')
    for (let m = -1; m <= 1; m++) {
      pb.setTransform([x + m * 0.45, 1.75, dz - 1.17])
      pb.box(0.06, 2.4, 0.04)
    }
    if (i === 2) lanterns.push([x, 1.4, dz])
  }
  // red lacquered columns
  pb.pal = PAL.gold
  for (let i = 0; i <= 6; i++) {
    const x = -DW / 2 + i * (DW / 6)
    for (const z of [dz - 0.2, dz - DD + 0.5]) {
      pb.color = lin('#9b1c1c')
      pb.setTransform([x, 0.5, z])
      pb.cylinder(0.17, 0.15, 3.0, { seg: 10 })
      pb.color = lin('#3a2a22')
      pb.setTransform([x, 0.5, z])
      pb.cylinder(0.24, 0.22, 0.18, { seg: 10, capTop: true })
    }
  }
  pb.color = lin('#5b2418')
  pb.setTransform([0, 3.55, dz - 0.2])
  pb.box(DW + 0.4, 0.22, 0.26)
  // the sweeping roof: two curved slopes with upturned corners
  roof.color = lin('#5a3a30')
  const eaveY = 3.55
  const ridgeY = 6.1
  for (const s of [-1, 1]) {
    roof.identity()
    roof.grid(
      16,
      6,
      (u, v) => {
        const x = lerp(-DW / 2 - 1.3, DW / 2 + 1.3, u)
        const edge = Math.pow(Math.abs(u - 0.5) * 2, 4)
        const z = dz - DD / 2 + s * lerp(DD / 2 + 1.4 + edge * 0.5, 0, v)
        const y = lerp(eaveY + edge * 1.0, ridgeY, Math.pow(v, 1.6))
        return [x, y, z]
      },
      { flip: s < 0, us: 8, vs: 3 }
    )
  }
  // ridge beam + pearl + upturned dragon tails
  pb.pal = PAL.white
  pb.color = lin('#4a3226')
  pb.setTransform([0, ridgeY + 0.1, dz - DD / 2])
  pb.box(DW + 1.6, 0.3, 0.35)
  for (const s of [-1, 1]) {
    pb.identity()
    pb.tube(
      [
        [s * (DW / 2 + 0.6), ridgeY + 0.2, dz - DD / 2],
        [s * (DW / 2 + 1.0), ridgeY + 0.5, dz - DD / 2],
        [s * (DW / 2 + 1.1), ridgeY + 1.0, dz - DD / 2],
        [s * (DW / 2 + 0.9), ridgeY + 1.2, dz - DD / 2],
      ],
      (t) => lerp(0.2, 0.06, t),
      { seg: 6 }
    )
  }
  pb.pal = PAL.gold
  pb.color = lin('#e8b04a')
  pb.setTransform([0, ridgeY + 0.6, dz - DD / 2])
  pb.sphere(0.32, { seg: 12, rings: 8 })
  neon.color = hdr('#ffd28a', 1.2)
  neon.setTransform([0, ridgeY + 0.6, dz - DD / 2])
  neon.sphere(0.36, { seg: 10, rings: 6 })
  pb.identity()

  // ── banyan + chú Cuội ──
  const bx = -4.6
  const bz = backZ + 1.5
  pb.pal = PAL.white
  pb.color = lin('#4b3a2e')
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3
    pb.identity()
    pb.tube(
      [
        [bx + Math.cos(a) * 0.6, 0, bz + Math.sin(a) * 0.5],
        [bx + Math.cos(a) * 0.25, 1.4, bz + Math.sin(a) * 0.2],
        [bx + Math.cos(a) * 0.4, 2.8, bz + Math.sin(a) * 0.3],
        [bx + Math.cos(a) * 1.8, 3.9, bz + Math.sin(a) * 1.3],
      ],
      (t) => lerp(0.32, 0.1, t),
      { seg: 7 }
    )
  }
  // hanging aerial roots
  pb.color = lin('#5a4636')
  for (let i = 0; i < 26; i++) {
    const x = bx + (R() - 0.5) * 4.6
    const z = bz + (R() - 0.5) * 3
    const top = 3.6 + R() * 0.6
    const len = 1.4 + R() * 2
    pb.identity()
    pb.tube(
      [
        [x, top, z],
        [x + (R() - 0.5) * 0.1, top - len * 0.5, z],
        [x + (R() - 0.5) * 0.15, top - len, z],
      ],
      0.018,
      { seg: 3 }
    )
  }
  for (let i = 0; i < 16; i++) {
    const a = R() * Math.PI * 2
    const r = Math.sqrt(R()) * 2.6
    blob(leaf, R, [bx + Math.cos(a) * r, 4.3 + R() * 1.1, bz + Math.sin(a) * r * 0.75], 0.8 + R() * 0.4, lin(['#2e5d34', '#3a6e3d', '#24502c'][i % 3]), 9)
  }
  // chú Cuội: a little seated figure in brown, with a conical hat
  const cx = bx + 0.9
  const cz = bz + 0.7
  pb.color = lin('#7a5a3a')
  pb.setTransform([cx, 0.45, cz], [0, 0, 0], [1, 1.15, 0.85])
  pb.sphere(0.24, { seg: 10, rings: 7 })
  pb.color = lin('#e0a686')
  pb.setTransform([cx, 0.82, cz])
  pb.sphere(0.13, { seg: 10, rings: 7 })
  pb.color = lin('#d9c08a')
  pb.setTransform([cx, 0.9, cz])
  pb.cylinder(0.26, 0.01, 0.17, { seg: 12, capBottom: true })
  pb.color = lin('#7a5a3a')
  pb.setTransform([cx, 0.18, cz + 0.2], [80, 0, 0])
  pb.box(0.36, 0.32, 0.14)

  // ── star lanterns on poles ──
  const starLantern = (x: number, y: number, z: number, s: number, c: string) => {
    const sp = starPath(0.32 * s)
    lamp.color = hdr(c, 2)
    lamp.setTransform([x, y, z])
    const i0 = lamp.vcount
    for (const [px, py] of sp) {
      lamp.v(px, py, 0.06 * s, 0, 0, 1, 0, 0)
      lamp.v(px, py, -0.06 * s, 0, 0, -1, 0, 0)
    }
    const ci = lamp.v(0, 0, 0.14 * s, 0, 0, 1, 0, 0)
    const cb = lamp.v(0, 0, -0.14 * s, 0, 0, -1, 0, 0)
    for (let i = 0; i < sp.length - 1; i++) {
      lamp.tri(ci, i0 + i * 2, i0 + (i + 1) * 2)
      lamp.tri(cb, i0 + (i + 1) * 2 + 1, i0 + i * 2 + 1)
    }
    lamp.identity()
  }
  for (const [x, z, c] of [
    [-3.4, -4.5, '#ff4a3a'],
    [3.4, -5.5, '#ffd23f'],
    [3.2, backZ + 1.2, '#ff7a3a'],
  ] as [number, number, string][]) {
    pb.pal = PAL.white
    pb.color = lin('#c9a86a')
    pb.identity()
    pb.tube(
      [
        [x, 0, z],
        [x + 0.05, 1.8, z],
        [x + 0.25, 2.9, z],
        [x + 0.55, 3.25, z],
      ],
      0.025,
      { seg: 4 }
    )
    starLantern(x + 0.55, 2.85, z, 1.1, c)
    lanterns.push([x + 0.55, 2.6, z])
  }

  // ── mâm cỗ ──
  const mx = 3.0
  const mz = -8.4
  pb.color = lin('#6b2a1a')
  pb.setTransform([mx, 0.62, mz])
  pb.box(1.3, 0.06, 0.8)
  for (const [sx, sz] of [
    [-0.55, -0.32],
    [0.55, -0.32],
    [-0.55, 0.32],
    [0.55, 0.32],
  ]) {
    pb.setTransform([mx + sx, 0, mz + sz])
    pb.box(0.06, 0.62, 0.06)
  }
  pb.color = lin('#e8b04a')
  pb.setTransform([mx, 0.66, mz])
  pb.cylinder(0.32, 0.26, 0.05, { seg: 16, capTop: true })
  pb.pal = PAL.item
  pb.color = lin('#a3c94a')
  pb.setTransform([mx, 0.86, mz], [0, 0, 0], [1, 0.9, 1])
  pb.sphere(0.17, { seg: 12, rings: 8 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    pb.color = lin(['#f97316', '#dc2626', '#facc15', '#84cc16'][i % 4])
    pb.setTransform([mx + Math.cos(a) * 0.22, 0.74, mz + Math.sin(a) * 0.22])
    pb.sphere(0.06, { seg: 8, rings: 5 })
  }
  for (const [ox, oz] of [
    [-0.45, 0.15],
    [0.45, -0.1],
    [0.42, 0.22],
  ]) {
    pb.color = lin('#c2863e')
    pb.setTransform([mx + ox, 0.65, mz + oz])
    pb.cylinder(0.1, 0.1, 0.07, { seg: 12, capTop: true })
  }

  // ── overhead silk lanterns + light string ──
  festoon(pb, neon, [-4, 3.9, -5], [4, 3.9, -5], 0.6, [hdr('#fde68a', 2.6), hdr('#fb923c', 2.6), hdr('#f87171', 2.6)], 0.4)
  const lanternCols = ['#ff3b1f', '#ffb020', '#ff5a8a', '#ff3b1f']
  ;[-3, -1, 1, 3].forEach((x, i) => {
    silkLantern(pb, lamp, x, 3.95, -7.5, 0.95, hdr(lanternCols[i], 2.2), 0.4)
    lanterns.push([x, 3.4, -7.5])
  })

  // far tree line + hills under the moon
  const hb = new MeshBuilder()
  ridges(hb, [
    [180, 40, lin('#2a3350'), 1.1],
    [90, 16, lin('#1b2236'), 2.4],
  ], -4)
  k.add('ridges', hb, k.props('ridges', 0), { shadows: false, receive: false })

  k.add('props', pb, k.props('props'))
  k.add('roof', roof, k.pbr('dinh-roof', ctx.tex.roof, { tiling: 1, bumpiness: 0.8 }), { tangents: true })
  k.add('banyan', leaf, k.pbr('banyan', ctx.tex.grass, { tiling: 1.3, bumpiness: 0.6 }))
  k.add('lamps', lamp, k.glow('lamps', true, 0.45, { fog: true }), { shadows: false })
  k.add('bulbs', neon, k.glow('bulbs', false, 1, { fog: true }), { shadows: false })
  k.pools(lanterns.map(([x, , z]) => ({ x, z, r: 1.5 })), [1, 0.6, 0.3], 0.45)
  k.pointLight([0, 2.5, dz + 1], [1, 0.65, 0.35], 7, 1.6)
  k.pointLight([0, 3.4, -7], [1, 0.55, 0.3], 6, 1.2)

  // ── the lantern parade: children (small capsules) walking a loop, each with a glowing star ──
  const kids = 7
  let t = 0
  return {
    root: k.root,
    lanterns,
    setLanternGlow: (v) => k.setLanternGlow(v),
    update(dt, wind, reduced) {
      t += dt * (reduced ? 0.3 : 1)
      k.update(dt, wind, reduced)
      for (let i = 0; i < kids; i++) {
        const ph = t * 0.06 + i / kids
        const a = ph * Math.PI * 2
        const x = Math.cos(a) * 5.4
        const z = backZ - 1.2 + Math.sin(a) * 1.1
        const bob = Math.abs(Math.sin(t * 4 + i)) * 0.04
        // body (soft dark silhouette) and head
        ctx.solid.quad(x, 0.45 + bob, z, 0.16, 0.36, 'dot', 0.12, 0.08, 0.1)
        ctx.solid.quad(x, 0.88 + bob, z, 0.1, 0.1, 'dot', 0.18, 0.12, 0.1)
        // stick + lantern
        ctx.solid.segment(x + 0.08, 0.7 + bob, z, x + 0.28, 1.35, z, 0.008, 0.6, 0.45, 0.25)
        const c = i % 3
        const g = 0.8 + 0.2 * Math.sin(t * 3 + i)
        ctx.fx.quad(x + 0.32, 1.22, z, 0.13, 0.13, 'star', (c === 1 ? 2.6 : 3) * g, (c === 0 ? 0.6 : c === 1 ? 2.2 : 1.2) * g, 0.3 * g)
        ctx.fx.quad(x + 0.32, 1.22, z, 0.42, 0.42, 'dot', 0.5 * g, 0.25 * g, 0.08 * g)
      }
    },
    destroy: () => k.destroy(),
  }
}
