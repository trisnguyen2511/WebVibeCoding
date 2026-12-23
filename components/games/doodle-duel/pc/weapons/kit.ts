// Modelling kit for the weapon models: three.js-style primitives (same sizes,
// axes and centring as the old R3F weapon-models.tsx, so every authored grip
// still fits) written into MeshBuilders, with a transform stack, PBR "cells"
// from the item palette (./item-palette.ts) and two outputs:
//   - opaque: the shared item material (one draw call per model),
//   - glass:  the same palette, alpha-blended, opacity from the vertex alpha
//             (canopies, shield faces, balloons, ice).
// Rotations are radians in three.js 'XYZ' order (R = Rx·Ry·Rz).

import * as pc from 'playcanvas'
import { BoneWeights, MeshBuilder, Rgba, V2, V3 } from '../geo'
import { ItemCell, ITEM_PAL } from './item-palette'

const TAU = Math.PI * 2

export interface Xf {
  p?: V3
  /** Euler (radians, three.js 'XYZ'). */
  r?: V3
  /** Or an explicit rotation (wins over `r`). */
  q?: pc.Quat
  s?: V3 | number
}

/** sRGB hex → linear rgb (vertex colours multiply the linear albedo). */
export function hexLinear(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  const ch = (v: number) => Math.pow(v / 255, 2.2)
  return [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255)]
}

const AX = new pc.Vec3(1, 0, 0)
const AY = new pc.Vec3(0, 1, 0)
const AZ = new pc.Vec3(0, 0, 1)

/** three.js Euler 'XYZ' (radians) → quaternion. */
export function quatXYZ(r: V3, out: pc.Quat): pc.Quat {
  const qx = new pc.Quat().setFromAxisAngle(AX, (r[0] * 180) / Math.PI)
  const qy = new pc.Quat().setFromAxisAngle(AY, (r[1] * 180) / Math.PI)
  const qz = new pc.Quat().setFromAxisAngle(AZ, (r[2] * 180) / Math.PI)
  return out.copy(qx).mul(qy).mul(qz)
}

function xfMatrix(t: Xf | undefined, out: pc.Mat4): pc.Mat4 {
  if (!t) return out.setIdentity()
  const p = t.p ?? [0, 0, 0]
  const s = t.s === undefined ? [1, 1, 1] : typeof t.s === 'number' ? [t.s, t.s, t.s] : t.s
  const q = t.q ? t.q : t.r ? quatXYZ(t.r, new pc.Quat()) : new pc.Quat()
  return out.setTRS(new pc.Vec3(p[0], p[1], p[2]), q, new pc.Vec3(s[0], s[1], s[2]))
}

export type ModelVariant = 'held' | 'ghost' | 'flying' | 'spark' | 'frame' | 'creature'

export class Kit {
  readonly opaque = new MeshBuilder()
  readonly glass = new MeshBuilder()
  /** Where primitives go now (opaque unless inside `glassy`). */
  private cur: MeshBuilder = this.opaque
  private stack: pc.Mat4[] = [new pc.Mat4()]
  private m = new pc.Mat4()
  private l = new pc.Mat4()
  /** Skinned rig build: bone binding for the following primitives (null = unskinned build). */
  private rigging: boolean
  /** Opacity of glass primitives inside `glassy`. */
  private glassAlpha = 1

  constructor(
    readonly variant: ModelVariant,
    /** Shield radius (m) the model is authored at (shields only; 1 otherwise). */
    readonly r = 1,
    rig = false
  ) {
    this.rigging = rig
  }

  get rig(): boolean {
    return this.rigging
  }

  get ghost(): boolean {
    return this.variant === 'ghost'
  }

  // ── transform stack ───────────────────────────────────────
  push(t: Xf) {
    const top = this.stack[this.stack.length - 1]
    this.stack.push(new pc.Mat4().mul2(top, xfMatrix(t, this.l)))
  }

  pop() {
    if (this.stack.length > 1) this.stack.pop()
  }

  /** Run `fn` inside a group transform. */
  group(t: Xf, fn: () => void) {
    this.push(t)
    fn()
    this.pop()
  }

  private apply(t?: Xf): MeshBuilder {
    const top = this.stack[this.stack.length - 1]
    this.m.mul2(top, xfMatrix(t, this.l))
    this.cur.setMatrix(this.m)
    return this.cur
  }

