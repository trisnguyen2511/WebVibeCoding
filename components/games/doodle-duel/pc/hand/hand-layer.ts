// Your virtual hand and whatever you hold — the PlayCanvas port of
// scene/player-hand.tsx. `source()` is a line-for-line port (the FPS
// viewmodel in lib/games/doodle-duel/viewmodel.ts decides where glove and
// item go); only the camera now comes from the frame camera instead of a
// three.js camera. The ink you draw stays the DOM canvas on top.
//
// Shields are drawn as a "ghost" (solid rim, see-through middle) pulled in to
// your fist and scaled so they cover exactly the screen area where they
// block, with a handle from the face into the fist. The bow / slingshot frame
// rides at the press point with its string pinched between thumb and index.

import * as pc from 'playcanvas'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { HoldSpec, REF_PALM_M, STRING_HOLD, easeGrip, gripWeight, holdFor, shieldHandle, shieldPresentScale, signHoldFor } from '@/lib/games/doodle-duel/grip'
import { easePivotWeight, handScalePivot, scaleJointsAbout } from '@/lib/games/doodle-duel/hand-size'
import type { Vec3 } from '@/lib/games/doodle-duel/vec'
import {
  ItemPose,
  Quat,
  RestPose,
  ViewmodelInput,
  ViewmodelOutput,
  ViewmodelState,
  blendItemPose,
  copyItemPose,
  createItemPose,
  createSideLatch,
  createViewAxes,
  createViewmodelOutput,
  createViewmodelState,
  eyeRayLocal,
  gloveJoints,
  handQuat,
  liftedOrigin,
  measureSide,
  palmOf,
  placeItem,
  quat,
  quatConj,
  quatCopy,
  quatMul,
  quatSlerp,
  rayDelta,
  resetViewmodel,
  restPose,
  rotateVec,
  screenRayLocal,
  stepBowSlot,
  stepLostBlend,
  stepSideLatch,
  stepViewmodel,
  VIEWMODEL,
  viewAxesFrom,
  viewmodelClass,
} from '@/lib/games/doodle-duel/viewmodel'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { TOUCH_REST } from '@/lib/games/doodle-duel/interaction'
import { Kick, recoilKick } from '@/lib/games/doodle-duel/web-shooter-fx'
import { WEAPON_COLOR } from '@/lib/games/doodle-duel/weapon-colors'
import { OPPONENT_ID, PLAYER_ID, PlayerHandView, Runtime } from '../../scene/runtime'
import { MeshBuilder, pinMesh } from '../geo'
import { PAL } from '../mats'
import type { PcContext, SceneLayer } from '../types'
import { linearTint } from '../weapons/stand-ins'
import { GloveRig } from './glove'

/** Colour of each held shield's handle / strap. */
const HANDLE_COLOR: Record<string, string> = {
  'star-shield': '#5B21B6',
  'magic-mirror': '#D4D4D8',
  'ice-wall': '#7DD3FC',
  'banh-chung': '#A16207',
  magnet: '#52525B',
  'frying-pan': '#18181B',
  'magnet-pan': '#18181B',
  'palm-fan': '#78350F',
  umbrella: '#27272A',
}

/** Bow / slingshot string ends in the frame's own space (matches the stand-in bow). */
const BOW_TIPS: [number, number, number][] = [
  [-0.04 + Math.sin(-1.1) * 0.04, Math.sin(-1.1) * 0.3, -Math.cos(1.1) * 0.08 + 0.04],
  [-0.04 + Math.sin(1.1) * 0.04, Math.sin(1.1) * 0.3, -Math.cos(1.1) * 0.08 + 0.04],
]
const SLING_TIPS: [number, number, number][] = [
  [-0.05, 0.058, 0],
  [0.05, 0.058, 0],
]

