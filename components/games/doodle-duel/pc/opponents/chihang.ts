// "Chị Hằng" — the Moon Lady of Tết Trung Thu: a flowing white-and-lavender
// gown with a front panel, a rose sash and gold hem, long sleeves, a silk
// ribbon draped over her shoulder that floats behind on the scarf chain, black
// hair in a high bun with a glowing crescent pin, a moon halo behind her head
// and the jade rabbit hopping in a circle round her.

import type * as pc from 'playcanvas'
import { MeshBuilder, V2, V3 } from '../geo'
import { arm, bakeAO, chainBone, hairCap, humanHead, latheBands, paint, ribbon, skirtBone, torsoBone, torus } from './kit'
import { B, CharModel, DEFAULT_PROFILE, ExtraBone, extrasOf, finishRig, makeBones, one } from './rig'

export function buildChiHang(device: pc.GraphicsDevice): CharModel {
  const PET_C: V3 = [0, 1.98, 0]
  const extras: ExtraBone[] = [{ name: 'pet', parent: 'head', pos: [PET_C[0] + 0.5, PET_C[1], PET_C[2]], anim: { kind: 'orbit', centre: PET_C, rx: 0.5, rz: 0.34, speed: 0.9, hop: 0.08, bob: 0 } }]
  const bones = makeBones(
    {
      hips: 1.0,
      spine: 1.18,
      chest: 1.38,
      neck: 1.6,
      sh: [-0.21, 1.48, 0],
      el: [-0.28, 1.2, 0.04],
      ha: [-0.3, 0.97, 0.13],
      hemY: 0.5,
      hemR: 0.14,
      sc: [
        [0.05, 1.42, -0.22],
        [0.14, 1.08, -0.38],
        [0.2, 0.7, -0.46],
      ],
      scParent: 'chest',
    },
    extras
  )
  const PET = bones.length - 1
  const mb = new MeshBuilder()

  // flowing gown
  const torso = torsoBone(bones)
  const skirt = skirtBone(1.0, 0.02)
  mb.identity()
  mb.bone = (p) => (p.y > 1.0 ? torso(p) : skirt(p))
  const flow = (a: number, t: number) => 1 + 0.06 * Math.sin(a * 5 + t * 4) * Math.max(0, 0.7 - t)
  const gown: V2[] = [
    [0.44, 0.0],
    [0.44, 0.03],
    [0.41, 0.14],
    [0.33, 0.45],
    [0.25, 0.85],
    [0.215, 1.0],
    [0.235, 1.2],
    [0.235, 1.36],
    [0.17, 1.47],
    [0.08, 1.54],
  ]
  latheBands(mb, gown, (_t, i) => (i < 3 ? 'silkLav' : 'silk'), { seg: 40, ellipse: [1, 0.86], wobble: flow })
  {
    const v0 = mb.vcount
    paint(mb, 'silkShade')
    mb.lathe(
      [
        [0.43, 0.005],
        [0.4, 0.14],
      ],
      { seg: 40, ellipse: [1, 0.86], wobble: flow, flip: true }
    )
    mb.flipNormals(v0)
  }
  paint(mb, 'gold')
  mb.setTransform([0, 0.035, 0], [0, 0, 0], [1, 1, 0.86])
  torus(mb, 0.442, 0.012, 40, 4)
  // front panel (áo dài flap)
  paint(mb, 'silkShade')
  mb.identity()
  mb.lathe(
    [
      [0.43, 0.06],
      [0.35, 0.42],
      [0.27, 0.82],
      [0.232, 1.0],
    ],
    { seg: 8, arc: 0.9, a0: Math.PI / 2 - 0.45, ellipse: [1.0, 0.9], wobble: (a) => flow(a, 0.3) }
  )
  paint(mb, 'gold')
  mb.identity()
  for (const sgn of [-1, 1]) {
    const pts: V3[] = []
    for (const [r, y] of [
      [0.43, 0.06],
      [0.35, 0.42],
      [0.27, 0.82],
      [0.232, 1.0],
    ]) {
      const a = Math.PI / 2 + sgn * 0.45
      pts.push([Math.cos(a) * r * flow(a, 0.3), y, Math.sin(a) * r * 0.9 * flow(a, 0.3)])
    }
    mb.tube(pts, 0.007, { seg: 4 })
  }
  // sash
  paint(mb, 'ribbon')
  mb.setTransform([0, 1.02, 0], [0, 0, 0], [1, 1, 0.88])
  torus(mb, 0.222, 0.022, 32, 5)
  // collar
  paint(mb, 'silkShade')
  mb.setTransform([0, 1.53, 0], [0, 0, 0], [1, 1, 0.9])
  torus(mb, 0.085, 0.018, 18, 5)

  // silk ribbon over the shoulder, floating behind on the chain
  mb.bone = chainBone(bones, B.chest)
  const sc: V3[] = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  paint(mb, 'ribbon')
  ribbon(mb, [[-0.18, 1.47, 0.08], [-0.12, 1.5, -0.12], sc[0], sc[1], sc[2], [0.24, 0.5, -0.5]], 0.07, [0.6, 0, 0.8], 14)

  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'silk', lining: 'silkLav', r: [0.055, 0.052, 0.1], hand: 'hand', handCell: 'skinMoon', seg: 12 })

  // head
  mb.bone = one(B.head)
  const HY = 1.76
  humanHead(mb, { y: HY, r: 0.118, skin: 'skinMoon', iris: 'irisBrown', brow: 'hairBlack', browTilt: -4, lid: 0.16, lips: 'lipRed', smile: 0.12, blush: true, lashes: true, scale: [0.92, 1.06, 0.96] })
  hairCap(mb, [0, HY + 0.012, -0.012], 0.128, 'hairBlack', -0.55, -52, [0.98, 1.04, 1])
  paint(mb, 'hairBlack')
  mb.setTransform([0, HY + 0.15, -0.07])
  mb.sphere(0.075, { seg: 16, rings: 9 })
  for (const sx of [-1, 1]) {
    mb.identity()
    mb.tube(
      [
        [sx * 0.112, HY + 0.02, 0.0],
        [sx * 0.125, HY - 0.1, 0.005],
        [sx * 0.13, HY - 0.22, 0.02],
      ],
      (t) => 0.026 * (1 - t * 0.6),
      { seg: 8 }
    )
  }
  // glowing crescent pin + moon halo
  paint(mb, 'moon')
  mb.setTransform([0.05, HY + 0.2, -0.02], [80, 0, -40])
  torus(mb, 0.05, 0.011, 18, 5, { arc: Math.PI * 1.25, a0: 0.3 })
  mb.setTransform([0, HY + 0.06, -0.19], [90, 0, 0])
  torus(mb, 0.27, 0.013, 48, 5)
  mb.setTransform([0, HY + 0.06, -0.195], [90, 0, 0])
  torus(mb, 0.235, 0.005, 48, 4)

  // the jade rabbit (orbits), authored facing +z at its rest point
  mb.bone = one(PET)
  const C = extras[0].pos
  paint(mb, 'rabbit')
  mb.setTransform(C, [0, 0, 0], [0.85, 0.8, 1.1])
  mb.sphere(0.06, { seg: 12, rings: 7 })
  mb.setTransform([C[0], C[1] + 0.06, C[2] + 0.05])
  mb.sphere(0.042, { seg: 12, rings: 7 })
  mb.setTransform([C[0], C[1] + 0.01, C[2] - 0.065])
  mb.sphere(0.02, { seg: 6, rings: 4 })
  for (const sx of [-1, 1]) {
    paint(mb, 'rabbit')
    mb.setTransform([C[0] + sx * 0.018, C[1] + 0.12, C[2] + 0.035], [-15, 0, sx * -12], [0.45, 1.5, 0.3])
    mb.sphere(0.035, { seg: 8, rings: 5 })
    paint(mb, 'rabbitPink')
    mb.setTransform([C[0] + sx * 0.018, C[1] + 0.12, C[2] + 0.044], [-15, 0, sx * -12], [0.25, 1.2, 0.15])
    mb.sphere(0.03, { seg: 6, rings: 4 })
    paint(mb, 'pupil')
    mb.setTransform([C[0] + sx * 0.022, C[1] + 0.07, C[2] + 0.085])
    mb.sphere(0.007, { seg: 6, rings: 4 })
  }
  paint(mb, 'rabbitPink')
  mb.setTransform([C[0], C[1] + 0.055, C[2] + 0.092])
  mb.sphere(0.007, { seg: 6, rings: 4 })

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.5 && p[1] < 1.62 && r < 0.13) ao *= 0.72
    if (p[1] < 0.14 && r < 0.42) ao *= 0.84
    if (n[1] < -0.5 && p[1] > 1.7) ao *= 0.8
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: bones[B.haR][2], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.7, float: 0.4, sway: 0.9, hem: 1.1, scarf: 1 }, extras: extrasOf(bones, extras), top: 2.08, atlas: 'opp' }
}
