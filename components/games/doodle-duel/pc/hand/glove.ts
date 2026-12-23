// The player's gloved hand from 21 world-space joints — the PlayCanvas port
// of scene/glove-hand.tsx: tapered finger segments, rounded joints and tips,
// knuckle caps, nails (bare hands), the padded palm shell (glove-shape.ts,
// rebuilt every frame), cuff, emblem and an index-tip spark while drawing.
// About 7 draw calls; no shadows (it is right in front of the camera).
//
// TODO(phase 2, weapons+hand): stitched seam, glove particles (ember / snow /
// sparkle / petal), the fresnel edge glow per GloveSpec.rim (the engine's
// character rim light stands in for it).

import * as pc from 'playcanvas'
import { GloveSpec, GloveSurface } from '@/lib/games/doodle-duel/gloves'
import { JOINT_R, PALM_VERTS, REF_PALM, createPalmScratch, palmShellIndex, writePalmShell } from '@/lib/games/doodle-duel/glove-shape'
import { HAND_BONES } from '@/lib/games/doodle-duel/hand-model'
import type { Vec3 } from '@/lib/games/doodle-duel/vec'
import { MeshBuilder } from '../geo'
import { Instanced } from '../instanced'
import type { FxBatch } from '../fx/fx-batch'

const TIPS = [4, 8, 12, 16, 20]
const KNUCKLES = [5, 9, 13, 17]
const FINGER_JOINTS = [1, 2, 3, 6, 7, 10, 11, 14, 15, 18, 19]
const PALM_BONES = new Set(['0-1', '0-5', '0-17', '5-9', '9-13', '13-17'])
const FINGER_BONES = HAND_BONES.filter(([a, b]) => !PALM_BONES.has(`${a}-${b}`))
const THUMB_SINK = 0.55
const TAPER = 0.925

const srgb = (hex: string, k = 1): pc.Color => {
  const c = new pc.Color().fromString(hex)
  return new pc.Color(c.r * k, c.g * k, c.b * k)
}

/** A StandardMaterial from a GloveSurface (roughness → gloss, metalness workflow). */
export function surfaceMaterial(s: GloveSurface, name: string): pc.StandardMaterial {
  const m = new pc.StandardMaterial()
  m.name = name
  m.diffuse = srgb(s.color)
  m.useMetalness = true
  m.metalness = s.metalness
  m.gloss = 1 - s.roughness
  m.clearCoat = s.clearcoat ?? 0
  m.clearCoatGloss = 0.85
  if (s.emissive && s.emissiveIntensity) {
    m.emissive = srgb(s.emissive)
    m.emissiveIntensity = s.emissiveIntensity
  }
  if (s.sheen) {
    m.useSheen = true
    m.sheen = srgb(s.sheen)
    m.sheenGloss = 0.3
  }
  m.update()
  return m
}

function unitCylinder(device: pc.GraphicsDevice): pc.Mesh {
  const mb = new MeshBuilder()
  mb.setTransform([0, -0.5, 0])
  mb.cylinder(1, TAPER, 1, { seg: 14 })
  return mb.build(device).mesh
}

function unitSphere(device: pc.GraphicsDevice, seg = 14, rings = 10): pc.Mesh {
  const mb = new MeshBuilder()
  mb.identity()
  mb.sphere(1, { seg, rings })
  return mb.build(device).mesh
}

export class GloveRig {
  readonly root: pc.Entity
  private mats: pc.StandardMaterial[] = []
  private meshes: pc.Mesh[] = []
  private bones: Instanced
  private joints: Instanced
  private tips: Instanced
  private knuckles: Instanced
  private nails: Instanced | null
  private palmMesh: pc.Mesh
  private palmEntity: pc.Entity
  private palmPos = new Float32Array(PALM_VERTS * 3)
  private palmIdx: number[]
  private cuff: pc.Entity | null = null
  private emblem: pc.Entity | null = null
  private shape = createPalmScratch()
  private v = { a: new pc.Vec3(), b: new pc.Vec3(), c: new pc.Vec3(), s: new pc.Vec3(), q: new pc.Quat(), m: new pc.Mat4(), X: new pc.Vec3(), Y: new pc.Vec3(), N: new pc.Vec3(), up: new pc.Vec3(0, 1, 0), cam: { x: 0, y: 0, z: 0 } }
  private t = 0
  /** Sized like the drawn hand (1 = REF_PALM hand × thickness); 0 when hidden. */
  k = 0