interface GripState {
  view: PlayerHandView
  sized: Vec3[]
  curled: Vec3[]
  pivot: Vec3
  tipWeight: number
  at: number
  memoT: number
  memoH: PlayerHandView | null
  palm: Vec3
  frameOk: boolean
  amount: number
  hold: HoldSpec | null
  holdId: string
  holdShield: boolean
  vm: ViewmodelState
  vmOut: ViewmodelOutput
  vmKey: string
  vmGap: 'grip' | 'lost' | 'none'
  cam: ReturnType<typeof createViewAxes>
  qCam: Quat
  qView: Quat
  side: 1 | -1
  latch: ReturnType<typeof createSideLatch>
  ray: Vec3
  refRay: Vec3
  qRay: Quat
  qTmp: Quat
  aimDir: Vec3
  aim: { forward: Vec3; target: Vec3 }
  vmIn: ViewmodelInput
  origin: Vec3
  wasTemplate: boolean | null
  switchMs: number
  fromOrigin: Vec3
  fromQ: Quat
  bowBlend: number
  bowDelta: Vec3
  bowShift: Vec3
  shifted: Vec3[]
  qHand: Quat
  kick: Kick
  kicked: Vec3[]
  kickPivot: Vec3
}

const smoothstep = (t: number) => t * t * (3 - 2 * t)
const kickQ = quat()
const kickV: Vec3 = { x: 0, y: 0, z: 0 }

/** Turn the drawn hand (and the viewmodel pose the item rides on) by the shot's kick, about the wrist. */
function kickHand(drawn: Vec3[], kick: Kick, s: GripState, L: number): Vec3[] {
  const ax = s.cam.right
  const half = kick.pitch / 2
  const sn = Math.sin(half)
  kickQ.x = ax.x * sn
  kickQ.y = ax.y * sn
  kickQ.z = ax.z * sn
  kickQ.w = Math.cos(half)
  const P = s.kickPivot
  P.x = drawn[0].x
  P.y = drawn[0].y
  P.z = drawn[0].z
  const tx = (s.cam.back.x * kick.back + s.cam.up.x * kick.lift) * L
  const ty = (s.cam.back.y * kick.back + s.cam.up.y * kick.lift) * L
  const tz = (s.cam.back.z * kick.back + s.cam.up.z * kick.lift) * L
  const out = s.kicked
  for (let i = 0; i < drawn.length; i++) {
    const o = out[i] ?? (out[i] = { x: 0, y: 0, z: 0 })
    kickV.x = drawn[i].x - P.x
    kickV.y = drawn[i].y - P.y
    kickV.z = drawn[i].z - P.z
    rotateVec(kickQ, kickV, kickV)
    o.x = P.x + kickV.x + tx
    o.y = P.y + kickV.y + ty
    o.z = P.z + kickV.z + tz
  }
  out.length = drawn.length
  kickV.x = s.origin.x - P.x
  kickV.y = s.origin.y - P.y
  kickV.z = s.origin.z - P.z
  rotateVec(kickQ, kickV, kickV)
  s.origin.x = P.x + kickV.x + tx
  s.origin.y = P.y + kickV.y + ty
  s.origin.z = P.z + kickV.z + tz
  quatMul(kickQ, s.qView, s.qTmp)
  quatCopy(s.qTmp, s.qView)
  return out
}

function createGripState(): GripState {
  return {
    view: { visible: false, joints: [], pose: 'none', engaged: false, drawing: false },
    sized: [],
    curled: [],
    pivot: { x: 0, y: 0, z: 0 },
    tipWeight: 0,
    at: -1,
    memoT: -1,
    memoH: null,
    palm: { x: 0, y: 0, z: 0 },
    frameOk: false,
    amount: 0,
    hold: null,
    holdId: '',
    holdShield: false,
    vm: createViewmodelState(),
    vmOut: createViewmodelOutput(),
    vmKey: '',
    vmGap: 'grip',
    cam: createViewAxes(),
    qCam: quat(),
    qView: quat(),
    side: 1,
    latch: createSideLatch(),
    ray: { x: 0, y: 0, z: -1 },
    refRay: { x: 0, y: 0, z: -1 },
    qRay: quat(),
    qTmp: quat(),
    aimDir: { x: 0, y: 0, z: -1 },
    aim: { forward: { x: 0, y: 0, z: -1 }, target: { x: 0, y: 0, z: -1 } },
    vmIn: { dtMs: 0, cls: 'default', tracked: null, cam: createViewAxes(), side: 1, palm: { x: 0, y: 0, z: 0 }, length: 0, aim: null, reduced: false },
    origin: { x: 0, y: 0, z: 0 },
    wasTemplate: null,
    switchMs: 1e9,
    fromOrigin: { x: 0, y: 0, z: 0 },
    fromQ: quat(),
    bowBlend: 0,
    bowDelta: { x: 0, y: 0, z: 0 },
    bowShift: { x: 0, y: 0, z: 0 },
    shifted: [],
    qHand: quat(),
    kick: { pitch: 0, back: 0, lift: 0 },
    kicked: [],
    kickPivot: { x: 0, y: 0, z: 0 },
  }
}

