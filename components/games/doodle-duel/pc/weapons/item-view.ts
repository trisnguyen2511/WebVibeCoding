// One weapon model on screen (held, worn, flying, a creature): its meshes
// (opaque + glass, skinned for creature rigs), the spec's motion, rig pose,
// per-frame FX and the Hợp Thể aura — all without per-frame allocation.
//
// The caller places `entity` (position / rotation / scale); the model's own
// motion rides on a child so it never fights the caller's transform.

import * as pc from 'playcanvas'
import { HERO_LIVE } from '../../hero-live'
import type { V3 } from '../geo'
import type { PcContext } from '../types'
import type { ModelVariant } from './kit'
import type { BonePose, ItemFxCtx, ModelSpec, Motion } from './models'
import { hdr } from './models/common'
import type { ItemParts } from './stand-ins'

const MAX_BONES = 8
const DEG = 180 / Math.PI

export class ItemView implements ItemFxCtx {
  readonly entity: pc.Entity
  private inner: pc.Entity
  private root: pc.Entity
  private bones: pc.Entity[] = []
  private parts: ItemParts | null = null
  private id = ''
  private v: ModelVariant = 'held'
  private born = 0
  private motionOut: Motion = { rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }
  private pose: BonePose = { p: [0, 0, 0], r: [0, 0, 0] }
  private m = new pc.Mat4()
  private tv = new pc.Vec3()
  private ws = 1
  private fs = 1
  private auraRgb: [number, number, number][] = [
    [0, 0, 0],
    [0, 0, 0],
  ]
  private auraKey = ''
  /** Draw FX this frame (off for distant / hidden views). */
  fxOn = true

  // ItemFxCtx
  t = 0
  variant: ModelVariant = 'held'
  charge = 0
  snapAt = -1e9
  now = 0
  still = false

  constructor(
    private ctx: PcContext,
    parent: pc.Entity,
    private mask: number,
    castShadows = false
  ) {
    this.entity = new pc.Entity('item')
    this.inner = new pc.Entity('item-motion')
    this.root = new pc.Entity('item-root')
    this.entity.addChild(this.inner)
    this.inner.addChild(this.root)
    this.root.addComponent('render', { meshInstances: [], castShadows, receiveShadows: false })
    parent.addChild(this.entity)
  }

  get weaponId(): string {
    return this.id
  }

  /** Show weapon `id` as `variant` (null hides it). Cheap when unchanged. */
  set(id: string | null, variant: ModelVariant, now = performance.now()) {
    if (!id) {
      if (this.id) {
        this.id = ''
        this.parts = null
        if (this.root.render) this.root.render.meshInstances = []
      }
      this.entity.enabled = false
      return
    }
    this.entity.enabled = true
    if (id === this.id && variant === this.v) return
    this.id = id
    this.v = variant
    this.variant = variant
    this.born = now
    const p = this.ctx.items.parts(id, variant)
    this.parts = p
    const mis: pc.MeshInstance[] = []
    const mi = new pc.MeshInstance(p.opaque, this.ctx.items.material, this.root)
    mi.cull = false
    if (p.rig) {
      this.ensureBones(p.rig.pivots.length)
      p.rig.pivots.forEach((pv, i) => this.bones[i].setLocalPosition(pv[0], pv[1], pv[2]))
      const si = new pc.SkinInstance(p.opaque.skin as pc.Skin)
      si.resolve(this.root, this.root)
      mi.skinInstance = si
    }
    mis.push(mi)
    if (p.glass) {
      const g = new pc.MeshInstance(p.glass, this.ctx.items.glassMaterial, this.root)
      g.cull = false
      mis.push(g)
    }
    const r = this.root.render
    if (r) {
      r.meshInstances = mis
      // The render component resets the mask: re-apply.
      for (const x of r.meshInstances) x.mask = this.mask
    }
    const aura = p.spec?.aura?.(variant) ?? null
    const key = aura ? `${aura.a}${aura.b}` : ''
    if (aura && key !== this.auraKey) {
      const a = hdr(aura.a, 2.6)
      const b = hdr(aura.b, 2.6)
      this.auraRgb[0][0] = a[0]
      this.auraRgb[0][1] = a[1]
      this.auraRgb[0][2] = a[2]
      this.auraRgb[1][0] = b[0]
      this.auraRgb[1][1] = b[1]
      this.auraRgb[1][2] = b[2]
    }
    this.auraKey = key
  }

  private ensureBones(n: number) {
    while (this.bones.length < Math.min(n, MAX_BONES)) {
      const e = new pc.Entity(`rb${this.bones.length}`)
      this.root.addChild(e)
      this.bones.push(e)
    }
  }

