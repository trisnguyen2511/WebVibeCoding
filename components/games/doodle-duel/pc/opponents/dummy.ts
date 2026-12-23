// Practice dummy (Luyện tập): a straw-stuffed burlap training dummy on a wooden
// post with a cross-plank base, rope ties, a red-and-cream target painted on
// its chest, a stitched patch, straw hands and hair, a burlap head with button
// eyes and a stitched grin, and a red rag headband whose tails flap on the
// scarf chain. It is fixed to its post: it doesn't bob, it rocks when hit.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3, smooth } from '../geo'
import { arm, bakeAO, chainBone, eye, flatUv, mix3, mouthLine, paint, ribbon, torsoBone, torus } from './kit'
import { OppCell } from './opp-palette'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one, two } from './rig'

export function buildDummy(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 1.0,
    spine: 1.18,
    chest: 1.38,
    neck: 1.58,
    sh: [-0.28, 1.45, 0],
    el: [-0.43, 1.28, 0.03],
    ha: [-0.53, 1.08, 0.08],
    hemY: 0.6,
    hemR: 0.1,
    sc: [
      [0.02, 1.8, -0.17],
      [0.05, 1.68, -0.26],
      [0.08, 1.56, -0.32],
    ],
    scParent: 'head',
  })
  const mb = new MeshBuilder()

  // cross-plank base + post
  mb.bone = one(B.root)
  paint(mb, 'postDark')
  for (const ry of [45, -45]) {
    mb.setTransform([0, 0.04, 0], [0, ry, 0])
    mb.box(0.75, 0.07, 0.12, 0.5)
  }
  paint(mb, 'post')
  mb.setTransform([0, 0.1, 0])
  mb.box(0.18, 0.1, 0.18, 0.5)
  mb.identity()
  mb.bone = (p) => two(B.root, B.hips, smooth(0.5, 1.0, p.y))
  mb.lathe(
    [
      [0.05, 0.12],
      [0.048, 0.55],
      [0.045, 1.0],
    ],
    { seg: 12, tile: 0.4 }
  )
  paint(mb, 'rope')
  mb.setTransform([0, 0.32, 0])
  torus(mb, 0.052, 0.012, 14, 5)

  // burlap sack torso
  mb.identity()
  mb.bone = torsoBone(bones)
  const lump = (a: number, t: number) => 1 + 0.03 * Math.sin(a * 7 + t * 11) + 0.02 * Math.sin(a * 15 + 2)
  paint(mb, 'burlap')
  mb.lathe(
    [
      [0.1, 0.9],
      [0.22, 0.97],
      [0.285, 1.1],
      [0.295, 1.26],
      [0.27, 1.42],
      [0.17, 1.52],
      [0.1, 1.57],
    ],
    { seg: 32, ellipse: [1, 0.85], wobble: lump, tile: 0.3 }
  )
  // straw skirt poking out of the bottom tie
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    paint(mb, i % 2 ? 'strawDark' : 'straw')
    mb.setTransform([Math.sin(a) * 0.08, 0.93, Math.cos(a) * 0.07], [Math.cos(a) * 155, 0, -Math.sin(a) * 155])
    mb.lathe(
      [
        [0.016, 0],
        [0.002, 0.13 + (i % 3) * 0.03],
      ],
      { seg: 4 }
    )
  }
  paint(mb, 'rope')
  mb.setTransform([0, 0.95, 0], [0, 0, 0], [1, 1, 0.9])
  torus(mb, 0.18, 0.02, 24, 5)
  mb.setTransform([0, 1.5, 0], [0, 0, 0], [1, 1, 0.9])
  torus(mb, 0.17, 0.02, 24, 5)
  // painted target on the chest
  const tgt: [number, OppCell][] = [
    [0.17, 'targetCream'],
    [0.13, 'targetRed'],
    [0.088, 'targetCream'],
    [0.048, 'targetRed'],
  ]
  tgt.forEach(([r, c], i) => {
    paint(mb, c)
    mb.setTransform([0, 1.24, 0.235 + i * 0.006], [82, 0, 0])
    mb.cylinder(r, r, 0.012, { seg: 28, capTop: true })
  })
  // stitched patch
  paint(mb, 'burlapDark')
  mb.setTransform([-0.19, 1.06, 0.18], [0, -40, 12])
  mb.box(0.1, 0.09, 0.02, 0.3)
  paint(mb, 'stitch')
  for (let i = 0; i < 4; i++) {
    mb.setTransform([-0.19 + (i - 1.5) * 0.019, 1.105, 0.19], [0, -40, 12])
    mb.box(0.004, 0.02, 0.01)
  }

  // stuffed arms with straw hands
  for (const side of ['R', 'L'] as const) {
    arm(mb, bones, side, { cell: 'burlap', cuff: 'rope', r: [0.075, 0.068, 0.062], hand: 'stick', handCell: 'straw', handScale: 1.4, seg: 10 })
    const ha = bones[side === 'R' ? B.haR : B.haL][2]
    const sx = side === 'R' ? -1 : 1
    paint(mb, 'strawDark')
    mb.identity()
    for (let k = 0; k < 3; k++)
      mb.tube(
        [
          [ha[0], ha[1] + 0.02, ha[2] + (k - 1) * 0.02],
          [ha[0] + sx * 0.06, ha[1] - 0.07, ha[2] + (k - 1) * 0.035],
        ],
        (t) => 0.008 * (1 - t * 0.6),
        { seg: 4 }
      )
  }

  // burlap head: button eyes, stitched grin + brows, straw hair
  const headV0 = mb.vcount
  mb.bone = one(B.head)
  const HY = 1.76
  paint(mb, 'burlap')
  mb.setTransform([0, HY, 0.01], [0, 0, 0], [1, 1.04, 0.98])
  mb.sphere(0.175, { seg: 22, rings: 13, wobble: (a, t) => 1 + 0.03 * Math.sin(a * 6 + t * 9) })
  paint(mb, 'rope')
  mb.setTransform([0, HY - 0.16, 0])
  torus(mb, 0.085, 0.022, 18, 5)
  for (const sx of [-1, 1]) {
    eye(mb, [sx * 0.062, HY + 0.02, 0.158], 0.026, sx * 20, { glow: 'black', shape: [1, 1] })
    paint(mb, 'stitch')
    mb.identity()
    mb.tube(
      [
        [sx * 0.03, HY + 0.07, 0.165],
        [sx * 0.065, HY + 0.085, 0.158],
        [sx * 0.1, HY + 0.075, 0.142],
      ],
      0.005,
      { seg: 4 }
    )
  }
  paint(mb, 'stitch')
  mouthLine(mb, [0, HY - 0.07, 0.168], 0.12, 0.03, 0.005, 0.17)
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.026
    mb.setTransform([x, HY - 0.07 - (1 - (i / 2.6) ** 2) * 0.03 + 0.03, 0.17 - Math.abs(i) * 0.008], [0, i * -9, 0])
    mb.box(0.004, 0.028, 0.008)
  }
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2
    paint(mb, i % 2 ? 'strawDark' : 'straw')
    mb.setTransform([Math.sin(a) * 0.06, HY + 0.15, Math.cos(a) * 0.05 - 0.02], [Math.cos(a) * 28 - 8, 0, -Math.sin(a) * 28])
    mb.lathe(
      [
        [0.014, 0],
        [0.002, 0.11 + (i % 3) * 0.03],
      ],
      { seg: 4 }
    )
  }
  flatUv(mb, headV0)
  // red rag headband + knot, tails on the scarf chain
  paint(mb, 'rag')
  mb.setTransform([0, HY + 0.06, 0.0], [-8, 0, 3], [1, 0.6, 0.98])
  torus(mb, 0.172, 0.03, 28, 6)
  mb.setTransform([0.01, HY + 0.05, -0.17], [0, 0, 0], [1.2, 1, 0.8])
  mb.sphere(0.04, { seg: 10, rings: 6 })
  const sc: V3[] = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  mb.bone = chainBone(bones, B.head)
  for (const off of [-0.035, 0.035]) {
    const pts: V3[] = [
      [0.01 + off * 0.3, HY + 0.05, -0.18],
      mix3(sc[0], sc[1], 0.5),
      sc[1],
      [sc[2][0] + off, sc[2][1], sc[2][2]],
    ].map((p, i): V3 => [p[0] + off * i * 0.6, p[1], p[2]])
    ribbon(mb, pts, (t) => 0.06 * (1 - t * 0.35), [1, 0, 0], 8)
  }

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.48 && p[1] < 1.62 && r < 0.18) ao *= 0.7
    if (p[1] > 0.88 && p[1] < 1.0 && r < 0.2) ao *= 0.72
    if (p[1] < 0.15) ao *= 0.85
    return n[1] < -0.5 ? ao * 0.9 : ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: bones[B.haR][2], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0, sway: 0.3, arms: 0.55, hem: 0, scarf: 1, wobble: 1 }, extras: [], top: 2.05, atlas: 'opp' }
}
