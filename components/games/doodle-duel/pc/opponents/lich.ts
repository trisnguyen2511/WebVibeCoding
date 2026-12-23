// "Ác Mộng Mùa Thi" — the exam-season nightmare: a floating lich in a tattered
// black robe glowing violet underneath, a high collar, a bone-white skull with
// deep sockets and violet eye lights, a tall crooked hat with a glowing band,
// bony hands and an hourglass of glowing sand. The cape rides the scarf chain.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3 } from '../geo'
import { arm, bakeAO, cape, eye, flatUv, paint, roundBox, skirtBone, torsoBone, torus } from './kit'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildLich(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 1.0,
    spine: 1.18,
    chest: 1.38,
    neck: 1.6,
    sh: [-0.25, 1.48, 0],
    el: [-0.33, 1.2, 0.04],
    ha: [-0.36, 0.97, 0.13],
    hemY: 0.5,
    hemR: 0.13,
    sc: [
      [0, 1.5, -0.17],
      [0, 1.08, -0.27],
      [0, 0.6, -0.31],
    ],
  })
  const mb = new MeshBuilder()
  const torso = torsoBone(bones)
  const skirt = skirtBone(1.0, 0.18)
  mb.identity()
  mb.bone = (p) => (p.y > 1.0 ? torso(p) : skirt(p))
  const rag = (a: number, t: number) => 1 + 0.06 * Math.sin(a * 5 + 1) * (1 - t) + 0.03 * Math.sin(a * 13) * (1 - t)
  paint(mb, 'lichRobe')
  mb.lathe(
    [
      [0.36, 0.24],
      [0.335, 0.42],
      [0.29, 0.7],
      [0.255, 0.98],
      [0.27, 1.18],
      [0.275, 1.36],
      [0.21, 1.47],
      [0.12, 1.53],
    ],
    { seg: 40, ellipse: [1, 0.86], wobble: rag }
  )
  {
    // glowing inside of the hem
    const v0 = mb.vcount
    paint(mb, 'wisp')
    mb.lathe(
      [
        [0.345, 0.245],
        [0.3, 0.42],
      ],
      { seg: 40, ellipse: [1, 0.86], wobble: rag, flip: true }
    )
    mb.flipNormals(v0)
  }
  // tattered strips hanging from the hem
  paint(mb, 'lichRobeDeep')
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2
    const L = 0.1 + 0.08 * ((i * 7) % 3) / 2
    const r = 0.34 * rag(a, 0)
    mb.setTransform([Math.sin(a) * r, 0.25, Math.cos(a) * r * 0.86], [0, (a * 180) / Math.PI, 180])
    mb.lathe(
      [
        [0.06, 0],
        [0.035, L * 0.6],
        [0.002, L],
      ],
      { seg: 6, ellipse: [1, 0.3] }
    )
  }
  paint(mb, 'lichHat')
  mb.setTransform([0, 0.36, 0], [0, 0, 0], [1, 1, 0.86])
  torus(mb, 0.335, 0.014, 40, 5)
  // violet wisps under the robe
  paint(mb, 'wisp')
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    mb.setTransform([Math.sin(a) * 0.18, 0.16 - (i % 2) * 0.05, Math.cos(a) * 0.15])
    mb.sphere(0.03 - (i % 2) * 0.01, { seg: 6, rings: 4 })
  }
  // rope belt with a violet clasp
  paint(mb, 'lichRobeDeep')
  mb.setTransform([0, 1.02, 0], [0, 0, 0], [1, 1, 0.86])
  torus(mb, 0.262, 0.022, 32, 5)
  paint(mb, 'wisp')
  mb.setTransform([0, 1.02, 0.235], [0, 0, 45], [1, 1, 0.5])
  mb.box(0.05, 0.05, 0.03)
  // high collar behind the head
  mb.bone = one(B.chest)
  paint(mb, 'lichRobeDeep')
  mb.identity()
  mb.lathe(
    [
      [0.15, 1.5],
      [0.2, 1.62],
      [0.27, 1.8],
    ],
    { seg: 16, arc: Math.PI * 1.3, a0: -Math.PI / 2 - Math.PI * 0.65, ellipse: [1, 0.85] }
  )
  {
    const v0 = mb.vcount
    paint(mb, 'lichHatDark')
    mb.lathe(
      [
        [0.145, 1.5],
        [0.195, 1.62],
        [0.265, 1.8],
      ],
      { seg: 16, arc: Math.PI * 1.3, a0: -Math.PI / 2 - Math.PI * 0.65, ellipse: [1, 0.85], flip: true }
    )
    mb.flipNormals(v0)
  }
  cape(
    mb,
    bones,
    [
      [0.25, 1.48],
      [0.33, 1.2],
      [0.38, 0.8],
      [0.42, 0.4],
    ],
    2.0,
    'lichRobeDeep',
    'lichHatDark',
    B.chest,
    (a, t) => 1 + 0.06 * Math.sin(a * 9) * t
  )
  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'lichRobe', lining: 'lichHatDark', r: [0.07, 0.065, 0.13], hand: 'bony', handCell: 'bone', handScale: 1.15, seg: 12 })

  // hourglass in the right hand
  const ha = bones[B.haR][2]
  const HG: V3 = [ha[0] + 0.02, ha[1] - 0.14, ha[2] + 0.06]
  mb.bone = one(B.haR)
  paint(mb, 'goldDark')
  for (const dy of [-0.11, 0.11]) {
    mb.setTransform([HG[0], HG[1] + dy, HG[2]])
    mb.cylinder(0.07, 0.07, 0.02, { seg: 14, capTop: true, capBottom: true })
  }
  paint(mb, 'wood')
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    mb.setTransform([HG[0] + Math.sin(a) * 0.055, HG[1] - 0.1, HG[2] + Math.cos(a) * 0.055])
    mb.cylinder(0.008, 0.008, 0.2, { seg: 6 })
  }
  paint(mb, 'glass')
  mb.setTransform([HG[0], HG[1] - 0.1, HG[2]])
  mb.lathe(
    [
      [0.045, 0.005],
      [0.048, 0.05],
      [0.01, 0.1],
      [0.048, 0.15],
      [0.045, 0.195],
    ],
    { seg: 14 }
  )
  paint(mb, 'wisp')
  mb.setTransform([HG[0], HG[1] - 0.1, HG[2]])
  mb.lathe(
    [
      [0.001, 0.008],
      [0.04, 0.012],
      [0.03, 0.045],
      [0.002, 0.06],
    ],
    { seg: 12 }
  )
  mb.lathe(
    [
      [0.03, 0.14],
      [0.038, 0.16],
      [0.001, 0.17],
    ],
    { seg: 12 }
  )

  // skull
  const headV0 = mb.vcount
  mb.bone = one(B.head)
  const HY = 1.75
  paint(mb, 'bone')
  mb.setTransform([0, HY + 0.02, -0.01], [0, 0, 0], [1, 1.04, 1.06])
  mb.sphere(0.15, { seg: 20, rings: 12 })
  mb.setTransform([0, HY - 0.07, 0.04], [0, 0, 0], [1.12, 0.8, 1])
  mb.sphere(0.115, { seg: 18, rings: 10 })
  paint(mb, 'boneShade')
  mb.setTransform([0, HY - 0.145, 0.05])
  roundBox(mb, 0.15, 0.06, 0.13, 0.35, 3, 14)
  paint(mb, 'teeth')
  for (let i = -3; i <= 3; i++) {
    mb.setTransform([i * 0.018, HY - 0.118, 0.135 - Math.abs(i) * 0.006])
    mb.box(0.014, 0.024, 0.012)
  }
  for (const sx of [-1, 1]) {
    paint(mb, 'socket')
    mb.setTransform([sx * 0.056, HY - 0.005, 0.11], [0, sx * 18, sx * -10], [1.1, 1.15, 0.65])
    mb.sphere(0.042, { seg: 12, rings: 7 })
    eye(mb, [sx * 0.056, HY - 0.008, 0.132], 0.017, sx * 18, { glow: 'eyeViolet' })
    paint(mb, 'socket')
    mb.setTransform([sx * 0.012, HY - 0.07, 0.148], [0, 0, sx * 25], [0.6, 1.3, 0.5])
    mb.sphere(0.018, { seg: 8, rings: 5 })
    // cheekbones
    paint(mb, 'bone')
    mb.setTransform([sx * 0.085, HY - 0.055, 0.085], [0, 0, 0], [1, 0.6, 0.8])
    mb.sphere(0.04, { seg: 8, rings: 5 })
  }
  flatUv(mb, headV0)

  // tall crooked hat with a glowing band
  const hatY = HY + 0.13
  mb.setTransform([0, hatY, -0.01], [-6, 0, 4])
  paint(mb, 'lichHat')
  mb.lathe(
    [
      [0.3, -0.01],
      [0.29, 0.0],
      [0.22, 0.015],
      [0.15, 0.03],
    ],
    { seg: 36, wobble: (a, t) => 1 + 0.05 * Math.sin(a * 3 + 2) * (1 - t) }
  )
  {
    const v0 = mb.vcount
    paint(mb, 'lichHatDark')
    mb.lathe(
      [
        [0.3, -0.02],
        [0.15, 0.02],
      ],
      { seg: 36, flip: true, wobble: (a, t) => 1 + 0.05 * Math.sin(a * 3 + 2) * (1 - t) }
    )
    mb.flipNormals(v0)
  }
  const cone: V3[] = [
    [0, 0, 0],
    [0, 0.12, 0],
    [0.01, 0.24, -0.01],
    [0.03, 0.34, -0.03],
    [0.07, 0.42, -0.04],
    [0.13, 0.47, -0.03],
    [0.18, 0.46, -0.01],
  ]
  paint(mb, 'lichHat')
  mb.tube(cone, (t) => Math.max(0.01, 0.15 * (1 - t) ** 0.85), { seg: 16, wobble: (t, a) => 1 + 0.07 * Math.sin(a * 3 + t * 8) * Math.sin(t * Math.PI) })
  paint(mb, 'wisp')
  mb.lathe(
    [
      [0.152, 0.03],
      [0.15, 0.065],
    ],
    { seg: 28 }
  )
  mb.setTransform([0, hatY + 0.05, 0.14], [-6, 0, 4], [1, 1, 0.5])
  mb.sphere(0.022, { seg: 8, rings: 5 })

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.48 && p[1] < 1.62 && r < 0.2) ao *= 0.6
    if (p[1] > 0.98 && p[1] < 1.06) ao *= 0.8
    if (p[2] < -0.2 && n[2] > 0.3) ao *= 0.6
    if (p[1] > HY + 0.05 && p[1] < hatY + 0.02 && r < 0.2) ao *= 0.7
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: [HG[0], HG[1], HG[2]], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 1, float: 1, sway: 1.1, hem: 1.4, scarf: 0.8 }, extras: [], top: 2.38, atlas: 'opp' }
}
