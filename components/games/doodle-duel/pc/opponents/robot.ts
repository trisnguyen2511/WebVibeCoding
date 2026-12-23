// "Rô-bốt Cục Súc" — a top-heavy brawler robot on a hover thruster: gunmetal
// barrel chest with a glowing core, big shoulder pauldrons, popeye forearms
// with pincer fists, a rounded-box head with a dark visor and two angry cyan
// eye slits, ear discs and a springy antenna with a red bulb. One draw call.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3 } from '../geo'
import { arm, bakeAO, flatUv, latheBands, paint, roundBox, squircle, torsoBone, torus } from './kit'
import { B, CharModel, DEFAULT_PROFILE, ExtraBone, extrasOf, finishRig, makeBones, one, two } from './rig'

export function buildRobot(device: pc.GraphicsDevice): CharModel {
  const extras: ExtraBone[] = [{ name: 'ant', parent: 'head', pos: [0.07, 2.05, -0.03], anim: { kind: 'wobble', amp: 7, speed: 3.4 } }]
  const bones = makeBones(
    {
      hips: 0.98,
      spine: 1.12,
      chest: 1.32,
      neck: 1.62,
      sh: [-0.41, 1.47, 0],
      el: [-0.5, 1.2, 0.05],
      ha: [-0.53, 0.93, 0.14],
      hemY: 0.6,
      hemR: 0.14,
    },
    extras
  )
  const ANT = bones.length - 1
  const mb = new MeshBuilder()

  // hover thruster: a short plated cone, a nozzle and a cyan exhaust glow (it floats)
  mb.identity()
  mb.bone = (p) => two(B.hips, p.z >= 0 ? B.hemF : B.hemB, Math.max(0, Math.min(1, (0.98 - p.y) / 0.5)) * 0.3)
  latheBands(
    mb,
    [
      [0.13, 0.5],
      [0.2, 0.57],
      [0.26, 0.7],
      [0.285, 0.8],
      [0.29, 0.88],
      [0.27, 1.0],
    ],
    (t) => (t > 0.5 && t < 0.7 ? 'steelDark' : 'gunmetal'),
    { seg: 28, ellipse: [1, 0.88] }
  )
  paint(mb, 'steelDark')
  mb.setTransform([0, 0.5, 0])
  torus(mb, 0.14, 0.035, 24, 6)
  paint(mb, 'cyanGlow')
  mb.setTransform([0, 0.47, 0])
  torus(mb, 0.1, 0.022, 20, 6)
  mb.identity()
  mb.lathe(
    [
      [0.02, 0.26],
      [0.07, 0.36],
      [0.095, 0.47],
    ],
    { seg: 16, flip: false }
  )

  // waist rings + barrel chest
  mb.identity()
  mb.bone = torsoBone(bones)
  paint(mb, 'steelDark')
  mb.setTransform([0, 1.0, 0], [0, 0, 0], [1, 1, 0.86])
  torus(mb, 0.27, 0.045, 28, 6)
  paint(mb, 'hazard')
  mb.setTransform([0, 1.065, 0], [0, 0, 0], [1, 1, 0.8])
  torus(mb, 0.335, 0.02, 32, 5)
  mb.identity()
  const sq = squircle(2.6)
  paint(mb, 'gunmetal')
  mb.lathe(
    [
      [0.25, 0.99],
      [0.33, 1.06],
      [0.37, 1.2],
      [0.375, 1.38],
      [0.33, 1.52],
      [0.21, 1.61],
      [0.08, 1.64],
    ],
    { seg: 30, ellipse: [1, 0.78], wobble: (a) => sq(a) }
  )
  // chest plate with the glowing core, vents and rivets
  paint(mb, 'steelLight')
  mb.setTransform([0, 1.3, 0.255], [-6, 0, 0])
  roundBox(mb, 0.38, 0.28, 0.08, 0.3, 4, 16)
  paint(mb, 'steelDark')
  mb.setTransform([0, 1.31, 0.292], [84, 0, 0])
  torus(mb, 0.07, 0.018, 18, 6)
  paint(mb, 'cyanGlow')
  mb.setTransform([0, 1.31, 0.292], [0, 0, 0], [1, 1, 0.45])
  mb.sphere(0.058, { seg: 14, rings: 8 })
  paint(mb, 'steelDark')
  for (const sx of [-1, 1])
    for (let i = 0; i < 3; i++) {
      mb.setTransform([sx * 0.14, 1.35 - i * 0.045, 0.29], [-6, 0, 0])
      mb.box(0.06, 0.016, 0.02)
    }
  paint(mb, 'steelLight')
  for (const [x, y] of [
    [-0.165, 1.42],
    [0.165, 1.42],
    [-0.165, 1.18],
    [0.165, 1.18],
  ]) {
    mb.setTransform([x, y, 0.292])
    mb.sphere(0.012, { seg: 6, rings: 4 })
  }
  // back: a small reactor pack
  paint(mb, 'gunmetal')
  mb.setTransform([0, 1.32, -0.26])
  roundBox(mb, 0.32, 0.32, 0.12, 0.35, 4, 16)
  paint(mb, 'cyanGlow')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.08, 1.32, -0.33], [90, 0, 0])
    mb.cylinder(0.03, 0.03, 0.02, { seg: 10, capTop: true })
  }

  // shoulder pauldrons
  for (const side of ['R', 'L'] as const) {
    const shI = side === 'R' ? B.shR : B.shL
    const sh = bones[shI][2]
    const sx = Math.sign(sh[0])
    mb.bone = one(shI)
    paint(mb, 'gunmetal')
    mb.setTransform([sh[0] * 1.04, sh[1] + 0.05, sh[2]], [0, 0, sx * 14], [1.05, 0.82, 1])
    mb.sphere(0.15, { seg: 16, rings: 9 })
    paint(mb, 'steelDark')
    mb.setTransform([sh[0] * 1.04, sh[1] - 0.04, sh[2]], [0, 0, sx * 14], [1, 1, 0.92])
    torus(mb, 0.13, 0.022, 20, 6)
    paint(mb, 'cyanGlow')
    mb.setTransform([sh[0] * 1.18, sh[1] + 0.06, sh[2] + 0.04], [0, 0, sx * 70], [1, 1, 0.4])
    mb.sphere(0.035, { seg: 8, rings: 5 })
    // elbow joint
    const el = bones[side === 'R' ? B.elR : B.elL][2]
    mb.bone = one(side === 'R' ? B.elR : B.elL)
    paint(mb, 'steelDark')
    mb.setTransform(el)
    mb.sphere(0.075, { seg: 12, rings: 7 })
  }
  for (const side of ['R', 'L'] as const) arm(mb, bones, side, { cell: 'steelDark', lower: 'gunmetal', cuff: 'hazard', r: [0.065, 0.075, 0.12], hand: 'fist', handCell: 'gunmetal', handCell2: 'steelDark', handScale: 1.7, seg: 12 })

  // neck + head
  mb.bone = one(B.head)
  paint(mb, 'steelDark')
  mb.setTransform([0, 1.6, 0])
  mb.cylinder(0.075, 0.07, 0.1, { seg: 14 })
  for (let i = 0; i < 2; i++) {
    mb.setTransform([0, 1.625 + i * 0.03, 0])
    torus(mb, 0.078, 0.01, 16, 4)
  }
  const HY = 1.86
  paint(mb, 'gunmetal')
  mb.setTransform([0, HY, 0])
  roundBox(mb, 0.5, 0.4, 0.44, 0.32, 3.2, 24)
  // visor band, eyes, brow, jaw grille
  paint(mb, 'visor')
  mb.setTransform([0, HY + 0.02, 0.012])
  mb.lathe(
    [
      [0.238, -0.08],
      [0.247, -0.055],
      [0.249, 0.055],
      [0.24, 0.08],
    ],
    { seg: 14, arc: Math.PI * 0.62, a0: Math.PI / 2 - Math.PI * 0.31, ellipse: [1, 0.92], wobble: (a) => sq(a) }
  )
  paint(mb, 'cyanGlow')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.1, HY + 0.025, 0.226], [0, sx * 18, sx * -14], [1.9, 0.55, 0.5])
    mb.sphere(0.034, { seg: 10, rings: 6 })
  }
  paint(mb, 'steelDark')
  mb.setTransform([0, HY + 0.12, 0.19], [-20, 0, 0])
  mb.box(0.4, 0.035, 0.08)
  paint(mb, 'steelLight')
  for (let i = 0; i < 4; i++) {
    mb.setTransform([0, HY - 0.095 - i * 0.022, 0.222])
    mb.box(0.16 - i * 0.02, 0.01, 0.02)
  }
  // ear discs
  for (const sx of [-1, 1]) {
    paint(mb, 'steelDark')
    mb.setTransform([sx * 0.255, HY, 0], [0, 0, sx * -90])
    mb.cylinder(0.085, 0.075, 0.05, { seg: 16, capTop: true })
    paint(mb, 'cyanGlow')
    mb.setTransform([sx * 0.308, HY, 0], [0, 0, 90])
    torus(mb, 0.045, 0.009, 14, 4)
  }
  // antenna (springy)
  mb.bone = one(ANT)
  paint(mb, 'steelDark')
  mb.setTransform(extras[0].pos)
  mb.cylinder(0.032, 0.022, 0.04, { seg: 10 })
  paint(mb, 'steelLight')
  mb.identity()
  const a0: V3 = extras[0].pos
  mb.tube(
    [
      [a0[0], a0[1] + 0.03, a0[2]],
      [a0[0] + 0.005, a0[1] + 0.12, a0[2] - 0.01],
      [a0[0] + 0.012, a0[1] + 0.2, a0[2] - 0.02],
    ],
    0.008,
    { seg: 6 }
  )
  paint(mb, 'redBulb')
  mb.setTransform([a0[0] + 0.012, a0[1] + 0.225, a0[2] - 0.02])
  mb.sphere(0.035, { seg: 10, rings: 6 })

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const ax = Math.abs(p[0])
    if (p[1] > 1.3 && p[1] < 1.46 && ax > 0.27) ao *= 0.72
    if (p[1] > 1.6 && p[1] < 1.68) ao *= 0.7
    if (p[1] > 0.95 && p[1] < 1.03) ao *= 0.8
    if (p[1] < 0.6) ao *= 0.85
    if (n[2] < -0.5 && p[1] > 1.1 && p[1] < 1.5) ao *= 0.85
    return ao
  })
  flatUv(mb, 0)
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: bones[B.haR][2], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 1, sway: 0.7, arms: 0.8, hem: 0.3, servo: 1, float: 0.6 }, extras: extrasOf(bones, extras), top: 2.32, atlas: 'opp' }
}
