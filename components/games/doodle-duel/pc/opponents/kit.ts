// Modelling kit for the opponent looks: catch-light eyes, brows, mouths,
// sleeved arms with several hand types, skirt / torso / leg / chain skin
// weights and the baked vertex AO. Everything writes into one MeshBuilder
// (palette cells from ./opp-palette.ts), so a look stays one draw call.

import type * as pc from 'playcanvas'
import { BoneWeights, LatheOpts, MeshBuilder, V2, V3, clamp, lerp, smooth } from '../geo'

/** Skin weights from a (transformed) vertex position. */
export type WFn = (p: pc.Vec3) => BoneWeights
import { OP, OppCell } from './opp-palette'
import { B, BoneDef, one, two } from './rig'

export const paint = (mb: MeshBuilder, cell: OppCell) => {
  mb.pal = OP[cell]
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const mirror = (v: V3): V3 => [-v[0], v[1], v[2]]

export interface EyeOpts {
  iris?: OppCell
  /** 0 = open, 1 = shut: an upper lid in `lidCell` (sleepy, stern). */
  lid?: number
  lidCell?: OppCell
  /** Lid tilt (deg): + = angry inner-down, − = sad. */
  lidTilt?: number
  /** Pupil offset (fraction of r) to look somewhere. */
  look?: V2
  /** Whole eye glows in this cell (robot visor dots, lich sockets). */
  glow?: OppCell
  /** Eye white squash on x/y. */
  shape?: V2
}

/** One stylised eye: white, iris, pupil and a catch-light glint; `c` = centre, faces +z turned by `yaw`. */
export function eye(mb: MeshBuilder, c: V3, r: number, yaw: number, o: EyeOpts = {}) {
  const [sxk, syk] = o.shape ?? [1.15, 1]
  if (o.glow) {
    paint(mb, o.glow)
    mb.setTransform(c, [0, yaw, 0], [sxk, syk, 0.55])
    mb.sphere(r, { seg: 10, rings: 6 })
    paint(mb, 'glint')
    mb.setTransform(add(c, [r * 0.3, r * 0.35, r * 0.4]), [0, yaw, 0], [1, 1, 0.5])
    mb.sphere(r * 0.28, { seg: 6, rings: 4 })
    return
  }
  const lk = o.look ?? [0, 0]
  const yr = (yaw * Math.PI) / 180
  const fwd = (d: number, dx = 0, dy = 0): V3 => [c[0] + Math.sin(yr) * d + Math.cos(yr) * dx, c[1] + dy, c[2] + Math.cos(yr) * d - Math.sin(yr) * dx]
  paint(mb, 'eyeWhite')
  mb.setTransform(c, [0, yaw, 0], [sxk, syk, 0.6])
  mb.sphere(r, { seg: 12, rings: 8 })
  paint(mb, o.iris ?? 'irisBrown')
  mb.setTransform(fwd(r * 0.42, lk[0] * r, lk[1] * r), [0, yaw, 0], [1, 1, 0.42])
  mb.sphere(r * 0.66, { seg: 10, rings: 6 })
  paint(mb, 'pupil')
  mb.setTransform(fwd(r * 0.62, lk[0] * r, lk[1] * r), [0, yaw, 0], [1, 1, 0.4])
  mb.sphere(r * 0.34, { seg: 8, rings: 5 })
  paint(mb, 'glint')
  mb.setTransform(fwd(r * 0.74, lk[0] * r + r * 0.24, lk[1] * r + r * 0.28), [0, yaw, 0], [1, 1, 0.4])
  mb.sphere(r * 0.16, { seg: 6, rings: 4 })
  if (o.lid && o.lid > 0) {
    paint(mb, o.lidCell ?? 'skinLight')
    const L = Math.PI / 2 - o.lid * Math.PI
    const prof: V2[] = []
    for (let i = 0; i <= 6; i++) {
      const th = lerp(Math.PI / 2, L, i / 6)
      prof.push([Math.max(1e-4, Math.cos(th)) * r * 1.12, Math.sin(th) * r * 1.12])
    }
    // Lid = a cap over the top of the eye, down to latitude L (covers the iris from the front).
    mb.setTransform(c, [0, yaw, o.lidTilt ?? 0], [sxk, syk, 0.8])
    mb.lathe(prof, { seg: 12 })
  }
}

/** A brow / moustache stroke: a tapered tube through 3 points. */
export function stroke(mb: MeshBuilder, pts: V3[], r0: number, r1 = r0, seg = 6) {
  mb.identity()
  mb.tube(pts, (t) => lerp(r0, r1, t) * (0.7 + 0.3 * Math.sin(t * Math.PI)), { seg })
}

/** Curved mouth line (smile > 0, frown < 0) centred at c, on the face plane facing +z. */
export function mouthLine(mb: MeshBuilder, c: V3, w: number, curve: number, r: number, faceR = 0) {
  const pts: V3[] = []
  for (let i = 0; i <= 6; i++) {
    const u = i / 6 - 0.5
    const x = u * w
    const z = faceR > 0 ? Math.sqrt(Math.max(0, faceR * faceR - x * x)) - faceR : 0
    pts.push([c[0] + x, c[1] - curve * (1 - 4 * u * u) * 0.5 + curve * 0.5, c[2] + z])
  }
  mb.identity()
  mb.tube(pts, (t) => r * (0.55 + 0.45 * Math.sin(t * Math.PI)), { seg: 6 })
}

export type HandKind = 'hand' | 'mitten' | 'claw' | 'bony' | 'pincer' | 'stick' | 'fist'

export interface ArmOpts {
  cell: OppCell
  /** Forearm cell (default = cell). */
  lower?: OppCell
  /** Cuff band near the wrist. */
  cuff?: OppCell
  /** Inside of a bell sleeve. */
  lining?: OppCell
  /** Radii: shoulder, elbow, wrist end of the sleeve. */
  r: [number, number, number]
  hand: HandKind
  handCell: OppCell
  /** Second cell (claws, pincer tips, thumb…). */
  handCell2?: OppCell
  handScale?: number
  seg?: number
}

/** A sleeved arm skinned to sh → el → ha, with a hand; side 'R' is x < 0. */
export function arm(mb: MeshBuilder, bones: BoneDef[], side: 'R' | 'L', o: ArmOpts) {
  const sx = side === 'R' ? -1 : 1
  const shI = side === 'R' ? B.shR : B.shL
  const elI = side === 'R' ? B.elR : B.elL
  const haI = side === 'R' ? B.haR : B.haL
  const sh = bones[shI][2]
  const el = bones[elI][2]
  const ha = bones[haI][2]
  const seg = o.seg ?? 12
  const [r0, r1, r2] = o.r
  mb.identity()
  mb.bone = (p) => {
    const d0 = Math.hypot(p.x - el[0], p.y - el[1], p.z - el[2])
    return d0 < 0.08 ? two(shI, elI, smooth(0.08, 0.0, d0) * 0.5 + 0.25) : p.y > el[1] ? one(shI) : one(elI)
  }
  paint(mb, o.cell)
  mb.tube([[sh[0] * 0.88, sh[1] + 0.02, sh[2]], mix3(sh, el, 0.5), el], (t) => lerp(r0, r1, t), { seg })
  const wr = mix3(el, ha, 0.88)
  const mid: V3 = add(mix3(el, wr, 0.5), [sx * 0.008, 0, 0])
  mb.bone = one(elI)
  paint(mb, o.lower ?? o.cell)
  const bell = r2 > r1 * 1.3
  const prof = (t: number) => lerp(r1, r2, bell ? t * t : t)
  mb.tube([el, mid, wr], prof, { seg })
  if (o.cuff) {
    // Separate ring (a palette switch inside one strip would smear through the atlas).
    paint(mb, o.cuff)
    const c0 = mix3(el, wr, 0.84)
    mb.tube([c0, wr], (t) => prof(0.84 + t * 0.16) * 1.06, { seg })
  }
  if (bell && o.lining) {
    const v0 = mb.vcount
    paint(mb, o.lining)
    mb.tube([wr, mid], (t) => prof(1 - t * 0.5) * 0.93, { seg })
    mb.flipNormals(v0)
  }
  mb.bone = one(haI)
  hand(mb, ha, sx, o)
}

function hand(mb: MeshBuilder, ha: V3, sx: number, o: ArmOpts) {
  const s = o.handScale ?? 1
  const c2 = o.handCell2 ?? o.handCell
  paint(mb, o.handCell)
  switch (o.hand) {
    case 'hand':
    case 'bony': {
      const bony = o.hand === 'bony'
      mb.setTransform([ha[0], ha[1] + 0.01 * s, ha[2]], [0, 0, 0], bony ? [0.5, 0.75, 0.75] : [0.62, 0.95, 0.85])
      mb.sphere(0.045 * s, { seg: 10, rings: 6 })
      mb.identity()
      const fr = bony ? 0.0075 : 0.0105
      for (let f = 0; f < 3; f++) {
        const fz = ha[2] + (f - 1) * 0.022 * s
        const fx = ha[0] + sx * 0.004
        mb.tube(
          [
            [fx, ha[1] - 0.025 * s, fz],
            [fx - sx * 0.006 * s, ha[1] - 0.062 * s, fz + 0.004],
            [fx - sx * 0.018 * s, ha[1] - (bony ? 0.095 : 0.087) * s, fz + 0.008],
          ],
          (t) => lerp(fr, fr * 0.8, t) * s,
          { seg: 6 }
        )
      }
      mb.tube(
        [
          [ha[0] - sx * 0.02 * s, ha[1] - 0.005 * s, ha[2] + 0.03 * s],
          [ha[0] - sx * 0.034 * s, ha[1] - 0.035 * s, ha[2] + 0.045 * s],
        ],
        fr * s,
        { seg: 6 }
      )
      break
    }
    case 'mitten': {
      mb.setTransform([ha[0], ha[1] - 0.02 * s, ha[2]], [0, 0, sx * 8], [0.75, 1.05, 0.9])
      mb.sphere(0.06 * s, { seg: 12, rings: 8 })
      paint(mb, c2)
      mb.setTransform([ha[0] - sx * 0.028 * s, ha[1] - 0.005 * s, ha[2] + 0.045 * s], [30, 0, -sx * 30], [0.55, 0.9, 0.55])
      mb.sphere(0.032 * s, { seg: 8, rings: 5 })
      break
    }
    case 'claw': {
      mb.setTransform([ha[0], ha[1] - 0.01 * s, ha[2]], [0, 0, 0], [0.75, 1, 0.95])
      mb.sphere(0.065 * s, { seg: 12, rings: 8 })
      paint(mb, c2)
      mb.identity()
      for (let f = 0; f < 3; f++) {
        const fz = ha[2] + (f - 1) * 0.032 * s
        const fx = ha[0] + sx * 0.01 * s
        const pts: V3[] = []
        for (let i = 0; i <= 5; i++) {
          const a = (i / 5) * 1.6
          pts.push([fx - sx * Math.sin(a) * 0.05 * s, ha[1] - 0.04 * s - Math.sin(a * 0.9) * 0.09 * s, fz + (1 - Math.cos(a)) * 0.02 * s])
        }
        mb.tube(pts, (t) => lerp(0.012, 0.002, t) * s, { seg: 6 })
      }
      break
    }
    case 'pincer': {
      mb.setTransform([ha[0], ha[1], ha[2]], [0, 0, 0])
      mb.cylinder(0.05 * s, 0.045 * s, 0.05 * s, { seg: 12, capTop: true, capBottom: true })
      paint(mb, c2)
      for (const k of [-1, 1]) {
        mb.setTransform([ha[0], ha[1] - 0.05 * s, ha[2] + k * 0.025 * s], [k * 18, 0, 0], [1, 1, 1])
        mb.box(0.03 * s, 0.09 * s, 0.022 * s)
        mb.setTransform([ha[0], ha[1] - 0.1 * s, ha[2] + k * 0.012 * s], [-k * 30, 0, 0], [1, 1, 1])
        mb.box(0.028 * s, 0.05 * s, 0.02 * s)
      }
      break
    }
    case 'fist': {
      // Chunky robot fist: a rounded palm block, three curled finger blocks, a thumb.
      mb.setTransform([ha[0], ha[1] - 0.02 * s, ha[2]])
      roundBox(mb, 0.085 * s, 0.09 * s, 0.1 * s, 0.35, 3, 12)
      paint(mb, c2)
      for (let f = 0; f < 3; f++) {
        const fz = ha[2] + (f - 1) * 0.032 * s
        mb.setTransform([ha[0] - sx * 0.012 * s, ha[1] - 0.08 * s, fz], [0, 0, sx * 25])
        roundBox(mb, 0.05 * s, 0.06 * s, 0.028 * s, 0.4, 3, 10)
      }
      mb.setTransform([ha[0] - sx * 0.035 * s, ha[1] - 0.035 * s, ha[2] + 0.055 * s], [30, 0, -sx * 20])
      roundBox(mb, 0.035 * s, 0.05 * s, 0.03 * s, 0.4, 3, 10)
      break
    }
    case 'stick': {
      // Twig fingers (snowman): three forks off the wrist.
      mb.identity()
      for (let f = 0; f < 3; f++) {
        const a = (f - 1) * 0.6
        mb.tube(
          [
            [ha[0], ha[1] + 0.02, ha[2]],
            [ha[0] + Math.sin(a) * 0.05 * s * sx, ha[1] - 0.05 * s, ha[2] + Math.cos(a) * 0.02],
            [ha[0] + Math.sin(a) * 0.09 * s * sx, ha[1] - 0.09 * s, ha[2] + Math.cos(a) * 0.04],
          ],
          (t) => lerp(0.011, 0.004, t) * s,
          { seg: 5 }
        )
      }
      break
    }
  }
}

/** Skirt / robe skin weights (hips → the four hem bones by direction), Orin's scheme. */
export function skirtBone(hipY: number, bottom = 0.02): WFn {
  return (p: pc.Vec3) => {
    const t = clamp((hipY - p.y) / (hipY - bottom))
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
}

/** Trouser legs: hips at the top, hemL / hemR (by side) below `kneeTop`. */
export function legBone(hipY: number, kneeTop: number): WFn {
  return (p: pc.Vec3) => {
    const k = smooth(hipY, kneeTop, p.y)
    return two(B.hips, p.x >= 0 ? B.hemL : B.hemR, k)
  }
}

/** Torso: hips → spine → chest by height. */
export function torsoBone(bones: BoneDef[]): WFn {
  const lo = bones[B.hips][2][1]
  const hi = bones[B.head][2][1] - 0.04
  return (p: pc.Vec3) => {
    const t = clamp((p.y - lo) / (hi - lo))
    return t < 0.45 ? two(B.hips, B.spine, smooth(0, 0.45, t)) : two(B.spine, B.chest, smooth(0.45, 1, t))
  }
}

/** Scarf / tail / cape: weight to the sc1–sc3 chain by distance along it (root bone = `base`). */
export function chainBone(bones: BoneDef[], base: number): WFn {
  const pts = [bones[B.sc1][2], bones[B.sc2][2], bones[B.sc3][2]]
  const idx = [B.sc1, B.sc2, B.sc3]
  return (p: pc.Vec3) => {
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < 3; i++) {
      const d = Math.hypot(p.x - pts[i][0], p.y - pts[i][1], p.z - pts[i][2])
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    // Blend toward the previous link near the root so the base stays attached.
    if (best === 0) {
      const d0 = Math.hypot(p.x - pts[0][0], p.y - pts[0][1], p.z - pts[0][2])
      return two(base, idx[0], smooth(0, 0.12, d0))
    }
    const prev = pts[best - 1]
    const cur = pts[best]
    const seg = Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) || 1
    const dp = Math.hypot(p.x - prev[0], p.y - prev[1], p.z - prev[2])
    return two(idx[best - 1], idx[best], smooth(0.2, 0.75, dp / seg))
  }
}

/** Kill the tiling detail normal on a run of vertices (skin, metal, glass). */
export function flatUv(mb: MeshBuilder, from: number) {
  for (let i = from * 2; i < mb.uv.length; i++) mb.uv[i] *= 0.02
}

/** Baked vertex AO: darker toward the ground and under overhangs, plus a look-specific term. */
export function bakeAO(mb: MeshBuilder, from: number, extra?: (p: V3, n: V3) => number) {
  mb.shade(from, (p, n) => {
    let ao = lerp(0.62, 1, smooth(0.0, 0.5, p[1]))
    if (p[1] < 0.05) ao *= 0.82
    if (n[1] < -0.6) ao *= 0.76
    if (extra) ao *= extra(p, n)
    return [1, 1, 1, ao]
  })
}

/** AO band: `k` darkening between y0 and y1 within radius r of the axis. */
export function band(p: V3, y0: number, y1: number, r: number, k: number): number {
  if (p[1] < y0 || p[1] > y1) return 1
  return Math.hypot(p[0], p[2]) < r ? k : 1
}

/** A rounded shoe / boot at the floor. */
export function shoe(mb: MeshBuilder, x: number, z: number, cell: OppCell, size = 1, toe = 0) {
  paint(mb, cell)
  mb.setTransform([x, 0.04 * size, z], [0, x > 0 ? 8 : -8, 0], [0.75 * size, 0.6 * size, 1.3 * size])
  mb.sphere(0.07, { seg: 12, rings: 6 })
  if (toe > 0) {
    mb.setTransform([x * 1.08, 0.035 * size, z + 0.09 * size], [-70, x > 0 ? 8 : -8, 0])
    mb.lathe(
      [
        [0.03 * size, 0],
        [0.018 * size, 0.04 * toe],
        [0.001, 0.07 * toe],
      ],
      { seg: 8 }
    )
  }
}

/** Ring of small spheres (buttons, studs, curls) along a circle in a horizontal plane. */
export function beads(mb: MeshBuilder, centre: V3, r: number, n: number, size: number, cells: OppCell[], a0 = 0, arc = Math.PI * 2, ellipse: V2 = [1, 1]) {
  for (let i = 0; i < n; i++) {
    const a = a0 + (arc * (i + 0.5)) / n
    paint(mb, cells[i % cells.length])
    mb.setTransform([centre[0] + Math.sin(a) * r * ellipse[0], centre[1], centre[2] + Math.cos(a) * r * ellipse[1]])
    mb.sphere(size, { seg: 8, rings: 5 })
  }
}

/** Torus around the local y axis (ring radius R, tube radius r), placed by the current transform. */
export function torus(mb: MeshBuilder, R: number, r: number, seg = 24, tubeSeg = 8, opts: { palFn?: (t: number, a: number) => V2; arc?: number; a0?: number } = {}) {
  const prof: V2[] = []
  for (let i = 0; i <= tubeSeg; i++) {
    const th = -Math.PI + (i / tubeSeg) * Math.PI * 2
    prof.push([R + Math.cos(th) * r, Math.sin(th) * r])
  }
  mb.lathe(prof, { seg, arc: opts.arc, a0: opts.a0, palFn: opts.palFn ? (t, a) => (opts.palFn as (t: number, a: number) => V2)(t, a) : undefined })
}

/** Squircle radius factor for a lathe (n = 2 circle, larger = boxier). */
export function squircle(n: number): (a: number) => number {
  return (a: number) => 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), n) + Math.pow(Math.abs(Math.sin(a)), n), 1 / n)
}

