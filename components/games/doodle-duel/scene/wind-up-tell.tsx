'use client'
// The opponent's wind-up, made readable: above its head a small model of the
// weapon about to come at you inside a ring that fills up and completes the
// instant the attack is released (warm for attacks, calm blue for food), plus
// a rising whoosh so you can hear it coming. The glove glow / pull-back lives
// in opponent.tsx and reads the same `useWindUp` numbers.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { playSound } from '@/lib/games/doodle-duel/sfx'
import { TELEGRAPH_COLORS, WIND_UP_SOUND, WindUp, getWindUp, windUpProgress } from '@/lib/games/doodle-duel/telegraph'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { Runtime } from './runtime'
import { WeaponModel } from './weapon-models'

const SEGMENTS = 64
const R_IN = 0.3
const R_OUT = 0.37
/** Largest side (m) of the weapon icon inside the ring. */
const ICON_SIZE = 0.4
/** Seconds the "now!" flash lasts after the release. */
const POP_S = 0.28

const ATTACK_START = new THREE.Color(TELEGRAPH_COLORS.attackStart)
const ATTACK_END = new THREE.Color(TELEGRAPH_COLORS.attackEnd)
const CALM = new THREE.Color(TELEGRAPH_COLORS.calm)
const SUPPORT = new THREE.Color(TELEGRAPH_COLORS.support)
/** Above 1 so the ring blooms. */
const GLOW = 2.4

/** Telegraph colour for a wind-up at progress p (attacks heat from orange to red). */
export function windUpColor(w: Pick<WindUp, 'tone' | 'weaponId'>, p: number, out: THREE.Color): THREE.Color {
  if (w.tone === 'attack') return out.copy(ATTACK_START).lerp(ATTACK_END, Math.max(0, Math.min(1, p)))
  return out.copy(getWeapon(w.weaponId).category === 'support' ? SUPPORT : CALM)
}

/** Reads the fighter's wind-up every frame into refs (no re-render), and its weapon id as state. */
export function useWindUp(rt: React.MutableRefObject<Runtime>, fighterId: string) {
  const ref = useRef<{ w: WindUp | null; p: number }>({ w: null, p: 0 })
  const [weaponId, setWeaponId] = useState<string | null>(null)
  useFrame(() => {
    const { state } = rt.current
    const w = getWindUp(state, fighterId)
    ref.current.w = w
    ref.current.p = w ? windUpProgress(w, state.time) : 0
    const id = w?.weaponId ?? null
    if (id !== weaponId) setWeaponId(id)
  })
  return { ref, weaponId }
}

