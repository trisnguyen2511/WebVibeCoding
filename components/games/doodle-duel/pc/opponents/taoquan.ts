// "Táo Quân" — the Kitchen God on his yearly report: a plump red official's
// robe with gold trim, very wide sleeves and an embroidered chest square, a
// loose gold-and-jade belt with a tassel (on the scarf chain), the black
// winged cap, rosy cheeks, smiling eyes, a long thin moustache and goatee, an
// ivory tablet in his hand and a golden carp that swims round his head.

import type * as pc from 'playcanvas'
import { MeshBuilder, V2, V3 } from '../geo'
import { arm, bakeAO, chainBone, flatUv, humanHead, paint, roundBox, skirtBone, stroke, torsoBone, torus } from './kit'
import { B, CharModel, DEFAULT_PROFILE, ExtraBone, extrasOf, finishRig, makeBones, one } from './rig'

export function buildTaoQuan(device: pc.GraphicsDevice): CharModel {
  const CARP_C: V3 = [0, 1.98, 0]
  const extras: ExtraBone[] = [{ name: 'pet', parent: 'head', pos: [CARP_C[0] + 0.46, CARP_C[1], CARP_C[2]], anim: { kind: 'orbit', centre: CARP_C, rx: 0.46, rz: 0.34, speed: 1.3, hop: 0, bob: 0.05 } }]
  const bones = makeBones(
    {
      hips: 0.95,
      spine: 1.12,
      chest: 1.32,
      neck: 1.55,
      sh: [-0.28, 1.42, 0],
      el: [-0.37, 1.16, 0.06],
      ha: [-0.38, 0.93, 0.16],
      hemY: 0.48,
      hemR: 0.14,
      sc: [
        [0.16, 0.88, 0.36],
        [0.17, 0.75, 0.37],
        [0.18, 0.6, 0.37],
      ],
      scParent: 'hips',
    },
    extras
  )
  const PET = bones.length - 1
  const mb = new MeshBuilder()

  // plump official robe
  const torso = torsoBone(bones)
  const skirt = skirtBone(0.95, 0.02)
  mb.identity()
  mb.bone = (p) => (p.y > 0.95 ? torso(p) : skirt(p))
  const fold = (a: number, t: number) => 1 + 0.04 * Math.sin(a * 6 + 0.4) * Math.max(0, 1 - t * 1.8)
  const robe: V2[] = [
    [0.43, 0.0],
    [0.435, 0.03],
    [0.41, 0.25],
    [0.39, 0.6],
    [0.405, 0.85],
    [0.415, 1.02],
    [0.395, 1.2],
    [0.33, 1.38],
    [0.2, 1.48],
    [0.09, 1.53],
  ]
  paint(mb, 'official')
  mb.lathe(robe, { seg: 40, ellipse: [1, 0.88], wobble: fold })
  {
    const v0 = mb.vcount
    paint(mb, 'officialDeep')
    mb.lathe(
      [
        [0.425, 0.005],
        [0.405, 0.22],
      ],
      { seg: 40, ellipse: [1, 0.88], wobble: fold, flip: true }
    )
    mb.flipNormals(v0)
  }
  paint(mb, 'gold')
  mb.setTransform([0, 0.04, 0], [0, 0, 0], [1, 1, 0.88])
  torus(mb, 0.432, 0.016, 40, 5)
  mb.setTransform([0, 0.12, 0], [0, 0, 0], [1, 1, 0.88])
  torus(mb, 0.425, 0.008, 40, 4)
  // embroidered chest square
  paint(mb, 'gold')
  mb.setTransform([0, 1.18, 0.345], [-8, 0, 0])
  roundBox(mb, 0.22, 0.2, 0.03, 0.12, 5, 16)
  paint(mb, 'officialDeep')
  mb.setTransform([0, 1.18, 0.36], [-8, 0, 0])
  roundBox(mb, 0.17, 0.15, 0.02, 0.12, 5, 16)
  paint(mb, 'gold')
  mb.setTransform([0, 1.18, 0.372], [82, 0, 0])
  torus(mb, 0.04, 0.008, 16, 4)
  mb.setTransform([0, 1.18, 0.372], [0, 0, 0], [1, 1, 0.4])
  mb.sphere(0.018, { seg: 8, rings: 5 })
  // round collar
  paint(mb, 'officialDeep')
  mb.setTransform([0, 1.5, 0.0], [0, 0, 0], [1, 1, 0.9])
  torus(mb, 0.13, 0.03, 22, 6)
  paint(mb, 'shirt')
  mb.setTransform([0, 1.535, 0.0], [0, 0, 0], [1, 1, 0.9])
  torus(mb, 0.1, 0.015, 20, 5)
  // loose belt hanging low in front, jade plaques
  mb.bone = one(B.hips)
  paint(mb, 'gold')
  mb.setTransform([0, 0.95, 0.03], [-12, 0, 0], [1.03, 1, 0.92])
  torus(mb, 0.44, 0.026, 40, 6)
  paint(mb, 'jade')
  for (let i = 0; i < 7; i++) {
    const a = Math.PI / 2 + (i - 3) * 0.32
    const y = 0.95 - Math.sin(a) * 0.09
    mb.setTransform([Math.cos(a) * 0.45, y, Math.sin(a) * 0.41 + 0.03], [-12, (-a * 180) / Math.PI + 90, 0])
    mb.box(0.06, 0.045, 0.02)
  }
  // tassel on the chain
  mb.bone = chainBone(bones, B.hips)
  paint(mb, 'tie')
  const sc: V3[] = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  mb.setTransform(sc[0])
  mb.sphere(0.022, { seg: 8, rings: 5 })
  mb.identity()
  mb.tube([sc[0], sc[1], sc[2]], (t) => 0.008 + t * 0.022, { seg: 8 })

  // wide sleeves
  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'official', lining: 'officialLight', cuff: 'gold', r: [0.08, 0.09, 0.2], hand: 'hand', handCell: 'skinLight', handScale: 1.05, seg: 16 })
  // ivory tablet (hốt)
  const ha = bones[B.haR][2]
  const TB: V3 = [ha[0] + 0.01, ha[1] + 0.02, ha[2] + 0.06]
  mb.bone = one(B.haR)
  paint(mb, 'bone')
  mb.setTransform(TB, [12, -15, 0])
  roundBox(mb, 0.065, 0.32, 0.014, 0.25, 4, 12)

  // head
  mb.bone = one(B.head)
  const HY = 1.69
  humanHead(mb, { y: HY, r: 0.13, skin: 'skinLight', iris: 'irisBrown', brow: 'hairBlack', browTilt: -10, lid: 0.42, lidTilt: -10, smile: 0.2, blush: true, scale: [1.0, 1.02, 0.98] })
  const hv0 = mb.vcount
  paint(mb, 'hairBlack')
  for (const sx of [-1, 1])
    stroke(
      mb,
      [
        [sx * 0.008, HY - 0.035, 0.132],
        [sx * 0.05, HY - 0.045, 0.12],
        [sx * 0.09, HY - 0.09, 0.1],
        [sx * 0.11, HY - 0.17, 0.085],
      ],
      0.008,
      0.003,
      5
    )
  mb.setTransform([0, HY - 0.135, 0.105], [160, 0, 0])
  mb.lathe(
    [
      [0.022, 0],
      [0.012, 0.06],
      [0.001, 0.1],
    ],
    { seg: 8 }
  )
  // winged cap
  mb.setTransform([0, HY + 0.045, -0.012], [-8, 0, 0])
  mb.lathe(
    [
      [0.138, 0],
      [0.142, 0.06],
      [0.128, 0.11],
      [0.08, 0.145],
      [0.001, 0.152],
    ],
    { seg: 26 }
  )
  mb.setTransform([0, HY + 0.18, -0.08], [-8, 0, 0])
  roundBox(mb, 0.22, 0.14, 0.12, 0.35, 3, 18)
  paint(mb, 'gold')
  mb.setTransform([0, HY + 0.05, -0.012], [-8, 0, 0])
  torus(mb, 0.139, 0.01, 26, 4)
  for (const sx of [-1, 1]) {
    paint(mb, 'hairBlack')
    mb.identity()
    mb.tube(
      [
        [sx * 0.1, HY + 0.19, -0.09],
        [sx * 0.2, HY + 0.2, -0.09],
        [sx * 0.26, HY + 0.21, -0.09],
      ],
      0.008,
      { seg: 5 }
    )
    mb.setTransform([sx * 0.33, HY + 0.22, -0.09], [0, 0, sx * 8], [1.35, 0.72, 0.14])
    mb.sphere(0.075, { seg: 16, rings: 8 })
    paint(mb, 'gold')
    mb.setTransform([sx * 0.33, HY + 0.22, -0.078], [0, 0, 0], [1, 1, 0.3])
    mb.sphere(0.018, { seg: 8, rings: 5 })
  }
  flatUv(mb, hv0)

  // the golden carp (orbits the head), authored facing +z at its rest point
  mb.bone = one(PET)
  const C = extras[0].pos
  paint(mb, 'carp')
  mb.setTransform(C, [0, 0, 0], [0.6, 0.75, 1.25])
  mb.sphere(0.07, { seg: 14, rings: 8 })
  paint(mb, 'carpRed')
  mb.setTransform([C[0], C[1], C[2] - 0.1], [-90, 0, 0], [1, 1, 0.25])
  mb.lathe(
    [
      [0.001, 0],
      [0.06, 0.05],
      [0.07, 0.07],
      [0.001, 0.06],
    ],
    { seg: 10, ellipse: [0.25, 1] }
  )
  mb.setTransform([C[0], C[1] + 0.05, C[2] + 0.005], [-20, 0, 0], [0.2, 1, 1.6])
  mb.sphere(0.03, { seg: 8, rings: 5 })
  for (const sx of [-1, 1]) {
    paint(mb, 'black')
    mb.setTransform([C[0] + sx * 0.035, C[1] + 0.015, C[2] + 0.06])
    mb.sphere(0.009, { seg: 6, rings: 4 })
    paint(mb, 'carpRed')
    mb.setTransform([C[0] + sx * 0.04, C[1] - 0.025, C[2] + 0.01], [0, 0, sx * 40], [1.2, 0.2, 0.8])
    mb.sphere(0.025, { seg: 6, rings: 4 })
  }

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.45 && p[1] < 1.56 && r < 0.2) ao *= 0.7
    if (p[1] < 0.12 && r < 0.43) ao *= 0.82
    if (p[1] > 0.88 && p[1] < 0.98 && r < 0.46) ao *= 0.85
    if (n[1] < -0.5 && p[1] > 1.68) ao *= 0.82
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: TB, orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.3, sway: 1.05, hem: 0.8, scarf: 0.5 }, extras: extrasOf(bones, extras), top: 2.02, atlas: 'opp' }
}
