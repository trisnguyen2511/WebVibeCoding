'use client'
// Your virtual hand (a gloved hand built from the 21 tracked joints, or a
// template pose in touch mode), holding whatever weapon you drew.
//
// Held items are drawn like an FPS viewmodel (lib/games/doodle-duel/viewmodel.ts):
// glove and item share ONE authored rest pose per grip, fixed relative to the
// camera; the tracked wrist only nudges it (filtered, dead-banded, softly
// capped), plus a little sway, breathing and an equip raise. The glove's
// fingers snap to the authored grip (presentation only — gesture detection
// still reads the real joints) and the item is rigid with the fist. The
// position is always the tracked palm, so gameplay never changes. Shields are
// drawn pulled in to your fist (scaled so they cover exactly the screen area
// where they block), with your fist round a handle behind them.

import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import { HoldSpec, REF_PALM_M, STRING_HOLD, easeGrip, gripWeight, holdFor, shieldHandle, shieldPresentScale, signHoldFor } from '@/lib/games/doodle-duel/grip'
import { easePivotWeight, handScalePivot, scaleJointsAbout } from '@/lib/games/doodle-duel/hand-size'
import { Vec3 } from '@/lib/games/doodle-duel/vec'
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
  createViewAxes,
  createSideLatch,
  createViewmodelOutput,
  createViewmodelState,
  eyeRayLocal,
  measureSide,
  rayDelta,
  screenRayLocal,
  stepBowSlot,
  stepSideLatch,
  VIEWMODEL,
  gloveJoints,
  handQuat,
  liftedOrigin,
  palmOf,
  placeItem,
  quat,
  quatConj,
  quatCopy,
  quatMul,
  quatSlerp,
  resetViewmodel,
  restPose,
  rotateVec,
  stepLostBlend,
  stepViewmodel,
  viewAxesFrom,
  viewmodelClass,
} from '@/lib/games/doodle-duel/viewmodel'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { TOUCH_REST } from '@/lib/games/doodle-duel/interaction'
import { Kick, recoilKick } from '@/lib/games/doodle-duel/web-shooter-fx'
import { GloveHand } from './glove-hand'
import { OPPONENT_ID, PLAYER_ID, PlayerHandView, Runtime } from './runtime'
import { BOW_TIPS, BowFrame, SLING_TIPS, SlingshotFork, WeaponModel } from './weapon-models'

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
const UP = new THREE.Vector3(0, 1, 0)

