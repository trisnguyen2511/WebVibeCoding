// The shared opponent rig: 18 named bones (+ optional per-look extras) and the
// procedural animation that drives them. Every look (./models.ts) is skinned
// to the same bone NAMES, so idle / cast / wind-up / throw / hit / dodge / KO /
// cheer / boss roar / status reactions work for all of them; each look only
// moves the bones to fit its body and picks an AnimProfile (a robot is stiff,
// a ghost floats, a scarf flaps…).
//
// Meshes are built once per scene and shared; every opponent on screen is a
// RigInstance with its own bone entities and SkinInstance.

import * as pc from 'playcanvas'
import { BoneWeights, MeshBuilder, V3, clamp, lerp, smooth } from '../geo'

export const BONE_NAMES = ['root', 'hips', 'spine', 'chest', 'head', 'shR', 'elR', 'haR', 'shL', 'elL', 'haL', 'hemF', 'hemB', 'hemL', 'hemR', 'sc1', 'sc2', 'sc3'] as const
export type BoneName = (typeof BONE_NAMES)[number]
export const B = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i])) as Record<BoneName, number>

/** [name, parent index, model-space rest position]. */
export type BoneDef = [string, number, V3]

export const one = (i: number): BoneWeights => ({ i: [i, 0, 0, 0], w: [1, 0, 0, 0] })
export const two = (a: number, b: number, t: number): BoneWeights => ({ i: [a, b, 0, 0], w: [1 - t, t, 0, 0] })

export interface BoneLayout {
  hips: number
  spine: number
  chest: number
  /** Neck pivot (the head bone). */
  neck: number
  /** Right-side shoulder / elbow / hand (x < 0); the left side mirrors x. */
  sh: V3
  el: V3
  ha: V3
  /** Hem / leg bones: height and spread. */
  hemY: number
  hemR: number
  /** Scarf / tail / cape chain, sc1 → sc3. */
  sc: [V3, V3, V3]
  scParent: 'chest' | 'head' | 'hips'
}

export const ORIN_LAYOUT: BoneLayout = {
  hips: 0.98,
  spine: 1.16,
  chest: 1.36,
  neck: 1.56,
  sh: [-0.23, 1.44, 0],
  el: [-0.31, 1.17, 0.03],
  ha: [-0.33, 0.95, 0.1],
  hemY: 0.5,
  hemR: 0.13,
  sc: [
    [0, 1.5, -0.13],
    [0, 1.25, -0.2],
    [0, 1.0, -0.24],
  ],
  scParent: 'chest',
}

export type ExtraAnim =
  /** Circles round `centre` (model space) — a pet: carp, rabbit. Geometry is authored facing +z at angle 0. */
  | { kind: 'orbit'; centre: V3; rx: number; rz: number; speed: number; hop: number; bob: number }
  /** Springy wobble (antenna, sprout, curler) that also kicks on hits. */
  | { kind: 'wobble'; amp: number; speed: number }
  /** Slow spin about the bone's local y (halo, gear). */
  | { kind: 'spin'; speed: number }

export interface ExtraBone {
  name: string
  parent: BoneName
  pos: V3
  anim: ExtraAnim
}

export function makeBones(over: Partial<BoneLayout> = {}, extras: ExtraBone[] = []): BoneDef[] {
  const L: BoneLayout = { ...ORIN_LAYOUT, ...over }
  const m = (v: V3): V3 => [-v[0], v[1], v[2]]
  const scP = B[L.scParent]
  const bones: BoneDef[] = [
    ['root', -1, [0, 0, 0]],
    ['hips', 0, [0, L.hips, 0]],
    ['spine', 1, [0, L.spine, 0]],
    ['chest', 2, [0, L.chest, 0]],
    ['head', 3, [0, L.neck, 0]],
    ['shR', 3, L.sh],
    ['elR', 5, L.el],
    ['haR', 6, L.ha],
    ['shL', 3, m(L.sh)],
    ['elL', 8, m(L.el)],
    ['haL', 9, m(L.ha)],
    ['hemF', 1, [0, L.hemY, L.hemR]],
    ['hemB', 1, [0, L.hemY, -L.hemR]],
    ['hemL', 1, [L.hemR * 1.1, L.hemY, 0]],
    ['hemR', 1, [-L.hemR * 1.1, L.hemY, 0]],
    ['sc1', scP, L.sc[0]],
    ['sc2', 15, L.sc[1]],
    ['sc3', 16, L.sc[2]],
  ]
  for (const e of extras) bones.push([e.name, B[e.parent], e.pos])
  return bones
}

