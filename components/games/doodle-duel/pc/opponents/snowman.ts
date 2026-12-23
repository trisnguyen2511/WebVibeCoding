// Practice on Đêm Noel: a three-ball snowman with packed-snow lumps, coal eyes
// (with a glint), a carrot nose, a coal smile and buttons, a black top hat
// with a red band and a holly sprig, twig arms in red knitted mittens and a
// striped knitted scarf whose two tails flap on the scarf chain.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3, smooth } from '../geo'
import { arm, bakeAO, chainBone, eye, flatUv, latheBands, paint, ribbon, torus } from './kit'
import { OP } from './opp-palette'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one, two } from './rig'

export function buildSnowman(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 0.6,
    spine: 0.84,
    chest: 1.04,
    neck: 1.3,
    sh: [-0.27, 1.1, 0],
    el: [-0.47, 1.0, 0.05],
    ha: [-0.6, 0.86, 0.1],
    hemY: 0.3,
    hemR: 0.15,
    sc: [
      [0.1, 1.27, 0.2],
      [0.13, 1.1, 0.27],
      [0.15, 0.92, 0.29],
    ],
    scParent: 'chest',
  })
  const mb = new MeshBuilder()
  const lumps = (a: number, t: number) => 1 + 0.022 * Math.sin(a * 5 + t * 13) + 0.012 * Math.sin(a * 11 + t * 7)

  // bottom ball (hips), middle ball (spine → chest)
  mb.bone = (p) => two(B.root, B.hips, smooth(0.15, 0.6, p.y))
  paint(mb, 'snow')
  mb.setTransform([0, 0.4, 0])
  mb.sphere(0.42, { seg: 32, rings: 18, wobble: lumps })
  mb.bone = (p) => two(B.spine, B.chest, smooth(0.85, 1.15, p.y))
  mb.setTransform([0, 1.0, 0])
  mb.sphere(0.3, { seg: 28, rings: 16, wobble: lumps })
  paint(mb, 'coal')
  for (let i = 0; i < 3; i++) {
    const y = 1.12 - i * 0.12
    const z = Math.sqrt(Math.max(0, 0.3 * 0.3 - (y - 1.0) ** 2))
    mb.setTransform([0, y, z - 0.005], [0, 0, 0], [1, 1, 0.7])
    mb.sphere(0.026, { seg: 8, rings: 5 })
  }

  // twig arms with knitted mittens
  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'twig', r: [0.024, 0.02, 0.017], hand: 'mitten', handCell: 'knitRed', handCell2: 'knitCream', handScale: 1.25, seg: 7 })
  paint(mb, 'twig')
  mb.identity()
  for (const side of ['R', 'L'] as const) {
    const el = bones[side === 'R' ? B.elR : B.elL][2]
    mb.bone = one(side === 'R' ? B.elR : B.elL)
    const sx = side === 'R' ? -1 : 1
    mb.tube(
      [el, [el[0] + sx * 0.05, el[1] + 0.09, el[2] + 0.01], [el[0] + sx * 0.07, el[1] + 0.14, el[2] + 0.02]],
      (t) => 0.012 * (1 - t * 0.7),
      { seg: 5 }
    )
  }

  // head: coal eyes, carrot nose, coal smile, rosy cheeks
  const headV0 = mb.vcount
  mb.bone = one(B.head)
  const HY = 1.5
  paint(mb, 'snow')
  mb.setTransform([0, HY, 0])
  mb.sphere(0.225, { seg: 26, rings: 15, wobble: lumps })
  for (const sx of [-1, 1]) {
    eye(mb, [sx * 0.075, HY + 0.05, 0.205], 0.026, sx * 20, { glow: 'coal', shape: [1, 1.1] })
    paint(mb, 'blush')
    mb.setTransform([sx * 0.125, HY - 0.035, 0.175], [0, sx * 35, 0], [1, 0.6, 0.35])
    mb.sphere(0.032, { seg: 8, rings: 5 })
  }
  mb.setTransform([0, HY - 0.005, 0.21], [86, 0, 0])
  latheBands(
    mb,
    [
      [0.036, 0],
      [0.032, 0.04],
      [0.026, 0.07],
      [0.018, 0.11],
      [0.009, 0.15],
      [0.001, 0.18],
    ],
    (_t, i) => (i % 2 ? 'carrotDark' : 'carrot'),
    { seg: 12 }
  )
  {
    // coal smile: beads on an arc across the face
    paint(mb, 'coal')
    for (let k = -2; k <= 2; k++) {
      const x = k * 0.042
      const y = HY - 0.085 + (k * k) * 0.008
      const z = Math.sqrt(Math.max(0, 0.225 * 0.225 - x * x - (y - HY) ** 2))
      mb.setTransform([x, y, z - 0.004])
      mb.sphere(0.014, { seg: 6, rings: 4 })
    }
  }
  flatUv(mb, headV0)
  // top hat with a red band and holly
  paint(mb, 'topHat')
  mb.setTransform([0, HY + 0.17, -0.01], [-8, 0, 6])
  mb.cylinder(0.23, 0.23, 0.02, { seg: 28, capTop: true, capBottom: true })
  mb.lathe(
    [
      [0.13, 0.0],
      [0.135, 0.1],
      [0.145, 0.25],
      [0.145, 0.27],
      [0.001, 0.275],
    ],
    { seg: 24 }
  )
  paint(mb, 'knitRed')
  mb.lathe(
    [
      [0.137, 0.025],
      [0.141, 0.075],
    ],
    { seg: 24 }
  )
  paint(mb, 'holly')
  for (const ry of [-30, 25]) {
    mb.setTransform([0.075, HY + 0.24, 0.12], [-8 + 20, ry, 6 + 40], [1.6, 0.25, 0.8])
    mb.sphere(0.03, { seg: 8, rings: 4 })
  }
  paint(mb, 'redBulb')
  mb.setTransform([0.08, HY + 0.245, 0.135])
  mb.sphere(0.013, { seg: 6, rings: 4 })

  // knitted scarf: striped wrap + two tails on the chain
  mb.bone = one(B.chest)
  mb.setTransform([0, 1.28, 0], [0, 0, 0], [1, 1, 0.95])
  torus(mb, 0.18, 0.055, 28, 8, { palFn: (_t, a) => (Math.sin(a * 6) > 0 ? OP.knitRed : OP.knitRedDark) })
  mb.bone = chainBone(bones, B.chest)
  const sc: V3[] = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  paint(mb, 'knitRed')
  ribbon(mb, [[0.06, 1.3, 0.18], sc[0], sc[1], sc[2]], 0.09, [0.9, 0, -0.3], 10)
  paint(mb, 'knitCream')
  for (let i = 0; i < 4; i++) {
    const s = sc[2]
    mb.setTransform([s[0] - 0.035 + i * 0.022, s[1] - 0.02, s[2] + 0.01])
    mb.cylinder(0.005, 0.003, 0.04, { seg: 4 })
  }

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 0.66 && p[1] < 0.8 && r < 0.36) ao *= 0.62
    if (p[1] > 1.22 && p[1] < 1.34 && r < 0.22) ao *= 0.66
    if (n[1] < -0.4 && p[1] < 0.5) ao *= 0.8
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: bones[B.haR][2], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.3, sway: 0.8, arms: 0.9, hem: 0, scarf: 1 }, extras: [], top: 1.96, atlas: 'opp' }
}