interface GripState {
  view: PlayerHandView
  sized: Vec3[]
  curled: Vec3[]
  pivot: Vec3
  tipWeight: number
  at: number
  memoT: number
  memoH: PlayerHandView | null
  /** Palm centre of the drawn hand, and whether the joints were usable this frame. */
  palm: Vec3
  frameOk: boolean
  /** 0…1, how closed the fingers are (linear; eased with gripWeight). */
  amount: number
  hold: HoldSpec | null
  holdId: string
  /** Use mode of the held item (kept while the fingers open after it is thrown). */
  holdShield: boolean
  /** Viewmodel: state, output, camera axes / orientation, and camera · viewmodel rotation. */
  vm: ViewmodelState
  vmOut: ViewmodelOutput
  vmKey: string
  /** Why the viewmodel is not running: not yet / no grip (next grip raises the item) or hand lost (no raise). */
  vmGap: 'grip' | 'lost' | 'none'
  cam: ReturnType<typeof createViewAxes>
  qCam: Quat
  qView: Quat
  side: 1 | -1
  /** Camera hand: left / right decided once per grip (touch uses the setting). */
  latch: ReturnType<typeof createSideLatch>
  /** Perspective: camera-local rays to the palm and to the touch resting spot, and the turn between them. */
  ray: Vec3
  refRay: Vec3
  qRay: Quat
  qTmp: Quat
  aimDir: Vec3
  /** Reused per frame (no allocation in the hot loop). */
  aim: { forward: Vec3; target: Vec3 }
  vmIn: ViewmodelInput
  /** Where the viewmodel is drawn: the palm centre plus breathing (glove and item together). */
  origin: Vec3
  /** Switching between the tracked hand and the touch template (camera lost / found): blend from here. */
  wasTemplate: boolean | null
  switchMs: number
  fromOrigin: Vec3
  fromQ: Quat
  /** Bow pull: glide (0…1) of glove + bow from the press point to the fixed screen slot, and the full offset. */
  bowBlend: number
  bowDelta: Vec3
  bowShift: Vec3
  shifted: Vec3[]
  /** Tơ Nhện: the tracked hand's own rotation (free hand), the shot's kick, and the kicked joints. */
  qHand: Quat
  kick: Kick
  kicked: Vec3[]
  kickPivot: Vec3
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/** Place a unit cylinder (radius 1, height 1 along y) between a and b. */
function placeBetween(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius: number, tmp: THREE.Vector3) {
  tmp.subVectors(b, a)
  const length = tmp.length()
  mesh.position.addVectors(a, b).multiplyScalar(0.5)
  if (length > 1e-6) mesh.quaternion.setFromUnitVectors(UP, tmp.multiplyScalar(1 / length))
  mesh.scale.set(radius, Math.max(1e-4, length), radius)
}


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

export function PlayerHand({ rt, glove }: { rt: React.MutableRefObject<Runtime>; glove: GloveSpec }) {
  const { camera, clock } = useThree()
  const weaponGroup = useRef<THREE.Group>(null)
  const poseGroup = useRef<THREE.Group>(null)
  const pivotGroup = useRef<THREE.Group>(null)
  const bowGroup = useRef<THREE.Group>(null)
  const post = useRef<THREE.Mesh>(null)
  const bar = useRef<THREE.Mesh>(null)
  const knob = useRef<THREE.Mesh>(null)
  const [held, setHeld] = useState<string | null>(null)

  // Buffers are reused — no per-frame allocation.
  const st = useRef<GripState>({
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
  })

  /**
   * The hand as drawn: sized (Cỡ bàn tay — scaled around the palm, or the index tip while
   * drawing so it stays on the stroke) and, while holding, snapped to the item's authored
   * grip in the viewmodel pose. Computed once per frame (the glove, its particles and the
   * item share it).
   */
  const source = useCallback((): PlayerHandView => {
    const r = rt.current
    const h = r.hand
    const s = st.current
    if (!h.visible || h.joints.length < 21) {
      s.frameOk = false
      if (s.vmGap === 'none') s.vmGap = 'lost'
      return h
    }
    const t = clock.elapsedTime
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

    // Grip: what is in the hand, and how far the fingers have closed round it.
    const me = getFighter(r.state, PLAYER_ID)
    const w = me?.held && me.hp > 0 ? getWeapon(me.held.weaponId) : null
    const pulling = w?.use === 'bow' && !!r.bowAnchor
    const holding = !!w && !h.drawing
    if (w && holding) {
      // Siêu Anh Hùng: while the item's hand sign is made (or fired on touch) the glove takes that shape.
      const sign = !pulling && r.handSign && w.sign === r.handSign ? r.handSign : null
      const id = pulling ? '#string' : sign ? `${w.id}#${sign}` : w.id
      if (id !== s.holdId) {
        s.holdId = id
        s.hold = pulling ? STRING_HOLD : sign ? signHoldFor(w, sign) : holdFor(w)
        s.holdShield = !pulling && w.use === 'shield'
      }
    }
    // Drawing: the index finger must stay on the stroke — no curl at all, at once.
    s.amount = h.drawing ? 0 : easeGrip(s.amount, holding, dt)
    const k = gripWeight(s.amount)
    const cq = camera.quaternion
    s.qCam.x = cq.x
    s.qCam.y = cq.y
    s.qCam.z = cq.z
    s.qCam.w = cq.w
    viewAxesFrom(s.qCam, camera.position, s.cam)
    const length = palmOf(joints, s.palm)
    s.frameOk = length > 1e-6
    let drawn = joints
    const hold = s.hold
    const setting: 1 | -1 = r.leftHanded ? -1 : 1
    // Perspective: the rest pose is authored as seen at the touch resting spot.
    const pc = camera as THREE.PerspectiveCamera
    const fov = pc.isPerspectiveCamera ? pc.fov : 72
    const aspect = pc.isPerspectiveCamera ? pc.aspect : 390 / 844
    screenRayLocal(setting === 1 ? TOUCH_REST.x : 1 - TOUCH_REST.x, aspect > 1 ? TOUCH_REST.landscapeY : TOUCH_REST.portraitY, fov, aspect, s.refRay)
    if (s.frameOk && k > 0 && hold) {
      // A new item (or a new grip) raises it into the fist and re-calibrates the neutral wrist;
      // finding the hand again only re-calibrates.
      // (A hand sign is the same item: no equip raise when it comes and goes.)
      const itemKey = s.holdId.split('#')[0] || s.holdId
      const fresh = itemKey !== s.vmKey || s.vmGap !== 'none'
      if (itemKey !== s.vmKey || s.vmGap === 'grip') resetViewmodel(s.vm, true)
      else if (s.vmGap === 'lost') resetViewmodel(s.vm, false)
      s.vmKey = itemKey
      s.vmGap = 'none'
      // Which hand: touch follows the setting; a camera hand is read once when the grip starts and
      // kept for the whole hold (a fist seen edge-on must never flip the glove mid-hold).
      const side: 1 | -1 = h.template ? setting : stepSideLatch(s.latch, measureSide(h.joints, camera.position), fresh, dt, setting)
      s.side = side
      const rest = restPose(hold, side, hold.grip === 'gun' && h.engaged)
      eyeRayLocal(s.cam, s.palm, s.ray)
      rayDelta(s.ray, s.refRay, s.qRay)
      // Aimed items turn a little towards the opponent.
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
          // Into the viewmodel's own frame (camera · perspective turn).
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
      // The camera lost (or found) the hand and the input swapped between the tracked hand and the
      // touch template: glide from where the viewmodel was instead of jumping.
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
        const b = smooth(Math.min(1, s.switchMs / VIEWMODEL.lostBlendMs))
        s.origin.x = s.fromOrigin.x + (s.origin.x - s.fromOrigin.x) * b
        s.origin.y = s.fromOrigin.y + (s.origin.y - s.fromOrigin.y) * b
        s.origin.z = s.fromOrigin.z + (s.origin.z - s.fromOrigin.z) * b
        quatSlerp(s.fromQ, s.qView, b, s.qView)
      }
      if (hold.free && !template && handQuat(joints, side, s.qHand)) {
        // Free hand (a device on the wrist, nothing in the fist): the camera hand is drawn exactly as
        // tracked and the device rides on the tracked wrist — no authored pose, no stiffness.
        quatMul(s.qHand, quatConj(rest.frame, s.qTmp), s.qView)
        s.origin.x = s.palm.x
        s.origin.y = s.palm.y
        s.origin.z = s.palm.z
        s.vmOut.length = length
        s.switchMs = VIEWMODEL.lostBlendMs
      } else drawn = gloveJoints(joints, rest, s.qView, s.origin, s.vmOut.length, k, side, s.curled)
      // Tơ Nhện: the shot kicks the hand — fingers flick up at the wrist, the hand jumps back a little.
      const kick = recoilKick(performance.now() - r.recoilAt, r.reducedMotion, s.kick)
      if (kick.pitch > 1e-4 && drawn.length >= 21) drawn = kickHand(drawn, kick, s, s.vmOut.length)
    } else {
      if (s.vmGap === 'none') s.vmGap = 'grip'
      s.wasTemplate = null
      s.side = setting
    }

    // Bow pull: glove and bow glide together to a fixed spot on the screen (the press point can be
    // behind the panels); the pull itself (hand relative to the press point) is unchanged.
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
    const b = smooth(s.bowBlend)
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
  }, [rt, camera, clock])