  get spec(): ModelSpec | null {
    return this.parts?.spec ?? null
  }

  /** Motion, rig and FX for this frame. */
  update(now: number) {
    const p = this.parts
    if (!p || !this.entity.enabled) return
    this.now = now
    this.t = (now - this.born) / 1000
    this.still = this.ctx.reducedMotion()
    this.charge = HERO_LIVE.charge
    this.snapAt = HERO_LIVE.snapAt
    const spec = p.spec
    const o = this.motionOut
    o.rx = o.ry = o.rz = 0
    o.sx = o.sy = o.sz = 1
    if (spec?.motion && !(this.still && this.v !== 'flying')) spec.motion(this.t, this.v, o)
    this.inner.setLocalEulerAngles(o.rx, o.ry, o.rz)
    this.inner.setLocalScale(o.sx, o.sy, o.sz)
    if (p.rig) {
      const pose = this.pose
      const s = p.scale
      for (let i = 0; i < p.rig.pivots.length && i < this.bones.length; i++) {
        p.rig.pose(this.still ? 0 : this.t, i, pose)
        const pv = p.rig.pivots[i]
        this.bones[i].setLocalPosition(pv[0] + pose.p[0] * s, pv[1] + pose.p[1] * s, pv[2] + pose.p[2] * s)
        this.bones[i].setLocalEulerAngles(pose.r[0] * DEG, pose.r[1] * DEG, pose.r[2] * DEG)
      }
    }
    if (!this.fxOn || (!spec?.fx && !this.auraKey)) return
    this.m.copy(this.inner.getWorldTransform())
    this.m.getScale(this.tv)
    this.ws = (Math.abs(this.tv.x) + Math.abs(this.tv.y) + Math.abs(this.tv.z)) / 3
    this.fs = p.scale
    if (spec?.fx) spec.fx(this)
    if (this.auraKey && spec?.aura) {
      const a = spec.aura(this.v)
      if (a) this.drawAura(a.r)
    }
  }

  private drawAura(r: number) {
    // Two half rings in the model's XY plane, spinning in their own plane (not scaled by the build scale).
    const fs = this.fs
    this.fs = 1
    const spin = this.still ? 0 : this.t * 3
    const n = 10
    for (let h = 0; h < 2; h++) {
      const c = this.auraRgb[h]
      for (let i = 0; i < n; i++) {
        const a0 = spin + h * Math.PI + (i / n) * Math.PI
        const a1 = spin + h * Math.PI + ((i + 1) / n) * Math.PI
        this.line(Math.cos(a0) * r, Math.sin(a0) * r, 0, Math.cos(a1) * r, Math.sin(a1) * r, 0, r * 0.06, c[0], c[1], c[2])
      }
    }
    this.fs = fs
  }

  private w(x: number, y: number, z: number): pc.Vec3 {
    const s = this.fs
    return this.m.transformPoint(this.tv.set(x * s, y * s, z * s), this.tv)
  }

  glow(x: number, y: number, z: number, size: number, r: number, g: number, b: number) {
    const p = this.w(x, y, z)
    const sz = size * this.ws * this.fs
    this.ctx.fx.quad(p.x, p.y, p.z, sz, sz, 'dot', r, g, b)
  }

  star(x: number, y: number, z: number, size: number, r: number, g: number, b: number) {
    const p = this.w(x, y, z)
    const sz = size * this.ws * this.fs
    this.ctx.fx.quad(p.x, p.y, p.z, sz, sz, 'star', r, g, b)
  }

  puff(x: number, y: number, z: number, size: number, r: number, g: number, b: number) {
    const p = this.w(x, y, z)
    const sz = size * this.ws * this.fs
    this.ctx.solid.quad(p.x, p.y, p.z, sz, sz, 'dot', r, g, b)
  }

  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, r: number, g: number, b: number) {
    const a = this.w(ax, ay, az)
    const x0 = a.x
    const y0 = a.y
    const z0 = a.z
    const p = this.w(bx, by, bz)
    this.ctx.fx.segment(x0, y0, z0, p.x, p.y, p.z, w * this.ws * this.fs, r, g, b)
  }

  /** World position of a point in the model's own space (into `out`). */
  worldPoint(x: number, y: number, z: number, out: V3): V3 {
    const p = this.inner.getWorldTransform().transformPoint(this.tv.set(x, y, z), this.tv)
    out[0] = p.x
    out[1] = p.y
    out[2] = p.z
    return out
  }

  destroy() {
    this.entity.destroy()
  }
}