  /** The current target builder with the group transform applied (for hand-made triangles). */
  raw(): MeshBuilder {
    return this.apply()
  }

  // ── surface ───────────────────────────────────────────────
  /** Colour (sRGB hex) and PBR cell for the following primitives. */
  paint(hex: string, cell: ItemCell = 'satin', ao = 1): this {
    const [r, g, b] = hexLinear(hex)
    this.opaque.pal = ITEM_PAL[cell]
    this.opaque.color = [r, g, b, ao]
    this.glass.pal = ITEM_PAL[cell]
    this.glass.color = [r, g, b, this.glassAlpha]
    return this
  }

  /** Emissive accent (old `<Glow>`): the intensity picks the glow cell. */
  glow(hex: string, intensity = 2.2): this {
    return this.paint(hex, intensity >= 2.9 ? 'glowHi' : intensity >= 1.5 ? 'glow' : intensity >= 0.5 ? 'glowLo' : 'lit')
  }

  /** Primitives inside `fn` go to the see-through mesh with this opacity (left out of rig builds: halos there are FX). */
  glassy(opacity: number, fn: () => void) {
    if (this.rigging) return
    const prev = this.cur
    const prevA = this.glassAlpha
    this.cur = this.glass
    this.glassAlpha = opacity
    const c = this.glass.color
    this.glass.color = [c[0], c[1], c[2], opacity]
    fn()
    this.cur = prev
    this.glassAlpha = prevA
  }

  /** Bind the following primitives rigidly to rig bone `i` (only in rig builds). */
  bone(i: number) {
    const b: BoneWeights = { i: [i, 0, 0, 0], w: [1, 0, 0, 0] }
    if (this.rigging) {
      this.opaque.bone = b
      this.glass.bone = b
    }
  }

  // ── primitives (three.js conventions) ─────────────────────
  box(w: number, h: number, d: number, t?: Xf): this {
    this.apply(t).box(w, h, d)
    return this
  }

  /** CylinderGeometry(radiusTop, radiusBottom, height, seg, 1, openEnded), centred on y. */
  cyl(rt: number, rb: number, h: number, seg = 12, t?: Xf, open = false): this {
    const mb = this.apply(t)
    const P: V2[] = []
    const y0 = -h / 2
    const y1 = h / 2
    // Duplicated rows give hard edges at the caps (the band between them has no area).
    if (!open) P.push([1e-4, y0], [rb, y0])
    P.push([Math.max(rb, 1e-4), y0], [Math.max(rt, 1e-4), y1])
    if (!open && rt > 1e-4) P.push([rt, y1], [1e-4, y1])
    mb.lathe(P, { seg, a0: Math.PI / 2 })
    return this
  }

  /** ConeGeometry(radius, height, seg): apex at +h/2. */
  cone(r: number, h: number, seg = 12, t?: Xf, open = false): this {
    return this.cyl(0, r, h, seg, t, open)
  }

  /** Tapered, rounded tube through points (radius per t). */
  tube(path: V3[], radius: number | ((t: number) => number), seg = 8, t?: Xf): this {
    this.apply(t).tube(path, radius, { seg })
    return this
  }

  sphere(r: number, seg = 16, rings = 12, t?: Xf, part: 'full' | 'bottom' | 'top' = 'full'): this {
    const mb = this.apply(t)
    const prof: V2[] = []
    const a0 = part === 'top' ? 0 : -Math.PI / 2
    const a1 = part === 'bottom' ? 0 : Math.PI / 2
    for (let i = 0; i <= rings; i++) {
      const a = a0 + ((a1 - a0) * i) / rings
      const pole = (i === 0 && part !== 'top') || (i === rings && part !== 'bottom')
      prof.push([Math.cos(a) * r + (pole ? 1e-4 : 0), Math.sin(a) * r])
    }
    mb.lathe(prof, { seg, a0: Math.PI / 2 })
    return this
  }

