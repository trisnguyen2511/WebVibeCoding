// Procedural geometry builder for the PlayCanvas renderer.
// Every prop is authored as code, then merged per material so a whole layer
// renders in a handful of draw calls. Vertices carry: position, normal, uv0
// (tiling texture space, metres / tile), uv1 (palette cell or 0..1 face space),
// rgba colour (rgb = tint, a = baked ambient occlusion) and, for skinned
// meshes, four bone indices + weights.

import * as pc from 'playcanvas'

const TAU = Math.PI * 2

export type V3 = [number, number, number]
export type V2 = [number, number]
export type Rgba = [number, number, number, number]

export interface BoneWeights {
  i: [number, number, number, number]
  w: [number, number, number, number]
}

/** A fixed bone binding, or one computed from the transformed vertex position. */
export type BoneFn = BoneWeights | ((p: pc.Vec3) => BoneWeights)

export interface VertexExtra {
  pal?: V2
  color?: Rgba
}

export interface LatheOpts {
  seg?: number
  tile?: number
  arc?: number
  a0?: number
  ellipse?: V2
  wobble?: (a: number, t: number, y: number) => number
  uvMode?: 'tile' | 'unit'
  palFn?: (t: number, a: number, y: number) => V2
  colorFn?: (t: number, a: number, y: number) => Rgba
  flip?: boolean
  rings?: number
  capTop?: boolean
  capBottom?: boolean
}

export interface TubeOpts {
  seg?: number
  tile?: number
  uScale?: number
  palFn?: (t: number, a: number) => V2
  wobble?: (t: number, a: number) => number
}

export interface GridOpts {
  flip?: boolean
  us?: number
  vs?: number
  palFn?: (u: number, v: number) => V2
  doubleSided?: boolean
}

export interface GridInfo {
  base: number
  cols: number
  rows: number
}

export interface BuiltMesh {
  mesh: pc.Mesh
  tris: number
}

export class MeshBuilder {
  p: number[] = []
  n: number[] = []
  uv: number[] = []
  uv1: number[] = []
  c: number[] = []
  idx: number[] = []
  bi: number[] = []
  bw: number[] = []
  color: Rgba = [1, 1, 1, 1]
  pal: V2 = [0.5, 0.5]
  bone: BoneFn | null = null
  private m = new pc.Mat4()
  private nm = new pc.Mat3()
  private tv = new pc.Vec3()
  private tq = new pc.Quat()
  private ts = new pc.Vec3()
  private tp = new pc.Vec3()

  get vcount(): number {
    return this.p.length / 3
  }

  setTransform(pos: V3 = [0, 0, 0], eulerDeg: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): this {
    this.m.setTRS(this.tv.set(pos[0], pos[1], pos[2]), this.tq.setFromEulerAngles(eulerDeg[0], eulerDeg[1], eulerDeg[2]), this.ts.set(scale[0], scale[1], scale[2]))
    this.nm.invertMat4(this.m).transpose()
    return this
  }

  setMatrix(m: pc.Mat4): this {
    this.m.copy(m)
    this.nm.invertMat4(this.m).transpose()
    return this
  }

  identity(): this {
    return this.setTransform()
  }

