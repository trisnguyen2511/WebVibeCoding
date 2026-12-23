// The player's gloved hand from 21 world-space joints — a solid gauntlet in
// ONE draw call: a dynamic mesh (pre-sized, rewritten in place every frame,
// no allocation) holding the padded palm shell (glove-shape.ts), smooth
// tapered fingers (Catmull-Rom tubes through the joints, slightly flattened,
// knuckle swells, rounded tips), knuckle pads, nails (bare hands), a stitched
// seam round the back, the cuff with its piping and the emblem.
//
// Look: one material over a per-glove mini palette (base / tips / knuckles /
// cuff / nails / stitch / emblem / piping — each with its own colour,
// roughness, metalness and glow from the GloveSpec), clear coat / sheen from
// the base surface, and a Fresnel edge glow (GloveSpec.rim × rimStrength) so
// the hand pops against any sky. Glove particles (sparkle / ember / snow /
// petal) and the drawing spark go to the shared FX batches.

import * as pc from 'playcanvas'
import { GloveSpec, GloveSurface } from '@/lib/games/doodle-duel/gloves'
import { JOINT_R, PALM_SEGMENTS, PALM_VERTS, REF_PALM, SEAM_ROW, createPalmScratch, palmShellIndex, seamSpans, writePalmShell } from '@/lib/games/doodle-duel/glove-shape'
import type { Vec3 } from '@/lib/games/doodle-duel/vec'
import { makeTexture } from '../assets'
import type { FxBatch } from '../fx/fx-batch'
import { canvas, ctx2d } from '../mats'
import { MeshStreams } from '../mesh-streams'

const TIPS = [4, 8, 12, 16, 20]
const KNUCKLES = [5, 9, 13, 17]
/** Finger chains: [base (knuckle), joint, joint, tip]. */
const FINGERS: [number, number, number, number][] = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]
/** Tube rings per finger segment and ring resolution. */
const SUB = 4
const SEG = 12
const CAP = 4
const BODY_ROWS = 4 * SUB + 1
const FINGER_ROWS = BODY_ROWS + CAP
const FINGER_VERTS = FINGER_ROWS * SEG + 1
/** Unit sphere used for knuckle pads / nails. */
const BLOB_RINGS = 6
const BLOB_SEG = 10
const BLOB_VERTS = (BLOB_RINGS - 1) * BLOB_SEG + 2
const CUFF_ROWS = 5
const CUFF_SEG = 20
const PIPE_SEG = 6
const STITCH_SPANS = seamSpans()
const FX_COUNT = 26

/** Mini palette cells. */
const C = { base: 0, tips: 1, knuckles: 2, cuff: 3, nails: 4, stitch: 5, emblem: 6, piping: 7 } as const
const NCELL = 8
const cellUv = (c: number) => (c + 0.5) / NCELL

const srgbHex = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const lin = (v: number) => Math.pow(v, 2.2)
const EMAX = 4

/** Fresnel edge glow appended to the standard emissive chunk. */
const RIM_CHUNK = `
#ifndef MESH_COLOR
	uniform vec3 material_emissive;
#endif
uniform float material_emissiveIntensity;
uniform vec3 uRim;
void getEmission() {
	#ifdef MESH_COLOR
		dEmission = mesh_color.rgb * material_emissiveIntensity;
	#else
		dEmission = material_emissive * material_emissiveIntensity;
	#endif
	#ifdef STD_EMISSIVE_TEXTURE
	dEmission *= {STD_EMISSIVE_TEXTURE_DECODE}(texture2DBias({STD_EMISSIVE_TEXTURE_NAME}, {STD_EMISSIVE_TEXTURE_UV}, {STD_TEXTURE_BIAS})).{STD_EMISSIVE_TEXTURE_CHANNEL};
	#endif
	float rimF = 1.0 - saturate(abs(dot(dVertexNormalW, dViewDirW)));
	dEmission += uRim * pow(rimF, 2.6);
}
`

interface Blob {
  base: number
}

export class GloveRig {
  readonly root: pc.Entity
  private mesh: pc.Mesh
  /** Per-frame writer into the mesh's vertex buffer (null until the first frame, or if unavailable). */
  private streams: MeshStreams | null | undefined
  private mat: pc.StandardMaterial
  private tex: pc.Texture[] = []
  private pos: Float32Array
  private nrm: Float32Array
  private nV: number
  private palmIdx: number[]
  private palmPos = new Float32Array(PALM_VERTS * 3)
  private shape = createPalmScratch()
  private fingerBase: number[] = []
  private knuckles: Blob[] = []
  private nails: Blob[] = []
  private cuffBase = -1
  private pipeBase = -1
  private stitchBase = -1
  private emblemBase = -1
  private emblemLocal: Float32Array | null = null
  private emblemNormals: Float32Array | null = null
  private blobUnit = new Float32Array(BLOB_VERTS * 3)
  private ctrl = new Float32Array(6 * 3)
  private rad = new Float32Array(6)
  private cam = { x: 0, y: 0, z: 0 }
  private parts = new Float32Array(FX_COUNT * 8)
  private t = 0
  /** Sized like the drawn hand (1 = REF_PALM hand × thickness); 0 when hidden. */
  k = 0

