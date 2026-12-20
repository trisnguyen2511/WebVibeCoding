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
  ViewmodelOutput,
  ViewmodelState,
  blendItemPose,
  copyItemPose,
  createItemPose,
  createViewAxes,
  createViewmodelOutput,
  createViewmodelState,
  VIEWMODEL,
  gloveJoints,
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
  aimDir: Vec3
  /** Where the viewmodel is drawn: the palm centre plus breathing (glove and item together). */
  origin: Vec3
  /** Switching between the tracked hand and the touch template (camera lost / found): blend from here. */
  wasTemplate: boolean | null
  switchMs: number
  fromOrigin: Vec3
  fromQ: Quat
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
    aimDir: { x: 0, y: 0, z: -1 },
    origin: { x: 0, y: 0, z: 0 },
    wasTemplate: null,
    switchMs: 1e9,
    fromOrigin: { x: 0, y: 0, z: 0 },
    fromQ: quat(),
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
    const side: 1 | -1 = r.leftHanded ? -1 : 1
    s.side = side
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
    if (s.frameOk && k > 0 && hold) {
      // A new item (or a new grip) raises it into the fist and re-calibrates the neutral wrist;
      // finding the hand again only re-calibrates.
      // (A hand sign is the same item: no equip raise when it comes and goes.)
      const key = `${s.holdId.split('#')[0] || s.holdId}|${side}`
      if (key !== s.vmKey || s.vmGap === 'grip') resetViewmodel(s.vm, true)
      else if (s.vmGap === 'lost') resetViewmodel(s.vm, false)
      s.vmKey = key
      s.vmGap = 'none'
      const rest = restPose(hold, side, hold.grip === 'gun' && h.engaged)
      // Aimed items turn a little towards the opponent.
      let aim: { forward: Vec3; target: Vec3 } | null = null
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
          rotateVec(quatConj(s.qCam, s.qView), d, d)
          aim = { forward: rest.forward, target: d }
        }
      }
      stepViewmodel(
        s.vm,
        { dtMs: dt, cls: viewmodelClass(hold, s.holdShield), tracked: h.template ? null : h.joints, cam: s.cam, side, palm: s.palm, length, aim, reduced: r.reducedMotion },
        s.vmOut
      )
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
      quatMul(s.qCam, s.vmOut.q, s.qView)
      liftedOrigin(s.palm, s.cam.up, s.vmOut.breathLift, s.vmOut.length, s.origin)
      if (s.switchMs < VIEWMODEL.lostBlendMs) {
        s.switchMs += dt
        const b = smooth(Math.min(1, s.switchMs / VIEWMODEL.lostBlendMs))
        s.origin.x = s.fromOrigin.x + (s.origin.x - s.fromOrigin.x) * b
        s.origin.y = s.fromOrigin.y + (s.origin.y - s.fromOrigin.y) * b
        s.origin.z = s.fromOrigin.z + (s.origin.z - s.fromOrigin.z) * b
        quatSlerp(s.fromQ, s.qView, b, s.qView)
      }
      drawn = gloveJoints(joints, rest, s.qView, s.origin, s.vmOut.length, k, side, s.curled)
    } else {
      if (s.vmGap === 'none') s.vmGap = 'grip'
      s.wasTemplate = null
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
        pg.scale.setScalar(sc)
        pv.position.set(0, 0, 0)
        const pm = post.current
        if (framed && pm) {
          // Where the handle leaves the shield, in the world.
          const rad = w.shield.radius
          const A = tmp.c.set(hs.attach[0] * rad, hs.attach[1] * rad, hs.attach[2] * rad).multiplyScalar(sc).applyQuaternion(wg.quaternion).add(wg.position)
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
        quatMul(s.qCam, rest.item, f.q)
        f.scale = hold.scale * r.handScale
        if (tmp.lost <= 0) copyItemPose(tmp.inHand, tmp.shown)
        else if (tmp.lost >= 1) copyItemPose(f, tmp.shown)
        else blendItemPose(tmp.inHand, f, smooth(tmp.lost), tmp.shown)
        setPose(wg, tmp.shown)
        pg.scale.setScalar(tmp.shown.scale)
      }
    } else tmp.lastId = ''

    const bg = bowGroup.current
    if (bg) {
      const anchor = r.bowAnchor
      const sling = heldId === 'slingshot'
      bg.visible = !!anchor && !!w && w.use === 'bow'
      if (anchor && me) {
        bg.position.set(anchor.x, anchor.y, anchor.z)
        bg.scale.setScalar(r.handScale)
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