  constructor(
    device: pc.GraphicsDevice,
    parent: pc.Entity,
    private glove: GloveSpec,
    private mask: number
  ) {
    this.root = new pc.Entity('glove')
    parent.addChild(this.root)
    const mat = (s: GloveSurface, n: string) => {
      const m = surfaceMaterial(s, n)
      this.mats.push(m)
      return m
    }
    const base = mat(glove.base, 'glove-base')
    const tipsM = glove.tips ? mat(glove.tips, 'glove-tips') : base
    const knuckM = glove.knuckles ? mat(glove.knuckles, 'glove-knuckles') : base
    const cyl = unitCylinder(device)
    const sph = unitSphere(device)
    this.meshes.push(cyl, sph)
    const opts = { mask }
    this.bones = new Instanced(device, this.root, cyl, base, FINGER_BONES.length, { ...opts, name: 'glove-bones' })
    this.joints = new Instanced(device, this.root, sph, base, FINGER_JOINTS.length, { ...opts, name: 'glove-joints' })
    this.tips = new Instanced(device, this.root, sph, tipsM, TIPS.length, { ...opts, name: 'glove-tips' })
    this.knuckles = new Instanced(device, this.root, sph, knuckM, KNUCKLES.length, { ...opts, name: 'glove-knuckles' })
    this.nails = glove.nails ? new Instanced(device, this.root, sph, mat(glove.nails, 'glove-nails'), TIPS.length, { ...opts, name: 'glove-nails' }) : null
    // Palm shell: dynamic positions + normals every frame.
    this.palmIdx = palmShellIndex()
    const pm = (this.palmMesh = new pc.Mesh(device))
    pm.setPositions(this.palmPos)
    pm.setNormals(new Float32Array(PALM_VERTS * 3))
    pm.setIndices(this.palmIdx)
    pm.update(pc.PRIMITIVE_TRIANGLES, false)
    this.meshes.push(pm)
    const pmi = new pc.MeshInstance(pm, base)
    pmi.cull = false
    this.palmEntity = new pc.Entity('glove-palm')
    this.palmEntity.addComponent('render', { meshInstances: [pmi], castShadows: false, receiveShadows: false })
    const placed = this.palmEntity.render?.meshInstances[0]
    if (placed) placed.mask = mask
    this.root.addChild(this.palmEntity)
    if (glove.cuff) {
      const cm = mat(glove.cuff, 'glove-cuff')
      const mb = new MeshBuilder()
      mb.identity()
      mb.cylinder(1, 1.18, 1, { seg: 24, capTop: false, capBottom: false })
      if (glove.cuff.rim) {
        mb.setTransform([0, 0.02, 0])
        const prof: [number, number][] = []
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * Math.PI * 2
          prof.push([1.02 + Math.cos(a) * 0.14, Math.sin(a) * 0.14])
        }
        mb.lathe(prof, { seg: 28 })
      }
      const mesh = mb.build(device).mesh
      this.meshes.push(mesh)
      this.cuff = this.entityFor('glove-cuff', mesh, cm)
    }
    if (glove.emblem) {
      const em = new pc.StandardMaterial()
      const c = srgb(glove.emblem.color)
      em.diffuse = c
      em.emissive = c
      em.emissiveIntensity = 2.2
      em.useMetalness = true
      em.metalness = 0.3
      em.gloss = 0.85
      em.update()
      this.mats.push(em)
      const mb = new MeshBuilder()
      if (glove.emblem.kind === 'ring') {
        const prof: [number, number][] = []
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * Math.PI * 2
          prof.push([0.011 + Math.cos(a) * 0.0018, Math.sin(a) * 0.0018])
        }
        mb.setTransform([0, 0, 0], [90, 0, 0])
        mb.lathe(prof, { seg: 28 })
      } else {
        // gem (octahedron-ish) / bolt stand-in
        mb.setTransform([0, 0, 0], [0, 0, 0], glove.emblem.kind === 'gem' ? [0.0085, 0.011, 0.005] : [0.006, 0.013, 0.004])
        mb.sphere(1, { seg: 4, rings: 2 })
      }
      const mesh = mb.build(device).mesh
      this.meshes.push(mesh)
      this.emblem = this.entityFor('glove-emblem', mesh, em)
    }
  }

  private entityFor(name: string, mesh: pc.Mesh, material: pc.Material): pc.Entity {
    const e = new pc.Entity(name)
    const mi = new pc.MeshInstance(mesh, material)
    e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false })
    const placed = e.render?.meshInstances[0]
    if (placed) placed.mask = this.mask
    this.root.addChild(e)
    return e
  }

  /** Draw the hand from these joints; `fx` gets the drawing spark. */
  update(J: readonly Vec3[] | null, drawing: boolean, camPos: pc.Vec3, dt: number, fx: FxBatch, inkRgb: [number, number, number]) {
    this.t += dt
    const v = this.v
    let show = !!J && J.length === 21
    const k = show && J ? Math.max(0.5, Math.min(2, Math.hypot(J[9].x - J[0].x, J[9].y - J[0].y, J[9].z - J[0].z) / REF_PALM)) * this.glove.thickness : 1
    if (show && J) {
      v.cam.x = camPos.x
      v.cam.y = camPos.y
      v.cam.z = camPos.z
      show = writePalmShell(J as Vec3[], k, v.cam, this.shape, this.palmPos)
    }
    this.root.enabled = show
    this.k = show ? k : 0
    if (!show || !J) return
    const pm = this.palmMesh
    pm.setPositions(this.palmPos)
    pm.setNormals(pc.calculateNormals(Array.from(this.palmPos), this.palmIdx))
    pm.update(pc.PRIMITIVE_TRIANGLES, true)
    const s = this.shape
    const X = v.X.set(s.x[0], s.x[1], s.x[2])
    const Y = v.Y.set(s.y[0], s.y[1], s.y[2])
    const N = v.N.set(s.n[0], s.n[1], s.n[2])
    const r = (i: number) => JOINT_R[i] * k
    const P = (i: number, out: pc.Vec3) => {
      out.set(J[i].x, J[i].y, J[i].z)
      if (i === 1) out.add(v.c.copy(N).mulScalar(-r(1) * THUMB_SINK))
      return out
    }
    const bones = this.bones
    bones.begin()
    for (const [a, b] of FINGER_BONES) {
      P(a, v.a)
      P(b, v.b)
      v.c.sub2(v.b, v.a)
      const len = v.c.length()
      const w = Math.max(r(a) * 0.98, r(b) / TAPER)
      if (len > 1e-6) v.q.setFromDirections(v.up, v.c.mulScalar(1 / len))
      else v.q.set(0, 0, 0, 1)
      v.a.add(v.b).mulScalar(0.5)
      bones.add(v.a, v.q, v.s.set(w, Math.max(1e-4, len), w))
    }
    bones.end()
    v.q.set(0, 0, 0, 1)
    const placeJoints = (inst: Instanced, ids: number[], grow: number) => {
      inst.begin()
      for (const ji of ids) {
        const rr = r(ji) * grow
        inst.add(P(ji, v.a), v.q, v.s.set(rr, rr, rr))
      }
      inst.end()
    }
    placeJoints(this.joints, FINGER_JOINTS, 1)
    placeJoints(this.tips, TIPS, 1.03)
    // Knuckle caps on the back of the palm shell (hand frame X, Y, N).
    basisQuat(X, Y, N, v.m, v.q)
    const lift = this.glove.knuckles ? 0.42 : 0.3
    this.knuckles.begin()
    for (const ji of KNUCKLES) {
      const rr = r(ji)
      P(ji, v.a).add(v.b.copy(N).mulScalar(rr * lift))
      this.knuckles.add(v.a, v.q, v.s.set(rr * 1.1, rr * 0.96, rr * 0.7))
    }
    this.knuckles.end()
    if (this.nails) {
      const nq = new pc.Quat()
      this.nails.begin()
      for (const ti of TIPS) {
        P(ti, v.a)
        P(ti - 1, v.b)
        const d = v.c.sub2(v.a, v.b)
        const segLen = d.length()
        d.mulScalar(1 / Math.max(1e-6, segLen))
        const up = new pc.Vec3().cross(X, d)
        if (up.lengthSq() < 1e-8) up.copy(N)
        up.normalize()
        const side = new pc.Vec3().cross(d, up)
        basisQuat(side, d, up, v.m, nq)
        const rr = r(ti)
        v.a.add(v.b.copy(d).mulScalar(-segLen * 0.3)).add(v.b.copy(up).mulScalar(rr * 0.74))
        this.nails.add(v.a, nq, v.s.set(rr * 0.74, Math.max(rr * 0.9, segLen * 0.42), rr * 0.32))
      }
      this.nails.end()
    }
    // Cuff + emblem frame: y from the fingers towards the wrist, z = back of the hand.
    const nx = new pc.Vec3().copy(X).mulScalar(-1)
    const ny = new pc.Vec3().copy(Y).mulScalar(-1)
    basisQuat(nx, ny, N, v.m, v.q)
    P(0, v.a)
    const g = this.glove
    if (this.cuff && g.cuff) {
      const len = (g.cuff.length * 0.75 * k) / g.thickness
      const hw = 0.023 * (k / g.thickness) * g.cuff.radius
      this.cuff.setPosition(v.a.x + Y.x * 0.004 * k, v.a.y + Y.y * 0.004 * k, v.a.z + Y.z * 0.004 * k)
      this.cuff.setRotation(v.q)
      this.cuff.setLocalScale(hw, len, hw * 0.72)
    }
    if (this.emblem && g.emblem) {
      const sc = k / g.thickness
      this.emblem.setPosition(s.back[0] + N.x * 0.0012 * sc, s.back[1] + N.y * 0.0012 * sc, s.back[2] + N.z * 0.0012 * sc)
      this.emblem.setRotation(v.q)
      if (g.emblem.kind === 'gem') this.emblem.rotateLocal(0, 0, this.t * 46)
      this.emblem.setLocalScale(sc, sc, sc)
    }
    if (drawing) {
      const p = 0.024 * (1 + Math.sin(this.t * 28) * 0.25) * k
      fx.quad(J[8].x, J[8].y, J[8].z, p, p, 'dot', inkRgb[0] * 3.2, inkRgb[1] * 3.2, inkRgb[2] * 3.2)
    }
  }

  destroy() {
    this.bones.destroy()
    this.joints.destroy()
    this.tips.destroy()
    this.knuckles.destroy()
    this.nails?.destroy()
    this.root.destroy()
    for (const m of this.meshes) m.destroy()
    for (const m of this.mats) m.destroy()
  }
}

/** Rotation whose x, y, z axes are the given (orthonormal-ish) vectors. */
export function basisQuat(x: pc.Vec3, y: pc.Vec3, z: pc.Vec3, m: pc.Mat4, out: pc.Quat): pc.Quat {
  const d = m.data
  d[0] = x.x
  d[1] = x.y
  d[2] = x.z
  d[3] = 0
  d[4] = y.x
  d[5] = y.y
  d[6] = y.z
  d[7] = 0
  d[8] = z.x
  d[9] = z.y
  d[10] = z.z
  d[11] = 0
  d[12] = 0
  d[13] = 0
  d[14] = 0
  d[15] = 1
  return out.setFromMat4(m)
}