  constructor(
    device: pc.GraphicsDevice,
    parent: pc.Entity,
    private glove: GloveSpec,
    mask: number
  ) {
    this.root = new pc.Entity('glove')
    parent.addChild(this.root)
    // ── layout (fixed topology; positions rewritten per frame) ──
    const idx: number[] = []
    const uv1: number[] = []
    let nV = 0
    const alloc = (n: number, cell: number) => {
      const b = nV
      for (let i = 0; i < n; i++) uv1.push(cellUv(cell), 0.5)
      nV += n
      return b
    }
    const setCell = (from: number, to: number, cell: number) => {
      for (let i = from; i < to; i++) uv1[i * 2] = cellUv(cell)
    }
    // Palm shell.
    this.palmIdx = palmShellIndex()
    const palmBase = alloc(PALM_VERTS, C.base)
    for (const i of this.palmIdx) idx.push(palmBase + i)
    // Fingers: closed rings, the last one a pole.
    for (let f = 0; f < 5; f++) {
      const b = alloc(FINGER_VERTS, C.base)
      this.fingerBase.push(b)
      // Tips colour from the last joint on.
      setCell(b + (3 * SUB - 1) * SEG, b + FINGER_VERTS, glove.tips ? C.tips : C.base)
      for (let r = 0; r < FINGER_ROWS - 1; r++)
        for (let s = 0; s < SEG; s++) {
          const a = b + r * SEG + s
          const a1 = b + r * SEG + ((s + 1) % SEG)
          idx.push(a, a1, a1 + SEG, a, a1 + SEG, a + SEG)
        }
      const pole = b + FINGER_ROWS * SEG
      const last = b + (FINGER_ROWS - 1) * SEG
      for (let s = 0; s < SEG; s++) idx.push(last + s, last + ((s + 1) % SEG), pole)
    }
    // Unit blob (sphere) for knuckle pads and nails.
    this.writeBlobUnit()
    const blobIdx = (b: number) => {
      const top = b
      const bot = b + BLOB_VERTS - 1
      for (let s = 0; s < BLOB_SEG; s++) idx.push(top, b + 1 + ((s + 1) % BLOB_SEG), b + 1 + s)
      for (let r = 0; r < BLOB_RINGS - 2; r++)
        for (let s = 0; s < BLOB_SEG; s++) {
          const a = b + 1 + r * BLOB_SEG + s
          const a1 = b + 1 + r * BLOB_SEG + ((s + 1) % BLOB_SEG)
          idx.push(a, a1, a1 + BLOB_SEG, a, a1 + BLOB_SEG, a + BLOB_SEG)
        }
      const lr = b + 1 + (BLOB_RINGS - 2) * BLOB_SEG
      for (let s = 0; s < BLOB_SEG; s++) idx.push(lr + s, lr + ((s + 1) % BLOB_SEG), bot)
    }
    for (let i = 0; i < KNUCKLES.length; i++) {
      const b = alloc(BLOB_VERTS, glove.knuckles ? C.knuckles : C.base)
      blobIdx(b)
      this.knuckles.push({ base: b })
    }
    if (glove.nails)
      for (let i = 0; i < TIPS.length; i++) {
        const b = alloc(BLOB_VERTS, C.nails)
        blobIdx(b)
        this.nails.push({ base: b })
      }
    // Cuff: a sleeve (rings) + end cap, and a piping ring at the wrist.
    if (glove.cuff) {
      const b = (this.cuffBase = alloc(CUFF_ROWS * CUFF_SEG + 1, C.cuff))
      for (let r = 0; r < CUFF_ROWS - 1; r++)
        for (let s = 0; s < CUFF_SEG; s++) {
          const a = b + r * CUFF_SEG + s
          const a1 = b + r * CUFF_SEG + ((s + 1) % CUFF_SEG)
          idx.push(a, a1 + CUFF_SEG, a1, a, a + CUFF_SEG, a1 + CUFF_SEG)
        }
      const c = b + CUFF_ROWS * CUFF_SEG
      const lr = b + (CUFF_ROWS - 1) * CUFF_SEG
      for (let s = 0; s < CUFF_SEG; s++) idx.push(lr + s, lr + ((s + 1) % CUFF_SEG), c)
      if (glove.cuff.rim) {
        const p = (this.pipeBase = alloc(CUFF_SEG * PIPE_SEG, C.piping))
        for (let r = 0; r < CUFF_SEG; r++)
          for (let s = 0; s < PIPE_SEG; s++) {
            const a = p + r * PIPE_SEG + s
            const a1 = p + r * PIPE_SEG + ((s + 1) % PIPE_SEG)
            const n0 = p + ((r + 1) % CUFF_SEG) * PIPE_SEG + s
            const n1 = p + ((r + 1) % CUFF_SEG) * PIPE_SEG + ((s + 1) % PIPE_SEG)
            idx.push(a, n0, a1, a1, n0, n1)
          }
      }
    }
    // Stitches: a dash (quad, both faces) per seam span.
    if (glove.stitch) {
      const b = (this.stitchBase = alloc(STITCH_SPANS.length * 4, C.stitch))
      for (let i = 0; i < STITCH_SPANS.length; i++) {
        const a = b + i * 4
        idx.push(a, a + 1, a + 2, a, a + 2, a + 3, a, a + 2, a + 1, a, a + 3, a + 2)
      }
    }
    // Emblem on the back of the hand.
    if (glove.emblem) {
      const { local, normals, tris } = emblemGeometry(glove.emblem.kind)
      const b = (this.emblemBase = alloc(local.length / 3, C.emblem))
      for (const i of tris) idx.push(b + i)
      this.emblemLocal = local
      this.emblemNormals = normals
    }
    this.nV = nV
    this.pos = new Float32Array(nV * 3)
    this.nrm = new Float32Array(nV * 3)
    const mesh = (this.mesh = new pc.Mesh(device))
    // Rewritten every frame (MeshStreams): a dynamic vertex buffer.
    mesh.clear(true, false)
    mesh.setPositions(this.pos)
    mesh.setNormals(this.nrm)
    mesh.setUvs(1, new Float32Array(uv1))
    mesh.setUvs(0, new Float32Array(uv1))
    mesh.setIndices(nV > 65535 ? new Uint32Array(idx) : new Uint16Array(idx))
    mesh.update(pc.PRIMITIVE_TRIANGLES, false)
    this.mat = this.makeMaterial(device)
    const mi = new pc.MeshInstance(mesh, this.mat)
    mi.cull = false
    this.root.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false })
    const placed = this.root.render?.meshInstances[0]
    if (placed) placed.mask = mask
    for (let i = 0; i < FX_COUNT; i++) this.parts[i * 8 + 6] = 0
  }

  private makeMaterial(device: pc.GraphicsDevice): pc.StandardMaterial {
    const g = this.glove
    const surf: (GloveSurface | null)[] = [g.base, g.tips ?? g.base, g.knuckles ?? g.base, g.cuff ?? g.base, g.nails ?? g.base, null, null, null]
    const W = NCELL * 4
    const ca = canvas(W, 4)
    const co = canvas(W, 4)
    const ce = canvas(W, 4)
    const xa = ctx2d(ca)
    const xo = ctx2d(co)
    const xe = ctx2d(ce)
    const put = (i: number, color: string, rough: number, metal: number, emissive: string | undefined, ei: number) => {
      xa.fillStyle = color
      xa.fillRect(i * 4, 0, 4, 4)
      xo.fillStyle = `rgb(255,${Math.round(rough * 255)},${Math.round(metal * 255)})`
      xo.fillRect(i * 4, 0, 4, 4)
      const [r, gg, b] = emissive ? srgbHex(emissive) : [0, 0, 0]
      const k = Math.min(1, ei / EMAX)
      const enc = (v: number) => Math.round(Math.pow(Math.min(1, lin(v) * k), 1 / 2.2) * 255)
      xe.fillStyle = `rgb(${enc(r)},${enc(gg)},${enc(b)})`
      xe.fillRect(i * 4, 0, 4, 4)
    }
    surf.forEach((s, i) => {
      if (s) put(i, s.color, s.roughness, s.metalness, s.emissive, s.emissiveIntensity ?? 0)
    })
    const st = g.stitch
    put(C.stitch, st?.color ?? '#FAFAFA', 0.7, 0, st?.color, st?.glow ?? 0.12)
    const em = g.emblem?.color ?? '#FDE68A'
    put(C.emblem, em, 0.15, 0.3, em, 2.2)
    put(C.piping, '#D6A64A', 0.28, 1, '#FDE68A', 0.15)
    const o = { mip: false, repeat: false, aniso: 1 }
    const ta = makeTexture(device, ca, { ...o, srgb: true, name: 'glove-albedo' })
    const to = makeTexture(device, co, { ...o, name: 'glove-orm' })
    const te = makeTexture(device, ce, { ...o, srgb: true, name: 'glove-emissive' })
    for (const t of [ta, to, te]) {
      t.minFilter = pc.FILTER_NEAREST
      t.magFilter = pc.FILTER_NEAREST
    }
    this.tex.push(ta, to, te)
    const m = new pc.StandardMaterial()
    m.name = 'glove'
    m.useMetalness = true
    m.diffuseMap = ta
    m.diffuseMapUv = 1
    m.glossMap = to
    m.glossMapChannel = 'g'
    m.glossInvert = true
    m.glossMapUv = 1
    m.gloss = 1
    m.metalnessMap = to
    m.metalnessMapChannel = 'b'
    m.metalnessMapUv = 1
    m.metalness = 1
    m.emissiveMap = te
    m.emissiveMapUv = 1
    m.emissive = new pc.Color(1, 1, 1)
    m.emissiveIntensity = EMAX
    if (g.base.clearcoat) {
      m.clearCoat = g.base.clearcoat
      m.clearCoatGloss = 0.85
    }
    if (g.base.sheen) {
      m.useSheen = true
      m.sheen = new pc.Color().fromString(g.base.sheen)
      m.sheenGloss = 0.3
    }
    m.cull = pc.CULLFACE_NONE
    const [rr, rg, rb] = srgbHex(g.rim)
    m.setParameter('uRim', [lin(rr) * g.rimStrength, lin(rg) * g.rimStrength, lin(rb) * g.rimStrength])
    m.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set('emissivePS', RIM_CHUNK)
    m.update()
    return m
  }

  private writeBlobUnit() {
    const u = this.blobUnit
    u[0] = 0
    u[1] = 0
    u[2] = 1
    let o = 3
    for (let r = 1; r < BLOB_RINGS; r++) {
      const ph = (r / BLOB_RINGS) * Math.PI
      for (let s = 0; s < BLOB_SEG; s++) {
        const th = (s / BLOB_SEG) * Math.PI * 2
        u[o++] = Math.sin(ph) * Math.cos(th)
        u[o++] = Math.sin(ph) * Math.sin(th)
        u[o++] = Math.cos(ph)
      }
    }
    u[o++] = 0
    u[o++] = 0
    u[o++] = -1
  }

  /** Ellipsoid blob `b` at centre c with axes (a·A, b·B, c·N). */
  private blob(b: number, cx: number, cy: number, cz: number, A: Float32Array, B: Float32Array, N: Float32Array, ra: number, rb: number, rc: number) {
    const u = this.blobUnit
    const P = this.pos
    const Q = this.nrm
    for (let i = 0; i < BLOB_VERTS; i++) {
      const x = u[i * 3]
      const y = u[i * 3 + 1]
      const z = u[i * 3 + 2]
      const o = (b + i) * 3
      P[o] = cx + A[0] * x * ra + B[0] * y * rb + N[0] * z * rc
      P[o + 1] = cy + A[1] * x * ra + B[1] * y * rb + N[1] * z * rc
      P[o + 2] = cz + A[2] * x * ra + B[2] * y * rb + N[2] * z * rc
      let nx = A[0] * (x / ra) + B[0] * (y / rb) + N[0] * (z / rc)
      let ny = A[1] * (x / ra) + B[1] * (y / rb) + N[1] * (z / rc)
      let nz = A[2] * (x / ra) + B[2] * (y / rb) + N[2] * (z / rc)
      const l = Math.hypot(nx, ny, nz) || 1
      nx /= l
      ny /= l
      nz /= l
      Q[o] = nx
      Q[o + 1] = ny
      Q[o + 2] = nz
    }
  }

  /** Draw the hand from these joints. */
  update(J: readonly Vec3[] | null, drawing: boolean, camPos: pc.Vec3, dt: number, fx: FxBatch, inkRgb: [number, number, number], solid?: FxBatch, still = false) {
    this.t += dt
    let show = !!J && J.length === 21
    const g = this.glove
    const k = show && J ? Math.max(0.5, Math.min(2, Math.hypot(J[9].x - J[0].x, J[9].y - J[0].y, J[9].z - J[0].z) / REF_PALM)) * g.thickness : 1
    if (show && J) {
      this.cam.x = camPos.x
      this.cam.y = camPos.y
      this.cam.z = camPos.z
      show = writePalmShell(J as Vec3[], k, this.cam, this.shape, this.palmPos)
    }
    this.root.enabled = show
    this.k = show ? k : 0
    if (!show || !J) return
    const P = this.pos
    const Q = this.nrm
    const s = this.shape
    const X = s.x
    const Y = s.y
    const N = s.n
    // Palm: copy positions, recompute normals from the (outward) winding.
    P.set(this.palmPos, 0)
    for (let i = 0; i < PALM_VERTS * 3; i++) Q[i] = 0
    const pi = this.palmIdx
    for (let i = 0; i < pi.length; i += 3) {
      const a = pi[i] * 3
      const b = pi[i + 1] * 3
      const c = pi[i + 2] * 3
      const ux = P[b] - P[a]
      const uy = P[b + 1] - P[a + 1]
      const uz = P[b + 2] - P[a + 2]
      const vx = P[c] - P[a]
      const vy = P[c + 1] - P[a + 1]
      const vz = P[c + 2] - P[a + 2]
      const nx = uy * vz - uz * vy
      const ny = uz * vx - ux * vz
      const nz = ux * vy - uy * vx
      Q[a] += nx
      Q[a + 1] += ny
      Q[a + 2] += nz
      Q[b] += nx
      Q[b + 1] += ny
      Q[b + 2] += nz
      Q[c] += nx
      Q[c + 1] += ny
      Q[c + 2] += nz
    }
    for (let i = 0; i < PALM_VERTS; i++) {
      const o = i * 3
      const l = Math.hypot(Q[o], Q[o + 1], Q[o + 2]) || 1
      Q[o] /= l
      Q[o + 1] /= l
      Q[o + 2] /= l
    }
    // Fingers.
    for (let f = 0; f < 5; f++) this.finger(f, J, k, X, N)
    // Knuckle pads on the back.
    const lift = g.knuckles ? 0.42 : 0.3
    for (let i = 0; i < KNUCKLES.length; i++) {
      const ji = KNUCKLES[i]
      const rr = JOINT_R[ji] * k
      this.blob(this.knuckles[i].base, J[ji].x + N[0] * rr * lift, J[ji].y + N[1] * rr * lift, J[ji].z + N[2] * rr * lift, X, Y, N, rr * 1.12, rr * 0.98, rr * 0.72)
    }
    // Nails (bare hands): a flat oval on the back of each tip.
    for (let i = 0; i < this.nails.length; i++) {
      const ti = TIPS[i]
      const a = J[ti]
      const b = J[ti - 1]
      let dx = a.x - b.x
      let dy = a.y - b.y
      let dz = a.z - b.z
      const L = Math.hypot(dx, dy, dz) || 1e-6
      dx /= L
      dy /= L
      dz /= L
      // up = X × d (back of the finger), side = d × up
      let ux = X[1] * dz - X[2] * dy
      let uy = X[2] * dx - X[0] * dz
      let uz = X[0] * dy - X[1] * dx
      let ul = Math.hypot(ux, uy, uz)
      if (ul < 1e-4) {
        ux = N[0]
        uy = N[1]
        uz = N[2]
        ul = 1
      }
      ux /= ul
      uy /= ul
      uz /= ul
      if (ux * N[0] + uy * N[1] + uz * N[2] < 0 && i > 0) {
        ux = -ux
        uy = -uy
        uz = -uz
      }
      const A = TMP_A
      const B = TMP_B
      const U = TMP_C
      A[0] = dy * uz - dz * uy
      A[1] = dz * ux - dx * uz
      A[2] = dx * uy - dy * ux
      B[0] = dx
      B[1] = dy
      B[2] = dz
      U[0] = ux
      U[1] = uy
      U[2] = uz
      const rr = JOINT_R[ti] * k
      this.blob(this.nails[i].base, a.x - dx * L * 0.3 + ux * rr * 0.74, a.y - dy * L * 0.3 + uy * rr * 0.74, a.z - dz * L * 0.3 + uz * rr * 0.74, A, B, U, rr * 0.74, Math.max(rr * 0.9, L * 0.42), rr * 0.3)
    }
    // Cuff: from the wrist back along the forearm (−Y), slightly flared, oval (flatter towards N).
    if (g.cuff && this.cuffBase >= 0) {
      const len = (g.cuff.length * 0.75 * k) / g.thickness
      const hw = 0.023 * (k / g.thickness) * g.cuff.radius
      const ox = J[0].x + Y[0] * 0.004 * k
      const oy = J[0].y + Y[1] * 0.004 * k
      const oz = J[0].z + Y[2] * 0.004 * k
      const b = this.cuffBase
      for (let r = 0; r < CUFF_ROWS; r++) {
        const t = r / (CUFF_ROWS - 1)
        const rad = hw * (1 + 0.18 * t)
        const cx = ox - Y[0] * len * t
        const cy = oy - Y[1] * len * t
        const cz = oz - Y[2] * len * t
        for (let q = 0; q < CUFF_SEG; q++) {
          const th = (q / CUFF_SEG) * Math.PI * 2
          const ca = Math.cos(th)
          const sa = Math.sin(th)
          const o = (b + r * CUFF_SEG + q) * 3
          P[o] = cx + X[0] * ca * rad + N[0] * sa * rad * 0.72
          P[o + 1] = cy + X[1] * ca * rad + N[1] * sa * rad * 0.72
          P[o + 2] = cz + X[2] * ca * rad + N[2] * sa * rad * 0.72
          let nx = X[0] * ca * 0.72 + N[0] * sa
          let ny = X[1] * ca * 0.72 + N[1] * sa
          let nz = X[2] * ca * 0.72 + N[2] * sa
          const l = Math.hypot(nx, ny, nz) || 1
          nx /= l
          ny /= l
          nz /= l
          Q[o] = nx
          Q[o + 1] = ny
          Q[o + 2] = nz
        }
      }
      const c = (b + CUFF_ROWS * CUFF_SEG) * 3
      P[c] = ox - Y[0] * len
      P[c + 1] = oy - Y[1] * len
      P[c + 2] = oz - Y[2] * len
      Q[c] = -Y[0]
      Q[c + 1] = -Y[1]
      Q[c + 2] = -Y[2]
      if (this.pipeBase >= 0) {
        const pr = hw * 0.13
        const p0 = this.pipeBase
        for (let r = 0; r < CUFF_SEG; r++) {
          const th = (r / CUFF_SEG) * Math.PI * 2
          const ca = Math.cos(th)
          const sa = Math.sin(th)
          // Ring centre line and its outward direction.
          const ex = X[0] * ca * 0.72 + N[0] * sa
          const ey = X[1] * ca * 0.72 + N[1] * sa
          const ez = X[2] * ca * 0.72 + N[2] * sa
          const el = Math.hypot(ex, ey, ez) || 1
          const R0 = hw * 1.02
          const cx = ox + X[0] * ca * R0 + N[0] * sa * R0 * 0.72 - Y[0] * 0.006 * k
          const cy = oy + X[1] * ca * R0 + N[1] * sa * R0 * 0.72 - Y[1] * 0.006 * k
          const cz = oz + X[2] * ca * R0 + N[2] * sa * R0 * 0.72 - Y[2] * 0.006 * k
          for (let q = 0; q < PIPE_SEG; q++) {
            const ph = (q / PIPE_SEG) * Math.PI * 2
            const cp = Math.cos(ph)
            const sp = Math.sin(ph)
            const nx = (ex / el) * cp + Y[0] * sp
            const ny = (ey / el) * cp + Y[1] * sp
            const nz = (ez / el) * cp + Y[2] * sp
            const o = (p0 + r * PIPE_SEG + q) * 3
            P[o] = cx + nx * pr
            P[o + 1] = cy + ny * pr
            P[o + 2] = cz + nz * pr
            Q[o] = nx
            Q[o + 1] = ny
            Q[o + 2] = nz
          }
        }
      }
    }
    // Stitches along the seam ring of the back.
    if (this.stitchBase >= 0) {
      const w = 0.00075 * k
      const lift2 = 0.0007 * k
      for (let i = 0; i < STITCH_SPANS.length; i++) {
        const sp = STITCH_SPANS[i]
        const a = (SEAM_ROW * PALM_SEGMENTS + sp) * 3
        const b = (SEAM_ROW * PALM_SEGMENTS + ((sp + 1) % PALM_SEGMENTS)) * 3
        const nx = (Q[a] + Q[b]) / 2
        const ny = (Q[a + 1] + Q[b + 1]) / 2
        const nz = (Q[a + 2] + Q[b + 2]) / 2
        const dx = P[b] - P[a]
        const dy = P[b + 1] - P[a + 1]
        const dz = P[b + 2] - P[a + 2]
        let cx = ny * dz - nz * dy
        let cy = nz * dx - nx * dz
        let cz = nx * dy - ny * dx
        const cl = Math.hypot(cx, cy, cz) || 1
        cx = (cx / cl) * w
        cy = (cy / cl) * w
        cz = (cz / cl) * w
        const o = (this.stitchBase + i * 4) * 3
        const t0 = 0.2
        const t1 = 0.72
        const x0 = P[a] + dx * t0 + nx * lift2
        const y0 = P[a + 1] + dy * t0 + ny * lift2
        const z0 = P[a + 2] + dz * t0 + nz * lift2
        const x1 = P[a] + dx * t1 + nx * lift2
        const y1 = P[a + 1] + dy * t1 + ny * lift2
        const z1 = P[a + 2] + dz * t1 + nz * lift2
        P[o] = x0 - cx
        P[o + 1] = y0 - cy
        P[o + 2] = z0 - cz
        P[o + 3] = x1 - cx
        P[o + 4] = y1 - cy
        P[o + 5] = z1 - cz
        P[o + 6] = x1 + cx
        P[o + 7] = y1 + cy
        P[o + 8] = z1 + cz
        P[o + 9] = x0 + cx
        P[o + 10] = y0 + cy
        P[o + 11] = z0 + cz
        for (let q = 0; q < 4; q++) {
          Q[o + q * 3] = nx
          Q[o + q * 3 + 1] = ny
          Q[o + q * 3 + 2] = nz
        }
      }
    }
    // Emblem: local frame (−X across, −Y down the arm, N out of the back), gems spin about N.
    if (this.emblemBase >= 0 && this.emblemLocal && this.emblemNormals && g.emblem) {
      const sc = k / g.thickness
      const ang = g.emblem.kind === 'gem' && !still ? this.t * 0.8 : 0
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const bx = s.back[0] + N[0] * 0.0012 * sc
      const by = s.back[1] + N[1] * 0.0012 * sc
      const bz = s.back[2] + N[2] * 0.0012 * sc
      const L = this.emblemLocal
      const Ln = this.emblemNormals
      const nV = L.length / 3
      for (let i = 0; i < nV; i++) {
        const lx0 = L[i * 3]
        const ly0 = L[i * 3 + 1]
        const lx = lx0 * ca - ly0 * sa
        const ly = lx0 * sa + ly0 * ca
        const lz = L[i * 3 + 2]
        const o = (this.emblemBase + i) * 3
        P[o] = bx + (-X[0] * lx - Y[0] * ly + N[0] * lz) * sc
        P[o + 1] = by + (-X[1] * lx - Y[1] * ly + N[1] * lz) * sc
        P[o + 2] = bz + (-X[2] * lx - Y[2] * ly + N[2] * lz) * sc
        const nx0 = Ln[i * 3]
        const ny0 = Ln[i * 3 + 1]
        const nx = nx0 * ca - ny0 * sa
        const ny = nx0 * sa + ny0 * ca
        const nz = Ln[i * 3 + 2]
        Q[o] = -X[0] * nx - Y[0] * ny + N[0] * nz
        Q[o + 1] = -X[1] * nx - Y[1] * ny + N[1] * nz
        Q[o + 2] = -X[2] * nx - Y[2] * ny + N[2] * nz
      }
    }
    const m = this.mesh
    this.streams ??= MeshStreams.for(m, [pc.SEMANTIC_POSITION, pc.SEMANTIC_NORMAL])
    if (this.streams) {
      // Straight into the vertex buffer: no per-frame allocations (cull is off, so no bounds to keep).
      this.streams.write(pc.SEMANTIC_POSITION, P, this.nV)
      this.streams.write(pc.SEMANTIC_NORMAL, Q, this.nV)
      this.streams.upload()
    } else {
      m.setPositions(P, 3, this.nV)
      m.setNormals(Q, 3, this.nV)
      m.update(pc.PRIMITIVE_TRIANGLES, false)
    }
    // Drawing spark on the index tip.
    if (drawing) {
      const p = 0.024 * (1 + Math.sin(this.t * 28) * 0.25) * k
      fx.quad(J[8].x, J[8].y, J[8].z, p, p, 'dot', inkRgb[0] * 3.2, inkRgb[1] * 3.2, inkRgb[2] * 3.2)
    }
    this.particles(J, k, Math.min(0.05, dt), fx, solid ?? fx)
  }

  /** One finger: a Catmull-Rom tube through its joints, flattened, with knuckle swells and a rounded tip. */
  private finger(f: number, J: readonly Vec3[], k: number, X: Float32Array, N: Float32Array) {
    const ch = FINGERS[f]
    const thumb = f === 0
    const c = this.ctrl
    const R = this.rad
    // Controls: buried start, the four joints, a point past the tip (end tangent).
    const j0 = J[ch[0]]
    const j1 = J[ch[1]]
    for (let i = 0; i < 4; i++) {
      const p = J[ch[i]]
      c[(i + 1) * 3] = p.x
      c[(i + 1) * 3 + 1] = p.y
      c[(i + 1) * 3 + 2] = p.z
      R[i + 1] = JOINT_R[ch[i]] * k
    }
    // Thumb base sinks into the palm a little (as before).
    if (thumb) {
      const r1 = R[1] * 0.55
      c[3] -= N[0] * r1
      c[4] -= N[1] * r1
      c[5] -= N[2] * r1
    }
    c[0] = c[3] - (j1.x - j0.x) * 0.45
    c[1] = c[4] - (j1.y - j0.y) * 0.45
    c[2] = c[5] - (j1.z - j0.z) * 0.45
    R[0] = R[1] * 1.05
    c[15] = c[12] * 2 - c[9]
    c[16] = c[13] * 2 - c[10]
    c[17] = c[14] * 2 - c[11]
    R[5] = R[4]
    const P = this.pos
    const Q = this.nrm
    const base = this.fingerBase[f]
    let tipX = 0
    let tipY = 0
    let tipZ = 0
    let tx = 0
    let ty = 0
    let tz = 1
    let ax = 1
    let ay = 0
    let az = 0
    let vx = 0
    let vy = 0
    let vz = 1
    let rTip = R[4]
    for (let row = 0; row < BODY_ROWS; row++) {
      // Segments: 0 = buried→base, 1 = base→j1, 2 = j1→j2, 3 = j2→tip.
      const sgm = Math.min(3, Math.floor(row / SUB))
      const u = row / SUB - sgm
      const i0 = Math.max(0, sgm - 1)
      const i1 = sgm
      const i2 = sgm + 1
      const i3 = Math.min(5, sgm + 2)
      const u2 = u * u
      const u3 = u2 * u
      // Catmull-Rom position and derivative.
      const h0 = -0.5 * u3 + u2 - 0.5 * u
      const h1 = 1.5 * u3 - 2.5 * u2 + 1
      const h2 = -1.5 * u3 + 2 * u2 + 0.5 * u
      const h3 = 0.5 * u3 - 0.5 * u2
      const d0 = -1.5 * u2 + 2 * u - 0.5
      const d1 = 4.5 * u2 - 5 * u
      const d2 = -4.5 * u2 + 4 * u + 0.5
      const d3 = 1.5 * u2 - u
      const px = c[i0 * 3] * h0 + c[i1 * 3] * h1 + c[i2 * 3] * h2 + c[i3 * 3] * h3
      const py = c[i0 * 3 + 1] * h0 + c[i1 * 3 + 1] * h1 + c[i2 * 3 + 1] * h2 + c[i3 * 3 + 1] * h3
      const pz = c[i0 * 3 + 2] * h0 + c[i1 * 3 + 2] * h1 + c[i2 * 3 + 2] * h2 + c[i3 * 3 + 2] * h3
      tx = c[i0 * 3] * d0 + c[i1 * 3] * d1 + c[i2 * 3] * d2 + c[i3 * 3] * d3
      ty = c[i0 * 3 + 1] * d0 + c[i1 * 3 + 1] * d1 + c[i2 * 3 + 1] * d2 + c[i3 * 3 + 1] * d3
      tz = c[i0 * 3 + 2] * d0 + c[i1 * 3 + 2] * d1 + c[i2 * 3 + 2] * d2 + c[i3 * 3 + 2] * d3
      const tl = Math.hypot(tx, ty, tz) || 1
      tx /= tl
      ty /= tl
      tz /= tl
      // Reference: fingers bend about the hand's across axis (X); the thumb about the back normal.
      let rx = thumb ? N[0] : X[0]
      let ry = thumb ? N[1] : X[1]
      let rz = thumb ? N[2] : X[2]
      const dp = rx * tx + ry * ty + rz * tz
      rx -= tx * dp
      ry -= ty * dp
      rz -= tz * dp
      const rl = Math.hypot(rx, ry, rz) || 1
      rx /= rl
      ry /= rl
      rz /= rl
      // ax/ay/az = side axis, v = back-of-finger axis (towards N).
      if (thumb) {
        vx = rx
        vy = ry
        vz = rz
        ax = ty * vz - tz * vy
        ay = tz * vx - tx * vz
        az = tx * vy - ty * vx
      } else {
        ax = rx
        ay = ry
        az = rz
        vx = ty * az - tz * ay
        vy = tz * ax - tx * az
        vz = tx * ay - ty * ax
        if (vx * N[0] + vy * N[1] + vz * N[2] < 0) {
          vx = -vx
          vy = -vy
          vz = -vz
        }
      }
      const rad = R[i1] + (R[i2] - R[i1]) * (u * u * (3 - 2 * u))
      // Knuckle swell on the back near the middle joints.
      const nearJ = sgm >= 2 ? Math.exp(-Math.pow(u / 0.18, 2)) : 0
      for (let q = 0; q < SEG; q++) {
        const th = (q / SEG) * Math.PI * 2
        const ca = Math.cos(th)
        const sa = Math.sin(th)
        const back = Math.max(0, sa)
        const a = rad * 1.07
        const b = rad * (0.9 + 0.12 * nearJ * back)
        const o = (base + row * SEG + q) * 3
        P[o] = px + ax * ca * a + vx * sa * b
        P[o + 1] = py + ay * ca * a + vy * sa * b
        P[o + 2] = pz + az * ca * a + vz * sa * b
        let nx = ax * ca * b + vx * sa * a
        let ny = ay * ca * b + vy * sa * a
        let nz = az * ca * b + vz * sa * a
        const l = Math.hypot(nx, ny, nz) || 1
        nx /= l
        ny /= l
        nz /= l
        Q[o] = nx
        Q[o + 1] = ny
        Q[o + 2] = nz
      }
      tipX = px
      tipY = py
      tipZ = pz
      rTip = rad
    }
    // Rounded tip.
    for (let cr = 1; cr <= CAP; cr++) {
      const ph = (cr / (CAP + 0.0001)) * (Math.PI / 2) * (cr === CAP ? 0.97 : 1)
      const ring = Math.cos(ph)
      const fwd = Math.sin(ph) * rTip * 0.95
      const row = BODY_ROWS - 1 + cr
      for (let q = 0; q < SEG; q++) {
        const th = (q / SEG) * Math.PI * 2
        const ca = Math.cos(th)
        const sa = Math.sin(th)
        const a = rTip * 1.07 * ring
        const b = rTip * 0.9 * ring
        const o = (base + row * SEG + q) * 3
        P[o] = tipX + tx * fwd + ax * ca * a + vx * sa * b
        P[o + 1] = tipY + ty * fwd + ay * ca * a + vy * sa * b
        P[o + 2] = tipZ + tz * fwd + az * ca * a + vz * sa * b
        let nx = (ax * ca + vx * sa) * ring + tx * Math.sin(ph)
        let ny = (ay * ca + vy * sa) * ring + ty * Math.sin(ph)
        let nz = (az * ca + vz * sa) * ring + tz * Math.sin(ph)
        const l = Math.hypot(nx, ny, nz) || 1
        nx /= l
        ny /= l
        nz /= l
        Q[o] = nx
        Q[o + 1] = ny
        Q[o + 2] = nz
      }
    }
    const pole = (base + FINGER_ROWS * SEG) * 3
    P[pole] = tipX + tx * rTip * 0.95
    P[pole + 1] = tipY + ty * rTip * 0.95
    P[pole + 2] = tipZ + tz * rTip * 0.95
    Q[pole] = tx
    Q[pole + 1] = ty
    Q[pole + 2] = tz
  }

  /** Glove particles: [x, y, z, vx, vy, vz, life, max] per slot, respawned in place. */
  private particles(J: readonly Vec3[], k: number, dt: number, fx: FxBatch, solid: FxBatch) {
    const kind = this.glove.fx
    if (!kind) return
    const S = this.parts
    const [rr, rg, rb] = srgbHex(this.glove.rim)
    for (let i = 0; i < FX_COUNT; i++) {
      const o = i * 8
      S[o + 6] -= dt
      if (S[o + 6] <= 0) {
        const at = kind === 'snow' || kind === 'petal' ? J[(i * 7) % 21] : J[TIPS[i % TIPS.length]]
        S[o] = at.x + (Math.random() - 0.5) * 0.03 * k
        S[o + 1] = at.y + (Math.random() - 0.5) * 0.03 * k
        S[o + 2] = at.z + (Math.random() - 0.5) * 0.03 * k
        if (kind === 'ember') {
          S[o + 3] = (Math.random() - 0.5) * 0.04
          S[o + 4] = 0.08 + Math.random() * 0.08
          S[o + 5] = (Math.random() - 0.5) * 0.04
        } else if (kind === 'snow') {
          S[o + 3] = (Math.random() - 0.5) * 0.03
          S[o + 4] = -0.03 - Math.random() * 0.03
          S[o + 5] = (Math.random() - 0.5) * 0.02
        } else if (kind === 'petal') {
          S[o + 3] = 0.03 + Math.random() * 0.04
          S[o + 4] = -0.025 - Math.random() * 0.025
          S[o + 5] = (Math.random() - 0.5) * 0.03
        } else {
          S[o + 3] = (Math.random() - 0.5) * 0.03
          S[o + 4] = (Math.random() - 0.5) * 0.03
          S[o + 5] = (Math.random() - 0.5) * 0.03
        }
        S[o + 7] = kind === 'sparkle' ? 0.5 + Math.random() * 0.6 : 0.7 + Math.random() * 0.7
        S[o + 6] = S[o + 7] * (0.3 + Math.random())
      }
      S[o] += S[o + 3] * dt
      S[o + 1] += S[o + 4] * dt
      S[o + 2] += S[o + 5] * dt
      const life = Math.max(0, Math.min(1, S[o + 6] / S[o + 7]))
      const x = S[o]
      const y = S[o + 1]
      const z = S[o + 2]
      if (kind === 'sparkle') {
        const sz = Math.sin(life * Math.PI) * 0.0055 * k
        fx.quad(x, y, z, sz, sz, 'star', lin(rr) * 2.6 + 0.3, lin(rg) * 2.6 + 0.3, lin(rb) * 2.6 + 0.3)
      } else if (kind === 'ember') {
        const sz = life * 0.006 * k
        fx.quad(x, y, z, sz, sz, 'dot', 3 * life, 1.3 * life, 0.3 * life)
      } else if (kind === 'snow') {
        const sz = 0.0032 * k
        solid.quad(x, y, z, sz, sz, 'dot', 0.95, 0.97, 1)
      } else {
        // Petal: a long flake fluttering.
        const a = S[o + 6] * 3 + i
        const sz = 0.0045 * k
        const R = solid.right
        const U = solid.up
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        solid.quadAxes(x, y, z, (R.x * ca + U.x * sa) * sz * 1.4, (R.y * ca + U.y * sa) * sz * 1.4, (R.z * ca + U.z * sa) * sz * 1.4, (-R.x * sa + U.x * ca) * sz * 0.45, (-R.y * sa + U.y * ca) * sz * 0.45, (-R.z * sa + U.z * ca) * sz * 0.45, 'dot', 0.98, 0.55, 0.72)
      }
    }
  }

  destroy() {
    this.root.destroy()
    this.mesh.destroy()
    this.mat.destroy()
    for (const t of this.tex) t.destroy()
  }
}

