// "Pháp sư Orin" — an original European-style wizard: tall crumpled felt hat
// with a buckled band, warm face with a short beard, layered robe with
// embroidered gold trim, mantle with the hood down, belt with pouches and a
// spellbook, gnarled staff holding a glowing orb. Built procedurally and
// skinned to an 18-bone rig, so a whole character is ONE draw call; idle /
// cast / wind-up / hit / dodge are procedural animations on the bones.
//
// The mesh + skin are built once and shared; every opponent on screen is a
// RigInstance (./rig.ts) with its own bones, SkinInstance and material. Orin
// plays the online rival and every party seat (recoloured per seat).

import type * as pc from 'playcanvas'
import { MeshBuilder, V2, V3, clamp, lerp, smooth } from '../geo'
import { PAL, PalName } from '../mats'
import { B, CharModel, DEFAULT_PROFILE, finishRig, makeBones, one, two } from './rig'

const BONES = makeBones()

/** Model height to the hat tip (m) before scaling. */
export const ORIN_HEIGHT = 2.2

/** Build the shared skinned mesh (once per scene). */
export function buildOrinMesh(device: pc.GraphicsDevice): CharModel {
  const mb = new MeshBuilder()
  const S = (bone: number) => {
    mb.bone = one(bone)
  }
  const P = (n: PalName) => {
    mb.pal = PAL[n]
  }
  const embroider = (a: number): V2 => (Math.sin(a * 26) > 0.35 ? PAL.gold : PAL.goldDark)

  // robe skirt: hips → hem bones by direction, folds toward the hem
  mb.identity()
  mb.bone = (p) => {
    const t = clamp((0.98 - p.y) / 0.96)
    const a = Math.atan2(p.x, p.z)
    const wF = Math.max(0, Math.cos(a))
    const wB = Math.max(0, -Math.cos(a))
    const wL = Math.max(0, Math.sin(a))
    const wR = Math.max(0, -Math.sin(a))
    const k = smooth(0.05, 1, t)
    const a1 = Math.max(wF, wB)
    const a2 = Math.max(wL, wR)
    const s = a1 + a2 || 1
    return { i: [B.hips, wF >= wB ? B.hemF : B.hemB, wL >= wR ? B.hemL : B.hemR, 0], w: [1 - k, (k * a1) / s, (k * a2) / s, 0] }
  }
  const hemFold = (a: number, t: number) => 1 + 0.07 * Math.sin(a * 5 + 0.6) * Math.pow(1 - t, 1.5) + 0.018 * Math.sin(a * 11) * (1 - t)
  const skirt: V2[] = [
    [0.455, 0.0],
    [0.462, 0.03],
    [0.41, 0.16],
    [0.34, 0.42],
    [0.285, 0.7],
    [0.255, 0.9],
    [0.245, 1.0],
  ]
  mb.lathe(skirt, { seg: 48, uvMode: 'tile', tile: 0.5, ellipse: [1, 0.84], wobble: hemFold, palFn: (t, a) => (t < 0.05 ? embroider(a) : t < 0.075 ? PAL.robeDeep : PAL.robe) })
  {
    const v0 = mb.vcount
    mb.lathe(
      skirt.slice(0, 3).map(([r, y]): V2 => [r * 0.975, y + 0.004]),
      { seg: 48, flip: true, ellipse: [1, 0.84], wobble: hemFold, palFn: () => PAL.lining }
    )
    mb.flipNormals(v0)
  }
  mb.lathe(
    [
      [0.47, 0.01],
      [0.42, 0.16],
      [0.35, 0.42],
      [0.297, 0.7],
      [0.265, 0.9],
      [0.255, 0.99],
    ],
    { seg: 8, arc: 0.6, a0: Math.PI / 2 - 0.3, uvMode: 'tile', tile: 0.5, ellipse: [1, 0.86], palFn: (t, a) => (Math.abs(a - Math.PI / 2) > 0.24 ? PAL.gold : PAL.lining) }
  )

  // torso
  mb.bone = (p) => {
    const t = clamp((p.y - 1.0) / 0.5)
    return t < 0.45 ? two(B.hips, B.spine, smooth(0, 0.45, t)) : two(B.spine, B.chest, smooth(0.45, 1, t))
  }
  P('robe')
  mb.lathe(
    [
      [0.245, 0.97],
      [0.26, 1.08],
      [0.285, 1.25],
      [0.275, 1.38],
      [0.2, 1.46],
      [0.1, 1.52],
    ],
    { seg: 28, ellipse: [1, 0.78], tile: 0.5 }
  )
  mb.lathe(
    [
      [0.262, 1.0],
      [0.275, 1.12],
      [0.292, 1.26],
      [0.283, 1.36],
    ],
    { seg: 6, arc: 0.36, a0: Math.PI / 2 - 0.18, ellipse: [1, 0.8], palFn: (t, a) => (Math.abs(a - Math.PI / 2) > 0.13 ? PAL.gold : PAL.lining) }
  )
  P('gold')
  for (const y of [1.12, 1.2, 1.28]) {
    mb.setTransform([0, y, 0.228])
    mb.sphere(0.011, { seg: 6, rings: 4 })
  }

  // belt, buckle, pouches, scroll case, spellbook
  S(B.hips)
  P('leather')
  mb.identity()
  {
    const pr: V2[] = []
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2
      pr.push([0.262 + Math.cos(a) * 0.012, 0.99 + Math.sin(a) * 0.032])
    }
    mb.lathe(pr, { seg: 28, ellipse: [1, 0.8] })
  }
  P('gold')
  mb.setTransform([0, 0.99, 0.214])
  mb.box(0.07, 0.062, 0.014)
  P('leather')
  mb.setTransform([0, 0.99, 0.222])
  mb.box(0.04, 0.034, 0.008)
  for (const [x, z, ry] of [
    [0.17, 0.155, 38],
    [-0.2, 0.12, -52],
  ]) {
    P('leather')
    mb.setTransform([x, 0.935, z], [0, ry, 0])
    mb.box(0.075, 0.085, 0.045)
    P('beardDark')
    mb.setTransform([x, 0.975, z], [0, ry, 0])
    mb.box(0.08, 0.025, 0.05)
  }
  P('parchment')
  mb.setTransform([-0.25, 0.9, -0.02], [0, 0, 82])
  mb.cylinder(0.024, 0.024, 0.15, { seg: 8 })
  mb.bone = (p) => two(B.hips, B.hemL, smooth(0.95, 0.72, p.y))
  P('lining')
  mb.setTransform([0.3, 0.76, 0.06], [0, 78, 6])
  mb.box(0.13, 0.16, 0.045)
  P('parchment')
  mb.setTransform([0.302, 0.76, 0.06], [0, 78, 6])
  mb.box(0.118, 0.15, 0.05)
  P('gold')
  mb.setTransform([0.3, 0.76, 0.06], [0, 78, 6])
  mb.box(0.135, 0.03, 0.052)

  // mantle with embroidered trim, hood down, collar + clasp
  mb.identity()
  mb.bone = (p) => two(B.chest, B.spine, smooth(1.35, 1.2, p.y))
  mb.lathe(
    [
      [0.4, 1.19],
      [0.41, 1.215],
      [0.385, 1.3],
      [0.305, 1.405],
      [0.19, 1.48],
      [0.11, 1.53],
    ],
    { seg: 40, ellipse: [1, 0.86], tile: 0.5, wobble: (a, t) => 1 + 0.012 * Math.sin(a * 7) * (1 - t), palFn: (t, a) => (t < 0.12 ? embroider(a) : t < 0.17 ? PAL.goldDark : PAL.mantle) }
  )
  S(B.chest)
  P('mantle')
  mb.setTransform([0, 1.44, -0.175], [-28, 0, 0], [1.25, 0.8, 0.7])
  mb.sphere(0.12, { seg: 14, rings: 8 })
  P('lining')
  mb.setTransform([0, 1.475, -0.13], [-50, 0, 0], [1.05, 0.55, 0.45])
  mb.sphere(0.115, { seg: 12, rings: 6 })
  P('mantle')
  mb.identity()
  mb.lathe(
    [
      [0.115, 1.49],
      [0.13, 1.55],
      [0.122, 1.59],
    ],
    { seg: 20, ellipse: [1, 0.9] }
  )
  P('gold')
  mb.setTransform([0, 1.47, 0.135])
  mb.sphere(0.024, { seg: 8, rings: 5 })
  P('runeCyan')
  mb.setTransform([0, 1.47, 0.157])
  mb.sphere(0.01, { seg: 6, rings: 4 })

  // head
  S(B.head)
  P('skin')
  mb.identity()
  const headV0 = mb.vcount
  mb.setTransform([0, 1.68, 0.0], [0, 0, 0], [0.96, 1.04, 0.98])
  mb.sphere(0.12, { seg: 20, rings: 12 })
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.114, 1.68, -0.005], [0, 0, 0], [0.38, 0.75, 0.6])
    mb.sphere(0.034, { seg: 6, rings: 4 })
  }
  P('rosy')
  mb.setTransform([0, 1.668, 0.118], [0, 0, 0], [0.9, 0.85, 0.85])
  mb.sphere(0.028, { seg: 10, rings: 6 })
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.066, 1.655, 0.088], [0, 0, 0], [1, 0.7, 0.5])
    mb.sphere(0.022, { seg: 6, rings: 4 })
  }
  for (const sx of [-1, 1]) {
    P('eyeWhite')
    mb.setTransform([sx * 0.043, 1.702, 0.099], [0, sx * 18, 0], [1.25, 0.9, 0.55])
    mb.sphere(0.0175, { seg: 10, rings: 6 })
    P('iris')
    mb.setTransform([sx * 0.041, 1.701, 0.107], [0, sx * 18, 0], [1, 1, 0.45])
    mb.sphere(0.0115, { seg: 8, rings: 5 })
    P('black')
    mb.setTransform([sx * 0.041, 1.701, 0.1115], [0, sx * 18, 0], [1, 1, 0.4])
    mb.sphere(0.006, { seg: 6, rings: 4 })
    P('skin')
    mb.setTransform([sx * 0.043, 1.716, 0.1], [-18, sx * 18, 0], [1.4, 0.5, 0.75])
    mb.sphere(0.019, { seg: 8, rings: 4 })
    P('beard')
    for (let k = 0; k < 3; k++) {
      mb.setTransform([sx * (0.022 + k * 0.021), 1.732 + k * 0.004, 0.106 - k * 0.006], [0, sx * 20, sx * (-14 + k * 6)], [1.25, 0.62, 0.7])
      mb.sphere(0.016, { seg: 6, rings: 4 })
    }
  }
  P('beard')
  mb.identity()
  mb.lathe(
    [
      [0.104, 1.575],
      [0.122, 1.61],
      [0.126, 1.645],
      [0.118, 1.672],
    ],
    { seg: 18, arc: Math.PI * 1.15, a0: Math.PI / 2 - Math.PI * 0.575, ellipse: [0.98, 1.02] }
  )
  mb.setTransform([0, 1.575, 0.06], [12, 0, 0], [1.0, 1.05, 0.78])
  mb.sphere(0.092, { seg: 14, rings: 8, wobble: (a, t) => 1 + 0.05 * Math.sin(a * 9 + t * 5) * Math.sin(t * Math.PI) })
  P('beardDark')
  mb.setTransform([0, 1.555, 0.035], [12, 0, 0], [0.9, 0.9, 0.7])
  mb.sphere(0.088, { seg: 12, rings: 6 })
  P('beard')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.03, 1.643, 0.117], [0, sx * 25, sx * -20], [1.6, 0.6, 0.7])
    mb.sphere(0.019, { seg: 6, rings: 4 })
  }
  P('lining')
  mb.setTransform([0, 1.623, 0.118], [0, 0, 0], [1.6, 0.45, 0.5])
  mb.sphere(0.01, { seg: 6, rings: 4 })
  P('beard')
  mb.setTransform([0, 1.7, -0.035], [0, 0, 0], [1.04, 0.9, 1.0])
  mb.sphere(0.124, { seg: 14, rings: 8 })
  for (let i = headV0 * 2; i < mb.uv.length; i++) mb.uv[i] *= 0.02

  // tall pointed felt hat, soft brim, bent tip, leather band + buckle
  const hatY = 1.775
  mb.setTransform([0, hatY, -0.01], [-7, 0, 0])
  const brim: V2[] = [
    [0.335, -0.012],
    [0.33, 0.0],
    [0.27, 0.012],
    [0.19, 0.02],
    [0.135, 0.03],
  ]
  const brimWave = (a: number, t: number) => 1 + 0.035 * Math.sin(a * 3 + 1) * (1 - t)
  P('felt')
  mb.lathe(brim, { seg: 40, wobble: brimWave })
  P('feltDark')
  {
    const v0 = mb.vcount
    mb.lathe(
      brim.map(([r, y]): V2 => [r, y - 0.01]),
      { seg: 40, flip: true, wobble: brimWave }
    )
    mb.flipNormals(v0)
  }
  const cone: V3[] = [
    [0, 0.0, 0],
    [0, 0.1, 0],
    [0.004, 0.2, -0.004],
    [0.018, 0.29, -0.01],
    [0.05, 0.37, -0.012],
    [0.1, 0.42, -0.008],
    [0.16, 0.43, 0.0],
    [0.205, 0.405, 0.01],
  ]
  P('felt')
  mb.tube(cone, (t) => lerp(0.14, 0.012, Math.pow(t, 0.8)), { seg: 18, wobble: (t, a) => 1 + 0.06 * Math.sin(a * 3 + t * 9) * Math.sin(t * Math.PI) + 0.04 * Math.sin(t * 20) * t })
  P('leather')
  mb.lathe(
    [
      [0.142, 0.025],
      [0.141, 0.075],
      [0.13, 0.078],
    ],
    { seg: 28 }
  )
  P('gold')
  mb.setTransform([0, hatY + 0.05, 0.13], [-7, 0, 0])
  mb.box(0.05, 0.044, 0.012)

  // arms: sleeve to elbow, bell sleeve with embroidered cuff and lining, hand
  for (const side of ['R', 'L'] as const) {
    const sx = side === 'R' ? -1 : 1
    const shI = side === 'R' ? B.shR : B.shL
    const elI = side === 'R' ? B.elR : B.elL
    const haI = side === 'R' ? B.haR : B.haL
    const sh = BONES[shI][2]
    const el = BONES[elI][2]
    const ha = BONES[haI][2]
    mb.identity()
    mb.bone = (p) => {
      const d0 = Math.hypot(p.x - el[0], p.y - el[1], p.z - el[2])
      return d0 < 0.08 ? two(shI, elI, smooth(0.08, 0.0, d0) * 0.5 + 0.25) : p.y > el[1] ? one(shI) : one(elI)
    }
    P('robe')
    mb.tube(
      [
        [sh[0] * 0.9, sh[1] + 0.02, sh[2]],
        [lerp(sh[0], el[0], 0.5), lerp(sh[1], el[1], 0.5), 0.01],
        el,
      ],
      (t) => lerp(0.085, 0.072, t),
      { seg: 12 }
    )
    const wr: V3 = [lerp(el[0], ha[0], 0.9), lerp(el[1], ha[1], 0.9), lerp(el[2], ha[2], 0.9)]
    const mid: V3 = [lerp(el[0], wr[0], 0.5) + sx * 0.01, lerp(el[1], wr[1], 0.5), lerp(el[2], wr[2], 0.5)]
    mb.bone = one(elI)
    const bell = (t: number) => lerp(0.072, 0.142, t * t)
    mb.tube([el, mid, wr], bell, { seg: 16, palFn: (t, a) => (t > 0.84 ? embroider(a * 0.5) : PAL.robe) })
    {
      const v0 = mb.vcount
      mb.tube([wr, mid], (t) => bell(1 - t * 0.5) * 0.94, { seg: 16, palFn: () => PAL.lining })
      mb.flipNormals(v0)
    }
    mb.bone = one(haI)
    P('skin')
    mb.setTransform([ha[0], ha[1] + 0.01, ha[2]], [0, 0, 0], [0.62, 0.95, 0.85])
    mb.sphere(0.045, { seg: 10, rings: 6 })
    mb.identity()
    for (let f = 0; f < 3; f++) {
      const fz = ha[2] + (f - 1) * 0.022
      const fx = ha[0] + sx * 0.004
      const pth: V3[] = [
        [fx, ha[1] - 0.025, fz],
        [fx - sx * 0.006, ha[1] - 0.06, fz + 0.004],
        [fx - sx * 0.018, ha[1] - 0.085, fz + 0.008],
      ]
      mb.tube(pth, (t) => lerp(0.0105, 0.0085, t), { seg: 6 })
    }
    mb.tube(
      [
        [ha[0] - sx * 0.02, ha[1] - 0.005, ha[2] + 0.03],
        [ha[0] - sx * 0.034, ha[1] - 0.035, ha[2] + 0.045],
      ],
      0.0105,
      { seg: 6 }
    )
  }

  // gnarled staff in the right hand, roots cradling a glowing orb
  const ha0 = BONES[B.haR][2]
  const sX = ha0[0]
  const sZ = ha0[2] + 0.01
  const ORB: V3 = [sX, 1.72, sZ]
  {
    mb.bone = one(B.haR)
    mb.identity()
    const shaft: V3[] = []
    for (let i = 0; i <= 12; i++) {
      const y = 0.03 + (i / 12) * 1.56
      shaft.push([sX + Math.sin(i * 1.7) * 0.008 + Math.sin(i * 0.5) * 0.01, y, sZ + Math.cos(i * 1.3) * 0.007])
    }
    P('wood')
    mb.tube(shaft, (t) => lerp(0.021, 0.017, t) * (1 + 0.18 * Math.max(0, Math.sin(t * 31))), { seg: 8, tile: 0.4, wobble: (t, a) => 1 + 0.08 * Math.sin(a * 2 + t * 40) })
    P('woodDark')
    for (const y of [0.52, 0.97, 1.31]) {
      mb.setTransform([sX + 0.012, y, sZ + 0.006])
      mb.sphere(0.022, { seg: 6, rings: 4 })
    }
    mb.identity()
    for (let k = 0; k < 4; k++) {
      const a0 = (k / 4) * Math.PI * 2 + 0.4
      const path: V3[] = []
      for (let i = 0; i <= 8; i++) {
        const t = i / 8
        const a = a0 + t * 2.2
        const r = 0.018 + Math.sin(t * Math.PI) * 0.06
        path.push([ORB[0] + Math.cos(a) * r, 1.58 + t * 0.2, ORB[2] + Math.sin(a) * r])
      }
      mb.tube(path, (t) => lerp(0.011, 0.004, t), { seg: 5 })
    }
    P('crystal')
    mb.setTransform(ORB)
    mb.sphere(0.048, { seg: 14, rings: 8 })
  }
  // pointed-toe boots under the hem
  mb.bone = one(B.root)
  P('leather')
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * 0.1, 0.035, 0.17], [0, sx * 8, 0], [0.75, 0.55, 1.35])
    mb.sphere(0.07, { seg: 10, rings: 5 })
    mb.setTransform([sx * 0.11, 0.03, 0.255], [-70, sx * 8, 0])
    mb.lathe(
      [
        [0.03, 0],
        [0.018, 0.04],
        [0.001, 0.07],
      ],
      { seg: 8 }
    )
  }

  // baked AO
  mb.shade(0, (p, n) => {
    let ao = lerp(0.6, 1, smooth(0.0, 0.5, p[1]))
    const rr = Math.hypot(p[0], p[2])
    const a = Math.atan2(p[0], p[2])
    if (p[1] < 0.98 && rr > 0.2) {
      const t = clamp((0.98 - p[1]) / 0.96)
      ao *= lerp(1, lerp(0.72, 1, 0.5 + 0.5 * Math.sin(a * 5 + 0.6)), smooth(0.1, 0.9, t))
    }
    if (p[1] < 0.06) ao *= 0.8
    if (p[1] > 1.06 && p[1] < 1.21 && rr < 0.36) ao *= 0.72
    if (p[1] > 1.55 && p[1] < 1.77 && rr < 0.16) ao *= lerp(0.8, 1, smooth(1.77, 1.62, p[1]))
    if (p[1] > 0.95 && p[1] < 1.03 && rr < 0.3) ao *= 0.85
    if (n[1] < -0.6) ao *= 0.75
    return [1, 1, 1, ao]
  })

  const { mesh, skin, tris } = finishRig(mb, device, BONES)
  return { mesh, skin, tris, bones: BONES, orb: ORB, orbBone: B.haR, profile: { ...DEFAULT_PROFILE, bob: 0.5 }, extras: [], top: ORIN_HEIGHT, atlas: 'core' }
}