/** Rounded box (w × h × d, corner radius ≈ round · min size) as a squircle lathe, centred at the transform origin. */
export function roundBox(mb: MeshBuilder, w: number, h: number, d: number, round = 0.3, n = 4, seg = 20, palFn?: (t: number, a: number, y: number) => V2) {
  const q = 4
  const rr = Math.min(w, h, d) * round
  const prof: V2[] = []
  // Unit-radius profile (x / z stretched by the ellipse): a rounded bottom edge, a straight side, a rounded top edge.
  const edge = (th: number, top: boolean) => {
    const y = top ? h / 2 - rr + Math.sin(th) * rr : -h / 2 + rr + Math.sin(th) * rr
    const r = 0.5 - (rr / Math.max(w, d)) * (1 - Math.cos(th))
    prof.push([Math.max(1e-4, r), y])
  }
  prof.push([1e-4, -h / 2])
  for (let i = 0; i <= q; i++) edge(-Math.PI / 2 + (i / q) * (Math.PI / 2), false)
  for (let i = 0; i <= q; i++) edge((i / q) * (Math.PI / 2), true)
  prof.push([1e-4, h / 2])
  const sq = squircle(n)
  mb.lathe(prof, { seg, ellipse: [w, d], wobble: (a) => sq(a), palFn })
}

