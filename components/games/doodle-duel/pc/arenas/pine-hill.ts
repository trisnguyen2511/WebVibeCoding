// "Đồi Thông" — a misty highland pine hill: a wooden lookout deck with a
// railing, hydrangea bushes (blue / violet / pink) along it, a small wooden
// gazebo with a red roof behind the opponent, a carpet of pine needles, ranks
// of pines stepping back into the haze, rolling blue-green hills and a slow
// mist band drifting across the valley.

import { MeshBuilder, V3, lerp, smooth } from '../geo'
import { PAL } from '../mats'
import type { PcContext } from '../types'
import { ArenaBuildOpts, ArenaSet, Kit, aoNear, blob, ground, lin, pine, ridges } from './kit'

export function buildPineHill(ctx: PcContext, opts: ArenaBuildOpts): ArenaSet {
  const k = new Kit(ctx, 'pine-hill', 41)
  const R = k.R
  const W = opts.colX + 1.2
  const backZ = Math.max(opts.endZ + 6, -14)

  // ── forest floor (needles) around and beyond the deck ──
  const gb = new MeshBuilder()
  ground(gb, -30, 30, -60, 4, 1.2, 3, (x, z) => aoNear(x, z, 0, backZ - 3, 3, 0.8), [0.9, 1, 0.85, 1], (x, z) => {
    const d = Math.max(0, -z + backZ) + Math.max(0, Math.abs(x) - W - 1) * 0.8
    return -0.25 - d * 0.05 + Math.sin(x * 0.3 + z * 0.2) * 0.25 * smooth(2, 10, d)
  })
  k.add('needles', gb, k.pbr('needles', opts.tex.needles, { fallback: ctx.tex.grass, tiling: 1, bumpiness: 0.9 }), { shadows: false, tangents: true })

  // ── the wooden deck ──
  const db = new MeshBuilder()
  ground(db, -W, W, backZ, 3.5, 0.5, 1.4, (x, z) => {
    let ao = lerp(0.6, 1, smooth(0, 0.6, W - Math.abs(x)))
    ao *= aoNear(x, z, 0, backZ + 0.8, 2.6, 0.7)
    return ao
  }, lin('#c99a6a'))
  // deck skirt boards (seen past the rails)
  db.color = lin('#8a5a36')
  for (const s of [-1, 1]) {
    db.setTransform([s * W, -0.15, (backZ + 3.5) / 2])
    db.box(0.08, 0.3, 3.5 - backZ, 1)
  }
  db.setTransform([0, -0.15, backZ])
  db.box(2 * W, 0.3, 0.08, 1)
  db.color = [1, 1, 1, 1]
  db.identity()
  k.add('deck', db, k.pbr('deck', ctx.tex.wood, { tiling: 1, bumpiness: 0.8 }), { shadows: false, tangents: true })

  // ── railing, gazebo, props ──
  const pb = new MeshBuilder()
  pb.pal = PAL.white
  const rail = lin('#7c5637')
  const post = lin('#6b4a2f')
  for (let z = 3; z >= backZ; z -= 1.5)
    for (const s of [-1, 1]) {
      pb.color = post
      pb.setTransform([s * W, 0.5, z])
      pb.box(0.1, 1, 0.1)
    }
  for (let x = -W; x <= W + 0.01; x += (2 * W) / 6) {
    pb.color = post
    pb.setTransform([x, 0.5, backZ])
    pb.box(0.1, 1, 0.1)
  }
  pb.color = rail
  for (const s of [-1, 1]) {
    pb.setTransform([s * W, 0.98, (3 + backZ) / 2])
    pb.box(0.12, 0.07, 3 - backZ)
    pb.setTransform([s * W, 0.55, (3 + backZ) / 2])
    pb.box(0.05, 0.05, 3 - backZ)
  }
  pb.setTransform([0, 0.98, backZ])
  pb.box(2 * W, 0.07, 0.12)
  pb.setTransform([0, 0.55, backZ])
  pb.box(2 * W, 0.05, 0.05)
  // gazebo (behind the back rail, down the slope a little)
  const gz = backZ - 2.6
  const gy = -0.4
  pb.color = lin('#5b3b22')
  for (const [x, z] of [
    [-1.7, gz - 1.2],
    [1.7, gz - 1.2],
    [-1.7, gz + 1.2],
    [1.7, gz + 1.2],
  ]) {
    pb.setTransform([x, gy, z])
    pb.cylinder(0.09, 0.09, 3.1, { seg: 8 })
  }
  pb.color = lin('#a47148')
  pb.setTransform([0, gy + 0.1, gz])
  pb.box(3.8, 0.2, 2.8)
  pb.color = lin('#6b4a2f')
  pb.setTransform([0, gy + 3.05, gz])
  pb.box(3.7, 0.16, 2.7)
  // red pyramid roof with flared eaves
  pb.color = lin('#8f2020')
  pb.setTransform([0, gy + 3.1, gz], [0, 45, 0])
  pb.lathe(
    [
      [3.0, 0],
      [2.75, 0.1],
      [1.5, 0.55],
      [0.05, 1.15],
    ],
    { seg: 4, capBottom: true }
  )
  pb.color = lin('#d6a64a')
  pb.setTransform([0, gy + 4.2, gz])
  pb.sphere(0.12, { seg: 8, rings: 5 })
  // a bench in the gazebo
  pb.color = lin('#7c5637')
  pb.setTransform([0, gy + 0.65, gz - 0.9])
  pb.box(2.4, 0.06, 0.4)
  pb.identity()

  // ── hydrangeas along the rails, pines all around ──
  const leaf = new MeshBuilder()
  const cols = [lin('#93c5fd'), lin('#c4b5fd'), lin('#f9a8d4'), lin('#a5b4fc')]
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1
    const x = s * (W + 0.55)
    const z = 1.6 - Math.floor(i / 2) * 2.4
    blob(leaf, R, [x, 0.3, z], 0.45, lin('#3b6e45'), 9, 0.75)
    for (let q = 0; q < 5; q++) {
      const a = q * 1.3 + R()
      blob(leaf, R, [x + Math.cos(a) * 0.28, 0.48 + R() * 0.15, z + Math.sin(a) * 0.28], 0.15 + R() * 0.04, [cols[(i + q) % 4][0] * 1.3, cols[(i + q) % 4][1] * 1.3, cols[(i + q) % 4][2] * 1.3, 1], 7, 0.9)
    }
  }
  const needles = new MeshBuilder()
  const trees: [number, number, number][] = []
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? 1 : -1
    const z = 2 - Math.floor(i / 2) * 2.2 - R() * 1.2
    const x = side * (W + 2.2 + R() * 3.5 + Math.max(0, -z - 12) * 0.25)
    trees.push([x, z, 6 + R() * 4])
  }
  for (let i = 0; i < (k.low ? 10 : 26); i++) {
    const x = (R() - 0.5) * 40
    const z = backZ - 6 - R() * 26
    if (Math.abs(x) < 2.6 && z > backZ - 10) continue
    trees.push([x, z, 7 + R() * 5])
  }
  for (const [x, z, h] of trees) {
    const y = -0.25 - Math.max(0, -z + backZ) * 0.05
    const from = pb.vcount
    const nf = needles.vcount
    pine(pb, needles, R, x, z, h, lin('#2f5a3c'))
    for (let v = from; v < pb.vcount; v++) pb.p[v * 3 + 1] += y
    for (let v = nf; v < needles.vcount; v++) needles.p[v * 3 + 1] += y
  }
  k.add('props', pb, k.props('props'))
  k.add('hydrangeas', leaf, k.pbr('hydrangea', ctx.tex.grass, { tiling: 1.5, bumpiness: 0.6 }))
  k.add('pines', needles, k.pbr('pine', ctx.tex.grass, { tiling: 1, bumpiness: 0.8 }))

  // ── hills: three hazed ranges ──
  const hb = new MeshBuilder()
  ridges(
    hb,
    [
      [220, 70, lin('#8fa6a8'), 1.3],
      [140, 48, lin('#6f8c84'), 2.1],
      [80, 26, lin('#4f6e5c'), 0.4],
    ],
    -8
  )
  const hillMat = k.props('hills', 0)
  k.add('hills', hb, hillMat, { shadows: false, receive: false })

  // ── mist band drifting across the valley ──
  const mist = k.mist('mist', [
    { x: -30, y: 3, z: -38, w: 70, h: 9 },
    { x: 34, y: 5, z: -46, w: 80, h: 11 },
    { x: 0, y: 1.2, z: -24, w: 50, h: 5 },
  ], [0.9, 0.93, 0.96], 0.9)

  let t = 0
  return {
    root: k.root,
    lanterns: [] as V3[],
    setLanternGlow: (v) => k.setLanternGlow(v),
    update(dt, wind, reduced) {
      t += dt
      k.update(dt, wind, reduced)
      if (mist && !reduced) mist.e.setLocalPosition(Math.sin(t * 0.05) * 6, 0, 0)
    },
    destroy: () => k.destroy(),
  }
}