/** How a look moves (1 = the Orin defaults). */
export interface AnimProfile {
  /** Whole-body bob of the old floating mascots (layer side). */
  bob: number
  /** Idle hip / chest / head sway. */
  sway: number
  /** Arm idle / gesture amplitude. */
  arms: number
  /** Hem (skirt) or leg flutter. */
  hem: number
  /** Scarf / tail / cape chain floppiness (0 = no chain). */
  scarf: number
  /** Extra springy wobble on hits (a training post rocks). */
  wobble: number
  /** Hover drift (ghost, hover-bot). */
  float: number
  /** Robot: motion snapped to small steps. */
  servo: number
  /** Idle time scale (a sloth is slow). */
  tempo: number
}

export const DEFAULT_PROFILE: AnimProfile = { bob: 1, sway: 1, arms: 1, hem: 1, scarf: 0, wobble: 0, float: 0, servo: 0, tempo: 1 }

/** A built character: shared mesh + skin, its bones, focus point and how it moves. */
export interface CharModel {
  mesh: pc.Mesh
  skin: pc.Skin
  tris: number
  bones: BoneDef[]
  /** Glowing focus (staff orb, flask, scepter…) in model space, carried by `orbBone`. */
  orb: V3
  orbBone: number
  profile: AnimProfile
  extras: { index: number; anim: ExtraAnim }[]
  /** Model-space height of the top of the silhouette (hat tip, horn…). */
  top: number
  /** Which palette the mesh paints with. */
  atlas: 'core' | 'opp'
}

/** Build the mesh + skin of a MeshBuilder skinned to `bones`. */
export function finishRig(mb: MeshBuilder, device: pc.GraphicsDevice, bones: BoneDef[]): { mesh: pc.Mesh; skin: pc.Skin; tris: number } {
  const { mesh, tris } = mb.build(device, { tangents: true })
  const ibp = bones.map(([, , p]) => new pc.Mat4().setTranslate(-p[0], -p[1], -p[2]))
  const skin = new pc.Skin(device, ibp, bones.map((b) => b[0]))
  mesh.skin = skin
  return { mesh, skin, tris }
}

export function extrasOf(bones: BoneDef[], extras: ExtraBone[]): CharModel['extras'] {
  return extras.map((e) => ({ index: bones.findIndex((b) => b[0] === e.name), anim: e.anim }))
}

/** Live status reactions (0..1 each), set by the layer from the fighter's status. */
export interface StatusPose {
  stun: number
  chill: number
  soaked: number
  spicy: number
  haste: number
  webbed: number
}

interface AnimState {
  t: number
  castT: number
  hitT: number
  hitDir: number
  throwT: number
  roarT: number
  sway: number
  scX: number
  scZ: number
  scVX: number
  scVZ: number
  squashT: number
  windUp: number
  ko: number
  cheer: number
  slump: number
  wob: number
  wobV: number
  prevX: number
  prevZ: number
  primed: boolean
}

type E3 = [number, number, number]

/** One opponent on screen: its own bones + SkinInstance, sharing the look's mesh. */
export class RigInstance {
  readonly holder: pc.Entity
  readonly root: pc.Entity
  readonly mi: pc.MeshInstance
  readonly model: CharModel
  private bones: pc.Entity[] = []
  private restPos: pc.Vec3[] = []
  private st: AnimState = { t: Math.random() * 10, castT: -1, hitT: -1, hitDir: 1, throwT: -1, roarT: -1, sway: 0, scX: 0, scZ: 0, scVX: 0, scVZ: 0, squashT: -1, windUp: 0, ko: 0, cheer: 0, slump: 0, wob: 0, wobV: 0, prevX: 0, prevZ: 0, primed: false }
  private status: StatusPose = { stun: 0, chill: 0, soaked: 0, spicy: 0, haste: 0, webbed: 0 }
  private tmp = new pc.Vec3()

