// Additive FX in ONE draw call: a CPU-built batch of camera-facing quads.
// Layers push quads every frame between begin() and end() (rings, trails,
// glyph strokes, sparks…); short-lived particles spawned with burst() /
// flash() / shock() are simulated here. Colours are linear HDR (> 1 blooms).

import * as pc from 'playcanvas'
import { makeTexture } from '../assets'
import { fxAtlasCanvas } from '../mats'

export type FxCell = 'dot' | 'streak' | 'ring' | 'star'
export type Rgb = [number, number, number]
export interface P3 {
  x: number
  y: number
  z: number
}

const CELL: Record<FxCell, [number, number]> = { dot: [0, 0], streak: [0.5, 0], ring: [0, 0.5], star: [0.5, 0.5] }

interface Particle {
  p: [number, number, number]
  v: [number, number, number]
  life: number
  age: number
  size: number
  size1: number
  color: Rgb
  gravity: number
  cell: FxCell
  drag: number
  stretch: number
  flat: boolean
}

export interface BurstOpts {
  count?: number
  color?: Rgb
  speed?: number
  life?: number
  size?: number
  gravity?: number
  cell?: FxCell
  drag?: number
  up?: number
}

export class FxBatch {
  readonly maxQuads: number
  density = 1
  private parts: Particle[] = []
  private mesh: pc.Mesh
  private mi: pc.MeshInstance
  private entity: pc.Entity
  private material: pc.StandardMaterial
  private atlas: pc.Texture
  private pos: Float32Array
  private uv: Float32Array
  private col: Float32Array
  private n = 0
  /** Camera axes for camera-facing quads (set by the scene each frame). */
  readonly right = new pc.Vec3(1, 0, 0)
  readonly up = new pc.Vec3(0, 1, 0)
  readonly eye = new pc.Vec3()
  tris = 0

  constructor(device: pc.GraphicsDevice, parent: pc.Entity, maxQuads = 1400, blend: 'additive' | 'normal' = 'additive') {
    this.maxQuads = maxQuads
    const mesh = (this.mesh = new pc.Mesh(device))
    this.pos = new Float32Array(maxQuads * 12)
    this.uv = new Float32Array(maxQuads * 8)
    this.col = new Float32Array(maxQuads * 16)
    const idx = new Uint16Array(maxQuads * 6)
    for (let i = 0; i < maxQuads; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6)
    mesh.setPositions(this.pos)
    mesh.setUvs(0, this.uv)
    mesh.setColors(this.col)
    mesh.setIndices(idx)
    mesh.update(pc.PRIMITIVE_TRIANGLES, false)
    this.atlas = makeTexture(device, fxAtlasCanvas(), { repeat: false, name: 'fx-atlas' })
    const m = (this.material = new pc.StandardMaterial())
    m.name = 'fx'
    m.useLighting = false
    m.useSkybox = false
    m.useFog = false
    m.diffuse = new pc.Color(0, 0, 0)
    m.emissiveVertexColor = true
    m.emissive = new pc.Color(1, 1, 1)
    if (blend === 'additive') {
      m.emissiveMap = this.atlas
      m.blendType = pc.BLEND_ADDITIVE
    } else {
      // Solid-coloured soft sprites (smoke, chunks, confetti): colour from the vertex, shape from the atlas.
      m.opacityMap = this.atlas
      m.opacityMapChannel = 'r'
      m.blendType = pc.BLEND_NORMAL
    }
    m.depthWrite = false
    m.cull = pc.CULLFACE_NONE
    m.update()
    this.mi = new pc.MeshInstance(mesh, m)
    this.mi.cull = false
    this.entity = new pc.Entity('fx-batch')
    this.entity.addComponent('render', { meshInstances: [this.mi], castShadows: false, receiveShadows: false })
    parent.addChild(this.entity)
  }

  /** Start a frame: camera axes for billboards; clears last frame's quads. */
  begin(eye: pc.Vec3, right: pc.Vec3, up: pc.Vec3) {
    this.eye.copy(eye)
    this.right.copy(right)
    this.up.copy(up)
    this.n = 0
  }