/**
 * The hand as drawn: sized (Cỡ bàn tay) and, while holding, snapped to the item's authored grip in
 * the viewmodel pose. Port of PlayerHand's source(); `t` is the frame clock (memo key).
 */
export function handSource(r: Runtime, s: GripState, cam: { pos: pc.Vec3; rot: pc.Quat; fovV: number; aspect: number }, t: number): PlayerHandView {
  const h = r.hand
  if (!h.visible || h.joints.length < 21) {
    s.frameOk = false
    if (s.vmGap === 'none') s.vmGap = 'lost'
    return h
  }
  if (t === s.memoT && h === s.memoH) return s.view
  s.memoT = t
  s.memoH = h
  const now = performance.now()
  const dt = s.at < 0 ? 0 : Math.min(100, now - s.at)
  s.tipWeight = s.at < 0 ? (h.drawing ? 1 : 0) : easePivotWeight(s.tipWeight, h.drawing, now - s.at)
  s.at = now
  let joints: Vec3[] = h.joints
  const sc = r.handScale
  if (Math.abs(sc - 1) >= 1e-3) {
    handScalePivot(h.joints, s.tipWeight, s.pivot)
    joints = scaleJointsAbout(h.joints, s.pivot, sc, s.sized)
  }
  const me = getFighter(r.state, PLAYER_ID)
  const w = me?.held && me.hp > 0 ? getWeapon(me.held.weaponId) : null
  const pulling = w?.use === 'bow' && !!r.bowAnchor
  const holding = !!w && !h.drawing
  if (w && holding) {
    const sign = !pulling && r.handSign && w.sign === r.handSign ? r.handSign : null
    const id = pulling ? '#string' : sign ? `${w.id}#${sign}` : w.id
    if (id !== s.holdId) {
      s.holdId = id
      s.hold = pulling ? STRING_HOLD : sign ? signHoldFor(w, sign) : holdFor(w)
      s.holdShield = !pulling && w.use === 'shield'
    }
  }
  s.amount = h.drawing ? 0 : easeGrip(s.amount, holding, dt)
  const k = gripWeight(s.amount)
  s.qCam.x = cam.rot.x
  s.qCam.y = cam.rot.y
  s.qCam.z = cam.rot.z
  s.qCam.w = cam.rot.w
  viewAxesFrom(s.qCam, cam.pos, s.cam)
  const length = palmOf(joints, s.palm)
  s.frameOk = length > 1e-6
  let drawn = joints
  const hold = s.hold
  const setting: 1 | -1 = r.leftHanded ? -1 : 1
  const fov = cam.fovV
  const aspect = cam.aspect
  screenRayLocal(setting === 1 ? TOUCH_REST.x : 1 - TOUCH_REST.x, aspect > 1 ? TOUCH_REST.landscapeY : TOUCH_REST.portraitY, fov, aspect, s.refRay)
  if (s.frameOk && k > 0 && hold) {
    const itemKey = s.holdId.split('#')[0] || s.holdId
    const fresh = itemKey !== s.vmKey || s.vmGap !== 'none'
    if (itemKey !== s.vmKey || s.vmGap === 'grip') resetViewmodel(s.vm, true)
    else if (s.vmGap === 'lost') resetViewmodel(s.vm, false)
    s.vmKey = itemKey
    s.vmGap = 'none'
    const side: 1 | -1 = h.template ? setting : stepSideLatch(s.latch, measureSide(h.joints, cam.pos), fresh, dt, setting)
    s.side = side
    const rest = restPose(hold, side, hold.grip === 'gun' && h.engaged)
    eyeRayLocal(s.cam, s.palm, s.ray)
    rayDelta(s.ray, s.refRay, s.qRay)
    let aim: ViewmodelInput['aim'] = null
    const opp = hold.aim ? getFighter(r.state, OPPONENT_ID) : undefined
    if (opp) {
      const d = s.aimDir
      d.x = opp.body.x - s.palm.x
      d.y = opp.body.y - s.palm.y
      d.z = opp.body.z - s.palm.z
      const l = Math.hypot(d.x, d.y, d.z)
      if (l > 1e-6) {
        d.x /= l
        d.y /= l
        d.z /= l
        rotateVec(quatConj(quatMul(s.qCam, s.qRay, s.qTmp), s.qView), d, d)
        s.aim.forward = rest.forward
        s.aim.target = d
        aim = s.aim
      }
    }
    const vin = s.vmIn
    vin.dtMs = dt
    vin.cls = viewmodelClass(hold, s.holdShield)
    vin.tracked = h.template ? null : h.joints
    vin.cam = s.cam
    vin.side = side
    vin.palm = s.palm
    vin.length = length
    vin.aim = aim
    vin.reduced = r.reducedMotion
    stepViewmodel(s.vm, vin, s.vmOut)
    const template = !!h.template
    if (s.wasTemplate !== null && template !== s.wasTemplate) {
      s.fromOrigin.x = s.origin.x
      s.fromOrigin.y = s.origin.y
      s.fromOrigin.z = s.origin.z
      quatCopy(s.qView, s.fromQ)
      s.switchMs = 0
    }
    s.wasTemplate = template
    quatMul(quatMul(s.qCam, s.qRay, s.qTmp), s.vmOut.q, s.qView)
    liftedOrigin(s.palm, s.cam.up, s.vmOut.breathLift, s.vmOut.length, s.origin)
    if (s.switchMs < VIEWMODEL.lostBlendMs) {
      s.switchMs += dt
      const b = smoothstep(Math.min(1, s.switchMs / VIEWMODEL.lostBlendMs))
      s.origin.x = s.fromOrigin.x + (s.origin.x - s.fromOrigin.x) * b
      s.origin.y = s.fromOrigin.y + (s.origin.y - s.fromOrigin.y) * b
      s.origin.z = s.fromOrigin.z + (s.origin.z - s.fromOrigin.z) * b
      quatSlerp(s.fromQ, s.qView, b, s.qView)
    }
    if (hold.free && !template && handQuat(joints, side, s.qHand)) {
      quatMul(s.qHand, quatConj(rest.frame, s.qTmp), s.qView)
      s.origin.x = s.palm.x
      s.origin.y = s.palm.y
      s.origin.z = s.palm.z
      s.vmOut.length = length
      s.switchMs = VIEWMODEL.lostBlendMs
    } else drawn = gloveJoints(joints, rest, s.qView, s.origin, s.vmOut.length, k, side, s.curled)
    const kick = recoilKick(performance.now() - r.recoilAt, r.reducedMotion, s.kick)
    if (kick.pitch > 1e-4 && drawn.length >= 21) drawn = kickHand(drawn, kick, s, s.vmOut.length)
  } else {
    if (s.vmGap === 'none') s.vmGap = 'grip'
    s.wasTemplate = null
    s.side = setting
  }
  const anchor = pulling ? r.bowAnchor : null
  if (anchor) {
    const slot = VIEWMODEL.bowSlot
    screenRayLocal(setting === 1 ? slot.x : 1 - slot.x, slot.y, fov, aspect, s.ray)
    const ex = anchor.x - s.cam.eye.x
    const ey = anchor.y - s.cam.eye.y
    const ez = anchor.z - s.cam.eye.z
    const D = Math.hypot(ex, ey, ez)
    const c = s.cam
    s.bowDelta.x = c.eye.x + (c.right.x * s.ray.x + c.up.x * s.ray.y + c.back.x * s.ray.z) * D - anchor.x
    s.bowDelta.y = c.eye.y + (c.right.y * s.ray.x + c.up.y * s.ray.y + c.back.y * s.ray.z) * D - anchor.y
    s.bowDelta.z = c.eye.z + (c.right.z * s.ray.x + c.up.z * s.ray.y + c.back.z * s.ray.z) * D - anchor.z
  }
  s.bowBlend = stepBowSlot(s.bowBlend, !!anchor, dt)
  const b = smoothstep(s.bowBlend)
  s.bowShift.x = s.bowDelta.x * b
  s.bowShift.y = s.bowDelta.y * b
  s.bowShift.z = s.bowDelta.z * b
  if (b > 0) {
    const out = s.shifted
    for (let i = 0; i < drawn.length; i++) {
      const p = out[i] ?? (out[i] = { x: 0, y: 0, z: 0 })
      p.x = drawn[i].x + s.bowShift.x
      p.y = drawn[i].y + s.bowShift.y
      p.z = drawn[i].z + s.bowShift.z
    }
    out.length = drawn.length
    drawn = out
  }
  const v = s.view
  v.visible = true
  v.joints = drawn
  v.pose = h.pose
  v.engaged = h.engaged
  v.drawing = h.drawing
  v.template = h.template
  return v
}