  constructor(parent: pc.Entity, model: CharModel, material: pc.Material, masks: number) {
    this.model = model
    this.holder = new pc.Entity('opp-holder')
    this.root = new pc.Entity('opp')
    this.holder.addChild(this.root)
    parent.addChild(this.holder)
    const bones = model.bones
    bones.forEach(([name, parentI, pos], i) => {
      const e = new pc.Entity(name)
      const pp = parentI >= 0 ? bones[parentI][2] : [0, 0, 0]
      e.setLocalPosition(pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2])
      ;(parentI >= 0 ? this.bones[parentI] : this.root).addChild(e)
      this.bones.push(e)
      this.restPos.push(e.getLocalPosition().clone())
    })
    const mi = new pc.MeshInstance(model.mesh, material, this.root)
    const si = new pc.SkinInstance(model.skin)
    si.resolve(this.root, this.root)
    mi.skinInstance = si
    const h = model.top / 2
    mi.setCustomAabb(new pc.BoundingBox(new pc.Vec3(0, h, 0), new pc.Vec3(1.4, h + 0.4, 1.4)))
    this.root.addComponent('render', { meshInstances: [mi], castShadows: true, receiveShadows: true })
    const placed = this.root.render?.meshInstances[0] ?? mi
    // The render component resets the mask: re-apply so the character fill / rim reach it.
    placed.mask = masks
    this.mi = placed
  }

  setMaterial(m: pc.Material) {
    if (this.mi.material !== m) this.mi.material = m
  }

  /** Start the cast animation (left arm traces a glyph in the air). */
  cast() {
    if (this.st.castT < 0 || this.st.castT > 1.6) this.st.castT = 0
  }

  hit(dir = 1) {
    const st = this.st
    st.hitT = 0
    st.hitDir = dir
    st.squashT = 0
    st.scVX -= 260
    st.scVZ += 160 * dir
    st.wobV += 7 * dir
  }

  /** The wind-up released: the casting arm whips forward. */
  throwNow() {
    this.st.throwT = 0
  }

  /** Boss phase change: arms wide, chest out, a swell. */
  roar() {
    this.st.roarT = 0
  }

  /** 0..1: the casting arm pulls back for an attack (wind-up). */
  setWindUp(pull: number) {
    this.st.windUp = pull
  }

  /** 0..1: knocked out (kneels; the layer also topples the holder). */
  setKo(k: number) {
    this.st.ko = k
  }

  /** 0..1 each: match over — won (cheer) or lost while still standing (slump). */
  setResult(cheer: number, slump: number) {
    this.st.cheer = cheer
    this.st.slump = slump
  }

  setStatus(s: StatusPose) {
    this.status = s
  }

  /** World position of the casting (left) hand. */
  handPos(out: pc.Vec3): pc.Vec3 {
    return out.copy(this.bones[B.haL].getPosition())
  }

  /** World position of the glowing focus (staff orb, flask…). */
  orbPos(out: pc.Vec3): pc.Vec3 {
    const bi = this.model.orbBone
    const m = this.bones[bi].getWorldTransform()
    const b0 = this.model.bones[bi][2]
    const o = this.model.orb
    return m.transformPoint(this.tmp.set(o[0] - b0[0], o[1] - b0[1], o[2] - b0[2]), out)
  }

  update(dt: number, reduced: boolean) {
    const st = this.st
    const P = this.model.profile
    const S = this.status
    const speed = P.tempo * (1 + 0.6 * S.haste - 0.45 * S.chill)
    st.t += dt * speed
    const t = st.t
    const breathe = Math.sin(t * 1.7)
    const sw = P.sway * (reduced ? 0.3 : 1)
    let hipsY = breathe * 0.006 * P.sway
    let hipsYaw = Math.sin(t * 0.55) * 4 * sw
    let hipsRoll = Math.sin(t * 0.9) * 1.2 * sw
    let chestX = breathe * 1.5 * P.sway
    let headX = Math.sin(t * 0.8 + 1) * 2 * sw
    let headY = Math.sin(t * 0.43) * 6 * sw
    let headZ = 0
    const ar = P.arms
    let shR: E3 = [8 * ar, 0, -14 * ar]
    let elR: E3 = [-38 * ar, 0, 0]
    let shL: E3 = [4 * ar, Math.sin(t * 0.7) * 3 * ar, 12 * ar]
    let elL: E3 = [-22 * ar, 0, 4]
    let rootX = 0
    let rootY = P.float * (0.05 + Math.sin(t * 1.4) * 0.05)
    let rootZ = 0
    let spineX = 0
    let swell = 0
    if (st.castT >= 0) {
      st.castT += dt
      const c = st.castT
      const up = smooth(0, 0.35, c) * (1 - smooth(1.45, 1.75, c))
      const push = smooth(1.15, 1.3, c) * (1 - smooth(1.5, 1.9, c))
      const trace = smooth(0.35, 1.15, c)
      const wob = Math.sin(trace * Math.PI * 2) * 22 * up
      shL = [lerp(shL[0], -82 - push * 18, up), lerp(shL[1], -14, up) + wob * 0.6, lerp(shL[2], 22, up) + Math.cos(trace * Math.PI * 2) * 14 * up]
      elL = [lerp(elL[0], -18 + push * 16, up), 0, lerp(elL[2], -6, up)]
      chestX += -4 * up + 8 * push
      spineX = 4 * push
      hipsYaw += -10 * up
      shR = [lerp(shR[0], -10, up), 0, lerp(shR[2], -18, up)]
      if (c > 2.0) st.castT = -1
    }
    // Wind-up: the casting arm draws back over the shoulder, the other arm braces.
    const w = st.windUp
    if (w > 0.001) {
      shL = [lerp(shL[0], -120, w), lerp(shL[1], -30, w), lerp(shL[2], 40, w)]
      elL = [lerp(elL[0], -70, w), 0, elL[2]]
      shR = [lerp(shR[0], -40, w), 0, shR[2]]
      chestX -= 8 * w
      hipsYaw += 12 * w
    }
    // Throw: the arm whips through and follows down, the chest twists into it.
    if (st.throwT >= 0) {
      st.throwT += dt
      const c = st.throwT
      const k = smooth(0, 0.1, c) * (1 - smooth(0.28, 0.65, c))
      shL = [lerp(shL[0], -64, k), lerp(shL[1], 18, k), lerp(shL[2], 6, k)]
      elL = [lerp(elL[0], -4, k), 0, elL[2]]
      chestX += 12 * k
      spineX += 5 * k
      hipsYaw -= 16 * k
      rootZ += 0.05 * k
      if (c > 0.7) st.throwT = -1
    }
    if (st.roarT >= 0) {
      st.roarT += dt
      const c = st.roarT
      const k = smooth(0, 0.25, c) * (1 - smooth(1.1, 1.6, c))
      shL = [lerp(shL[0], -40, k), 0, lerp(shL[2], 75, k)]
      shR = [lerp(shR[0], -40, k), 0, lerp(shR[2], -75, k)]
      elL = [lerp(elL[0], -25, k), 0, elL[2]]
      elR = [lerp(elR[0], -25, k), 0, elR[2]]
      chestX -= 14 * k
      headX -= 18 * k
      swell = 0.07 * k * (1 + (reduced ? 0 : Math.sin(c * 30) * 0.15))
      if (c > 1.7) st.roarT = -1
    }
    if (st.hitT >= 0) {
      st.hitT += dt
      const h = st.hitT
      const k = Math.exp(-h * 6) * Math.sin(Math.min(h * 14, Math.PI / 2 + h * 9))
      chestX -= 18 * k
      spineX -= 10 * k
      headX -= 16 * k
      rootZ -= 0.09 * k
      hipsRoll += 6 * k * st.hitDir
      shL[2] += 22 * k * ar
      shR[2] -= 22 * k * ar
      elL[0] -= 20 * k
      if (h > 1.2) st.hitT = -1
    }
    // Spring post (training dummy): rocks after a hit.
    if (P.wobble > 0) {
      st.wobV += (-st.wob * 60 - st.wobV * 4.5) * dt
      st.wob += st.wobV * dt
      hipsRoll += st.wob * 7 * P.wobble
      spineX -= Math.abs(st.wob) * 3 * P.wobble
    }
    // Status reactions.
    if (S.stun > 0) {
      const k = S.stun * (reduced ? 0.4 : 1)
      headY += Math.sin(t * 5) * 16 * k
      headX += Math.cos(t * 5) * 8 * k
      hipsRoll += Math.sin(t * 2.5) * 5 * k
      shL[2] += 10 * k
      shR[2] -= 10 * k
    }
    if (S.chill > 0) {
      const k = S.chill
      if (!reduced) rootX += Math.sin(t * 70) * 0.006 * k
      shL = [lerp(shL[0], -40, k * 0.6), shL[1], lerp(shL[2], -6, k * 0.6)]
      shR = [lerp(shR[0], -40, k * 0.6), shR[1], lerp(shR[2], 6, k * 0.6)]
      elL[0] = lerp(elL[0], -90, k * 0.6)
      elR[0] = lerp(elR[0], -90, k * 0.6)
      headX += 8 * k
    }
    if (S.soaked > 0) {
      const k = S.soaked
      chestX += 6 * k
      headX += 10 * k
      shL[2] = lerp(shL[2], 4, k)
      shR[2] = lerp(shR[2], -4, k)
    }
    if (S.spicy > 0 && !reduced) {
      const k = S.spicy
      rootY += Math.abs(Math.sin(t * 9)) * 0.05 * k
      shR = [lerp(shR[0], -70, k), shR[1], lerp(shR[2], -30, k) + Math.sin(t * 22) * 14 * k]
      elR[0] = lerp(elR[0], -110, k)
    }
    if (S.webbed > 0) {
      const k = S.webbed
      shL = [lerp(shL[0], 0, k), 0, lerp(shL[2], 4, k)]
      shR = [lerp(shR[0], 0, k), 0, lerp(shR[2], -4, k)]
      elL[0] = lerp(elL[0], -6, k)
      elR[0] = lerp(elR[0], -6, k)
      hipsRoll += Math.sin(t * 4) * 3 * k
    }
    if (st.cheer > 0.001) {
      const k = st.cheer
      const hop = reduced ? 0 : Math.abs(Math.sin(t * 6))
      shL = [lerp(shL[0], -165, k), 0, lerp(shL[2], 18 + hop * 10, k)]
      shR = [lerp(shR[0], -165, k), 0, lerp(shR[2], -18 - hop * 10, k)]
      elL[0] = lerp(elL[0], -15, k)
      elR[0] = lerp(elR[0], -15, k)
      rootY += hop * 0.06 * k
      headX -= 10 * k
    }
    if (st.slump > 0.001) {
      const k = st.slump
      chestX += 18 * k
      headX += 22 * k
      shL = [lerp(shL[0], 6, k), 0, lerp(shL[2], 4, k)]
      shR = [lerp(shR[0], 6, k), 0, lerp(shR[2], -4, k)]
    }
    if (st.ko > 0.001) {
      hipsY -= 0.32 * st.ko
      chestX += 22 * st.ko
      headX += 18 * st.ko
      shL = [lerp(shL[0], -20, st.ko), 0, shL[2]]
    }
    if (P.servo > 0) {
      // Robots move in small servo steps.
      const q = (v: number) => Math.round(v / 3) * 3
      hipsYaw = q(hipsYaw)
      headY = q(headY)
      headX = q(headX)
    }
    let sq = 0
    if (st.squashT >= 0) {
      st.squashT += dt
      const h = st.squashT
      sq = Math.exp(-h * 9) * Math.cos(h * 26)
      if (h > 0.7) st.squashT = -1
    }
    const root = this.root
    root.setLocalScale(1 + 0.07 * sq + swell, 1 - 0.09 * sq + swell, 1 + 0.07 * sq + swell)
    root.setLocalPosition(rootX, rootY, rootZ)
    this.pos(B.hips, 0, hipsY, 0)
    this.rot(B.hips, 0, hipsYaw, hipsRoll)
    this.rot(B.spine, spineX + breathe * 0.6 * P.sway, -hipsYaw * 0.4, -hipsRoll * 0.6)
    this.rot(B.chest, chestX, -hipsYaw * 0.3, 0)
    this.bones[B.chest].setLocalScale(1 + breathe * 0.008 * P.sway, 1, 1 + breathe * 0.012 * P.sway)
    this.rot(B.head, headX, headY, headZ - hipsRoll * 0.3)
    this.rot(B.shR, shR[0], shR[1], shR[2])
    this.rot(B.elR, elR[0], elR[1], elR[2])
    this.rot(B.shL, shL[0], shL[1], shL[2])
    this.rot(B.elL, elL[0], elL[1], elL[2])
    // Sideways speed in the figure's own frame (party seats move along their own lateral axis).
    const wp = this.holder.getPosition()
    if (!st.primed) {
      st.prevX = wp.x
      st.prevZ = wp.z
      st.primed = true
    }
    const r = this.holder.right
    const inv = 1 / Math.max(dt, 1e-3)
    const vx = ((wp.x - st.prevX) * r.x + (wp.z - st.prevZ) * r.z) * inv
    st.prevX = wp.x
    st.prevZ = wp.z
    st.sway += (clamp(-vx * 12, -30, 30) - st.sway) * Math.min(1, dt * 4)
    const hm = P.hem * (reduced ? 0.4 : 1)
    const br = Math.sin(t * 1.3) * 2.5 * hm
    const br2 = Math.sin(t * 1.9 + 1) * 1.8 * hm
    this.rot(B.hemF, -3 * P.hem + br + -rootZ * 60 * P.hem, 0, 0)
    this.rot(B.hemB, 3 * P.hem + br2, 0, 0)
    this.rot(B.hemL, 0, 0, (3 + st.sway) * P.hem + br2)
    this.rot(B.hemR, 0, 0, (-3 + st.sway) * P.hem - br)
    if (P.scarf > 0) this.scarf(dt, t, vx, reduced)
    this.animExtras(t, reduced)
  }

  destroy() {
    this.holder.destroy()
  }

  /** Scarf / tail / cape: a damped spring that trails sideways motion and hits, plus a flutter. */
  private scarf(dt: number, t: number, vx: number, reduced: boolean) {
    const st = this.st
    const k = this.model.profile.scarf
    const flutter = reduced ? 0 : 1
    const goalX = -8 - Math.min(30, Math.abs(vx) * 10) + Math.sin(t * 2.1) * 6 * flutter
    const goalZ = clamp(vx * 14, -40, 40) + Math.sin(t * 1.3) * 5 * flutter
    const step = Math.min(dt, 0.05)
    st.scVX += ((goalX - st.scX) * 40 - st.scVX * 6) * step
    st.scVZ += ((goalZ - st.scZ) * 40 - st.scVZ * 6) * step
    st.scX += st.scVX * step
    st.scZ += st.scVZ * step
    for (let i = 0; i < 3; i++) {
      const lag = Math.sin(t * 3.2 - i * 0.9) * 7 * flutter * (i + 1) * 0.5
      this.rot(B.sc1 + i, (st.scX * (0.35 + i * 0.25) + lag) * k, 0, st.scZ * (0.3 + i * 0.2) * k)
    }
  }

  private animExtras(t: number, reduced: boolean) {
    for (const { index, anim } of this.model.extras) {
      if (index < 0) continue
      const bone = this.bones[index]
      const def = this.model.bones[index]
      if (anim.kind === 'orbit') {
        const a = t * anim.speed * (reduced ? 0.4 : 1)
        const pp = this.model.bones[def[1]][2]
        const hop = Math.abs(Math.sin(a * 4)) * anim.hop + Math.sin(a * 2) * anim.bob
        bone.setLocalPosition(anim.centre[0] - pp[0] + Math.cos(a) * anim.rx, anim.centre[1] - pp[1] + hop, anim.centre[2] - pp[2] + Math.sin(a) * anim.rz)
        bone.setLocalEulerAngles(0, (-a * 180) / Math.PI, 0)
      } else if (anim.kind === 'wobble') {
        const kick = this.st.hitT >= 0 ? Math.exp(-this.st.hitT * 5) * Math.sin(this.st.hitT * 30) * 25 : 0
        const a = reduced ? 0.3 : 1
        bone.setLocalEulerAngles(Math.sin(t * anim.speed) * anim.amp * a + kick, 0, Math.sin(t * anim.speed * 0.7 + 1) * anim.amp * a + kick * 0.5)
      } else {
        bone.setLocalEulerAngles(0, (t * anim.speed * (reduced ? 0.3 : 1) * 180) / Math.PI, 0)
      }
    }
  }

  private rot(i: number, x: number, y: number, z: number) {
    this.bones[i].setLocalEulerAngles(x, y, z)
  }

  private pos(i: number, dx: number, dy: number, dz: number) {
    const r = this.restPos[i]
    this.bones[i].setLocalPosition(r.x + dx, r.y + dy, r.z + dz)
  }
}