  // ── spawners (simulated particles) ──────────────────────────
  burst(p: P3, { count = 24, color = [1, 0.8, 0.5], speed = 3, life = 0.6, size = 0.08, gravity = -4, cell = 'streak', drag = 2, up = 1 }: BurstOpts = {}) {
    const n = Math.max(1, Math.round(count * this.density))
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2
      const ph = Math.acos(2 * Math.random() - 1)
      const s = speed * (0.35 + Math.random() * 0.65)
      this.parts.push({
        p: [p.x, p.y, p.z],
        v: [Math.sin(ph) * Math.cos(th) * s, Math.abs(Math.cos(ph)) * s * up + Math.random() * 0.5, Math.sin(ph) * Math.sin(th) * s],
        life: life * (0.6 + Math.random() * 0.6),
        age: 0,
        size: size * (0.6 + Math.random() * 0.8),
        size1: 0,
        color,
        gravity,
        cell,
        drag,
        stretch: cell === 'streak' ? 0.05 : 0,
        flat: false,
      })
    }
  }

  flash(p: P3, { color = [1, 0.9, 0.7], size = 0.9, life = 0.25, cell = 'dot' }: { color?: Rgb; size?: number; life?: number; cell?: FxCell } = {}) {
    this.parts.push({ p: [p.x, p.y, p.z], v: [0, 0, 0], life, age: 0, size, size1: size * 1.6, color, gravity: 0, cell, drag: 0, stretch: 0, flat: false })
  }

  shock(p: P3, { color = [1, 0.8, 0.5], size = 0.3, size1 = 1.6, life = 0.4, flat = false }: { color?: Rgb; size?: number; size1?: number; life?: number; flat?: boolean } = {}) {
    this.parts.push({ p: [p.x, flat ? 0.03 : p.y, p.z], v: [0, 0, 0], life, age: 0, size, size1, color, gravity: 0, cell: 'ring', drag: 0, stretch: 0, flat })
  }

  // ── immediate quads (this frame only) ───────────────────────
  /** Camera-facing quad of half-size (sx, sy). */
  quad(x: number, y: number, z: number, sx: number, sy: number, cell: FxCell, r: number, g: number, b: number) {
    const R = this.right
    const U = this.up
    this.quadAxes(x, y, z, R.x * sx, R.y * sx, R.z * sx, U.x * sy, U.y * sy, U.z * sy, cell, r, g, b)
  }

  /** Quad spanned by half-axes A and B around (x, y, z). */
  quadAxes(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cell: FxCell, r: number, g: number, b: number) {
    if (this.n >= this.maxQuads) return
    const i = this.n++
    const p = this.pos
    const o = i * 12
    p[o] = x - ax - bx
    p[o + 1] = y - ay - by
    p[o + 2] = z - az - bz
    p[o + 3] = x + ax - bx
    p[o + 4] = y + ay - by
    p[o + 5] = z + az - bz
    p[o + 6] = x + ax + bx
    p[o + 7] = y + ay + by
    p[o + 8] = z + az + bz
    p[o + 9] = x - ax + bx
    p[o + 10] = y - ay + by
    p[o + 11] = z - az + bz
    const [u0, v0] = CELL[cell]
    const uv = this.uv
    const u = i * 8
    const e = 0.004
    uv[u] = u0 + e
    uv[u + 1] = v0 + 0.5 - e
    uv[u + 2] = u0 + 0.5 - e
    uv[u + 3] = v0 + 0.5 - e
    uv[u + 4] = u0 + 0.5 - e
    uv[u + 5] = v0 + e
    uv[u + 6] = u0 + e
    uv[u + 7] = v0 + e
    const col = this.col
    const q = i * 16
    for (let k = 0; k < 4; k++) {
      col[q + k * 4] = r
      col[q + k * 4 + 1] = g
      col[q + k * 4 + 2] = b
      col[q + k * 4 + 3] = 1
    }
  }

  /** Camera-facing ribbon segment from a to b (width = half-width), soft ends. */
  segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, r: number, g: number, b: number) {
    const dx = bx - ax
    const dy = by - ay
    const dz = bz - az
    const L = Math.hypot(dx, dy, dz)
    if (L < 1e-5) return
    const ux = dx / L
    const uy = dy / L
    const uz = dz / L
    const mx = (ax + bx) / 2
    const my = (ay + by) / 2
    const mz = (az + bz) / 2
    const tx = this.eye.x - mx
    const ty = this.eye.y - my
    const tz = this.eye.z - mz
    let sx = uy * tz - uz * ty
    let sy = uz * tx - ux * tz
    let sz = ux * ty - uy * tx
    const sl = Math.hypot(sx, sy, sz) + 1e-6
    sx /= sl
    sy /= sl
    sz /= sl
    const hl = L / 2 + w
    this.quadAxes(mx, my, mz, ux * hl, uy * hl, uz * hl, sx * w, sy * w, sz * w, 'streak', r, g, b)
  }

  /** Flat ring lying on a plane with normal (nx, ny, nz) — e.g. on the floor (0, 1, 0). */
  flatRing(x: number, y: number, z: number, size: number, nx: number, ny: number, nz: number, r: number, g: number, b: number) {
    // Any two axes perpendicular to n.
    let ax = ny * 0 - nz * 1
    let ay = nz * 0 - nx * 0
    let az = nx * 1 - ny * 0
    if (Math.hypot(ax, ay, az) < 1e-3) {
      ax = 1
      ay = 0
      az = 0
    }
    const al = Math.hypot(ax, ay, az)
    ax /= al
    ay /= al
    az /= al
    const bx = ny * az - nz * ay
    const by = nz * ax - nx * az
    const bz = nx * ay - ny * ax
    this.quadAxes(x, y, z, ax * size, ay * size, az * size, bx * size, by * size, bz * size, 'ring', r, g, b)
  }

  /** Simulate particles, upload the batch. Call once per frame after every layer. */
  end(dt: number) {
    const R = this.right
    const U = this.up
    const cp = this.eye
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i]
      q.age += dt
      if (q.age >= q.life) {
        this.parts[i] = this.parts[this.parts.length - 1]
        this.parts.pop()
        continue
      }
      const k = q.age / q.life
      const dr = Math.exp(-q.drag * dt)
      q.v[0] *= dr
      q.v[1] = q.v[1] * dr + q.gravity * dt
      q.v[2] *= dr
      q.p[0] += q.v[0] * dt
      q.p[1] += q.v[1] * dt
      q.p[2] += q.v[2] * dt
      const fade = (1 - k) * (1 - k) * 2.2
      const size = q.size1 ? q.size + (q.size1 - q.size) * Math.sqrt(k) : q.size * (1 - 0.5 * k)
      const r = q.color[0] * fade
      const g = q.color[1] * fade
      const b = q.color[2] * fade
      if (q.flat) this.quadAxes(q.p[0], q.p[1], q.p[2], size, 0, 0, 0, 0, size, 'ring', r, g, b)
      else if (q.stretch) {
        const vx = q.v[0]
        const vy = q.v[1]
        const vz = q.v[2]
        const sp = Math.hypot(vx, vy, vz) + 1e-4
        const ax = vx / sp
        const ay = vy / sp
        const az = vz / sp
        const tx = cp.x - q.p[0]
        const ty = cp.y - q.p[1]
        const tz = cp.z - q.p[2]
        let sx = ay * tz - az * ty
        let sy = az * tx - ax * tz
        let sz = ax * ty - ay * tx
        const sl = Math.hypot(sx, sy, sz) + 1e-6
        sx /= sl
        sy /= sl
        sz /= sl
        const len = size + sp * q.stretch
        this.quadAxes(q.p[0], q.p[1], q.p[2], ax * len, ay * len, az * len, sx * size * 0.35, sy * size * 0.35, sz * size * 0.35, 'streak', r, g, b)
      } else this.quadAxes(q.p[0], q.p[1], q.p[2], R.x * size, R.y * size, R.z * size, U.x * size, U.y * size, U.z * size, q.cell, r, g, b)
    }
    const nv = this.n * 4
    const mesh = this.mesh
    mesh.setPositions(this.pos, 3, nv)
    mesh.setUvs(0, this.uv, 2, nv)
    mesh.setColors(this.col, 4, nv)
    mesh.update(pc.PRIMITIVE_TRIANGLES, false)
    mesh.primitive[0].count = this.n * 6
    this.mi.visible = this.n > 0
    this.tris = this.n * 2
  }

  destroy() {
    this.entity.destroy()
    this.mesh.destroy()
    this.material.destroy()
    this.atlas.destroy()
    this.parts.length = 0
  }
}
