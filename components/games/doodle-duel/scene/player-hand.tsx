'use client'
// Your virtual hand (a gloved hand built from the 21 tracked joints, or a
// template pose in touch mode), holding whatever weapon you drew.

import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import { easePivotWeight, handScalePivot, scaleJointsAbout } from '@/lib/games/doodle-duel/hand-size'
import { Vec3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { GloveHand } from './glove-hand'
import { PLAYER_ID, PlayerHandView, Runtime } from './runtime'
import { BOW_TIPS, BowFrame, SLING_TIPS, SlingshotFork, WeaponModel } from './weapon-models'

/** Held pose tweaks per use mode (relative to the camera-aligned hand frame). */
const HOLD: Record<string, { pos: [number, number, number]; rot: [number, number, number]; scale: number }> = {
  throw: { pos: [0, 0.02, -0.04], rot: [0, 0, 0], scale: 0.6 },
  gun: { pos: [0, 0.02, -0.05], rot: [0, 0, 0], scale: 0.7 },
  bow: { pos: [0, 0.02, -0.03], rot: [0, 0.5, 0], scale: 0.6 },
  slam: { pos: [0, 0.03, -0.03], rot: [0, 0, 0.3], scale: 0.65 },
  slash: { pos: [0, 0.04, -0.04], rot: [0, 0, 0], scale: 0.75 },
  beam: { pos: [0, 0.04, -0.04], rot: [0, 0, 0], scale: 0.5 },
  eat: { pos: [0, 0.03, -0.04], rot: [0, 0, 0], scale: 0.55 },
  summon: { pos: [0, 0.04, -0.05], rot: [0, 0, 0], scale: 0.8 },
  shield: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
}

export function PlayerHand({ rt, glove }: { rt: React.MutableRefObject<Runtime>; glove: GloveSpec }) {
  const { camera } = useThree()
  const weaponGroup = useRef<THREE.Group>(null)
  const bowGroup = useRef<THREE.Group>(null)
  const [held, setHeld] = useState<string | null>(null)
  // Cỡ bàn tay: the drawn joints are scaled around the palm (or, while drawing, the
  // index tip so it stays on the stroke). Buffers are reused — no per-frame allocation.
  const sized = useRef<{ view: PlayerHandView; joints: Vec3[]; pivot: Vec3; tipWeight: number; at: number }>({
    view: { visible: false, joints: [], pose: 'none', engaged: false, drawing: false },
    joints: [],
    pivot: { x: 0, y: 0, z: 0 },
    tipWeight: 0,
    at: -1,
  })
  const source = useCallback(() => {
    const r = rt.current
    const h = r.hand
    const sc = r.handScale
    if (!h.visible || h.joints.length < 21 || Math.abs(sc - 1) < 1e-3) return h
    const s = sized.current
    const now = performance.now()
    s.tipWeight = s.at < 0 ? (h.drawing ? 1 : 0) : easePivotWeight(s.tipWeight, h.drawing, now - s.at)
    s.at = now
    handScalePivot(h.joints, s.tipWeight, s.pivot)
    scaleJointsAbout(h.joints, s.pivot, sc, s.joints)
    const v = s.view
    v.visible = h.visible
    v.joints = s.joints
    v.pose = h.pose
    v.engaged = h.engaged
    v.drawing = h.drawing
    return v
  }, [rt])

  // Turn the bow a little so you see its curve instead of its edge.
  const bowTurn = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, 0)), [])
  const stringGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    return g
  }, [])
  const stringObj = useMemo(
    () => new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(2.4, 2, 3), toneMapped: false })),
    [stringGeo]
  )

  useFrame(({ clock }) => {
    const r = rt.current
    const me = getFighter(r.state, PLAYER_ID)
    const heldId = me?.held && me.hp > 0 ? me.held.weaponId : null
    if (heldId !== held) setHeld(heldId)
    // Held weapon sits at the engine's hand point (where shields block and throws launch).
    const wg = weaponGroup.current
    if (wg && me) {
      const w = heldId ? getWeapon(heldId) : null
      const charging = w?.use === 'bow' && r.bowAnchor
      wg.visible = !!w && !charging
      wg.position.set(me.hand.x, me.hand.y, me.hand.z)
      wg.quaternion.copy(camera.quaternion)
      // The weapon is sized with the hand (a shield keeps its real blocking size).
      wg.scale.setScalar(w && w.use !== 'shield' ? r.handScale : 1)
      if (w?.use === 'throw' || w?.use === 'summon') {
        wg.position.y += Math.sin(clock.elapsedTime * 3) * 0.004
      }
    }
    const bg = bowGroup.current
    if (bg) {
      const anchor = r.bowAnchor
      const sling = heldId === 'slingshot'
      bg.visible = !!anchor && !!heldId && getWeapon(heldId).use === 'bow'
      if (anchor && me) {
        bg.position.set(anchor.x, anchor.y, anchor.z)
        bg.scale.setScalar(r.handScale)
        bg.quaternion.copy(camera.quaternion)
        if (!sling) bg.quaternion.multiply(bowTurn)
        const tips = sling ? SLING_TIPS : BOW_TIPS
        const pos = stringGeo.attributes.position as THREE.BufferAttribute
        const local = (v: THREE.Vector3) => bg.worldToLocal(v.clone())
        bg.updateMatrixWorld()
        const handLocal = local(new THREE.Vector3(me.hand.x, me.hand.y, me.hand.z))
        pos.setXYZ(0, ...tips[0])
        pos.setXYZ(1, handLocal.x, handLocal.y, handLocal.z)
        pos.setXYZ(2, ...tips[1])
        pos.needsUpdate = true
        stringGeo.computeBoundingSphere()
      }
    }
  })

  const w = held ? getWeapon(held) : null
  const hold = w ? HOLD[w.use] : null

  return (
    <group>
      <GloveHand glove={glove} source={source} />
      <group ref={weaponGroup} visible={false}>
        {w && hold && (
          <group position={hold.pos} rotation={hold.rot} scale={hold.scale}>
            <WeaponModel weaponId={w.id} shieldRadius={w.shield?.radius} ghost />
          </group>
        )}
      </group>
      <group ref={bowGroup} visible={false}>
        {held === 'slingshot' ? <SlingshotFork /> : <BowFrame />}
        <primitive object={stringObj} />
      </group>
    </group>
  )
}
