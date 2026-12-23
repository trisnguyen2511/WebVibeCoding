// "Thầy Giám Thị" — the exam proctor: a navy suit over a white shirt, a red
// tie that swings on the scarf chain, a pen and handkerchief in the breast
// pocket, polished shoes, neat side-parted hair, a moustache and big square
// glasses whose lenses glare, and a clipboard of exam papers in his hand.

import type * as pc from 'playcanvas'
import { MeshBuilder, V2, V3 } from '../geo'
import { arm, bakeAO, chainBone, flatUv, hairCap, humanHead, legBone, paint, ribbon, roundBox, shoe, stroke, torsoBone, torus } from './kit'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildProctor(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 1.0,
    spine: 1.18,
    chest: 1.38,
    neck: 1.6,
    sh: [-0.25, 1.48, 0],
    el: [-0.31, 1.19, 0.04],
    ha: [-0.33, 0.95, 0.13],
    hemY: 0.55,
    hemR: 0.1,
    sc: [
      [0, 1.5, 0.215],
      [0, 1.38, 0.245],
      [0, 1.24, 0.26],
    ],
    scParent: 'chest',
  })
  const mb = new MeshBuilder()

  // trousers + shoes
  mb.identity()
  mb.bone = legBone(0.95, 0.6)
  for (const sx of [-1, 1]) {
    mb.identity()
    paint(mb, 'suitDark')
    mb.tube(
      [
        [sx * 0.11, 1.0, 0],
        [sx * 0.115, 0.55, 0.0],
        [sx * 0.115, 0.08, 0.01],
      ],
      (t) => 0.095 - t * 0.02,
      { seg: 12 }
    )
    shoe(mb, sx * 0.12, 0.08, 'shoe', 1.05)
  }

  // jacket
  mb.identity()
  mb.bone = torsoBone(bones)
  const jacket: V2[] = [
    [0.255, 0.8],
    [0.25, 0.95],
    [0.255, 1.1],
    [0.27, 1.28],
    [0.265, 1.42],
    [0.2, 1.52],
    [0.09, 1.57],
  ]
  paint(mb, 'suit')
  mb.lathe(jacket, { seg: 36, ellipse: [1, 0.78] })
  // shirt V + lapels
  const rAt = (y: number) => {
    for (let i = 0; i < jacket.length - 1; i++) if (y >= jacket[i][1] && y <= jacket[i + 1][1]) return jacket[i][0] + ((jacket[i + 1][0] - jacket[i][0]) * (y - jacket[i][1])) / (jacket[i + 1][1] - jacket[i][1])
    return 0.2
  }
  const vPt = (u: number, v: number, inset: number): V3 => {
    const y = 1.16 + v * 0.38
    const hw = 0.012 + 0.12 * v
    const x = (u - 0.5) * 2 * hw
    const R = rAt(y) + inset
    return [x, y, Math.sqrt(Math.max(0, R * R - x * x)) * 0.78 + 0.004]
  }
  paint(mb, 'shirt')
  mb.grid(4, 6, (u, v) => vPt(u, v, 0.004))
  paint(mb, 'suitDark')
  for (const sx of [-1, 1]) {
    const pts: V3[] = []
    for (let i = 0; i <= 6; i++) pts.push(vPt(sx < 0 ? 0 : 1, i / 6, 0.012))
    mb.identity()
    mb.tube(pts, 0.012, { seg: 5 })
  }
  paint(mb, 'black')
  for (const y of [1.08, 0.96]) {
    mb.setTransform([0.01, y, rAt(y) * 0.78 + 0.008], [0, 0, 0], [1, 1, 0.5])
    mb.sphere(0.015, { seg: 8, rings: 5 })
  }
  // breast pocket: handkerchief + red pen
  paint(mb, 'suitDark')
  mb.setTransform([0.13, 1.33, 0.205], [-6, 22, 0])
  mb.box(0.08, 0.012, 0.02)
  paint(mb, 'shirt')
  mb.setTransform([0.115, 1.355, 0.2], [-6, 22, 10], [1, 1, 0.4])
  mb.sphere(0.022, { seg: 6, rings: 4 })
  paint(mb, 'tie')
  mb.setTransform([0.15, 1.36, 0.203], [-6, 22, 0])
  mb.cylinder(0.008, 0.008, 0.07, { seg: 6, capTop: true })
  // collar
  paint(mb, 'shirt')
  mb.setTransform([0, 1.55, 0.005], [0, 0, 0], [1, 1, 0.9])
  torus(mb, 0.085, 0.022, 20, 5)

  // tie on the chain
  const sc: V3[] = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  mb.bone = chainBone(bones, B.chest)
  paint(mb, 'tie')
  mb.setTransform([0, 1.525, 0.205], [0, 0, 0], [1, 0.9, 0.7])
  mb.sphere(0.024, { seg: 8, rings: 5 })
  ribbon(mb, [[0, 1.51, 0.215], sc[1], sc[2], [0, sc[2][1] - 0.05, sc[2][2]]], (t) => (t < 0.85 ? 0.04 + t * 0.03 : 0.065 * (1 - (t - 0.85) / 0.15) + 0.004), [1, 0, 0], 8)

  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'suit', cuff: 'shirt', r: [0.072, 0.064, 0.058], hand: 'hand', handCell: 'skinWarm', seg: 12 })
  // clipboard
  const ha = bones[B.haR][2]
  const CB: V3 = [ha[0] + 0.02, ha[1] - 0.1, ha[2] + 0.06]
  mb.bone = one(B.haR)
  paint(mb, 'clipboard')
  mb.setTransform(CB, [8, -70, 0])
  mb.box(0.2, 0.27, 0.012, 0.3)
  paint(mb, 'paper')
  mb.setTransform([CB[0] + 0.008, CB[1] - 0.01, CB[2]], [8, -70, 0])
  mb.box(0.17, 0.23, 0.016, 0.3)
  paint(mb, 'silver')
  mb.setTransform([CB[0], CB[1] + 0.13, CB[2]], [8, -70, 0])
  mb.box(0.07, 0.03, 0.022)
  paint(mb, 'ink')
  for (let i = 0; i < 4; i++) {
    mb.setTransform([CB[0] + 0.01, CB[1] + 0.06 - i * 0.045, CB[2]], [8, -70, 0])
    mb.box(0.12, 0.008, 0.018)
  }

  // head: side-parted hair, moustache, glaring square glasses
  mb.bone = one(B.head)
  const HY = 1.75
  humanHead(mb, { y: HY, r: 0.125, skin: 'skinWarm', noEyes: true, brow: 'hairDark', browTilt: 16, lips: 'mouth', smile: -0.05 })
  const hv0 = mb.vcount
  hairCap(mb, [0, HY + 0.012, -0.008], 0.134, 'hairDark', -0.4, -42, [1.0, 1.0, 1.02])
  paint(mb, 'hairDark')
  mb.setTransform([0.035, HY + 0.11, 0.06], [0, 0, -22], [1.6, 0.5, 0.9])
  mb.sphere(0.05, { seg: 10, rings: 6 })
  // moustache
  for (const sx of [-1, 1])
    stroke(
      mb,
      [
        [sx * 0.005, HY - 0.035, 0.128],
        [sx * 0.035, HY - 0.042, 0.122],
        [sx * 0.06, HY - 0.058, 0.108],
      ],
      0.013,
      0.007,
      6
    )
  // glasses
  for (const sx of [-1, 1]) {
    paint(mb, 'frame')
    mb.setTransform([sx * 0.048, HY + 0.018, 0.113], [0, sx * 10, 0])
    roundBox(mb, 0.078, 0.062, 0.01, 0.25, 4, 14)
    paint(mb, 'lens')
    mb.setTransform([sx * 0.048, HY + 0.018, 0.119], [0, sx * 10, 0])
    roundBox(mb, 0.064, 0.048, 0.008, 0.25, 4, 14)
    paint(mb, 'glint')
    mb.setTransform([sx * 0.048 - 0.016, HY + 0.03, 0.124], [0, sx * 10, -35], [1, 0.3, 0.3])
    mb.sphere(0.012, { seg: 6, rings: 4 })
    paint(mb, 'frame')
    mb.setTransform([sx * 0.11, HY + 0.02, 0.04], [0, sx * 80, 0])
    mb.box(0.13, 0.008, 0.006)
  }
  paint(mb, 'frame')
  mb.setTransform([0, HY + 0.025, 0.121])
  mb.box(0.03, 0.008, 0.008)
  flatUv(mb, hv0)

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.5 && p[1] < 1.62 && r < 0.14) ao *= 0.7
    if (p[1] > 0.74 && p[1] < 0.84 && r < 0.2) ao *= 0.7
    if (n[1] < -0.5 && p[1] > 1.7) ao *= 0.82
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: CB, orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.25, sway: 0.8, arms: 0.9, hem: 0.5, scarf: 0.7 }, extras: [], top: 1.92, atlas: 'opp' }
}