  /** Push one vertex (local space); returns its index. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, extra?: VertexExtra): number {
    const tp = this.m.transformPoint(this.tp.set(x, y, z), this.tp)
    const d = this.nm.data
    const ax = d[0] * nx + d[3] * ny + d[6] * nz
    const ay = d[1] * nx + d[4] * ny + d[7] * nz
    const az = d[2] * nx + d[5] * ny + d[8] * nz
    const l = Math.hypot(ax, ay, az) || 1
    this.p.push(tp.x, tp.y, tp.z)
    this.n.push(ax / l, ay / l, az / l)
    this.uv.push(u, w)
    const pal = extra?.pal ?? this.pal
    this.uv1.push(pal[0], pal[1])
    const c = extra?.color ?? this.color
    this.c.push(c[0], c[1], c[2], c[3])
    if (this.bone) {
      const b = typeof this.bone === 'function' ? this.bone(tp) : this.bone
      this.bi.push(b.i[0], b.i[1], b.i[2], b.i[3])
      this.bw.push(b.w[0], b.w[1], b.w[2], b.w[3])
    }
    return this.vcount - 1
  }

  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c)
  }

  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d)
  }

  /** Box centred at the origin; uv in metres / tile. */
  box(w: number, h: number, d: number, tile = 1): this {
    const hx = w / 2
    const hy = h / 2
    const hz = d / 2
    const F: [V3, V3, V3, V3, V3, number, number][] = [
      [[0, 0, 1], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], w, h],
      [[0, 0, -1], [hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz], w, h],
      [[1, 0, 0], [hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], d, h],
      [[-1, 0, 0], [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], d, h],
      [[0, 1, 0], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz], w, d],
      [[0, -1, 0], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], w, d],
    ]
    for (const [n, a, b, c, e, su, sv] of F) {
      const i0 = this.v(a[0], a[1], a[2], n[0], n[1], n[2], 0, 0)
      const i1 = this.v(b[0], b[1], b[2], n[0], n[1], n[2], su / tile, 0)
      const i2 = this.v(c[0], c[1], c[2], n[0], n[1], n[2], su / tile, sv / tile)
      const i3 = this.v(e[0], e[1], e[2], n[0], n[1], n[2], 0, sv / tile)
      this.quad(i0, i1, i2, i3)
    }
    return this
  }

  /** Surface of revolution. prof: [[radius, y], …] bottom → top, smooth normals. */
  lathe(prof: V2[], opts: LatheOpts = {}): this {
    const seg = opts.seg ?? 24
    const tile = opts.tile ?? 1
    const arc = opts.arc ?? TAU
    const a0 = opts.a0 ?? 0
    const [ex, ez] = opts.ellipse ?? [1, 1]
    const cols = seg + 1
    const vlen = [0]
    for (let i = 1; i < prof.length; i++) vlen.push(vlen[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
    const base = this.vcount
    let maxR = 0
    for (const q of prof) maxR = Math.max(maxR, q[0])
    for (let r = 0; r < prof.length; r++) {
      const [rad, y] = prof[r]
      const P = prof[Math.max(0, r - 1)]
      const N = prof[Math.min(prof.length - 1, r + 1)]
      const dr = N[0] - P[0]
      let dy = N[1] - P[1]
      if (Math.abs(dr) + Math.abs(dy) < 1e-9) dy = 1
      let rn = dy
      let yn = -dr
      const ln = Math.hypot(rn, yn)
      rn /= ln
      yn /= ln
      const t = r / (prof.length - 1)
      for (let s = 0; s <= seg; s++) {
        const a = a0 + (arc * s) / seg
        const w = opts.wobble ? opts.wobble(a, t, y) : 1
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const x = ca * rad * ex * w
        const z = sa * rad * ez * w
        const nx = (ca * rn) / ex
        const nz = (sa * rn) / ez
        const ny = yn
        const l = Math.hypot(nx, ny, nz) || 1
        const u = opts.uvMode === 'unit' ? s / seg : ((a - a0) * maxR) / tile
        const vv = opts.uvMode === 'unit' ? t : vlen[r] / tile
        const extra: VertexExtra | undefined = opts.palFn ? { pal: opts.palFn(t, a, y) } : opts.colorFn ? { color: opts.colorFn(t, a, y) } : undefined
        this.v(x, y, z, nx / l, ny / l, nz / l, u, vv, extra)
      }
    }
    for (let r = 0; r < prof.length - 1; r++)
      for (let s = 0; s < seg; s++) {
        const i = base + r * cols + s
        if (opts.flip) this.quad(i, i + 1, i + cols + 1, i + cols)
        else this.quad(i, i + cols, i + cols + 1, i + 1)
      }
    return this
  }

  sphere(r: number, opts: LatheOpts = {}): this {
    const rings = opts.rings ?? 12
    const prof: V2[] = []
    for (let i = 0; i <= rings; i++) {
      const t = -Math.PI / 2 + (Math.PI * i) / rings
      prof.push([Math.cos(t) * r + (i === 0 || i === rings ? 1e-4 : 0), Math.sin(t) * r])
    }
    return this.lathe(prof, { ...opts, seg: opts.seg ?? 16 })
  }

  /** Cylinder / cone frustum with optional caps (hard edges at the caps). */
  cylinder(r0: number, r1: number, h: number, opts: LatheOpts = {}): this {
    if (opts.capTop || opts.capBottom) {
      const P: V2[] = []
      if (opts.capBottom) P.push([1e-4, 0], [r0 * 0.999, 0])
      P.push([r0, 0.0001], [r1, h - 0.0001])
      if (opts.capTop) P.push([r1 * 0.999, h], [1e-4, h])
      return this.lathe(P, opts)
    }
    return this.lathe(
      [
        [r0, 0],
        [r1, h],
      ],
      opts
    )
  }

  /** Tube along a polyline with a per-point radius. */
  tube(path: V3[], radius: number | ((t: number) => number), opts: TubeOpts = {}): this {
    const seg = opts.seg ?? 8
    const base = this.vcount
    const n = path.length
    let prevN: pc.Vec3 | null = null
    let vacc = 0
    const P = new pc.Vec3()
    const A = new pc.Vec3()
    const B = new pc.Vec3()
    const T = new pc.Vec3()
    const tmp = new pc.Vec3()
    for (let i = 0; i < n; i++) {
      P.set(path[i][0], path[i][1], path[i][2])
      const pa = path[Math.max(0, i - 1)]
      const pb = path[Math.min(n - 1, i + 1)]
      A.set(pa[0], pa[1], pa[2])
      B.set(pb[0], pb[1], pb[2])
      T.sub2(B, A).normalize()
      let N: pc.Vec3
      if (!prevN) {
        const up = Math.abs(T.y) > 0.9 ? new pc.Vec3(1, 0, 0) : new pc.Vec3(0, 1, 0)
        N = new pc.Vec3().cross(T, up).normalize()
      } else {
        N = new pc.Vec3().cross(T, tmp.cross(prevN, T)).normalize()
      }
      prevN = N.clone()
      const Bn = new pc.Vec3().cross(T, N).normalize()
      const t = n > 1 ? i / (n - 1) : 0
      const r = typeof radius === 'function' ? radius(t) : radius
      if (i > 0) vacc += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2])
      for (let s = 0; s <= seg; s++) {
        const a = (TAU * s) / seg
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const nx = N.x * ca + Bn.x * sa
        const ny = N.y * ca + Bn.y * sa
        const nz = N.z * ca + Bn.z * sa
        const extra: VertexExtra | undefined = opts.palFn ? { pal: opts.palFn(t, a) } : undefined
        const rr = r * (opts.wobble ? opts.wobble(t, a) : 1)
        this.v(P.x + nx * rr, P.y + ny * rr, P.z + nz * rr, nx, ny, nz, (s / seg) * (opts.uScale ?? 1), vacc / (opts.tile ?? 1), extra)
      }
    }
    const cols = seg + 1
    for (let i = 0; i < n - 1; i++)
      for (let s = 0; s < seg; s++) {
        const k = base + i * cols + s
        this.quad(k, k + 1, k + cols + 1, k + cols)
      }
    return this
  }

  /** Subdivided plane in XZ (y up); uv in metres / tile, uv1 normalised 0..1 over the plane. */
  plane(w: number, d: number, sx: number, sz: number, tile = 1, heightFn: ((x: number, z: number) => number) | null = null): this {
    const base = this.vcount
    for (let j = 0; j <= sz; j++)
      for (let i = 0; i <= sx; i++) {
        const x = -w / 2 + (w * i) / sx
        const z = -d / 2 + (d * j) / sz
        const y = heightFn ? heightFn(x, z) : 0
        this.v(x, y, z, 0, 1, 0, x / tile, -z / tile, { pal: [i / sx, 1 - j / sz] })
      }
    const cols = sx + 1
    for (let j = 0; j < sz; j++)
      for (let i = 0; i < sx; i++) {
        const k = base + j * cols + i
        this.quad(k, k + cols, k + cols + 1, k + 1)
      }
    return this
  }

  /** Grid surface from f(u, v) → [x, y, z]; normals computed numerically. */
  grid(su: number, sv: number, f: (u: number, v: number) => V3, opts: GridOpts = {}): GridInfo {
    const base = this.vcount
    const e = 1e-3
    for (let j = 0; j <= sv; j++)
      for (let i = 0; i <= su; i++) {
        const u = i / su
        const w = j / sv
        const P = f(u, w)
        const Pu = f(Math.min(1, u + e), w)
        const Pu0 = f(Math.max(0, u - e), w)
        const Pv = f(u, Math.min(1, w + e))
        const Pv0 = f(u, Math.max(0, w - e))
        const du = [Pu[0] - Pu0[0], Pu[1] - Pu0[1], Pu[2] - Pu0[2]]
        const dv = [Pv[0] - Pv0[0], Pv[1] - Pv0[1], Pv[2] - Pv0[2]]
        let nx = du[1] * dv[2] - du[2] * dv[1]
        let ny = du[2] * dv[0] - du[0] * dv[2]
        let nz = du[0] * dv[1] - du[1] * dv[0]
        if (opts.flip) {
          nx = -nx
          ny = -ny
          nz = -nz
        }
        const l = Math.hypot(nx, ny, nz) || 1
        const extra: VertexExtra | undefined = opts.palFn ? { pal: opts.palFn(u, w) } : undefined
        this.v(P[0], P[1], P[2], nx / l, ny / l, nz / l, u * (opts.us ?? 1), w * (opts.vs ?? 1), extra)
      }
    const cols = su + 1
    for (let j = 0; j < sv; j++)
      for (let i = 0; i < su; i++) {
        const k = base + j * cols + i
        if (opts.flip) this.quad(k, k + cols, k + cols + 1, k + 1)
        else this.quad(k, k + 1, k + cols + 1, k + cols)
        if (opts.doubleSided) {
          if (opts.flip) this.quad(k, k + 1, k + cols + 1, k + cols)
          else this.quad(k, k + cols, k + cols + 1, k + 1)
        }
      }
    return { base, cols, rows: sv + 1 }
  }

  /** Multiply the colours of every vertex added since `from` (e.g. baked AO). */
  shade(from: number, fn: (p: V3, n: V3, i: number) => Rgba | null) {
    for (let i = from; i < this.vcount; i++) {
      const r = fn([this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]], [this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]], i)
      if (r) {
        this.c[i * 4] *= r[0]
        this.c[i * 4 + 1] *= r[1]
        this.c[i * 4 + 2] *= r[2]
        this.c[i * 4 + 3] *= r[3]
      }
    }
  }

  /** Flip the normals of every vertex added since `from` (inner shells). */
  flipNormals(from: number) {
    for (let i = from * 3; i < this.n.length; i++) this.n[i] = -this.n[i]
  }

  build(device: pc.GraphicsDevice, opts: { tangents?: boolean; dynamic?: boolean; colors?: boolean } = {}): BuiltMesh {
    const mesh = new pc.Mesh(device)
    // Moving geometry (cloth, foam) gets a dynamic vertex buffer; MeshStreams rewrites it per frame.
    if (opts.dynamic) mesh.clear(true, false)
    const pos = new Float32Array(this.p)
    const nrm = new Float32Array(this.n)
    const uv = new Float32Array(this.uv)
    const ind = this.vcount > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx)
    mesh.setPositions(pos)
    mesh.setNormals(nrm)
    mesh.setUvs(0, uv)
    mesh.setUvs(1, new Float32Array(this.uv1))
    if (opts.colors !== false) mesh.setColors(new Float32Array(this.c))
    if (opts.tangents) mesh.setVertexStream(pc.SEMANTIC_TANGENT, pc.calculateTangents(pos, nrm, uv, ind), 4)
    if (this.bi.length) {
      mesh.setVertexStream(pc.SEMANTIC_BLENDINDICES, new Uint8Array(this.bi), 4, this.vcount, pc.TYPE_UINT8, false)
      mesh.setVertexStream(pc.SEMANTIC_BLENDWEIGHT, new Float32Array(this.bw), 4)
    }
    mesh.setIndices(ind)
    mesh.update(pc.PRIMITIVE_TRIANGLES, !opts.dynamic)
    return { mesh, tris: this.idx.length / 3 }
  }
}

/** Seeded PRNG so procedural props are identical on every load. */
export function rng(seed = 1): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/**
 * Keep a mesh shared by many entities alive. PlayCanvas destroys a mesh as soon as
 * the last MeshInstance using it goes away (an entity destroyed, a render component's
 * meshInstances swapped) — a cached mesh would then be gone the next time it is
 * used. Pinned meshes are only destroyed by their owner's destroy().
 */
export function pinMesh(mesh: pc.Mesh): pc.Mesh {
  mesh.incRefCount()
  return mesh
}
