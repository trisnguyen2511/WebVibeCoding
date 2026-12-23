// "Bà Chủ Trọ" — the landlady: a stocky woman in a pink polka-dot house dress
// with a cream apron (pocket, bow at the back on the scarf chain), slippers,
// black hair set in pink curlers, gold hoop earrings, red lipstick and a stern
// look; a ring of keys at her hip and the rent bill rolled up in her hand.

import type * as pc from 'playcanvas'
import { MeshBuilder, V2, V3, rng } from '../geo'
import { arm, bakeAO, chainBone, hairCap, humanHead, legBone, paint, ribbon, skirtBone, torsoBone, torus } from './kit'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildLandlady(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 0.92,
    spine: 1.08,
    chest: 1.28,
    neck: 1.48,
    sh: [-0.26, 1.37, 0],
    el: [-0.33, 1.12, 0.05],
    ha: [-0.34, 0.9, 0.14],
    hemY: 0.45,
    hemR: 0.14,
    sc: [
      [0, 0.97, -0.28],
      [0.02, 0.84, -0.32],
      [0.03, 0.7, -0.33],
    ],
    scParent: 'hips',
  })
  const mb = new MeshBuilder()

  // calves + slippers
  mb.identity()
  mb.bone = legBone(0.6, 0.35)
  paint(mb, 'skinLight')
  for (const sx of [-1, 1]) {
    mb.identity()
    mb.tube(
      [
        [sx * 0.11, 0.45, 0],
        [sx * 0.115, 0.22, 0.01],
        [sx * 0.11, 0.07, 0.02],
      ],
      (t) => 0.065 - t * 0.02,
      { seg: 10 }
    )
    paint(mb, 'slipper')
    mb.setTransform([sx * 0.12, 0.035, 0.06], [0, sx * 6, 0], [0.85, 0.45, 1.5])
    mb.sphere(0.07, { seg: 12, rings: 6 })
    paint(mb, 'skinLight')
  }

  // house dress with polka dots
  const torso = torsoBone(bones)
  const skirt = skirtBone(0.92, 0.36)
  mb.identity()
  mb.bone = (p) => (p.y > 0.92 ? torso(p) : skirt(p))
  const prof: V2[] = [
    [0.37, 0.36],
    [0.355, 0.5],
    [0.325, 0.75],
    [0.305, 0.95],
    [0.315, 1.1],
    [0.32, 1.22],
    [0.28, 1.36],
    [0.19, 1.44],
    [0.08, 1.49],
  ]
  const wave = (a: number, t: number) => 1 + 0.035 * Math.sin(a * 7 + 0.3) * Math.max(0, 0.5 - t) * 2
  paint(mb, 'dressPink')
  mb.lathe(prof, { seg: 40, ellipse: [1, 0.86], wobble: wave })
  {
    const v0 = mb.vcount
    paint(mb, 'dressPinkDeep')
    mb.lathe(
      [
        [0.36, 0.365],
        [0.345, 0.48],
      ],
      { seg: 40, ellipse: [1, 0.86], wobble: wave, flip: true }
    )
    mb.flipNormals(v0)
  }
  // dots on the surface (seeded)
  const R = rng(7)
  paint(mb, 'dressDot')
  const radiusAt = (y: number) => {
    for (let i = 0; i < prof.length - 1; i++) if (y >= prof[i][1] && y <= prof[i + 1][1]) return prof[i][0] + ((prof[i + 1][0] - prof[i][0]) * (y - prof[i][1])) / (prof[i + 1][1] - prof[i][1])
    return 0.3
  }
  for (let i = 0; i < 34; i++) {
    const y = 0.42 + R() * 0.95
    const a = R() * Math.PI * 2
    if (Math.sin(a) > 0.5 && y < 0.98) continue // under the apron
    const r = radiusAt(y) * wave(a, (y - 0.36) / 1.13) + 0.004
    mb.setTransform([Math.cos(a) * r, y, Math.sin(a) * r * 0.86], [0, 90 - (a * 180) / Math.PI, 0], [1, 1, 0.4])
    mb.sphere(0.024, { seg: 6, rings: 4 })
  }
  // apron: front panel, pocket, waistband
  paint(mb, 'apron')
  mb.identity()
  mb.lathe(
    [
      [0.385, 0.5],
      [0.352, 0.75],
      [0.33, 0.97],
    ],
    { seg: 12, arc: 1.5, a0: Math.PI / 2 - 0.75, ellipse: [1.0, 0.92] }
  )
  paint(mb, 'apronDark')
  mb.setTransform([0.07, 0.72, 0.322], [-6, 12, 0])
  mb.box(0.13, 0.1, 0.015, 0.3)
  mb.setTransform([0, 0.97, 0], [0, 0, 0], [1.04, 1, 0.92])
  torus(mb, 0.31, 0.018, 36, 5)
  // apron bow at the back
  mb.bone = chainBone(bones, B.hips)
  paint(mb, 'apron')
  const sc: V3[] = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.06, 0.98, -0.28], [0, 0, sx * 30], [1.4, 0.8, 0.5])
    mb.sphere(0.04, { seg: 8, rings: 5 })
    ribbon(mb, [[sx * 0.02, 0.97, -0.28], [sc[1][0] + sx * 0.03, sc[1][1], sc[1][2]], [sc[2][0] + sx * 0.05, sc[2][1], sc[2][2]]], 0.045, [1, 0, 0], 6)
  }

  // keys on a ring at the right hip
  mb.bone = one(B.hips)
  paint(mb, 'gold')
  mb.setTransform([-0.3, 0.9, 0.1], [0, 60, 90])
  torus(mb, 0.035, 0.006, 14, 4)
  for (let k = 0; k < 3; k++) {
    mb.setTransform([-0.31 + (k - 1) * 0.015, 0.84 - k * 0.006, 0.12], [0, 60, (k - 1) * 15])
    mb.box(0.014, 0.06, 0.006)
  }

  // arms: puff sleeves, bare forearms
  for (const side of ['R', 'L'] as const) {
    arm(mb, bones, side, { cell: 'dressPink', lower: 'skinLight', r: [0.08, 0.055, 0.045], hand: 'hand', handCell: 'skinLight', handScale: 1.1, seg: 12 })
    const sh = bones[side === 'R' ? B.shR : B.shL][2]
    mb.bone = one(side === 'R' ? B.shR : B.shL)
    paint(mb, 'dressPink')
    mb.setTransform([sh[0] * 1.08, sh[1] - 0.06, sh[2]], [0, 0, 0], [1, 0.9, 1])
    mb.sphere(0.095, { seg: 14, rings: 8 })
  }
  // rent bill in the right hand
  const ha = bones[B.haR][2]
  mb.bone = one(B.haR)
  paint(mb, 'paper')
  mb.setTransform([ha[0] + 0.1, ha[1] - 0.06, ha[2] + 0.02], [0, 0, 90])
  mb.cylinder(0.022, 0.022, 0.2, { seg: 10, capTop: true, capBottom: true })
  paint(mb, 'tie')
  mb.setTransform([ha[0] + 0.01, ha[1] - 0.06, ha[2] + 0.02], [0, 0, 90])
  torus(mb, 0.024, 0.004, 12, 4)

  // head, hair, curlers, earrings
  mb.bone = one(B.head)
  const HY = 1.64
  humanHead(mb, { y: HY, r: 0.13, skin: 'skinLight', iris: 'irisBrown', brow: 'hairBlack', browTilt: 14, lid: 0.32, lidTilt: 8, lips: 'lipRed', smile: -0.06, blush: true, lashes: true })
  hairCap(mb, [0, HY + 0.01, -0.012], 0.142, 'hairBlack', -0.5, -44, [1.02, 1.05, 1])
  paint(mb, 'hairBlack')
  mb.setTransform([0, HY - 0.05, -0.1], [0, 0, 0], [1.1, 0.9, 0.8])
  mb.sphere(0.1, { seg: 14, rings: 8 })
  const curls: [number, number, number][] = [
    [-0.075, HY + 0.13, 0.05],
    [0.0, HY + 0.15, 0.06],
    [0.075, HY + 0.13, 0.05],
    [-0.045, HY + 0.155, -0.04],
    [0.045, HY + 0.155, -0.04],
  ]
  curls.forEach(([x, y, z], i) => {
    paint(mb, i % 2 ? 'curlerLight' : 'curler')
    mb.setTransform([x + 0.05, y, z], [0, 0, 90])
    mb.cylinder(0.034, 0.034, 0.1, { seg: 12, capTop: true, capBottom: true })
  })
  paint(mb, 'gold')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.128, HY - 0.07, -0.005], [0, 0, 90])
    torus(mb, 0.028, 0.0055, 14, 4)
  }

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.42 && p[1] < 1.52 && r < 0.16) ao *= 0.7
    if (p[1] < 0.42 && r < 0.3) ao *= 0.75
    if (n[1] < -0.5 && p[1] > 1.6) ao *= 0.8
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: [ha[0], ha[1] - 0.06, ha[2] + 0.02], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.3, sway: 1, arms: 1, hem: 0.8, scarf: 0.6 }, extras: [], top: 1.86, atlas: 'opp' }
}
