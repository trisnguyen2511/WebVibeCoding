'use client'
// Your virtual hand: a glowing spectral hand built from the 21 tracked joints
// (or a template pose in touch mode), holding whatever weapon you drew.

import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { HAND_BONES, PALM_OUTLINE } from '@/lib/games/doodle-duel/hand-model'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { PLAYER_ID, Runtime } from './runtime'
import { BOW_TIPS, BowFrame, WeaponModel } from './weapon-models'

const JOINT_R = [0.011, 0.01, 0.009, 0.008, 0.007, 0.01, 0.008, 0.007, 0.0065, 0.01, 0.008, 0.007, 0.0065, 0.0095, 0.008, 0.007, 0.006, 0.009, 0.007, 0.006, 0.0055]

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

export function PlayerHand({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const { camera } = useThree()
  const joints = useRef<THREE.InstancedMesh>(null)
  const bones = useRef<THREE.InstancedMesh>(null)
  const palm = useRef<THREE.Mesh>(null)
  const tipSpark = useRef<THREE.Mesh>(null)
  const weaponGroup = useRef<THREE.Group>(null)
  const bowGroup = useRef<THREE.Group>(null)
  const jointMat = useRef<THREE.MeshStandardMaterial>(null)
  const boneMat = useRef<THREE.MeshStandardMaterial>(null)
  const [held, setHeld] = useState<string | null>(null)

  const tmp = useMemo(() => new THREE.Object3D(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  // Turn the bow a little so you see its curve instead of its edge.
  const bowTurn = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, 0)), [])
  const palmGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PALM_OUTLINE.length * 3), 3))
    const idx: number[] = []
    for (let i = 1; i < PALM_OUTLINE.length - 1; i++) idx.push(0, i, i + 1)
    g.setIndex(idx)
    return g
  }, [])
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
    const h = r.hand
    const show = h.visible && h.joints.length === 21
    const glow = h.drawing ? 2.4 : h.engaged ? 1.6 : 0.9
    if (jointMat.current) jointMat.current.emissiveIntensity = glow
    if (boneMat.current) boneMat.current.emissiveIntensity = glow * 0.8

    const jm = joints.current
    const bm = bones.current
    if (jm && bm) {
      jm.visible = show
      bm.visible = show
      if (show) {
        h.joints.forEach((j, i) => {
          tmp.position.set(j.x, j.y, j.z)
          tmp.quaternion.identity()
          tmp.scale.setScalar(JOINT_R[i] * 1.25)
          tmp.updateMatrix()
          jm.setMatrixAt(i, tmp.matrix)
        })
        jm.instanceMatrix.needsUpdate = true
        HAND_BONES.forEach(([a, b], i) => {
          const pa = h.joints[a]
          const pb = h.joints[b]
          const dir = new THREE.Vector3(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z)
          const len = dir.length()
          tmp.position.set((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, (pa.z + pb.z) / 2)
          tmp.quaternion.setFromUnitVectors(up, dir.normalize())
          const w = Math.min(JOINT_R[a], JOINT_R[b]) * 1.6
          tmp.scale.set(w, len, w)
          tmp.updateMatrix()
          bm.setMatrixAt(i, tmp.matrix)
        })
        bm.instanceMatrix.needsUpdate = true
      }
    }
    if (palm.current) {
      palm.current.visible = show
      if (show) {
        const pos = palmGeo.attributes.position as THREE.BufferAttribute
        PALM_OUTLINE.forEach((ji, i) => pos.setXYZ(i, h.joints[ji].x, h.joints[ji].y, h.joints[ji].z))
        pos.needsUpdate = true
        palmGeo.computeBoundingSphere()
      }
    }
    if (tipSpark.current) {
      tipSpark.current.visible = show && h.drawing
      if (show) {
        const t = h.joints[8]
        tipSpark.current.position.set(t.x, t.y, t.z)
        tipSpark.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 30) * 0.25)
      }
    }

    // Held weapon sits at the engine's hand point (where shields block and throws launch).
    const wg = weaponGroup.current
    if (wg && me) {
      const w = heldId ? getWeapon(heldId) : null
      const charging = w?.use === 'bow' && r.bowAnchor
      wg.visible = !!w && !charging
      wg.position.set(me.hand.x, me.hand.y, me.hand.z)
      wg.quaternion.copy(camera.quaternion)
      if (w?.use === 'throw' || w?.use === 'summon') {
        wg.position.y += Math.sin(clock.elapsedTime * 3) * 0.004
      }
    }
    const bg = bowGroup.current
    if (bg) {
      const anchor = r.bowAnchor
      bg.visible = !!anchor && heldId === 'bow'
      if (anchor && me) {
        bg.position.set(anchor.x, anchor.y, anchor.z)
        bg.quaternion.copy(camera.quaternion).multiply(bowTurn)
        const pos = stringGeo.attributes.position as THREE.BufferAttribute
        const local = (v: THREE.Vector3) => bg.worldToLocal(v.clone())
        bg.updateMatrixWorld()
        const handLocal = local(new THREE.Vector3(me.hand.x, me.hand.y, me.hand.z))
        pos.setXYZ(0, ...BOW_TIPS[0])
        pos.setXYZ(1, handLocal.x, handLocal.y, handLocal.z)
        pos.setXYZ(2, ...BOW_TIPS[1])
        pos.needsUpdate = true
        stringGeo.computeBoundingSphere()
      }
    }
  })

  const w = held ? getWeapon(held) : null
  const hold = w ? HOLD[w.use] : null

  return (
    <group>
      <instancedMesh ref={joints} args={[undefined, undefined, 21]} frustumCulled={false} renderOrder={5}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial ref={jointMat} color="#E9D5FF" emissive="#A78BFA" emissiveIntensity={0.9} roughness={0.3} toneMapped={false} transparent opacity={0.85} />
      </instancedMesh>
      <instancedMesh ref={bones} args={[undefined, undefined, HAND_BONES.length]} frustumCulled={false} renderOrder={5}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshStandardMaterial ref={boneMat} color="#C4B5FD" emissive="#7C3AED" emissiveIntensity={0.8} roughness={0.4} toneMapped={false} transparent opacity={0.7} />
      </instancedMesh>
      <mesh ref={palm} geometry={palmGeo} frustumCulled={false}>
        <meshStandardMaterial color="#7C3AED" emissive="#7C3AED" emissiveIntensity={0.7} transparent opacity={0.3} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={tipSpark} visible={false}>
        <sphereGeometry args={[0.012, 10, 8]} />
        <meshBasicMaterial color={new THREE.Color(4, 3.5, 4)} toneMapped={false} />
      </mesh>

      <group ref={weaponGroup} visible={false}>
        {w && hold && (
          <group position={hold.pos} rotation={hold.rot} scale={hold.scale}>
            <WeaponModel weaponId={w.id} shieldRadius={w.shield?.radius} ghost />
          </group>
        )}
      </group>
      <group ref={bowGroup} visible={false}>
        <BowFrame />
        <primitive object={stringObj} />
      </group>
    </group>
  )
}