const TMP_A = new Float32Array(3)
const TMP_B = new Float32Array(3)
const TMP_C = new Float32Array(3)

/** Emblem geometry in its own frame (x across, y towards the wrist, z out of the back), metres. */
function emblemGeometry(kind: 'gem' | 'ring' | 'bolt'): { local: Float32Array; normals: Float32Array; tris: number[] } {
  const P: number[] = []
  const Nn: number[] = []
  const T: number[] = []
  const face = (pts: [number, number, number][]) => {
    const [a, b, c] = pts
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
    const b0 = P.length / 3
    for (const p of pts) {
      P.push(p[0], p[1], p[2])
      Nn.push(nx, ny, nz)
    }
    for (let i = 1; i < pts.length - 1; i++) T.push(b0, b0 + i, b0 + i + 1)
  }
  if (kind === 'gem') {
    // Faceted gem: an octahedron, taller than wide, sitting on the back.
    const v: [number, number, number][] = [
      [0.0085, 0, 0.003],
      [-0.0085, 0, 0.003],
      [0, 0.011, 0.003],
      [0, -0.011, 0.003],
      [0, 0, 0.0085],
      [0, 0, -0.001],
    ]
    const F = [
      [0, 2, 4],
      [2, 1, 4],
      [1, 3, 4],
      [3, 0, 4],
      [2, 0, 5],
      [1, 2, 5],
      [3, 1, 5],
      [0, 3, 5],
    ]
    for (const f of F) face([v[f[0]], v[f[1]], v[f[2]]])
  } else if (kind === 'ring') {
    const n = 28
    const m = 6
    const R = 0.011
    const r = 0.0018
    const b0 = 0
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const u = (i / n) * Math.PI * 2
        const w = (j / m) * Math.PI * 2
        const cx = Math.cos(u)
        const cy = Math.sin(u)
        P.push((R + r * Math.cos(w)) * cx, (R + r * Math.cos(w)) * cy, 0.002 + r * Math.sin(w))
        Nn.push(Math.cos(w) * cx, Math.cos(w) * cy, Math.sin(w))
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = b0 + i * m + j
        const b = b0 + ((i + 1) % n) * m + j
        const c = b0 + ((i + 1) % n) * m + ((j + 1) % m)
        const d = b0 + i * m + ((j + 1) % m)
        T.push(a, b, c, a, c, d)
      }
  } else {
    // Lightning bolt: a zigzag slab.
    const o: [number, number][] = [
      [0.002, -0.013],
      [0.006, -0.002],
      [0.0015, -0.002],
      [0.005, 0.013],
      [-0.006, 0.0],
      [-0.001, 0.0],
      [-0.004, -0.013],
    ]
    const z0 = 0.001
    const z1 = 0.004
    // Top and bottom as fans around the centre.
    const cx = 0
    const cy = 0
    for (let i = 0; i < o.length; i++) {
      const a = o[i]
      const b = o[(i + 1) % o.length]
      face([
        [cx, cy, z1],
        [a[0], a[1], z1],
        [b[0], b[1], z1],
      ])
      face([
        [a[0], a[1], z0],
        [a[0], a[1], z1],
        [b[0], b[1], z1],
        [b[0], b[1], z0],
      ])
    }
  }
  return { local: new Float32Array(P), normals: new Float32Array(Nn), tris: T }
}

