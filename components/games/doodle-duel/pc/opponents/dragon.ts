// "Rồng Giấy Tết" — a Tết lion-dance costume come alive: a huge red head with
// a gold brow, a mirror on the forehead, big gold-lidded eyes, a wide toothy
// grin, a gold horn and whiskers, a fluffy orange-and-yellow mane; a scaled red
// cloth body with a fringe whose long tail trails behind on the scarf chain,
// and the dancer's fluffy yellow trousers and black shoes underneath.

import type * as pc from 'playcanvas'
import { MeshBuilder, V3 } from '../geo'
import { arm, bakeAO, chainBone, eye, flatUv, legBone, paint, roundBox, shoe, stroke, torsoBone, torus } from './kit'
import { OP } from './opp-palette'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one } from './rig'

export function buildDragon(device: pc.GraphicsDevice): CharModel {
  const bones = makeBones({
    hips: 0.95,
    spine: 1.12,
    chest: 1.32,
    neck: 1.52,
    sh: [-0.28, 1.42, 0],
    el: [-0.36, 1.15, 0.06],
    ha: [-0.38, 0.92, 0.15],
    hemY: 0.5,
    hemR: 0.12,
    sc: [
      [0, 1.38, -0.32],
      [0, 1.12, -0.64],
      [0, 0.82, -0.92],
    ],
    scParent: 'chest',
  })
  const mb = new MeshBuilder()

  // the dancer's fluffy trousers + shoes
  mb.identity()
  mb.bone = legBone(0.9, 0.55)
  for (const sx of [-1, 1]) {
    mb.identity()
    paint(mb, 'pants')
    mb.tube(
      [
        [sx * 0.13, 0.95, 0],
        [sx * 0.15, 0.55, 0.01],
        [sx * 0.14, 0.2, 0.02],
      ],
      (t) => 0.11 - t * 0.015,
      { seg: 12, wobble: (t, a) => 1 + 0.05 * Math.sin(a * 6 + t * 18) }
    )
    paint(mb, 'mane')
    mb.setTransform([sx * 0.14, 0.2, 0.02])
    torus(mb, 0.1, 0.04, 14, 6)
    shoe(mb, sx * 0.15, 0.07, 'shoe', 1.1)
  }

  // scaled cloth body with a fringe
  mb.identity()
  mb.bone = torsoBone(bones)
  const scales = (t: number, a: number) => (Math.sin(a * 12 + Math.floor(t * 9) * Math.PI * 0.5) > 0.2 ? OP.lionRedDark : OP.lionRed)
  mb.lathe(
    [
      [0.34, 0.6],
      [0.33, 0.8],
      [0.31, 1.0],
      [0.31, 1.2],
      [0.28, 1.38],
      [0.2, 1.48],
      [0.1, 1.52],
    ],
    { seg: 36, ellipse: [1, 0.86], palFn: scales, wobble: (a, t) => 1 + 0.03 * Math.sin(a * 5) * (1 - t) }
  )
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2
    paint(mb, i % 2 ? 'maneLight' : 'mane')
    mb.setTransform([Math.sin(a) * 0.335, 0.6, Math.cos(a) * 0.335 * 0.86], [0, (a * 180) / Math.PI, 180])
    mb.lathe(
      [
        [0.03, 0],
        [0.002, 0.09],
      ],
      { seg: 5 }
    )
  }
  paint(mb, 'lionGold')
  mb.setTransform([0, 0.98, 0], [0, 0, 0], [1, 1, 0.86])
  torus(mb, 0.315, 0.022, 32, 5)

  // the long cloth tail on the chain: a soft tube with a gold spine and fringe
  mb.bone = chainBone(bones, B.chest)
  const sc: V3[] = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  const path: V3[] = [[0, 1.42, -0.18], sc[0], [0, 1.27, -0.48], sc[1], [0, 0.97, -0.8], sc[2], [0, 0.66, -1.0]]
  mb.identity()
  mb.tube(path, (t) => 0.2 * (1 - t * 0.65), { seg: 14, palFn: (t, a) => (Math.sin(a * 6 + t * 30) > 0.3 ? OP.lionRedDark : OP.lionRed) })
  paint(mb, 'lionGold')
  for (let i = 1; i < 6; i++) {
    const u = i / 6
    const f = u * (path.length - 1)
    const k = Math.floor(f)
    const p0 = path[k]
    const p1 = path[Math.min(path.length - 1, k + 1)]
    const p: V3 = [0, p0[1] + (p1[1] - p0[1]) * (f - k), p0[2] + (p1[2] - p0[2]) * (f - k)]
    const r = 0.2 * (1 - u * 0.65)
    mb.setTransform([0, p[1] + r * 0.95, p[2]], [-20, 0, 0])
    mb.lathe(
      [
        [0.03, 0],
        [0.002, 0.08 * (1 - u * 0.5)],
      ],
      { seg: 5, ellipse: [0.4, 1] }
    )
  }
  paint(mb, 'maneLight')
  mb.setTransform([0, 0.64, -1.02])
  mb.sphere(0.09, { seg: 10, rings: 6, wobble: (a, t) => 1 + 0.12 * Math.sin(a * 7 + t * 9) })

  // arms: costume sleeves, fur cuffs, yellow gloves
  for (const side of ['R', 'L'] as const) {
    arm(mb, bones, side, { cell: 'lionRed', r: [0.075, 0.068, 0.07], hand: 'mitten', handCell: 'pants', handCell2: 'pantsDark', handScale: 1.15, seg: 12 })
    const el = bones[side === 'R' ? B.elR : B.elL][2]
    const ha = bones[side === 'R' ? B.haR : B.haL][2]
    mb.bone = one(side === 'R' ? B.elR : B.elL)
    paint(mb, 'mane')
    mb.setTransform([el[0] + (ha[0] - el[0]) * 0.85, el[1] + (ha[1] - el[1]) * 0.85, el[2] + (ha[2] - el[2]) * 0.85], [0, 0, 0], [1, 0.7, 1])
    mb.sphere(0.08, { seg: 10, rings: 6, wobble: (a, t) => 1 + 0.1 * Math.sin(a * 8 + t * 6) })
  }

  // the big lion head
  const headV0 = mb.vcount
  mb.bone = one(B.head)
  const H: V3 = [0, 1.84, 0.06]
  // mane ring behind and around
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    paint(mb, i % 2 ? 'maneLight' : 'mane')
    mb.setTransform([H[0] + Math.cos(a) * 0.33, H[1] + Math.sin(a) * 0.29, H[2] - 0.16], [0, 0, 0], [1, 1, 0.8])
    mb.sphere(0.085, { seg: 10, rings: 6, wobble: (aa, t) => 1 + 0.1 * Math.sin(aa * 7 + t * 8) })
  }
  paint(mb, 'lionRed')
  mb.setTransform(H)
  roundBox(mb, 0.6, 0.46, 0.52, 0.4, 3, 26)
  // gold brow ridge + mirror + horn
  paint(mb, 'lionGold')
  mb.setTransform([0, H[1] + 0.16, H[2] + 0.18], [-12, 0, 0])
  roundBox(mb, 0.62, 0.1, 0.18, 0.45, 3, 20)
  paint(mb, 'mirror')
  mb.setTransform([0, H[1] + 0.22, H[2] + 0.255], [70, 0, 0])
  mb.cylinder(0.05, 0.05, 0.015, { seg: 16, capTop: true })
  paint(mb, 'lionGold')
  mb.setTransform([0, H[1] + 0.22, H[2] + 0.25], [70, 0, 0])
  torus(mb, 0.052, 0.01, 16, 4)
  mb.setTransform([0, H[1] + 0.24, H[2] + 0.02], [20, 0, 0])
  mb.lathe(
    [
      [0.05, 0],
      [0.03, 0.1],
      [0.002, 0.2],
    ],
    { seg: 10 }
  )
  // eyes with gold lids
  for (const sx of [-1, 1]) {
    eye(mb, [sx * 0.14, H[1] + 0.06, H[2] + 0.235], 0.075, sx * 12, { iris: 'pupil', lid: 0.3, lidCell: 'lionGold', shape: [1.05, 1] })
    paint(mb, 'lionGreen')
    mb.setTransform([sx * 0.24, H[1] + 0.13, H[2] + 0.18], [0, sx * 30, 0], [1, 0.6, 0.5])
    mb.sphere(0.05, { seg: 10, rings: 6 })
    paint(mb, 'lionGold')
    for (let k = 0; k < 2; k++)
      stroke(
        mb,
        [
          [sx * 0.26, H[1] - 0.06 - k * 0.04, H[2] + 0.2],
          [sx * 0.36, H[1] - 0.04 - k * 0.07, H[2] + 0.21],
          [sx * 0.44, H[1] - k * 0.1, H[2] + 0.18],
        ],
        0.008,
        0.003,
        4
      )
  }
  // nose + grin: lower jaw, mouth, teeth
  paint(mb, 'lionGold')
  mb.setTransform([0, H[1] - 0.04, H[2] + 0.27], [0, 0, 0], [1.3, 0.9, 0.9])
  mb.sphere(0.05, { seg: 12, rings: 7 })
  paint(mb, 'mouth')
  mb.setTransform([0, H[1] - 0.15, H[2] + 0.17])
  roundBox(mb, 0.44, 0.08, 0.2, 0.4, 3, 16)
  paint(mb, 'lionRedDark')
  mb.setTransform([0, H[1] - 0.22, H[2] + 0.1], [8, 0, 0])
  roundBox(mb, 0.5, 0.1, 0.36, 0.4, 3, 18)
  paint(mb, 'teeth')
  for (let i = -4; i <= 4; i++) {
    mb.setTransform([i * 0.045, H[1] - 0.12, H[2] + 0.262 - Math.abs(i) * 0.006])
    mb.box(0.032, 0.035, 0.02)
  }
  paint(mb, 'tongue')
  mb.setTransform([0, H[1] - 0.17, H[2] + 0.22], [0, 0, 0], [1.6, 0.4, 1])
  mb.sphere(0.06, { seg: 10, rings: 5 })
  // fluffy beard
  for (let i = 0; i < 7; i++) {
    paint(mb, i % 2 ? 'mane' : 'maneLight')
    mb.setTransform([(i - 3) * 0.07, H[1] - 0.3 - Math.abs(i - 3) * -0.012, H[2] + 0.18])
    mb.sphere(0.055, { seg: 8, rings: 5, wobble: (a, t) => 1 + 0.12 * Math.sin(a * 6 + t * 7) })
  }
  flatUv(mb, headV0)

  bakeAO(mb, 0, (p, n) => {
    let ao = 1
    const r = Math.hypot(p[0], p[2])
    if (p[1] > 1.46 && p[1] < 1.6 && r < 0.3) ao *= 0.66
    if (p[1] > 0.5 && p[1] < 0.62 && r < 0.34) ao *= 0.75
    if (n[1] < -0.5 && p[1] > 1.55) ao *= 0.78
    if (p[2] < -0.35 && n[1] < 0) ao *= 0.8
    return ao
  })
  const { mesh, skin, tris } = finishRig(mb, device, bones)
  return { mesh, skin, tris, bones, orb: bones[B.haR][2], orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.6, sway: 1.3, arms: 1.1, hem: 0.8, scarf: 1 }, extras: [], top: 2.2, atlas: 'opp' }
}