function renderEntity(name: string, parent: pc.Entity): pc.Entity {
  const e = new pc.Entity(name)
  e.addComponent('render', { meshInstances: [], castShadows: false, receiveShadows: false })
  parent.addChild(e)
  return e
}

function setMesh(e: pc.Entity, mesh: pc.Mesh | null, material: pc.Material, mask: number) {
  const r = e.render
  if (!r) return
  if (!mesh) {
    r.meshInstances = []
    return
  }
  const mi = new pc.MeshInstance(mesh, material)
  mi.cull = false
  r.meshInstances = [mi]
  const placed = r.meshInstances[0]
  if (placed) placed.mask = mask
}

export function createHandLayer(ctx: PcContext): SceneLayer {
  const { device } = ctx
  const mask = ctx.masks.character
  const root = new pc.Entity('player-hand')
  ctx.world.addChild(root)
  const glove = new GloveRig(device, root, ctx.glove, mask)
  const s = createGripState()
  const ink = linearTint(ctx.glove.ink)
  const inkRgb: [number, number, number] = [ink[0], ink[1], ink[2]]
  // Held item: weapon (pos + rot) → pose (scale) → pivot (−rest pivot) → model.
  const wg = new pc.Entity('held')
  const pg = new pc.Entity('held-pose')
  const pv = new pc.Entity('held-pivot')
  root.addChild(wg)
  wg.addChild(pg)
  pg.addChild(pv)
  const model = renderEntity('held-model', pv)
  const disc = renderEntity('held-shield-disc', pv)
  // Ghost shield: solid tinted rim + see-through face (cached per weapon colour).
  const rims = new Map<string, pc.Mesh>()
  const rimFor = (id: string): pc.Mesh => {
    let m = rims.get(id)
    if (m) return m
    const mb = new MeshBuilder()
    mb.pal = PAL.itemGlow
    mb.color = linearTint(WEAPON_COLOR[id] ?? '#A78BFA')
    mb.setTransform([0, 0, 0], [90, 0, 0])
    const ring: [number, number][] = []
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2
      ring.push([1 + Math.cos(a) * 0.075, Math.sin(a) * 0.075])
    }
    mb.lathe(ring, { seg: 40 })
    m = pinMesh(mb.build(device).mesh)
    rims.set(id, m)
    return m
  }
  const mbd = new MeshBuilder()
  mbd.setTransform([0, 0, 0], [90, 0, 0])
  mbd.cylinder(0.92, 0.92, 0.002, { seg: 40, capTop: true, capBottom: true })
  const discMesh = pinMesh(mbd.build(device).mesh)
  const discMat = new pc.StandardMaterial()
  discMat.blendType = pc.BLEND_NORMAL
  discMat.opacity = 0.26
  discMat.depthWrite = false
  discMat.cull = pc.CULLFACE_NONE
  discMat.useLighting = false
  discMat.update()
  // Shield handle parts + bow frame.
  const handleMat = new pc.StandardMaterial()
  handleMat.diffuse = new pc.Color().fromString('#27272A')
  handleMat.useMetalness = true
  handleMat.metalness = 0.3
  handleMat.gloss = 0.5
  handleMat.update()
  const cylB = new MeshBuilder()
  cylB.setTransform([0, -0.5, 0])
  cylB.cylinder(1, 1, 1, { seg: 10 })
  const cyl = pinMesh(cylB.build(device).mesh)
  const sphB = new MeshBuilder()
  sphB.sphere(1, { seg: 10, rings: 8 })
  const sph = pinMesh(sphB.build(device).mesh)
  const post = renderEntity('shield-post', root)
  const bar = renderEntity('shield-bar', root)
  const knob = renderEntity('shield-knob', root)
  setMesh(post, cyl, handleMat, mask)
  setMesh(bar, cyl, handleMat, mask)
  setMesh(knob, sph, handleMat, mask)
  const bowG = new pc.Entity('bow')
  root.addChild(bowG)
  const bowModel = renderEntity('bow-model', bowG)
  let held: string | null = null
  let heldModelId: string | null = null
  let bowModelId: string | null = null
  const bowTurn = new pc.Quat().setFromEulerAngles(0, (0.5 * 180) / Math.PI, 0)
  const tmp = {
    a: new pc.Vec3(),
    b: new pc.Vec3(),
    c: new pc.Vec3(),
    d: new pc.Vec3(),
    q: new pc.Quat(),
    q2: new pc.Quat(),
    up: new pc.Vec3(0, 1, 0),
    p: { x: 0, y: 0, z: 0 } as Vec3,
    y: { x: 0, y: 1, z: 0 } as Vec3,
    qa: quat(),
    qr: quat(),
    ray: { x: 0, y: 0, z: -1 } as Vec3,
    lastId: '',
    inHand: createItemPose(),
    floating: createItemPose(),
    shown: createItemPose(),
    lost: 1,
    at: -1,
  }
  let clock = 0

  const placeBetween = (e: pc.Entity, a: pc.Vec3, b: pc.Vec3, radius: number) => {
    tmp.d.sub2(b, a)
    const len = tmp.d.length()
    e.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    if (len > 1e-6) e.setRotation(tmp.q2.setFromDirections(tmp.up, tmp.d.mulScalar(1 / len)))
    e.setLocalScale(radius, Math.max(1e-4, len), radius)
  }
  const setPose = (e: pc.Entity, p: ItemPose) => {
    e.setPosition(p.pos.x, p.pos.y, p.pos.z)
    e.setRotation(p.q.x, p.q.y, p.q.z, p.q.w)
  }

  return {
    update(r: Runtime, dt: number) {
      clock += dt
      const fc = ctx.cam
      const me = getFighter(r.state, PLAYER_ID)
      const heldId = me?.held && me.hp > 0 ? me.held.weaponId : null
      const view = handSource(r, s, fc, clock)
      glove.update(view.visible ? view.joints : null, view.drawing, fc.pos, dt, ctx.fx, inkRgb)
      const w = heldId ? getWeapon(heldId) : null
      if (heldId !== held) {
        held = heldId
        if (w) handleMat.diffuse = new pc.Color().fromString(HANDLE_COLOR[w.id] ?? '#27272A')
        handleMat.update()
      }
      const charging = w?.use === 'bow' && !!r.bowAnchor
      const now = performance.now()
      const dtMs = tmp.at < 0 ? 0 : Math.min(100, now - tmp.at)
      tmp.at = now
      post.enabled = false
      bar.enabled = false
      knob.enabled = false
      wg.enabled = !!w && !charging
      r.wristOk = false
      const modelId = w && !charging ? w.id : null
      if (modelId !== heldModelId) {
        heldModelId = modelId
        if (w && w.use === 'shield' && w.shield) {
          setMesh(model, rimFor(w.id), ctx.items.material, mask)
          setMesh(disc, discMesh, discMat, mask)
          const c = linearTint(WEAPON_COLOR[w.id] ?? '#A78BFA')
          const col = new pc.Color(Math.pow(c[0], 1 / 2.2), Math.pow(c[1], 1 / 2.2), Math.pow(c[2], 1 / 2.2))
          discMat.emissive = col
          discMat.diffuse = col
          discMat.update()
          model.setLocalScale(w.shield.radius, w.shield.radius, w.shield.radius)
          disc.setLocalScale(w.shield.radius, w.shield.radius, w.shield.radius)
        } else {
          setMesh(model, modelId ? ctx.items.mesh(modelId) : null, ctx.items.material, mask)
          setMesh(disc, null, discMat, mask)
          model.setLocalScale(1, 1, 1)
        }
      }
      if (me && w && !charging) {
        const hold = s.hold && (s.holdId === w.id || s.holdId.startsWith(`${w.id}#`)) ? s.hold : holdFor(w)
        const framed = view.visible && s.frameOk && s.vmGap === 'none'
        const rest: RestPose = restPose(hold, s.side, hold.grip === 'gun' && view.engaged)
        const L = s.vmOut.length > 0 ? s.vmOut.length : REF_PALM_M
        if (tmp.lastId !== w.id) {
          tmp.lastId = w.id
          tmp.lost = framed ? 0 : 1
        }
        tmp.lost = stepLostBlend(tmp.lost, !framed, dtMs)
        pg.setLocalEulerAngles(0, 0, 0)
        pv.setLocalPosition(-rest.pivot.x, -rest.pivot.y, -rest.pivot.z)
        if (w.use === 'shield' && w.shield) {
          const eye = fc.pos
          const H = tmp.a.set(me.hand.x, me.hand.y, me.hand.z)
          const D = H.distance(eye)
          const hs = shieldHandle(w.id)
          let sc = 1
          if (framed) {
            rotateVec(s.qView, rest.anchor, tmp.p)
            tmp.b.set(s.origin.x + tmp.p.x * L, s.origin.y + tmp.p.y * L, s.origin.z + tmp.p.z * L)
            sc = shieldPresentScale(D, tmp.b.distance(eye), hs.depth)
          }
          tmp.c.sub2(H, eye).mulScalar(sc).add(eye)
          wg.setPosition(tmp.c)
          if (framed) wg.setRotation(s.qView.x, s.qView.y, s.qView.z, s.qView.w)
          else wg.setRotation(tmp.q.slerp(wg.getRotation(), fc.rot, Math.min(1, dtMs / 150)))
          const rad = w.shield.radius
          const wq = wg.getRotation()
          wq.transformVector(tmp.c.set(hs.offset[0] * s.side * rad, hs.offset[1] * rad, hs.offset[2] * rad).mulScalar(sc), tmp.c)
          wg.setPosition(wg.getPosition().clone().add(tmp.c))
          pg.setLocalScale(sc, sc, sc)
          pv.setLocalPosition(0, 0, 0)
          if (framed) {
            const A = wq.transformVector(tmp.c.set(hs.attach[0] * s.side * rad, hs.attach[1] * rad, hs.attach[2] * rad).mulScalar(sc), tmp.c).add(wg.getPosition())
            const G = tmp.b
            post.enabled = true
            if (hs.kind === 'bar') {
              placeBetween(post, A, G, L * 0.07)
              quatMul(s.qView, rest.basis, tmp.qa)
              tmp.y.x = 0
              tmp.y.y = 1
              tmp.y.z = 0
              rotateVec(tmp.qa, tmp.y, tmp.y)
              bar.enabled = true
              tmp.d.set(tmp.y.x, tmp.y.y, tmp.y.z)
              bar.setPosition(G)
              bar.setRotation(tmp.q2.setFromDirections(tmp.up, tmp.d))
              bar.setLocalScale(L * 0.13, L * 1.3, L * 0.13)
            } else {
              const end = tmp.a.sub2(G, A)
              const len = end.length()
              end.mulScalar(len > 1e-6 ? (len + L * (hs.kind === 'shaft' ? 0.35 : 0.3)) / len : 0).add(A)
              const endCopy = end.clone()
              placeBetween(post, A, endCopy, L * (hs.kind === 'shaft' ? 0.075 : 0.11))
              knob.enabled = true
              knob.setPosition(endCopy)
              const ks = L * (hs.kind === 'shaft' ? 0.12 : 0.11)
              knob.setLocalScale(ks, ks, ks)
            }
          }
        } else {
          if (framed) {
            const o = s.vmOut
            placeItem(rest, s.qView, s.origin, L, s.cam.up, -o.drop, hold.scale * Math.max(0.3, Math.min(1.8, L / REF_PALM_M)) * o.scale, tmp.inHand)
          }
          const f = tmp.floating
          f.pos.x = me.hand.x
          f.pos.y = me.hand.y
          f.pos.z = me.hand.z
          eyeRayLocal(s.cam, f.pos, tmp.ray)
          rayDelta(tmp.ray, s.refRay, tmp.qr)
          quatMul(quatMul(s.qCam, tmp.qr, tmp.qa), rest.item, f.q)
          f.scale = hold.scale * r.handScale
          if (tmp.lost <= 0) copyItemPose(tmp.inHand, tmp.shown)
          else if (tmp.lost >= 1) copyItemPose(f, tmp.shown)
          else blendItemPose(tmp.inHand, f, smoothstep(tmp.lost), tmp.shown)
          setPose(wg, tmp.shown)
          const ss = tmp.shown.scale
          pg.setLocalScale(ss, ss, ss)
          if (w.id === 'web-shooter') {
            tmp.a.set(-rest.pivot.x, -rest.pivot.y + 0.032, -rest.pivot.z - 0.036).mulScalar(ss)
            tmp.q.set(tmp.shown.q.x, tmp.shown.q.y, tmp.shown.q.z, tmp.shown.q.w)
            tmp.q.transformVector(tmp.a, tmp.a)
            r.wrist.x = tmp.shown.pos.x + tmp.a.x
            r.wrist.y = tmp.shown.pos.y + tmp.a.y
            r.wrist.z = tmp.shown.pos.z + tmp.a.z
            r.wristOk = true
          }
        }
      } else tmp.lastId = ''
      // Bow / slingshot while pulling: the frame at the press point, string pinched by thumb + index.
      const anchor = r.bowAnchor
      const sling = heldId === 'slingshot'
      const showBow = !!anchor && !!w && w.use === 'bow'
      bowG.enabled = showBow
      const bowId = showBow && w ? w.id : null
      if (bowId !== bowModelId) {
        bowModelId = bowId
        setMesh(bowModel, bowId ? ctx.items.mesh(bowId) : null, ctx.items.material, mask)
      }
      if (anchor && me && showBow) {
        bowG.setPosition(anchor.x + s.bowShift.x, anchor.y + s.bowShift.y, anchor.z + s.bowShift.z)
        const bs = r.handScale * VIEWMODEL.bowSlot.scale
        bowG.setLocalScale(bs, bs, bs)
        tmp.q.copy(fc.rot)
        if (!sling) tmp.q.mul(bowTurn)
        bowG.setRotation(tmp.q)
        const tips = sling ? SLING_TIPS : BOW_TIPS
        const J = view.joints
        if (view.visible && J.length === 21) tmp.a.set((J[4].x + J[8].x) / 2, (J[4].y + J[8].y) / 2, (J[4].z + J[8].z) / 2)
        else tmp.a.set(me.hand.x, me.hand.y, me.hand.z)
        const m = bowG.getWorldTransform()
        const t0 = m.transformPoint(tmp.b.set(tips[0][0], tips[0][1], tips[0][2]), new pc.Vec3())
        const t1 = m.transformPoint(tmp.c.set(tips[1][0], tips[1][1], tips[1][2]), new pc.Vec3())
        ctx.fx.segment(t0.x, t0.y, t0.z, tmp.a.x, tmp.a.y, tmp.a.z, 0.0025 * bs, 2.4, 2, 3)
        ctx.fx.segment(tmp.a.x, tmp.a.y, tmp.a.z, t1.x, t1.y, t1.z, 0.0025 * bs, 2.4, 2, 3)
      }
    },
    destroy() {
      glove.destroy()
      root.destroy()
      rims.forEach((m) => m.destroy())
      discMesh.destroy()
      cyl.destroy()
      sph.destroy()
      discMat.destroy()
      handleMat.destroy()
    },
  }
}