/**
 * Lathe with a palette cell per profile segment. Runs of the same cell are built
 * as separate strips: one strip mixing distant cells would smear through the
 * atlas (uv1 interpolates across every cell in between).
 */
export function latheBands(mb: MeshBuilder, prof: V2[], cellOf: (t: number, i: number) => OppCell, opts: Omit<LatheOpts, 'palFn'> = {}) {
  const N = prof.length
  let i0 = 0
  while (i0 < N - 1) {
    const cell = cellOf((i0 + 0.5) / (N - 1), i0)
    let i1 = i0 + 1
    while (i1 < N - 1 && cellOf((i1 + 0.5) / (N - 1), i1) === cell) i1++
    const run = prof.slice(i0, i1 + 1)
    const wob = opts.wobble
    const a = i0
    const n = run.length
    paint(mb, cell)
    mb.lathe(run, { ...opts, wobble: wob ? (ang, tl, y) => wob(ang, (a + tl * (n - 1)) / (N - 1), y) : undefined })
    i0 = i1
  }
}

/** A cape / back sheet: an open arc of a lathe behind the figure (outside + flipped lining), skinned to the sc chain. */
export function cape(mb: MeshBuilder, bones: BoneDef[], prof: V2[], arc: number, outer: OppCell, inner: OppCell, base: number, wobble?: (a: number, t: number) => number, ellipse: V2 = [1, 0.8]) {
  const a0 = -Math.PI / 2 - arc / 2
  mb.identity()
  mb.bone = chainBone(bones, base)
  paint(mb, outer)
  mb.lathe(prof, { seg: 18, arc, a0, ellipse, wobble })
  const v0 = mb.vcount
  paint(mb, inner)
  mb.lathe(
    prof.map(([r, y]): V2 => [r * 0.985, y]),
    { seg: 18, arc, a0, ellipse, wobble, flip: true }
  )
  mb.flipNormals(v0)
}

