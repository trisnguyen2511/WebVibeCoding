'use client'
// Your virtual hand (a gloved hand built from the 21 tracked joints, or a
// template pose in touch mode), holding whatever weapon you drew.
//
// The item is GRIPPED, not stuck on: while you hold something the drawn
// fingers close round it (lib/games/doodle-duel/grip.ts — presentation only,
// gesture detection still reads the real joints), and the item sits in the
// hand's own frame, so it turns with your wrist. Shields are drawn pulled in to
// your fist (scaled so they cover exactly the screen area where they block),
// with your fist round a handle behind them.

import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import {
  GRIP_CURL,
  HoldSpec,
  REF_PALM_M,
  STRING_HOLD,
  TRIGGER_PULL,
  anchorPoint,
  copyHandFrame,
  createBasis,
  createHandFrame,
  curlJoints,
  easeGrip,
  gripWeight,
  handFrame,
  holdFor,
  itemBasis,
  presentJoints,
  shieldHandle,
  shieldPresentScale,
} from '@/lib/games/doodle-duel/grip'
import { easePivotWeight, handScalePivot, scaleJointsAbout } from '@/lib/games/doodle-duel/hand-size'
import { Vec3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { GloveHand } from './glove-hand'
import { PLAYER_ID, PlayerHandView, Runtime } from './runtime'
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
/** Item rotation follows the hand frame with this half-life (hides tracker jitter, adds a little weight). */
const ROT_HALF_LIFE_MS = 28
const UP = new THREE.Vector3(0, 1, 0)
/** How much of a grip's presentation turn a camera-tracked hand gets (the touch template gets all of it). */
const TRACKED_PRESENT = 0.5

interface GripState {
  view: PlayerHandView
  sized: Vec3[]
  presented: Vec3[]
  curled: Vec3[]
  pivot: Vec3
  tipWeight: number
  at: number
  memoT: number
  memoH: PlayerHandView | null
  /** Frame of the scaled joints, and of the joints as drawn (after the touch-mode turn). */
  f0: ReturnType<typeof createHandFrame>
  f: ReturnType<typeof createHandFrame>
  frameOk: boolean
  /** 0…1, how closed the fingers are (linear; eased with gripWeight). */
  amount: number
  hold: HoldSpec | null
  holdId: string
  viewer: Vec3
}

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
    presented: [],
    curled: [],
    pivot: { x: 0, y: 0, z: 0 },
    tipWeight: 0,
    at: -1,
    memoT: -1,
    memoH: null,
    f0: createHandFrame(),
    f: createHandFrame(),
    frameOk: false,
    amount: 0,
    hold: null,
    holdId: '',
    viewer: { x: 0, y: 0, z: 0 },
  })

  /**
   * The hand as drawn: sized (Cỡ bàn tay — scaled around the palm, or the index tip while
   * drawing so it stays on the stroke), turned a little in touch mode, fingers closed round
   * the held item. Computed once per frame (the glove, its particles and the item share it).
   */
  const source = useCallback((): PlayerHandView => {
    const r = rt.current
    const h = r.hand
    const s = st.current
    if (!h.visible || h.joints.length < 21) {
      s.frameOk = false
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
      const id = pulling ? '#string' : w.id
      if (id !== s.holdId) {
        s.holdId = id
        s.hold = pulling ? STRING_HOLD : holdFor(w)
      }
    }
    // Drawing: the index finger must stay on the stroke — no curl at all, at once.
    s.amount = h.drawing ? 0 : easeGrip(s.amount, holding, dt)
    const k = gripWeight(s.amount)
    s.viewer.x = camera.position.x
    s.viewer.y = camera.position.y
    s.viewer.z = camera.position.z
    s.frameOk = handFrame(joints, s.viewer, s.f0)
    let drawn = joints
    const hold = s.hold
    if (s.frameOk && k > 0 && hold) {
      // Turn the hand so the grip reads well: fully for the touch template, half for a tracked
      // hand (a fixed offset on top of your real wrist, which still turns it 1:1).
      drawn = presentJoints(joints, s.f0, s.viewer, hold.present, k * (h.template ? 1 : TRACKED_PRESENT), s.presented)
      if (!handFrame(drawn, s.viewer, s.f)) copyHandFrame(s.f0, s.f)
      drawn = curlJoints(drawn, s.f, GRIP_CURL[hold.grip], k, s.curled, hold.grip === 'gun' && h.engaged ? TRIGGER_PULL : undefined)
    } else if (s.frameOk) copyHandFrame(s.f0, s.f)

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
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      basis: createBasis(),
      p: { x: 0, y: 0, z: 0 } as Vec3,
      lastId: '' as string,
      snap: true,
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

  useFrame(({ clock: c }, delta) => {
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
    if (post.current) post.current.visible = false
    if (bar.current) bar.current.visible = false
    if (knob.current) knob.current.visible = false
    if (wg) wg.visible = !!w && !charging
    if (wg && pg && pv && me && w && !charging) {
      const hold = s.hold && s.holdId === w.id ? s.hold : holdFor(w)
      const f = s.f
      const framed = view.visible && s.frameOk
      if (tmp.lastId !== w.id) {
        tmp.lastId = w.id
        tmp.snap = true
      }
      if (w.use === 'shield' && w.shield) {
        // Shield: the fist closes round a handle behind it. The face is drawn pulled in to the fist
        // and scaled by the same factor, so it covers exactly the screen area where it blocks
        // (centred on the engine's hand point).
        const eye = camera.position
        const H = tmp.a.set(me.hand.x, me.hand.y, me.hand.z)
        const D = H.distanceTo(eye)
        const hs = shieldHandle(w.id)
        let sc = 1
        if (framed) {
          anchorPoint(f, hold.anchor, tmp.p)
          tmp.b.set(tmp.p.x, tmp.p.y, tmp.p.z)
          sc = shieldPresentScale(D, tmp.b.distanceTo(eye), hs.depth)
        }
        wg.position.copy(eye).addScaledVector(tmp.c.subVectors(H, eye), sc)
        wg.quaternion.copy(camera.quaternion)
        pg.rotation.set(0, 0, 0)
        pg.scale.setScalar(sc)
        pv.position.set(0, 0, 0)
        const pm = post.current
        if (framed && pm) {
          // Where the handle leaves the shield, in the world.
          const rad = w.shield.radius
          const A = tmp.c.set(hs.attach[0] * rad, hs.attach[1] * rad, hs.attach[2] * rad).multiplyScalar(sc).applyQuaternion(camera.quaternion).add(wg.position)
          const G = tmp.b
          const L = f.length
          pm.visible = true
          if (hs.kind === 'bar') {
            // A post from the face back to a grip bar across the fist.
            placeBetween(pm, A, G, L * 0.07, tmp.d)
            const bm = bar.current
            if (bm) {
              itemBasis(f, 'thumb', tmp.basis)
              const y = tmp.basis.y
              bm.visible = true
              tmp.d.set(y.x, y.y, y.z)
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
      } else if (framed) {
        // In the hand's frame: pivot at the grip anchor, turned with the wrist.
        anchorPoint(f, hold.anchor, tmp.p)
        itemBasis(f, hold.axis, tmp.basis)
        const B = tmp.basis
        tmp.m.makeBasis(tmp.c.set(B.x.x, B.x.y, B.x.z), tmp.d.set(B.y.x, B.y.y, B.y.z), tmp.a.set(B.z.x, B.z.y, B.z.z))
        tmp.q.setFromRotationMatrix(tmp.m)
        if (tmp.snap || r.reducedMotion) wg.quaternion.copy(tmp.q)
        else wg.quaternion.slerp(tmp.q, 1 - Math.pow(0.5, (Math.min(0.1, delta) * 1000) / ROT_HALF_LIFE_MS))
        wg.position.set(tmp.p.x, tmp.p.y, tmp.p.z)
        if (!r.reducedMotion && (w.use === 'throw' || w.use === 'summon')) wg.position.y += Math.sin(c.elapsedTime * 3) * 0.0025
        const side = f.side
        pg.rotation.set(hold.rot[0], hold.rot[1] * side, hold.rot[2] * side)
        pg.scale.setScalar(hold.scale * Math.max(0.3, Math.min(1.8, f.length / REF_PALM_M)))
        pv.position.set(-hold.pivot[0] * side, -hold.pivot[1], -hold.pivot[2])
        tmp.snap = false
      } else {
        // No hand to hold it (camera lost the hand): float at the engine's hand point, facing you.
        wg.position.set(me.hand.x, me.hand.y, me.hand.z)
        wg.quaternion.copy(camera.quaternion)
        pg.rotation.set(hold.rot[0], hold.rot[1], hold.rot[2])
        pg.scale.setScalar(hold.scale * r.handScale)
        pv.position.set(-hold.pivot[0], -hold.pivot[1], -hold.pivot[2])
        tmp.snap = true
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
