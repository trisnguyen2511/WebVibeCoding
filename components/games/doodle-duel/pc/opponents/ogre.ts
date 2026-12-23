// "Trùm Khu Phố" — the neighbourhood boss: a big-bellied purple ogre king with
// curled ivory horns, a little gold crown, glowing gold eyes under a heavy
// brow, two tusks and a white goatee; a red greatcoat with a fur collar, a gold
// chain and medallion, a fat belt buckle, huge fists and a royal cape that
// swings on the scarf chain. One draw call.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3 } from '../geo'
import { arm, bakeAO, cape, eye, flatUv, legBone, mouthLine, paint, roundBox, shoe, skirtBone, torsoBone, torus } from './kit'
import { OP } from './opp-palette'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildOgre(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 0.92,
    spine: 1.12,
    chest: 1.4,
    neck: 1.66,
    sh: [-0.41, 1.52, 0],
    el: [-0.52, 1.2, 0.05],
    ha: [-0.55, 0.93, 0.15],
    hemY: 0.45,
    hemR: 0.15,
    sc: [
      [0, 1.55, -0.3],
      [0, 1.1, -0.42],
      [0, 0.62, -0.48],
    ],
    scParent: 'chest',
  })
  const mb = new MeshBuilder()

  // thick legs + boots
  mb.identity()
  mb.bone = legBone(0.8, 0.5)
  for (const sx of [-1, 1]) {
    mb.identity()
    paint(mb, 'leather')
    mb.tube(
      [
        [sx * 0.17, 0.75, 0],
        [sx * 0.18, 0.4, 0.01],
        [sx * 0.18, 0.14, 0.02],
      ],
      (t) => 0.13 - t * 0.02,
      { seg: 12 }
    )
    shoe(mb, sx * 0.19, 0.08, 'leatherLight', 1.45)
  }

  // greatcoat: big belly, skirt to the knees
  const torso = torsoBone(bones)
  const skirt = skirtBone(0.92, 0.42)
  mb.identity()
  mb.bone = (p) => (p.y > 0.92 ? torso(p) : skirt(p))
  const coatFold = (a: number, t: number) => 1 + 0.04 * Math.sin(a * 6 + 0.5) * Math.max(0, 0.45 - t) * 2
  paint(mb, 'bossCoat')
  mb.lathe(
    [
      [0.44, 0.42],
      [0.43, 0.6],
      [0.44, 0.84],
      [0.47, 1.02],
      [0.465, 1.2],
      [0.43, 1.38],
      [0.34, 1.55],
      [0.2, 1.65],
      [0.1, 1.69],
    ],
    { seg: 40, ellipse: [1, 0.86], wobble: coatFold }
  )
  {
    const v0 = mb.vcount
    paint(mb, 'bossCoatDark')
    mb.lathe(
      [
        [0.43, 0.425],
        [0.42, 0.55],
      ],
      { seg: 40, ellipse: [1, 0.86], wobble: coatFold, flip: true }
    )
    mb.flipNormals(v0)
  }
  paint(mb, 'gold')
  mb.setTransform([0, 0.43, 0], [0, 0, 0], [1, 1, 0.86])
  torus(mb, 0.442, 0.016, 40, 5)
  // front placket with gold buttons
  paint(mb, 'bossCoatDark')
  mb.setTransform([0, 0.95, 0.395], [-4, 0, 0])
  mb.box(0.08, 0.95, 0.02)
  paint(mb, 'gold')
  for (let i = 0; i < 4; i++) {
    const y = 1.3 - i * 0.12
    mb.setTransform([0, y, 0.405 + Math.sin((y - 0.9) * 2.4) * 0.02], [0, 0, 0], [1, 1, 0.6])
    mb.sphere(0.022, { seg: 8, rings: 5 })
  }
  // belt + buckle
  paint(mb, 'leather')
  mb.setTransform([0, 0.96, 0], [0, 0, 0], [1, 1, 0.87])
  torus(mb, 0.47, 0.04, 40, 6)
  paint(mb, 'gold')
  mb.setTransform([0, 0.96, 0.43])
  roundBox(mb, 0.17, 0.13, 0.04, 0.3, 4, 14)
  paint(mb, 'leather')
  mb.setTransform([0, 0.96, 0.452])
  roundBox(mb, 0.1, 0.07, 0.02, 0.3, 4, 12)

  // fur collar, chain + medallion
  paint(mb, 'bossFur')
  mb.setTransform([0, 1.6, -0.01], [0, 0, 0], [1, 1, 0.9])
  {
    const prof: [number, number][] = []
    for (let i = 0; i <= 8; i++) {
      const th = -Math.PI + (i / 8) * Math.PI * 2
      prof.push([0.25 + Math.cos(th) * 0.1, Math.sin(th) * 0.08])
    }
    mb.lathe(prof, { seg: 32, wobble: (a, t) => 1 + 0.05 * Math.sin(a * 17 + t * 6) })
  }
  mb.identity()
  const chain: V3[] = []
  for (let i = 0; i <= 14; i++) {
    const u = i / 14 - 0.5
    chain.push([u * 0.42, 1.52 - (1 - 4 * u * u) * 0.2, 0.34 + (1 - 4 * u * u) * 0.08])
  }
  paint(mb, 'gold')
  for (const c of chain) {
    mb.setTransform(c)
    mb.sphere(0.018, { seg: 6, rings: 4 })
  }
  mb.setTransform([0, 1.28, 0.43], [80, 0, 0])
  mb.cylinder(0.065, 0.065, 0.025, { seg: 18, capTop: true, capBottom: true })
  paint(mb, 'eyeGold')
  mb.setTransform([0, 1.28, 0.445], [0, 0, 0], [1, 1, 0.5])
  mb.sphere(0.03, { seg: 10, rings: 6 })

  // cape
  cape(
    mb,
    bones,
    [
      [0.33, 1.6],
      [0.44, 1.35],
      [0.5, 1.0],
      [0.55, 0.62],
      [0.58, 0.3],
    ],
    2.3,
    'bossCoatDark',
    'goldDark',
    B.chest,
    (a, t) => 1 + 0.04 * Math.sin(a * 7) * t
  )
  {
    // gold hem on the cape
    mb.bone = one(B.sc3)
    paint(mb, 'gold')
    const n = 14
    mb.identity()
    const pts: V3[] = []
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 - 1.15 + (i / n) * 2.3
      pts.push([Math.cos(a) * 0.58, 0.3, Math.sin(a) * 0.58 * 0.8])
    }
    mb.tube(pts, 0.016, { seg: 5 })
  }

  // huge arms
  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'bossCoat', cuff: 'bossFur', r: [0.12, 0.105, 0.13], hand: 'mitten', handCell: 'skinOgre', handCell2: 'skinOgreDark', handScale: 1.75, seg: 14 })

  // head
  const headV0 = mb.vcount
  mb.bone = one(B.head)
  const HY = 1.86
  paint(mb, 'skinOgre')
  mb.setTransform([0, HY + 0.02, -0.01], [0, 0, 0], [1.05, 1, 1])
  mb.sphere(0.2, { seg: 22, rings: 13 })
  mb.setTransform([0, HY - 0.08, 0.04], [0, 0, 0], [1.25, 0.72, 1.02])
  mb.sphere(0.2, { seg: 22, rings: 12 })
  paint(mb, 'skinOgreDark')
  mb.setTransform([0, HY + 0.075, 0.15], [-15, 0, 0], [2.4, 0.6, 0.8])
  mb.sphere(0.07, { seg: 14, rings: 8 })
  for (const sx of [-1, 1]) {
    eye(mb, [sx * 0.075, HY + 0.035, 0.185], 0.026, sx * 18, { glow: 'eyeGold', shape: [1.2, 0.8] })
    // pointy ears
    paint(mb, 'skinOgre')
    mb.setTransform([sx * 0.215, HY + 0.02, -0.01], [0, 0, sx * -70])
    mb.lathe(
      [
        [0.05, 0],
        [0.03, 0.07],
        [0.002, 0.12],
      ],
      { seg: 10, ellipse: [1, 0.45] }
    )
    // tusks
    paint(mb, 'horn')
    mb.setTransform([sx * 0.085, HY - 0.12, 0.205], [-12, 0, sx * -10])
    mb.lathe(
      [
        [0.02, 0],
        [0.014, 0.04],
        [0.002, 0.075],
      ],
      { seg: 10 }
    )
    // curled horns
    const hp: V3[] = []
    for (let i = 0; i <= 10; i++) {
      const u = i / 10
      hp.push([sx * (0.13 + u * 0.2 + Math.sin(u * 2.4) * 0.03), HY + 0.12 + Math.sin(u * 2.2) * 0.2, -0.02 - u * 0.04 + Math.sin(u * 3.2) * 0.03])
    }
    mb.identity()
    mb.tube(hp, (t) => Math.max(0.003, 0.055 * (1 - t) ** 0.8), { seg: 12, palFn: (t) => (Math.sin(t * 28) > 0.6 ? OP.hornDark : OP.horn) })
  }
  paint(mb, 'skinOgreLight')
  mb.setTransform([0, HY - 0.005, 0.215], [-10, 0, 0], [1.25, 1, 1])
  mb.sphere(0.045, { seg: 12, rings: 7 })
  paint(mb, 'mouth')
  mouthLine(mb, [0, HY - 0.105, 0.225], 0.14, -0.03, 0.009, 0.4)
  paint(mb, 'hairWhite')
  mb.setTransform([0, HY - 0.2, 0.17], [168, 0, 0])
  mb.lathe(
    [
      [0.07, 0],
      [0.05, 0.08],
      [0.002, 0.15],
    ],
    { seg: 12, wobble: (a, t) => 1 + 0.08 * Math.sin(a * 7 + t * 4) }
  )
  flatUv(mb, headV0)
  // crown
  paint(mb, 'gold')
  mb.setTransform([0.02, HY + 0.18, -0.02], [-6, 0, 8])
  mb.cylinder(0.11, 0.12, 0.06, { seg: 20 })
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    mb.setTransform([0.02 + Math.sin(a) * 0.11, HY + 0.24, -0.02 + Math.cos(a) * 0.11], [-6, 0, 8])
    mb.lathe(
      [
        [0.028, 0],
        [0.002, 0.075],
      ],
      { seg: 6 }
    )
  }
  paint(mb, 'eyeGold')
  mb.setTransform([0.02, HY + 0.215, 0.1])
  mb.sphere(0.022, { seg: 8, rings: 5 })

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.52 && p[1] < 1.7 && r < 0.3) ao *= 0.72
    if (p[1] > 0.9 && p[1] < 1.02 && r < 0.5) ao *= 0.82
    if (p[1] < 0.45 && r < 0.42) ao *= 0.7
    if (p[2] < -0.35 && n[2] > 0.3) ao *= 0.6
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: bones[B.haR][2], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.25, sway: 0.9, arms: 1.05, hem: 0.7, scarf: 0.55, tempo: 0.85 }, extras: [], top: 2.25, atlas: 'opp' }
}