/** A tapered curved horn / spike along a polyline. */
export function horn(mb: MeshBuilder, pts: V3[], r0: number, seg = 10) {
  mb.identity()
  mb.tube(pts, (t) => Math.max(0.0015, r0 * (1 - t) ** 0.8), { seg })
}

/** A flat double-sided ribbon along a polyline (scarf tail, sash, rag), `across` = width direction. */
export function ribbon(mb: MeshBuilder, pts: V3[], width: number | ((t: number) => number), across: V3, rows = 8) {
  const n = pts.length - 1
  mb.identity()
  mb.grid(
    1,
    rows,
    (u, v) => {
      const f = Math.min(n - 1e-6, v * n)
      const i = Math.floor(f)
      const p = mix3(pts[i], pts[i + 1], f - i)
      const w = (typeof width === 'number' ? width : width(v)) * (u - 0.5)
      return [p[0] + across[0] * w, p[1] + across[1] * w, p[2] + across[2] * w]
    },
    { doubleSided: true }
  )
}

export interface HeadOpts {
  /** Head centre height. */
  y: number
  r?: number
  skin: OppCell
  iris?: OppCell
  brow?: OppCell
  /** Brow angle (deg): + = stern (inner end down). */
  browTilt?: number
  lid?: number
  lidTilt?: number
  lips?: OppCell
  /** Mouth curve: + smile, − frown. */
  smile?: number
  blush?: boolean
  /** Skip the eyes (glasses with glare, goggles…). */
  noEyes?: boolean
  /** Head proportions. */
  scale?: V3
  /** Lashes (a few dark flicks at the outer corners). */
  lashes?: boolean
}