  /** CapsuleGeometry(radius, length): along y, total height length + 2r. */
  capsule(r: number, len: number, seg = 10, t?: Xf): this {
    const mb = this.apply(t)
    const prof: V2[] = []
    const n = 5
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (Math.PI / 2) * (i / n)
      prof.push([Math.cos(a) * r + (i === 0 ? 1e-4 : 0), -len / 2 + Math.sin(a) * r])
    }
    for (let i = 0; i <= n; i++) {
      const a = (Math.PI / 2) * (i / n)
      prof.push([Math.cos(a) * r + (i === n ? 1e-4 : 0), len / 2 + Math.sin(a) * r])
    }
    mb.lathe(prof, { seg, a0: Math.PI / 2 })
    return this
  }

  /** TorusGeometry(R, tube, radialSeg, tubularSeg, arc): in the XY plane, arc from +x towards +y. */
  torus(R: number, tube: number, radial = 8, tubular = 24, arc = TAU, t?: Xf): this {
    const mb = this.apply(t)
    const base = mb.vcount
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * TAU
      for (let i = 0; i <= tubular; i++) {
        const u = (i / tubular) * arc
        const cx = Math.cos(u)
        const cy = Math.sin(u)
        const rr = R + tube * Math.cos(v)
        mb.v(rr * cx, rr * cy, tube * Math.sin(v), Math.cos(v) * cx, Math.cos(v) * cy, Math.sin(v), i / tubular, j / radial)
      }
    }
    const cols = tubular + 1
    for (let j = 0; j < radial; j++)
      for (let i = 0; i < tubular; i++) {
        const a = base + j * cols + i
        mb.quad(a, a + cols, a + cols + 1, a + 1)
      }
    return this
  }

  /** Filled polygon in the XY plane (fan from `centre`), facing +z; `both` adds the back face. */
  shape(pts: V2[], t?: Xf, both = true, centre?: V2): this {
    const mb = this.apply(t)
    let cx = 0
    let cy = 0
    if (centre) {
      cx = centre[0]
      cy = centre[1]
    } else {
      for (const p of pts) {
        cx += p[0] / pts.length
        cy += p[1] / pts.length
      }
    }
    for (const side of both ? [1, -1] : [1]) {
      const c = mb.v(cx, cy, side * 1e-4, 0, 0, side, 0.5, 0.5)
      const first = mb.vcount
      for (const p of pts) mb.v(p[0], p[1], side * 1e-4, 0, 0, side, 0, 0)
      for (let i = 0; i < pts.length; i++) {
        const a = first + i
        const b = first + ((i + 1) % pts.length)
        if (side > 0) mb.tri(c, a, b)
        else mb.tri(c, b, a)
      }
    }
    return this
  }

  /** CircleGeometry(r, seg, thetaStart, thetaLength): XY plane, facing +z (double-sided). */
  circle(r: number, seg = 24, t?: Xf, a0 = 0, arc = TAU, both = true): this {
    const pts: V2[] = []
    const full = Math.abs(arc - TAU) < 1e-6
    const n = full ? seg : seg + 1
    for (let i = 0; i < n; i++) {
      const a = a0 + (arc * i) / seg
      pts.push([Math.cos(a) * r, Math.sin(a) * r])
    }
    return this.shape(pts, t, both, full ? [0, 0] : [0, 0])
  }

  /** RingGeometry(inner, outer, seg): XY plane, facing +z (double-sided). */
  ring(inner: number, outer: number, seg = 32, t?: Xf, a0 = 0, arc = TAU): this {
    const mb = this.apply(t)
    for (const side of [1, -1]) {
      const base = mb.vcount
      for (let i = 0; i <= seg; i++) {
        const a = a0 + (arc * i) / seg
        const c = Math.cos(a)
        const s = Math.sin(a)
        mb.v(c * inner, s * inner, side * 1e-4, 0, 0, side, 0, 0)
        mb.v(c * outer, s * outer, side * 1e-4, 0, 0, side, 1, 0)
      }
      for (let i = 0; i < seg; i++) {
        const a = base + i * 2
        if (side > 0) mb.quad(a, a + 1, a + 3, a + 2)
        else mb.quad(a, a + 2, a + 3, a + 1)
      }
    }
    return this
  }

  /** PlaneGeometry(w, h): XY plane, facing +z (double-sided). */
  plane(w: number, h: number, t?: Xf): this {
    return this.shape(
      [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ],
      t,
      true,
      [0, 0]
    )
  }

  /** Flat-shaded polyhedron: one normal per face. */
  private faceted(verts: V3[], faces: number[][], t?: Xf): this {
    const mb = this.apply(t)
    for (const f of faces) {
      const a = verts[f[0]]
      const b = verts[f[1]]
      const c = verts[f[2]]
      const ux = b[0] - a[0]
      const uy = b[1] - a[1]
      const uz = b[2] - a[2]
      const vx = c[0] - a[0]
      const vy = c[1] - a[1]
      const vz = c[2] - a[2]
      let nx = uy * vz - uz * vy
      let ny = uz * vx - ux * vz
      let nz = ux * vy - uy * vx
      const l = Math.hypot(nx, ny, nz) || 1
      nx /= l
      ny /= l
      nz /= l
      // Outward: away from the origin.
      const mx = (a[0] + b[0] + c[0]) / 3
      const my = (a[1] + b[1] + c[1]) / 3
      const mz = (a[2] + b[2] + c[2]) / 3
      const flip = nx * mx + ny * my + nz * mz < 0
      const s = flip ? -1 : 1
      const base = mb.vcount
      for (const k of f) {
        const p = verts[k]
        mb.v(p[0], p[1], p[2], nx * s, ny * s, nz * s, 0, 0)
      }
      for (let i = 1; i < f.length - 1; i++) {
        if (flip) mb.tri(base, base + i + 1, base + i)
        else mb.tri(base, base + i, base + i + 1)
      }
    }
    return this
  }

  /** Faceted pyramid / cone (flat-shaded ConeGeometry with few segments), apex at +h/2. */
  pyramid(r: number, h: number, seg = 4, t?: Xf): this {
    const v: V3[] = [[0, h / 2, 0], [0, -h / 2, 0]]
    const f: number[][] = []
    for (let i = 0; i < seg; i++) {
      const a = Math.PI / 2 + (i / seg) * TAU
      v.push([Math.cos(a) * r, -h / 2, Math.sin(a) * r])
    }
    for (let i = 0; i < seg; i++) {
      const a = 2 + i
      const b = 2 + ((i + 1) % seg)
      f.push([0, a, b], [1, b, a])
    }
    return this.faceted(v, f, t)
  }

  octa(r: number, t?: Xf): this {
    const v: V3[] = [
      [r, 0, 0],
      [-r, 0, 0],
      [0, r, 0],
      [0, -r, 0],
      [0, 0, r],
      [0, 0, -r],
    ]
    const f = [
      [0, 2, 4],
      [2, 1, 4],
      [1, 3, 4],
      [3, 0, 4],
      [2, 0, 5],
      [1, 2, 5],
      [3, 1, 5],
      [0, 3, 5],
    ]
    return this.faceted(v, f, t)
  }

  /** IcosahedronGeometry(r, detail), flat shaded (`jitter` roughens it into a rock). */
  ico(r: number, detail = 0, t?: Xf, jitter = 0, seed = 1): this {
    const g = (1 + Math.sqrt(5)) / 2
    let verts: V3[] = [
      [-1, g, 0],
      [1, g, 0],
      [-1, -g, 0],
      [1, -g, 0],
      [0, -1, g],
      [0, 1, g],
      [0, -1, -g],
      [0, 1, -g],
      [g, 0, -1],
      [g, 0, 1],
      [-g, 0, -1],
      [-g, 0, 1],
    ]
    let faces = [
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11],
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8],
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9],
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1],
    ]
    for (let d = 0; d < detail; d++) {
      const mid = new Map<string, number>()
      const mp = (a: number, b: number) => {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`
        let i = mid.get(key)
        if (i === undefined) {
          const A = verts[a]
          const B = verts[b]
          verts.push([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2])
          i = verts.length - 1
          mid.set(key, i)
        }
        return i
      }
      const nf: number[][] = []
      for (const [a, b, c] of faces) {
        const ab = mp(a, b)
        const bc = mp(b, c)
        const ca = mp(c, a)
        nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca])
      }
      faces = nf
    }
    let s = seed >>> 0
    const rnd = () => {
      s = (s * 16807) % 2147483647
      return s / 2147483647
    }
    verts = verts.map((p) => {
      const l = Math.hypot(p[0], p[1], p[2])
      const k = (r / l) * (1 + (jitter ? (rnd() - 0.5) * 2 * jitter : 0))
      return [p[0] * k, p[1] * k, p[2] * k]
    })
    return this.faceted(verts, faces, t)
  }

  /** Extruded polygon (fan caps from `centre`, straight sides), depth along z centred on 0. */
  extrude(pts: V2[], depth: number, t?: Xf, centre: V2 = [0, 0], bevel = 0): this {
    const mb = this.apply(t)
    const h = depth / 2
    // Caps (slightly inset when bevelled).
    for (const side of [1, -1]) {
      const z = side * (h + bevel)
      const c = mb.v(centre[0], centre[1], z, 0, 0, side, 0.5, 0.5)
      const first = mb.vcount
      for (const p of pts) {
        const k = bevel ? 1 - bevel / Math.max(1e-6, Math.hypot(p[0] - centre[0], p[1] - centre[1])) : 1
        mb.v(centre[0] + (p[0] - centre[0]) * k, centre[1] + (p[1] - centre[1]) * k, z, 0, 0, side, 0, 0)
      }
      for (let i = 0; i < pts.length; i++) {
        const a = first + i
        const b = first + ((i + 1) % pts.length)
        if (side > 0) mb.tri(c, a, b)
        else mb.tri(c, b, a)
      }
    }
    // Sides (and bevel bands), one flat normal per edge.
    const n = pts.length
    let area = 0
    for (let i = 0; i < n; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % n]
      area += a[0] * b[1] - b[0] * a[1]
    }
    const ccw = area > 0
    for (let i = 0; i < n; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % n]
      let nx = b[1] - a[1]
      let ny = -(b[0] - a[0])
      if (!ccw) {
        nx = -nx
        ny = -ny
      }
      const l = Math.hypot(nx, ny) || 1
      nx /= l
      ny /= l
      const band = (z0: number, z1: number, k0: number, k1: number, nz: number) => {
        const ins = (p: V2, k: number): V2 => {
          if (!k) return p
          const d = Math.hypot(p[0] - centre[0], p[1] - centre[1])
          const f = 1 - k / Math.max(1e-6, d)
          return [centre[0] + (p[0] - centre[0]) * f, centre[1] + (p[1] - centre[1]) * f]
        }
        const a0 = ins(a, k0)
        const b0 = ins(b, k0)
        const a1 = ins(a, k1)
        const b1 = ins(b, k1)
        const nl = Math.hypot(nx, ny, nz)
        const base = mb.vcount
        mb.v(a0[0], a0[1], z0, nx / nl, ny / nl, nz / nl, 0, 0)
        mb.v(b0[0], b0[1], z0, nx / nl, ny / nl, nz / nl, 1, 0)
        mb.v(b1[0], b1[1], z1, nx / nl, ny / nl, nz / nl, 1, 1)
        mb.v(a1[0], a1[1], z1, nx / nl, ny / nl, nz / nl, 0, 1)
        if (ccw === z1 > z0) mb.quad(base, base + 1, base + 2, base + 3)
        else mb.quad(base, base + 3, base + 2, base + 1)
      }
      band(-h, h, 0, 0, 0)
      if (bevel) {
        band(h, h + bevel, 0, bevel, 0.9)
        band(-h, -h - bevel, 0, bevel, -0.9)
      }
    }
    return this
  }

  /** Bake a darker ambient term (vertex alpha) onto everything added to the opaque mesh since `from`. */
  occlude(from: number, fn: (p: V3, n: V3) => number) {
    this.opaque.shade(from, (p, n) => {
      const k = fn(p, n)
      return [1, 1, 1, k]
    })
  }

  get mark(): number {
    return this.opaque.vcount
  }
}

/** Star polygon (old starShape): `points` tips, first tip straight up. */
export function starPts(outer: number, inner: number, points = 5): V2[] {
  const out: V2[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (i / (points * 2)) * TAU + Math.PI / 2
    out.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  return out
}

/** Quadratic Bézier points (for blade / leaf outlines). */
export function quadPts(p0: V2, c: V2, p1: V2, n = 8, skipFirst = false): V2[] {
  const out: V2[] = []
  for (let i = skipFirst ? 1 : 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]])
  }
  return out
}

export type { Rgba }