  // Turn the bow a little so you see its curve instead of its edge.
  const bowTurn = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, 0)), [])
  const tmp = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      d: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      p: { x: 0, y: 0, z: 0 } as Vec3,
      y: { x: 0, y: 1, z: 0 } as Vec3,
      qa: quat(),
      qr: quat(),
      ray: { x: 0, y: 0, z: -1 } as Vec3,
      lastId: '' as string,
      /** Item in the hand (last known), floating at the engine's hand point, and as shown. */
      inHand: createItemPose(),
      floating: createItemPose(),
      shown: createItemPose(),
      /** 0 = in the hand … 1 = floating (no tracked hand); blended, never snapped. */
      lost: 1,
      at: -1,
    }),
    []
  )
  const stringGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    return g
  }, [])
  const stringObj = useMemo(
    () => new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(2.4, 2, 3), toneMapped: false })),
    [stringGeo]
  )
  const handleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#27272A', roughness: 0.5, metalness: 0.3 }), [])
  useEffect(() => {
    if (held) handleMat.color.set(HANDLE_COLOR[held] ?? '#27272A')
  }, [held, handleMat])
  useEffect(() => () => handleMat.dispose(), [handleMat])

  const setPose = (g: THREE.Object3D, p: ItemPose) => {
    g.position.set(p.pos.x, p.pos.y, p.pos.z)
    g.quaternion.set(p.q.x, p.q.y, p.q.z, p.q.w)
  }

  useFrame(() => {
    const r = rt.current
    const me = getFighter(r.state, PLAYER_ID)
    const heldId = me?.held && me.hp > 0 ? me.held.weaponId : null
    if (heldId !== held) setHeld(heldId)
    const view = source()
    const s = st.current
    const wg = weaponGroup.current
    const pg = poseGroup.current
    const pv = pivotGroup.current
    const w = heldId ? getWeapon(heldId) : null
    const charging = w?.use === 'bow' && !!r.bowAnchor
    const now = performance.now()
    const dt = tmp.at < 0 ? 0 : Math.min(100, now - tmp.at)
    tmp.at = now
    if (post.current) post.current.visible = false
    if (bar.current) bar.current.visible = false
    if (knob.current) knob.current.visible = false
    if (wg) wg.visible = !!w && !charging
    r.wristOk = false
    if (wg && pg && pv && me && w && !charging) {
      const hold = s.hold && (s.holdId === w.id || s.holdId.startsWith(`${w.id}#`)) ? s.hold : holdFor(w)
      const framed = view.visible && s.frameOk && s.vmGap === 'none'
      const rest: RestPose = restPose(hold, s.side, hold.grip === 'gun' && view.engaged)
      const L = s.vmOut.length > 0 ? s.vmOut.length : REF_PALM_M
      if (tmp.lastId !== w.id) {
        // A new item starts where the hand is (no blend from the previous item's spot).
        tmp.lastId = w.id
        tmp.lost = framed ? 0 : 1
      }
      tmp.lost = stepLostBlend(tmp.lost, !framed, dt)
      pg.rotation.set(0, 0, 0)
      pv.position.set(-rest.pivot.x, -rest.pivot.y, -rest.pivot.z)
      if (w.use === 'shield' && w.shield) {
        // Shield: the fist closes round a handle behind it. The face is drawn pulled in to the fist
        // and scaled by the same factor, so it covers exactly the screen area where it blocks
        // (centred on the engine's hand point); it only rolls a little with the viewmodel.
        const eye = camera.position
        const H = tmp.a.set(me.hand.x, me.hand.y, me.hand.z)
        const D = H.distanceTo(eye)
        const hs = shieldHandle(w.id)
        let sc = 1
        if (framed) {
          rotateVec(s.qView, rest.anchor, tmp.p)
          tmp.b.set(s.origin.x + tmp.p.x * L, s.origin.y + tmp.p.y * L, s.origin.z + tmp.p.z * L)
          sc = shieldPresentScale(D, tmp.b.distanceTo(eye), hs.depth)
        }
        wg.position.copy(eye).addScaledVector(tmp.c.subVectors(H, eye), sc)
        if (framed) wg.quaternion.set(s.qView.x, s.qView.y, s.qView.z, s.qView.w)
        else wg.quaternion.slerp(camera.quaternion, Math.min(1, dt / 150))
        // Pans / fan: the face sits off-centre so the fist is near its handle (block point still inside).
        const rad = w.shield.radius
        wg.position.add(tmp.c.set(hs.offset[0] * s.side * rad, hs.offset[1] * rad, hs.offset[2] * rad).multiplyScalar(sc).applyQuaternion(wg.quaternion))
        pg.scale.setScalar(sc)
        pv.position.set(0, 0, 0)
        const pm = post.current
        if (framed && pm) {
          // Where the handle leaves the shield, in the world.
          const A = tmp.c.set(hs.attach[0] * s.side * rad, hs.attach[1] * rad, hs.attach[2] * rad).multiplyScalar(sc).applyQuaternion(wg.quaternion).add(wg.position)
          const G = tmp.b
          pm.visible = true
          if (hs.kind === 'bar') {
            // A post from the face back to a grip bar across the fist (same rotation as the fist).
            placeBetween(pm, A, G, L * 0.07, tmp.d)
            const bm = bar.current
            if (bm) {
              quatMul(s.qView, rest.basis, tmp.qa)
              tmp.y.x = 0
              tmp.y.y = 1
              tmp.y.z = 0
              rotateVec(tmp.qa, tmp.y, tmp.y)
              bm.visible = true
              tmp.d.set(tmp.y.x, tmp.y.y, tmp.y.z)
              bm.position.copy(G)
              bm.quaternion.setFromUnitVectors(UP, tmp.d)
              bm.scale.set(L * 0.13, L * 1.3, L * 0.13)
            }
          } else {
            // The pan's handle / the fan's stem / the umbrella's shaft runs into the fist and pokes out a little.
            const end = tmp.d.subVectors(G, A)
            const len = end.length()
            end.multiplyScalar(len > 1e-6 ? (len + L * (hs.kind === 'shaft' ? 0.35 : 0.3)) / len : 0).add(A)
            placeBetween(pm, A, end, L * (hs.kind === 'shaft' ? 0.075 : 0.11), tmp.a)
            const km = knob.current
            if (km) {
              km.visible = true
              km.position.copy(end)
              km.scale.setScalar(L * (hs.kind === 'shaft' ? 0.12 : 0.11))
            }
          }
        }
      } else {
        // In the fist: the viewmodel pose (rigid with the glove).
        if (framed) {
          const o = s.vmOut
          placeItem(rest, s.qView, s.origin, L, s.cam.up, -o.drop, hold.scale * Math.max(0.3, Math.min(1.8, L / REF_PALM_M)) * o.scale, tmp.inHand)
        }
        // No hand to hold it (camera lost the hand): float at the engine's hand point in the same
        // camera-fixed rest orientation — blended over VIEWMODEL.lostBlendMs, never snapped.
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
        else blendItemPose(tmp.inHand, f, smooth(tmp.lost), tmp.shown)
        setPose(wg, tmp.shown)
        pg.scale.setScalar(tmp.shown.scale)
        if (w.id === 'web-shooter') {
          // The web strand leaves from the shooter's nozzle (model space, scaled and turned with it).
          tmp.a.set(-rest.pivot.x, -rest.pivot.y, -rest.pivot.z).add(tmp.c.set(0, 0.032, -0.036)).multiplyScalar(tmp.shown.scale)
          tmp.q.set(tmp.shown.q.x, tmp.shown.q.y, tmp.shown.q.z, tmp.shown.q.w)
          tmp.a.applyQuaternion(tmp.q)
          r.wrist.x = tmp.shown.pos.x + tmp.a.x
          r.wrist.y = tmp.shown.pos.y + tmp.a.y
          r.wrist.z = tmp.shown.pos.z + tmp.a.z
          r.wristOk = true
        }
      }
    } else tmp.lastId = ''

    const bg = bowGroup.current
    if (bg) {
      const anchor = r.bowAnchor
      const sling = heldId === 'slingshot'
      bg.visible = !!anchor && !!w && w.use === 'bow'
      if (anchor && me) {
        bg.position.set(anchor.x + s.bowShift.x, anchor.y + s.bowShift.y, anchor.z + s.bowShift.z)
        bg.scale.setScalar(r.handScale * VIEWMODEL.bowSlot.scale)
        bg.quaternion.copy(camera.quaternion)
        if (!sling) bg.quaternion.multiply(bowTurn)
        const tips = sling ? SLING_TIPS : BOW_TIPS
        const pos = stringGeo.attributes.position as THREE.BufferAttribute
        bg.updateMatrixWorld()
        // The string is pinched between the drawn thumb and index fingertips.
        const J = view.joints
        if (view.visible && J.length === 21) tmp.a.set((J[4].x + J[8].x) / 2, (J[4].y + J[8].y) / 2, (J[4].z + J[8].z) / 2)
        else tmp.a.set(me.hand.x, me.hand.y, me.hand.z)
        const handLocal = bg.worldToLocal(tmp.a)
        pos.setXYZ(0, ...tips[0])
        pos.setXYZ(1, handLocal.x, handLocal.y, handLocal.z)
        pos.setXYZ(2, ...tips[1])
        pos.needsUpdate = true
        stringGeo.computeBoundingSphere()
      }
    }
  })

  const w = held ? getWeapon(held) : null

  return (
    <group>
      <GloveHand glove={glove} source={source} />
      <group ref={weaponGroup} visible={false}>
        <group ref={poseGroup}>
          <group ref={pivotGroup}>{w && <WeaponModel weaponId={w.id} shieldRadius={w.shield?.radius} ghost />}</group>
        </group>
      </group>
      {/* A held shield's handle (world space: from the shield into your fist). */}
      <mesh ref={post} material={handleMat} visible={false} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 10]} />
      </mesh>
      <mesh ref={bar} material={handleMat} visible={false} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 12]} />
      </mesh>
      <mesh ref={knob} material={handleMat} visible={false} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
      </mesh>
      <group ref={bowGroup} visible={false}>
        {held === 'slingshot' ? <SlingshotFork /> : <BowFrame />}
        <primitive object={stringObj} />
      </group>
    </group>
  )
}