/** A stylised human head: face, ears, nose, catch-light eyes with lids, brows, mouth, cheeks. Bound to whatever mb.bone is. */
export function humanHead(mb: MeshBuilder, o: HeadOpts) {
  const r = o.r ?? 0.125
  const y = o.y
  const sc = o.scale ?? [0.96, 1.05, 0.98]
  const v0 = mb.vcount
  paint(mb, o.skin)
  // neck (flared into the collar so no gap shows at the neckline)
  mb.setTransform([0, y - r * 1.9, -r * 0.08])
  mb.cylinder(r * 0.72, r * 0.42, r * 1.3, { seg: 14 })
  mb.setTransform([0, y, 0], [0, 0, 0], sc)
  mb.sphere(r, { seg: 22, rings: 13 })
  // cheeks / jaw volume
  mb.setTransform([0, y - r * 0.38, r * 0.22], [0, 0, 0], [sc[0] * 0.92, 0.7, 0.86])
  mb.sphere(r, { seg: 18, rings: 9 })
  for (const sx of [-1, 1]) {
    mb.setTransform([sx * r * sc[0] * 0.95, y - r * 0.05, -r * 0.05], [0, 0, 0], [0.38, 0.72, 0.6])
    mb.sphere(r * 0.3, { seg: 8, rings: 5 })
  }
  mb.setTransform([0, y - r * 0.12, r * sc[2] * 0.96], [0, 0, 0], [0.9, 1, 0.9])
  mb.sphere(r * 0.2, { seg: 10, rings: 6 })
  const ex = r * 0.37
  const ey = y + r * 0.14
  const er = r * 0.19
  // On the face surface (a little proud of it, like Orin's eyes).
  const ez = r * sc[2] * Math.sqrt(Math.max(0, 1 - (ex / (r * sc[0])) ** 2 - ((ey - y) / (r * sc[1])) ** 2)) - er * 0.3
  if (!o.noEyes)
    for (const sx of [-1, 1]) {
      eye(mb, [sx * ex, ey, ez], er, sx * 18, { iris: o.iris ?? 'irisBrown', lid: o.lid ?? 0.12, lidCell: o.skin, lidTilt: sx * (o.lidTilt ?? 0) })
      if (o.lashes) {
        paint(mb, 'hairBlack')
        stroke(mb, [
          [sx * (ex + r * 0.12), ey + r * 0.07, ez + r * 0.03],
          [sx * (ex + r * 0.2), ey + r * 0.12, ez - r * 0.01],
        ], r * 0.018, r * 0.006, 4)
      }
    }
  if (o.brow) {
    paint(mb, o.brow)
    const tilt = (o.browTilt ?? 0) * 0.0012
    for (const sx of [-1, 1])
      stroke(mb, [
        [sx * (ex - r * 0.17), ey + r * 0.27 - tilt, ez + r * 0.14],
        [sx * ex, ey + r * 0.33, ez + r * 0.12],
        [sx * (ex + r * 0.17), ey + r * 0.29 + tilt * 0.5, ez + r * 0.02],
      ], r * 0.05, r * 0.03, 5)
  }
  paint(mb, o.lips ?? 'mouth')
  mouthLine(mb, [0, y - r * 0.45, r * 1.07], r * 0.5, (o.smile ?? 0.1) * r, o.lips ? r * 0.065 : r * 0.045, r * 0.9)
  if (o.blush) {
    paint(mb, 'blush')
    for (const sx of [-1, 1]) {
      mb.setTransform([sx * r * 0.56, y - r * 0.22, r * 0.72], [0, sx * 38, 0], [1, 0.62, 0.35])
      mb.sphere(r * 0.2, { seg: 8, rings: 5 })
    }
  }
  flatUv(mb, v0)
}

/** Hair cap: a sphere cap over the head (from latitude `lat` to the crown), tipped back so the hairline clears the eyes. */
export function hairCap(mb: MeshBuilder, c: V3, R: number, cell: OppCell, lat = -0.35, tilt = -32, scale: V3 = [1, 1, 1], wobble?: (a: number, t: number) => number) {
  const prof: V2[] = []
  const n = 9
  for (let i = 0; i <= n; i++) {
    const th = lat + (i / n) * (Math.PI / 2 - lat)
    prof.push([Math.max(1e-4, Math.cos(th) * R), Math.sin(th) * R])
  }
  paint(mb, cell)
  mb.setTransform(c, [tilt, 0, 0], scale)
  mb.lathe(prof, { seg: 26, wobble })
}