export function WindUpTell({ rt, fighterId, height }: { rt: React.MutableRefObject<Runtime>; fighterId: string; height: number }) {
  const { ref, weaponId } = useWindUp(rt, fighterId)
  const camera = useThree((s) => s.camera)
  const root = useRef<THREE.Group>(null)
  const icon = useRef<THREE.Group>(null)
  const iconInner = useRef<THREE.Group>(null)
  const fillMat = useRef<THREE.MeshBasicMaterial>(null)
  const trackMat = useRef<THREE.MeshBasicMaterial>(null)
  const backMat = useRef<THREE.MeshBasicMaterial>(null)
  const popRef = useRef<THREE.Mesh>(null)
  const popMat = useRef<THREE.MeshBasicMaterial>(null)
  const fillGeo = useMemo(() => new THREE.RingGeometry(R_IN, R_OUT, SEGMENTS, 1, Math.PI / 2, Math.PI * 2), [])
  const tmp = useMemo(() => new THREE.Color(), [])
  const last = useRef<{ heldSince: number; tone: WindUp['tone']; releaseAt: number } | null>(null)
  const popAt = useRef(-1e9)
  const fitted = useRef<string | null>(null)
  const box = useMemo(() => new THREE.Box3(), [])
  const size = useMemo(() => new THREE.Vector3(), [])
  const center = useMemo(() => new THREE.Vector3(), [])
  const cued = useRef(-1)

  useEffect(() => () => fillGeo.dispose(), [fillGeo])

  useFrame(({ clock }, dt) => {
    const g = root.current
    if (!g) return
    const r = rt.current
    const f = getFighter(r.state, fighterId)
    const { w, p } = ref.current
    const t = clock.elapsedTime
    const still = r.reducedMotion

    // Released → a short "now!" flash (not when the wind-up was cancelled early, e.g. stunned).
    if (!w && last.current && r.state.time >= last.current.releaseAt - 50) {
      popAt.current = t
      tmp.copy(last.current.tone === 'attack' ? ATTACK_END : CALM)
      if (popMat.current) popMat.current.color.copy(tmp).multiplyScalar(GLOW)
    }
    if (w) {
      last.current = { heldSince: w.heldSince, tone: w.tone, releaseAt: w.releaseAt }
      // One whoosh per weapon (a gun's follow-up shots don't repeat it).
      if (w.tone === 'attack' && cued.current !== w.heldSince) {
        cued.current = w.heldSince
        playSound(WIND_UP_SOUND, { vol: 0.8, pan: f ? Math.max(-0.8, Math.min(0.8, f.body.x / 3)) : 0, jitter: false })
      }
    } else {
      last.current = null
    }

    const popK = (t - popAt.current) / POP_S
    const popping = popK >= 0 && popK < 1
    g.visible = !!f && f.hp > 0 && (!!w || popping)
    if (!g.visible || !f) return
    g.position.set(f.body.x, height + (still ? 0 : Math.sin(t * 2.2) * 0.06), f.body.z + 0.4)
    g.quaternion.copy(camera.quaternion)

    const ringVisible = !!w
    if (fillMat.current && trackMat.current) {
      if (w) windUpColor(w, p, tmp)
      fillMat.current.color.copy(tmp).multiplyScalar(GLOW)
      trackMat.current.color.copy(tmp).multiplyScalar(0.6)
      // Tinted (not black) backing, so dark weapons still read inside the ring.
      if (backMat.current) backMat.current.color.copy(tmp).multiplyScalar(0.55)
      fillGeo.setDrawRange(0, Math.floor(p * SEGMENTS) * 6)
    }
    // The last quarter pulses faster so "it's coming NOW" reads at a glance.
    const urgent = w && w.tone === 'attack' && p > 0.75
    const pulse = still || !w ? 1 : 1 + Math.sin(t * (urgent ? 26 : 9)) * (urgent ? 0.07 : 0.03)
    for (const c of g.children) if (c !== popRef.current) c.visible = ringVisible
    g.scale.setScalar(pulse)
    const ic = icon.current
    const inner = iconInner.current
    // `weaponId` is the model actually rendered (it lags the wind-up by one React render).
    if (ic && inner && w && w.weaponId === weaponId && fitted.current !== weaponId && inner.children.length > 0) {
      // Weapon models come in all sizes and pivots: centre each one and scale it to fit the ring.
      fitted.current = weaponId
      ic.scale.setScalar(1)
      inner.position.set(0, 0, 0)
      ic.updateWorldMatrix(true, true)
      box.setFromObject(inner)
      box.getSize(size)
      box.getCenter(center)
      ic.worldToLocal(center)
      inner.position.copy(center).multiplyScalar(-1)
      const big = Math.max(size.x, size.y, size.z) / Math.max(1e-3, g.scale.x)
      ic.scale.setScalar(big > 1e-3 ? ICON_SIZE / big : 1)
    }
    if (ic) ic.rotation.y = still ? 0 : ic.rotation.y + dt * 2.2

    if (popRef.current && popMat.current) {
      popRef.current.visible = popping
      if (popping) {
        popRef.current.scale.setScalar(still ? 1 : 1 + popK * 0.9)
        popMat.current.opacity = 0.9 * (1 - popK)
      }
    }
  })

  const w = weaponId ? getWeapon(weaponId) : null
  return (
    <group ref={root} visible={false}>
      {/* Tinted backing so the icon reads against any sky */}
      <mesh position={[0, 0, -0.02]}>
        <circleGeometry args={[R_IN, 32]} />
        <meshBasicMaterial ref={backMat} transparent opacity={0.4} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[R_IN, R_OUT, SEGMENTS]} />
        <meshBasicMaterial ref={trackMat} transparent opacity={0.35} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Mirrored so it fills clockwise from 12 o'clock */}
      <mesh geometry={fillGeo} scale={[-1, 1, 1]}>
        <meshBasicMaterial ref={fillMat} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <group ref={icon} position={[0, 0, 0.05]}>
        <group ref={iconInner}>{w && <WeaponModel weaponId={w.id} shieldRadius={w.shield?.radius} />}</group>
      </group>
      <mesh ref={popRef} visible={false}>
        <ringGeometry args={[R_IN, R_OUT + 0.04, SEGMENTS]} />
        <meshBasicMaterial ref={popMat} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}
