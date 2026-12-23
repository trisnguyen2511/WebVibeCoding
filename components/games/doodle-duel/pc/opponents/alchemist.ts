// "Lão Giả Kim" — the old alchemist: a deep-green robe with lime trim and bell
// sleeves, a leather work apron, a bandolier of glowing vials and belt
// pouches; a bald head ringed by wild white hair, brass goggles pushed up on
// the forehead with green lenses, bushy brows, a big nose and a long white
// beard that swings on the scarf chain; a bubbling flask in his hand.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3 } from '../geo'
import { arm, bakeAO, chainBone, humanHead, paint, skirtBone, torsoBone, torus } from './kit'
import { OppCell } from './opp-palette'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildAlchemist(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 0.95,
    spine: 1.12,
    chest: 1.32,
    neck: 1.52,
    sh: [-0.25, 1.41, 0.02],
    el: [-0.32, 1.14, 0.07],
    ha: [-0.34, 0.92, 0.16],
    hemY: 0.48,
    hemR: 0.13,
    sc: [
      [0, 1.54, 0.12],
      [0, 1.43, 0.15],
      [0, 1.32, 0.15],
    ],
    scParent: 'head',
  })
  const mb = new MeshBuilder()

  // robe to the floor
  const torso = torsoBone(bones)
  const skirt = skirtBone(0.95, 0.02)
  mb.identity()
  mb.bone = (p) => (p.y > 0.95 ? torso(p) : skirt(p))
  const fold = (a: number, t: number) => 1 + 0.06 * Math.sin(a * 5 + 0.6) * Math.max(0, 1 - t * 1.6) + 0.015 * Math.sin(a * 11)
  paint(mb, 'alchRobe')
  mb.lathe(
    [
      [0.43, 0.0],
      [0.435, 0.03],
      [0.38, 0.2],
      [0.31, 0.5],
      [0.27, 0.8],
      [0.26, 1.0],
      [0.275, 1.2],
      [0.26, 1.36],
      [0.18, 1.45],
      [0.09, 1.5],
    ],
    { seg: 40, ellipse: [1, 0.85], wobble: fold }
  )
  {
    const v0 = mb.vcount
    paint(mb, 'alchRobeDeep')
    mb.lathe(
      [
        [0.42, 0.005],
        [0.37, 0.2],
      ],
      { seg: 40, ellipse: [1, 0.85], wobble: fold, flip: true }
    )
    mb.flipNormals(v0)
  }
  paint(mb, 'lime')
  mb.setTransform([0, 0.035, 0], [0, 0, 0], [1, 1, 0.85])
  torus(mb, 0.432, 0.014, 40, 5)
  // leather work apron
  paint(mb, 'leather')
  mb.identity()
  mb.lathe(
    [
      [0.385, 0.25],
      [0.325, 0.5],
      [0.29, 0.8],
      [0.28, 1.0],
      [0.29, 1.2],
      [0.27, 1.33],
    ],
    { seg: 12, arc: 1.3, a0: Math.PI / 2 - 0.65, ellipse: [1.02, 0.89], wobble: (a) => fold(a, 0.6) }
  )
  paint(mb, 'leatherLight')
  for (const sx of [-1, 1]) {
    mb.identity()
    mb.tube(
      [
        [sx * 0.1, 1.33, 0.22],
        [sx * 0.11, 1.46, 0.12],
        [sx * 0.07, 1.52, 0.0],
      ],
      0.012,
      { seg: 5 }
    )
  }
  // belt with pouches
  paint(mb, 'leatherLight')
  mb.setTransform([0, 0.98, 0], [0, 0, 0], [1.03, 1, 0.9])
  torus(mb, 0.265, 0.02, 32, 5)
  paint(mb, 'brass')
  mb.setTransform([0, 0.98, 0.25])
  mb.box(0.05, 0.045, 0.012)
  paint(mb, 'leather')
  for (const [x, z, ry] of [
    [0.22, 0.12, 50],
    [-0.24, 0.08, -60],
  ]) {
    mb.setTransform([x, 0.92, z], [0, ry, 0])
    mb.box(0.08, 0.09, 0.05)
  }
  // bandolier of vials (diagonal)
  paint(mb, 'leatherLight')
  mb.identity()
  const band: V3[] = []
  for (let i = 0; i <= 8; i++) {
    const u = i / 8
    const y = 1.42 - u * 0.36
    const x = -0.2 + u * 0.4
    band.push([x, y, Math.sqrt(Math.max(0, 0.29 * 0.29 - x * x)) * 0.86 + 0.015])
  }
  mb.tube(band, 0.016, { seg: 5 })
  const vials: OppCell[] = ['potion', 'potionPink', 'potion', 'potionPink']
  vials.forEach((c, i) => {
    const p = band[Math.floor(2 + i * 1.5)]
    paint(mb, 'glass')
    mb.setTransform([p[0], p[1] - 0.01, p[2] + 0.02])
    mb.cylinder(0.018, 0.018, 0.07, { seg: 8, capBottom: true })
    paint(mb, c)
    mb.setTransform([p[0], p[1] - 0.008, p[2] + 0.02])
    mb.cylinder(0.014, 0.014, 0.045, { seg: 8, capTop: true, capBottom: true })
    paint(mb, 'cork')
    mb.setTransform([p[0], p[1] + 0.06, p[2] + 0.02])
    mb.cylinder(0.012, 0.01, 0.02, { seg: 6, capTop: true })
  })

  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'alchRobe', lining: 'alchRobeDeep', cuff: 'lime', r: [0.072, 0.068, 0.13], hand: 'hand', handCell: 'skinOld', seg: 14 })

  // bubbling flask in the right hand
  const ha = bones[B.haR][2]
  const FL: V3 = [ha[0] + 0.01, ha[1] - 0.12, ha[2] + 0.05]
  mb.bone = one(B.haR)
  paint(mb, 'glass')
  mb.setTransform(FL)
  mb.sphere(0.075, { seg: 14, rings: 8 })
  mb.setTransform([FL[0], FL[1] + 0.06, FL[2]])
  mb.cylinder(0.022, 0.02, 0.09, { seg: 10 })
  paint(mb, 'potion')
  mb.setTransform([FL[0], FL[1] - 0.008, FL[2]])
  mb.sphere(0.066, { seg: 12, rings: 7 })
  paint(mb, 'cork')
  mb.setTransform([FL[0], FL[1] + 0.15, FL[2]])
  mb.cylinder(0.02, 0.017, 0.03, { seg: 8, capTop: true })
  paint(mb, 'potion')
  for (let i = 0; i < 3; i++) {
    mb.setTransform([FL[0] + (i - 1) * 0.02, FL[1] + 0.2 + i * 0.035, FL[2] + 0.01])
    mb.sphere(0.012 - i * 0.002, { seg: 6, rings: 4 })
  }

  // head: bald crown, wild white hair, goggles on the forehead
  mb.bone = one(B.head)
  const HY = 1.66
  humanHead(mb, { y: HY, r: 0.128, skin: 'skinOld', iris: 'irisGreen', brow: 'hairWhite', browTilt: -6, lid: 0.18, smile: 0.16, blush: true })
  paint(mb, 'skinOld')
  mb.setTransform([0, HY - 0.02, 0.135], [0, 0, 0], [0.9, 1.1, 1])
  mb.sphere(0.034, { seg: 10, rings: 6 })
  // bushy brows: extra tufts
  paint(mb, 'hairWhite')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.06, HY + 0.06, 0.12], [0, sx * 20, sx * -12], [1.8, 0.7, 0.8])
    mb.sphere(0.022, { seg: 8, rings: 5 })
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.92 + (i / 8) * 1.16)
    paint(mb, i % 2 ? 'hairWhiteShade' : 'hairWhite')
    mb.setTransform([Math.cos(a) * 0.14, HY + 0.02 + Math.sin(i * 1.7) * 0.03, Math.sin(a) * 0.11 - 0.02], [0, 0, 0], [1, 1.1, 1])
    mb.sphere(0.07 + (i % 3) * 0.01, { seg: 10, rings: 6, wobble: (aa, t) => 1 + 0.12 * Math.sin(aa * 6 + t * 9) })
  }
  paint(mb, 'brass')
  mb.setTransform([0, HY + 0.08, -0.005], [-18, 0, 0], [1.02, 1, 1.05])
  torus(mb, 0.128, 0.012, 28, 5)
  for (const sx of [-1, 1]) {
    paint(mb, 'brass')
    mb.setTransform([sx * 0.05, HY + 0.11, 0.105], [-55, sx * 10, 0])
    mb.cylinder(0.04, 0.038, 0.04, { seg: 14, capTop: true, capBottom: true })
    paint(mb, 'goggleLens')
    mb.setTransform([sx * 0.05, HY + 0.135, 0.12], [-55, sx * 10, 0])
    mb.cylinder(0.031, 0.031, 0.008, { seg: 14, capTop: true })
  }
  // long white beard on the chain
  mb.bone = chainBone(bones, B.head)
  paint(mb, 'hairWhite')
  mb.identity()
  mb.tube(
    [
      [0, HY - 0.07, 0.09],
      [0, HY - 0.14, 0.135],
      [0, 1.44, 0.15],
      [0, 1.34, 0.15],
      [0.01, 1.26, 0.14],
    ],
    (t) => Math.max(0.006, 0.1 * (1 - t) ** 0.7),
    { seg: 14, wobble: (t, a) => 1 + 0.1 * Math.sin(a * 7 + t * 12) }
  )
  paint(mb, 'hairWhiteShade')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.035, HY - 0.058, 0.12], [0, sx * 25, sx * -25], [1.7, 0.6, 0.7])
    mb.sphere(0.022, { seg: 8, rings: 5 })
  }

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.42 && p[1] < 1.53 && r < 0.18) ao *= 0.68
    if (p[1] < 0.2 && r < 0.4) ao *= 0.8
    if (p[1] > 0.95 && p[1] < 1.01) ao *= 0.85
    if (n[1] < -0.5 && p[1] > 1.5) ao *= 0.8
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: FL, orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.3, sway: 0.95, tempo: 1.1, hem: 1, scarf: 0.55 }, extras: [], top: 1.86, atlas: 'opp' }
}
