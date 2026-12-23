// "Nữ Hoàng Tuyết" — the snow queen: a navy gown flaring to an ice-blue hem
// set with crystal shards, a silver belt, a white fur shawl and a fan of
// glowing ice shards behind her neck; pale skin, ice-blue eyes, frosted lips,
// an ice crown, long white hair that sways on the scarf chain, and a silver
// scepter topped with a glowing crystal.

import type * as pc from 'playcanvas'
import { MeshBuilder, V2, V3 } from '../geo'
import { arm, bakeAO, cape, hairCap, humanHead, latheBands, paint, skirtBone, torsoBone, torus } from './kit'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildSnowQueen(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 1.0,
    spine: 1.18,
    chest: 1.38,
    neck: 1.6,
    sh: [-0.22, 1.48, 0],
    el: [-0.29, 1.2, 0.04],
    ha: [-0.31, 0.97, 0.13],
    hemY: 0.5,
    hemR: 0.14,
    sc: [
      [0, 1.72, -0.14],
      [0, 1.46, -0.2],
      [0, 1.16, -0.22],
    ],
    scParent: 'head',
  })
  const mb = new MeshBuilder()

  // gown
  const torso = torsoBone(bones)
  const skirt = skirtBone(1.0, 0.02)
  mb.identity()
  mb.bone = (p) => (p.y > 1.0 ? torso(p) : skirt(p))
  const swirl = (a: number, t: number) => 1 + 0.05 * Math.sin(a * 6 + t * 3) * Math.max(0, 0.6 - t)
  const gown: V2[] = [
    [0.47, 0.0],
    [0.47, 0.03],
    [0.43, 0.14],
    [0.34, 0.45],
    [0.25, 0.85],
    [0.21, 1.0],
    [0.235, 1.2],
    [0.235, 1.36],
    [0.17, 1.47],
    [0.08, 1.54],
  ]
  latheBands(mb, gown, (_t, i) => (i < 2 ? 'gownIce' : i < 3 ? 'iceDeep' : 'gown'), { seg: 40, ellipse: [1, 0.86], wobble: swirl })
  {
    const v0 = mb.vcount
    paint(mb, 'gownDeep')
    mb.lathe(
      [
        [0.46, 0.005],
        [0.42, 0.14],
      ],
      { seg: 40, ellipse: [1, 0.86], wobble: swirl, flip: true }
    )
    mb.flipNormals(v0)
  }
  // crystal shards on the hem
  paint(mb, 'ice')
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13
    const r = 0.45 * swirl(a, 0.05)
    mb.setTransform([Math.sin(a) * r, 0.04, Math.cos(a) * r * 0.86], [Math.cos(a) * 25, 0, -Math.sin(a) * 25])
    mb.lathe(
      [
        [0.03, 0],
        [0.002, 0.11 + (i % 3) * 0.04],
      ],
      { seg: 5 }
    )
  }
  // belt + gem
  paint(mb, 'silver')
  mb.setTransform([0, 1.0, 0], [0, 0, 0], [1, 1, 0.86])
  torus(mb, 0.215, 0.014, 32, 5)
  paint(mb, 'ice')
  mb.setTransform([0, 1.0, 0.19], [0, 0, 45], [1, 1, 0.5])
  mb.box(0.045, 0.045, 0.03)
  // fur shawl + ice collar behind the neck
  mb.bone = one(B.chest)
  paint(mb, 'furWhite')
  mb.setTransform([0, 1.48, -0.01], [0, 0, 0], [1, 1, 0.88])
  {
    const prof: V2[] = []
    for (let i = 0; i <= 8; i++) {
      const th = -Math.PI + (i / 8) * Math.PI * 2
      prof.push([0.2 + Math.cos(th) * 0.075, Math.sin(th) * 0.055])
    }
    mb.lathe(prof, { seg: 32, wobble: (a, t) => 1 + 0.05 * Math.sin(a * 15 + t * 7) })
  }
  paint(mb, 'ice')
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 - 1.2 + (i / 8) * 2.4
    const h = 0.12 + 0.1 * Math.cos((i / 8 - 0.5) * Math.PI)
    mb.setTransform([Math.cos(a) * 0.17, 1.5, Math.sin(a) * 0.15], [Math.sin(a) * -22, 0, Math.cos(a) * 22])
    mb.lathe(
      [
        [0.03, 0],
        [0.018, h * 0.6],
        [0.002, h],
      ],
      { seg: 5 }
    )
  }

  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'gown', cuff: 'furWhite', r: [0.055, 0.05, 0.065], hand: 'hand', handCell: 'skinPale', seg: 12 })
  // scepter
  const ha = bones[B.haR][2]
  const SX = ha[0] + 0.005
  const SZ = ha[2] + 0.015
  const ORB: V3 = [SX, ha[1] + 0.56, SZ]
  mb.bone = one(B.haR)
  paint(mb, 'silver')
  mb.setTransform([SX, ha[1] - 0.45, SZ])
  mb.cylinder(0.014, 0.012, 0.92, { seg: 8 })
  mb.setTransform([SX, ha[1] + 0.45, SZ])
  torus(mb, 0.03, 0.01, 12, 4)
  paint(mb, 'ice')
  mb.setTransform([SX, ha[1] + 0.47, SZ])
  mb.lathe(
    [
      [0.001, 0],
      [0.055, 0.09],
      [0.001, 0.24],
    ],
    { seg: 6 }
  )
  for (const sx of [-1, 1]) {
    mb.setTransform([SX + sx * 0.04, ha[1] + 0.5, SZ], [0, 0, sx * -35])
    mb.lathe(
      [
        [0.001, 0],
        [0.025, 0.04],
        [0.001, 0.11],
      ],
      { seg: 5 }
    )
  }

  // head: pale face, ice eyes, frosted lips
  mb.bone = one(B.head)
  const HY = 1.76
  humanHead(mb, { y: HY, r: 0.12, skin: 'skinPale', iris: 'irisIce', brow: 'hairIceShade', browTilt: 6, lid: 0.28, lips: 'lipBlue', smile: 0.02, lashes: true, scale: [0.92, 1.08, 0.96] })
  hairCap(mb, [0, HY + 0.012, -0.012], 0.132, 'hairIce', -0.6, -55, [0.98, 1.05, 1])
  // side locks
  paint(mb, 'hairIce')
  for (const sx of [-1, 1]) {
    mb.identity()
    mb.tube(
      [
        [sx * 0.11, HY + 0.02, -0.0],
        [sx * 0.135, HY - 0.1, 0.0],
        [sx * 0.15, HY - 0.24, 0.02],
      ],
      (t) => 0.035 * (1 - t * 0.5),
      { seg: 8 }
    )
  }
  // long hair down the back on the chain
  cape(
    mb,
    bones,
    [
      [0.12, 1.86],
      [0.15, 1.72],
      [0.17, 1.45],
      [0.19, 1.15],
      [0.17, 1.02],
    ],
    2.4,
    'hairIce',
    'hairIceShade',
    B.head,
    (a, t) => 1 + 0.06 * Math.sin(a * 10 + t * 4),
    [1, 0.75]
  )
  // ice crown
  mb.bone = one(B.head)
  paint(mb, 'silver')
  mb.setTransform([0, HY + 0.12, -0.01], [-10, 0, 0], [1, 1, 0.92])
  torus(mb, 0.115, 0.011, 28, 5)
  paint(mb, 'ice')
  for (let i = 0; i < 7; i++) {
    const a = Math.PI / 2 + (i - 3) * 0.42
    const h = i === 3 ? 0.2 : i % 2 ? 0.1 : 0.14
    mb.setTransform([Math.cos(a) * 0.112, HY + 0.13 + Math.sin(a) * 0.02, Math.sin(a) * 0.1 - 0.01], [-14, 0, -Math.cos(a) * 12])
    mb.lathe(
      [
        [0.022, 0],
        [0.012, h * 0.55],
        [0.001, h],
      ],
      { seg: 5 }
    )
  }

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.5 && p[1] < 1.62 && r < 0.14) ao *= 0.7
    if (p[1] < 0.15 && r < 0.42) ao *= 0.82
    if (n[1] < -0.5 && p[1] > 1.7) ao *= 0.8
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: ORB, orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.5, sway: 0.8, hem: 0.9, scarf: 0.6 }, extras: [], top: 2.12, atlas: 'opp' }
}
