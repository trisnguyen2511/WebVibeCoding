// "Lười Biếng" — a chubby, sleepy sloth: shaggy brown fur, the cream face mask
// with dark tear-drop eye patches and half-shut eyes, a button nose and a lazy
// smile, long arms with three hooked claws, a moss-green poncho with a gold
// hem and a tilted nón lá (leaf hat) with a chin strap. Moves at a slow tempo.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3, smooth } from '../geo'
import { arm, bakeAO, eye, flatUv, legBone, mouthLine, paint, skirtBone, torsoBone, torus } from './kit'
import { OP } from './opp-palette'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildSloth(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 0.78,
    spine: 0.95,
    chest: 1.12,
    neck: 1.34,
    sh: [-0.27, 1.2, 0],
    el: [-0.37, 0.95, 0.05],
    ha: [-0.42, 0.7, 0.13],
    hemY: 0.35,
    hemR: 0.12,
  })
  const mb = new MeshBuilder()
  const fuzz = (a: number, t: number) => 1 + 0.03 * Math.sin(a * 14 + t * 21) + 0.018 * Math.sin(a * 23 + 1.3)

  // shaggy pear-shaped body
  const torso = torsoBone(bones)
  const skirt = skirtBone(0.78, 0.15)
  mb.identity()
  mb.bone = (p) => (p.y > 0.78 ? torso(p) : skirt(p))
  paint(mb, 'fur')
  mb.lathe(
    [
      [0.001, 0.2],
      [0.18, 0.22],
      [0.31, 0.34],
      [0.355, 0.56],
      [0.34, 0.8],
      [0.29, 1.02],
      [0.2, 1.24],
      [0.1, 1.36],
    ],
    { seg: 36, ellipse: [1, 0.9], wobble: fuzz }
  )
  paint(mb, 'furMask')
  mb.setTransform([0, 0.58, 0.215], [-6, 0, 0], [1, 1.35, 0.55])
  mb.sphere(0.22, { seg: 18, rings: 10, wobble: (a, t) => 1 + 0.03 * Math.sin(a * 11 + t * 9) })

  // stubby legs with claws
  mb.identity()
  mb.bone = legBone(0.6, 0.35)
  for (const sx of [-1, 1]) {
    paint(mb, 'furDark')
    mb.tube(
      [
        [sx * 0.15, 0.45, 0],
        [sx * 0.16, 0.24, 0.03],
        [sx * 0.165, 0.09, 0.07],
      ],
      (t) => 0.1 - t * 0.02,
      { seg: 12, wobble: (t, a) => 1 + 0.04 * Math.sin(a * 9 + t * 7) }
    )
    mb.setTransform([sx * 0.17, 0.06, 0.12], [0, 0, 0], [1, 0.62, 1.3])
    mb.sphere(0.085, { seg: 12, rings: 7 })
    paint(mb, 'claw')
    mb.identity()
    for (let k = -1; k <= 1; k++) {
      const x = sx * 0.17 + k * 0.035
      mb.tube(
        [
          [x, 0.05, 0.2],
          [x, 0.045, 0.25],
          [x, 0.015, 0.27],
        ],
        (t) => 0.012 - t * 0.008,
        { seg: 5 }
      )
    }
  }

  // poncho over the shoulders: lifts with the arms near the sides
  mb.identity()
  mb.bone = (p) => {
    const w = smooth(0.12, 0.36, Math.abs(p.x)) * 0.55
    return { i: [B.chest, p.x < 0 ? B.shR : B.shL, 0, 0], w: [1 - w, w, 0, 0] }
  }
  const fold = (a: number, t: number) => 1 + 0.05 * Math.sin(a * 6 + 0.4) * t * t + 0.012 * Math.sin(a * 13)
  paint(mb, 'poncho')
  mb.lathe(
    [
      [0.4, 0.86],
      [0.385, 0.95],
      [0.35, 1.08],
      [0.27, 1.2],
      [0.17, 1.29],
      [0.12, 1.35],
    ],
    { seg: 36, ellipse: [1, 0.88], wobble: (a, t) => fold(a, 1 - t) }
  )
  {
    const v0 = mb.vcount
    paint(mb, 'ponchoDark')
    mb.lathe(
      [
        [0.39, 0.865],
        [0.37, 0.96],
        [0.33, 1.05],
      ],
      { seg: 36, ellipse: [1, 0.88], wobble: (a, t) => fold(a, 1 - t * 0.4), flip: true }
    )
    mb.flipNormals(v0)
  }
  paint(mb, 'gold')
  mb.setTransform([0, 0.865, 0], [0, 0, 0], [1, 1, 0.88])
  torus(mb, 0.4, 0.014, 36, 5)
  paint(mb, 'ponchoDark')
  mb.setTransform([0, 1.33, 0], [0, 0, 0], [1, 1, 0.9])
  torus(mb, 0.125, 0.03, 20, 6)
  // a leaf brooch
  paint(mb, 'leaf')
  mb.setTransform([0.1, 1.22, 0.2], [20, 30, -30], [0.5, 1, 0.18])
  mb.sphere(0.05, { seg: 8, rings: 5 })

  // long furry arms with hooked claws
  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'fur', lower: 'fur', r: [0.095, 0.088, 0.08], hand: 'claw', handCell: 'furDark', handCell2: 'claw', handScale: 1.15, seg: 12 })

  // head: fur ball, cream mask, eye patches, sleepy eyes, nose, smile
  const headV0 = mb.vcount
  mb.bone = one(B.head)
  const HY = 1.5
  paint(mb, 'fur')
  mb.setTransform([0, HY, 0], [0, 0, 0], [1.1, 0.96, 1])
  mb.sphere(0.2, { seg: 22, rings: 13, wobble: (a, t) => 1 + 0.035 * Math.sin(a * 13 + t * 17) * Math.sin(t * Math.PI) })
  paint(mb, 'furMask')
  mb.setTransform([0, HY - 0.02, 0.085], [0, 0, 0], [1.22, 0.95, 0.72])
  mb.sphere(0.162, { seg: 20, rings: 12 })
  for (const sx of [-1, 1]) {
    paint(mb, 'furPatch')
    mb.setTransform([sx * 0.072, HY - 0.005, 0.19], [0, sx * 20, sx * 32], [1.7, 0.78, 0.42])
    mb.sphere(0.045, { seg: 12, rings: 7 })
    eye(mb, [sx * 0.064, HY + 0.005, 0.205], 0.024, sx * 16, { iris: 'irisBrown', lid: 0.55, lidCell: 'furPatch', lidTilt: sx * -8 })
    // tiny round ears
    paint(mb, 'furDark')
    mb.setTransform([sx * 0.2, HY + 0.05, -0.01], [0, 0, 0], [0.5, 0.8, 0.7])
    mb.sphere(0.04, { seg: 8, rings: 5 })
  }
  paint(mb, 'black')
  mb.setTransform([0, HY - 0.045, 0.235], [0, 0, 0], [1.35, 0.85, 0.8])
  mb.sphere(0.03, { seg: 12, rings: 7 })
  paint(mb, 'glint')
  mb.setTransform([0.012, HY - 0.035, 0.258])
  mb.sphere(0.007, { seg: 6, rings: 4 })
  paint(mb, 'mouth')
  mouthLine(mb, [0, HY - 0.098, 0.222], 0.08, 0.018, 0.0065, 0.2)
  paint(mb, 'blush')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.11, HY - 0.06, 0.18], [0, sx * 35, 0], [1, 0.6, 0.35])
    mb.sphere(0.024, { seg: 8, rings: 5 })
  }
  flatUv(mb, headV0)

  // nón lá: ribbed leaf cone, darker underside, a band and a chin strap
  const hatPos: V3 = [0, HY + 0.12, -0.01]
  const hatRot: V3 = [-10, 0, 7]
  const ribs = (_t: number, a: number) => (Math.sin(a * 18) > 0.55 ? OP.nonLaDark : OP.nonLa)
  mb.setTransform(hatPos, hatRot)
  mb.lathe(
    [
      [0.5, 0.0],
      [0.38, 0.055],
      [0.2, 0.15],
      [0.06, 0.235],
      [0.002, 0.27],
    ],
    { seg: 48, palFn: ribs }
  )
  {
    const v0 = mb.vcount
    paint(mb, 'nonLaDark')
    mb.lathe(
      [
        [0.495, -0.006],
        [0.3, 0.085],
        [0.12, 0.17],
        [0.002, 0.2],
      ],
      { seg: 32, flip: true }
    )
    mb.flipNormals(v0)
  }
  paint(mb, 'nonLaDark')
  mb.setTransform(hatPos, hatRot)
  mb.lathe(
    [
      [0.312, 0.07],
      [0.3, 0.083],
    ],
    { seg: 40 }
  )
  paint(mb, 'leatherLight')
  mb.identity()
  for (const sx of [-1, 1])
    mb.tube(
      [
        [sx * 0.2, HY + 0.1, 0.0],
        [sx * 0.19, HY - 0.05, 0.05],
        [sx * 0.11, HY - 0.15, 0.1],
        [0, HY - 0.18, 0.12],
      ],
      0.006,
      { seg: 5 }
    )

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] < 0.95 && p[1] > 0.6 && r < 0.36) ao *= 0.74
    if (p[1] > 1.3 && p[1] < 1.38 && r < 0.2) ao *= 0.72
    if (p[1] > HY + 0.06 && p[1] < HY + 0.14 && r < 0.24) ao *= 0.75
    if (n[1] < -0.3 && p[1] > HY + 0.1) ao *= 0.8
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: bones[B.haR][2], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.35, sway: 1.15, arms: 0.85, hem: 0.5, tempo: 0.6 }, extras: [], top: 1.95, atlas: 'opp' }
}
