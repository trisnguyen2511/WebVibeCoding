'use client'
// Everything that flies: projectiles (with comet trails), summoned dragons,
// beams, and the red warning rings that show where an incoming attack will
// cross your shield plane — that is your cue to put the shield there.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { flyingShadow, nearCameraScale, readabilityFor } from '@/lib/games/doodle-duel/arena-readability'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import { predictCrossing } from '@/lib/games/doodle-duel/bot'
import { worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { activeShield, enemyOf, getFighter, predictCrossingAt, shieldPlaneFor } from '@/lib/games/doodle-duel/engine'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { Vec3 } from '@/lib/games/doodle-duel/vec'
import { WEB_STRAND, strandOpacity, strandPoints } from '@/lib/games/doodle-duel/web-shooter-fx'
import { softDotTexture } from './readability'
import { PLAYER_ID, Runtime } from './runtime'
import { HornetSwarm, LuckyCat, MoonRabbit, PaperDragon, Santa, WEAPON_COLOR, WeaponModel } from './weapon-models'

const TRAIL = 12
const SPINNING = new Set(['flip-flop', 'durian', 'chicken', 'dart', 'mam-tom'])
const FLY_SCALE: Record<string, number> = { 'thunder-hammer': 1, claws: 1.4, 'water-gun': 1.2, 'paper-dragon': 1.4, bow: 2, hornets: 0.8, 'mam-tom': 2.6 }
/** These spin flat (around their own up axis) instead of tumbling. */
const SPIN_FLAT = new Set(['non-la'])

/** Re-render a list only when the set of ids changes. */
function useIds<T extends { id: number }>(rt: React.MutableRefObject<Runtime>, pick: (r: Runtime) => T[]): number[] {
  const [ids, setIds] = useState<number[]>([])
  const last = useRef<number[]>([])
  useFrame(() => {
    const list = pick(rt.current)
    // Compare in place: no per-frame string / array allocation while the set is unchanged.
    const prev = last.current
    let same = prev.length === list.length
    for (let i = 0; same && i < list.length; i++) same = prev[i] === list[i].id
    if (!same) {
      const next = list.map((p) => p.id)
      last.current = next
      setIds(next)
    }
  })
  return ids
}

interface ProjectileLook {
  /** Dark halo opacity behind a projectile (reads on bright skies). */
  halo: number
  /** Glow brightness multiplier (reads on dark, busy backdrops). */
  glow: number
  /** Dark shadow dot (light floors) or a cast glow in the weapon colour (dark floors). */
  groundDot: 'shadow' | 'glow'
}

function ProjectileView({ rt, id, look }: { rt: React.MutableRefObject<Runtime>; id: number; look: ProjectileLook }) {
  const group = useRef<THREE.Group>(null)
  const glow = useRef<THREE.Sprite>(null)
  const halo = useRef<THREE.Sprite>(null)
  const ground = useRef<THREE.Mesh>(null)
  const groundMat = useRef<THREE.MeshBasicMaterial>(null)
  const dotTex = useMemo(() => softDotTexture(), [])
  const spin = useRef<THREE.Group>(null)
  const trail = useRef<THREE.InstancedMesh>(null)
  const history = useRef<THREE.Vector3[]>([])
  const p0 = rt.current.state.projectiles.find((p) => p.id === id)
  const weaponId = p0?.weaponId ?? 'dart'
  const kind = p0?.kind ?? 'missile'
  const laneWidth = p0?.laneWidth ?? 1
  const spark = !!p0?.spark
  // Aimed at you: a stronger trail, glow and ground dot so you can time the block.
  const incoming = p0?.targetId === PLAYER_ID
  const color = useMemo(() => new THREE.Color(WEAPON_COLOR[weaponId] ?? '#A78BFA').multiplyScalar(2.2), [weaponId])
  const glowColor = useMemo(() => color.clone().multiplyScalar(look.glow * (incoming ? 0.6 : 0.4)), [color, look.glow, incoming])
  const castColor = useMemo(() => color.clone().multiplyScalar(0.38), [color])
  const tmp = useMemo(() => new THREE.Object3D(), [])
  const lookAt = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, dt) => {
    const p = rt.current.state.projectiles.find((x) => x.id === id)
    const g = group.current
    if (!p || !g) return
    g.position.set(p.pos.x, p.pos.y, p.pos.z)
    if (kind === 'ground') {
      g.rotation.set(0, 0, 0)
    } else {
      g.lookAt(lookAt.set(p.pos.x - p.vel.x, p.pos.y - p.vel.y, p.pos.z - p.vel.z))
    }
    if (spin.current && SPINNING.has(weaponId)) spin.current.rotation.x -= dt * 14
    if (spin.current && SPIN_FLAT.has(weaponId)) spin.current.rotation.z += dt * 20
    // Shrink the model away right in front of the camera so it never fills the screen.
    const cp = rt.current.cam.pos
    const approaching = p.vel.x * (cp.x - p.pos.x) + p.vel.y * (cp.y - p.pos.y) + p.vel.z * (cp.z - p.pos.z) > 0
    const fit = nearCameraScale(worldToScreen(rt.current.cam, p.pos).depth, approaching)
    g.scale.setScalar(Math.max(0.001, fit))
    g.visible = fit > 0.01
    const cam = rt.current.cam.pos
    const camD = Math.hypot(p.pos.x - cam.x, p.pos.y - cam.y, p.pos.z - cam.z)
    // Fade the glow out right in front of your eyes so it never blinds you.
    const nearK = Math.max(0, Math.min(1, (camD - 0.9) / 1.6))
    const air = kind !== 'ground'
    const big = incoming ? 1 : 0.75
    if (glow.current) {
      glow.current.visible = air && nearK > 0
      glow.current.position.set(p.pos.x, p.pos.y, p.pos.z)
      glow.current.scale.setScalar(0.42 * big)
      glow.current.material.opacity = 0.7 * nearK
    }
    if (halo.current) {
      halo.current.visible = air && nearK > 0
      // Pushed a little away from the camera so it sits behind the model, not over it.
      const k = 0.35 / Math.max(0.001, camD)
      halo.current.position.set(p.pos.x + (p.pos.x - cam.x) * k, p.pos.y + (p.pos.y - cam.y) * k, p.pos.z + (p.pos.z - cam.z) * k)
      halo.current.scale.setScalar(0.8 * big)
      halo.current.material.opacity = look.halo * nearK
    }
    if (ground.current && groundMat.current) {
      ground.current.visible = air
      const sh = flyingShadow(p.pos.y)
      ground.current.position.set(p.pos.x, 0.03, p.pos.z)
      ground.current.scale.setScalar(sh.scale * big)
      groundMat.current.opacity = sh.opacity * (look.groundDot === 'glow' ? 0.8 : 1)
    }
    const h = history.current
    // Recycle the oldest trail point once the trail is full (no per-frame Vector3).
    const head = h.length >= TRAIL ? (h.pop() as THREE.Vector3) : new THREE.Vector3()
    h.unshift(head.set(p.pos.x, p.pos.y, p.pos.z))
    const m = trail.current
    if (m) {
      for (let i = 0; i < TRAIL; i++) {
        const q = h[Math.min(i, h.length - 1)]
        tmp.position.copy(q)
        // No trail right in front of your eyes; thinner close up.
        const d = Math.hypot(q.x - cam.x, q.y - cam.y, q.z - cam.z)
        const near = Math.max(0, Math.min(1, (d - 1.2) / 2))
        tmp.scale.setScalar(kind === 'ground' ? 0 : (1 - i / TRAIL) * (incoming ? 0.1 : 0.08) * near)
        tmp.updateMatrix()
        m.setMatrixAt(i, tmp.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      <group ref={group}>
        <group ref={spin} scale={FLY_SCALE[weaponId] ?? 2.2}>
          <WeaponModel weaponId={weaponId} variant="flying" laneWidth={laneWidth} spark={spark} />
        </group>
      </group>
      {/* Dark halo just behind it (separates it from bright skies) and an additive glow (from city lights). */}
      <sprite ref={halo} renderOrder={2} visible={false}>
        <spriteMaterial map={dotTex} color="#05030a" transparent opacity={look.halo} depthWrite={false} toneMapped={false} />
      </sprite>
      <sprite ref={glow} renderOrder={3} visible={false}>
        <spriteMaterial map={dotTex} color={glowColor} transparent opacity={0.7} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {/* Ground dot under it: shows the lane it travels and (by size) its height. */}
      <mesh ref={ground} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1} visible={false}>
        <planeGeometry args={[1, 1]} />
        {look.groundDot === 'glow' ? (
          <meshBasicMaterial ref={groundMat} map={dotTex} color={castColor} transparent opacity={0.5} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
        ) : (
          <meshBasicMaterial ref={groundMat} map={dotTex} color="#000000" transparent opacity={0.5} depthWrite={false} toneMapped={false} />
        )}
      </mesh>
      <instancedMesh ref={trail} args={[undefined, undefined, TRAIL]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={incoming ? 0.75 : 0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
      </instancedMesh>
    </>
  )
}

const UP_AXIS = new THREE.Vector3(0, 1, 0)

const STRAND_SLOTS = 4

interface StrandSlot {
  /** Projectile it follows (−1 = free). */
  id: number
  ownerId: string
  born: number
  /** Where the blob is (kept after it lands, so the strand fades out where it stuck). */
  end: Vec3
  seen: boolean
}

/**
 * Tơ Nhện Bắn Tay: a strand of web from the shooter's wrist to the blob — rippling as it pays out,
 * staying a moment after the blob sticks, then fading out. A small pool (no allocation per shot).
 */
function WebStrands({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])
  const seg = WEB_STRAND.points - 1
  const st = useMemo(
    () => ({
      slots: Array.from({ length: STRAND_SLOTS }, (): StrandSlot => ({ id: -1, ownerId: '', born: 0, end: { x: 0, y: 0, z: 0 }, seen: false })),
      pts: [] as Vec3[],
      o: new THREE.Object3D(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      d: new THREE.Vector3(),
    }),
    []
  )
  const mats = useMemo(() => Array.from({ length: STRAND_SLOTS }, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.7), toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })), [])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useFrame(() => {
    const r = rt.current
    const now = performance.now()
    const slots = st.slots
    for (const sl of slots) sl.seen = false
    for (const p of r.state.projectiles) {
      if (p.weaponId !== 'web-shooter') continue
      let sl = slots.find((x) => x.id === p.id)
      if (!sl) {
        // A free slot, or the oldest one.
        sl = slots.find((x) => x.id < 0) ?? slots.reduce((o, x) => (x.born < o.born ? x : o))
        sl.id = p.id
        sl.ownerId = p.ownerId
        sl.born = now
      }
      sl.seen = true
      sl.end.x = p.pos.x
      sl.end.y = p.pos.y
      sl.end.z = p.pos.z
    }
    for (let k = 0; k < slots.length; k++) {
      const sl = slots[k]
      const m = meshes.current[k]
      if (!m) continue
      if (sl.id < 0) {
        m.visible = false
        continue
      }
      const age = now - sl.born
      // In flight the strand stays solid; once the blob has stuck it fades out.
      const alpha = sl.seen ? Math.max(0.6, strandOpacity(age)) : strandOpacity(age)
      const owner = getFighter(r.state, sl.ownerId)
      const from = sl.ownerId === PLAYER_ID && r.wristOk ? r.wrist : owner?.hand
      if (!from || alpha <= 0) {
        if (!sl.seen) sl.id = -1
        m.visible = false
        continue
      }
      m.visible = true
      mats[k].opacity = 0.9 * alpha
      const pts = strandPoints(from, sl.end, age, st.pts)
      const o = st.o
      for (let i = 0; i < seg; i++) {
        st.a.set(pts[i].x, pts[i].y, pts[i].z)
        st.b.set(pts[i + 1].x, pts[i + 1].y, pts[i + 1].z)
        st.d.subVectors(st.b, st.a)
        const len = st.d.length()
        const rad = WEB_STRAND.radiusNear + (WEB_STRAND.radiusFar - WEB_STRAND.radiusNear) * (i / (seg - 1))
        o.position.addVectors(st.a, st.b).multiplyScalar(0.5)
        if (len > 1e-6) o.quaternion.setFromUnitVectors(UP_AXIS, st.d.multiplyScalar(1 / len))
        o.scale.set(rad, Math.max(1e-4, len), rad)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      {mats.map((mat, k) => (
        <instancedMesh
          key={k}
          ref={(el) => {
            meshes.current[k] = el
          }}
          args={[undefined, mat, seg]}
          frustumCulled={false}
          renderOrder={4}
          visible={false}
        >
          <cylinderGeometry args={[1, 1, 1, 5, 1, true]} />
        </instancedMesh>
      ))}
    </>
  )
}

function CreatureView({ rt, id }: { rt: React.MutableRefObject<Runtime>; id: number }) {
  const group = useRef<THREE.Group>(null)
  const hpBar = useRef<THREE.Mesh>(null)
  const c0 = rt.current.state.creatures.find((c) => c.id === id)
  const mine = c0?.ownerId === PLAYER_ID
  const weaponId = c0?.weaponId ?? 'paper-dragon'
  useFrame(() => {
    const { state } = rt.current
    const c = state.creatures.find((x) => x.id === id)
    const g = group.current
    if (!c || !g) return
    g.position.set(c.pos.x, c.pos.y, c.pos.z)
    const fit = nearCameraScale(worldToScreen(rt.current.cam, c.pos).depth, c.targetId === PLAYER_ID)
    g.scale.setScalar(Math.max(0.001, fit))
    g.visible = fit > 0.01
    const target = getFighter(state, c.targetId)
    if (target) g.lookAt(2 * c.pos.x - target.body.x, 2 * c.pos.y - target.body.y, 2 * c.pos.z - target.body.z)
    if (hpBar.current) hpBar.current.scale.x = Math.max(0.01, c.hp / c.maxHp)
  })
  return (
    <group ref={group}>
      {weaponId === 'hornets' ? <HornetSwarm scale={mine ? 3 : 4.5} /> : weaponId === 'lucky-cat' || weaponId === 'cat-fortune' ? <LuckyCat scale={(mine ? 1.5 : 3.4) * (weaponId === 'cat-fortune' ? 1.25 : 1)} /> : weaponId === 'tho-ngoc' ? <MoonRabbit scale={mine ? 1.6 : 3.6} /> : weaponId === 'ong-gia-noel' || weaponId === 'ong-gia-tuyet' ? <Santa scale={(mine ? 1.6 : 3.6) * (weaponId === 'ong-gia-tuyet' ? 1.2 : 1)} /> : <PaperDragon scale={mine ? 3 : 4} />}
      <mesh ref={hpBar} position={[0, 0.3, 0]}>
        <planeGeometry args={[0.5, 0.05]} />
        <meshBasicMaterial color={mine ? new THREE.Color(0.8, 0.5, 2.4) : new THREE.Color(2.6, 0.5, 0.4)} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Red rings where incoming attacks will cross your shield plane. */
function IncomingMarkers({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const MAX = 6
  const rings = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    const { state } = rt.current
    const me = getFighter(state, PLAYER_ID)
    let n = 0
    if (me) {
      const planeZ = me.body.z - DUEL_CONFIG.shield.holdDistance
      for (const p of state.projectiles) {
        if (p.targetId !== PLAYER_ID || n >= MAX) continue
        if (state.circle) {
          // Party circle: a shot can come from any seat — cross the plane square to its line.
          const plane = shieldPlaneFor(state, p)
          const hit = plane ? predictCrossingAt(p, plane.point, plane.normal) : null
          if (!plane || !hit || hit.t > 1.8) continue
          const ring = rings.current[n++]
          if (!ring) continue
          ring.visible = true
          ring.position.set(hit.pos.x, p.kind === 'ground' ? me.body.y - 0.42 : hit.pos.y, hit.pos.z)
          ring.rotation.set(0, Math.atan2(plane.normal.x, plane.normal.z), 0)
          const s = 0.1 + hit.t * 0.25
          ring.scale.setScalar(s * (rt.current.reducedMotion ? 1 : 1 + Math.sin(clock.elapsedTime * 20) * 0.08))
          continue
        }
        const cross = predictCrossing(p, planeZ)
        if (!cross || cross.t > 1.8) continue
        const ring = rings.current[n++]
        if (!ring) continue
        ring.visible = true
        const y = p.kind === 'ground' ? me.body.y - 0.42 : cross.y
        ring.position.set(cross.x, y, planeZ)
        ring.rotation.set(0, 0, 0)
        const s = 0.1 + cross.t * 0.25
        ring.scale.setScalar(s * (rt.current.reducedMotion ? 1 : 1 + Math.sin(clock.elapsedTime * 20) * 0.08))
      }
    }
    for (let i = n; i < MAX; i++) {
      const r = rings.current[i]
      if (r) r.visible = false
    }
  })
  return (
    <group>
      {Array.from({ length: MAX }, (_, i) => (
        <mesh key={i} ref={(m) => { rings.current[i] = m }} visible={false} renderOrder={10}>
          <ringGeometry args={[0.8, 1, 32]} />
          <meshBasicMaterial color={new THREE.Color(3, 0.4, 0.3)} toneMapped={false} transparent opacity={0.9} depthTest={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Laser-glasses beams of both fighters. */
function Beams({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const beams = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => {
    const { state } = rt.current
    state.fighters.forEach((f, i) => {
      const g = beams.current[i]
      if (!g) return
      const h = f.held
      const on = !!h && h.beamOn && getWeapon(h.weaponId).use === 'beam' && f.hp > 0
      g.visible = on
      if (!on || !h) return
      const o = h.beamOrigin
      const d = h.beamDir
      const enemy = enemyOf(state, f)
      let len = 14
      if (enemy) {
        const sh = activeShield(enemy)
        const toPlane = (z: number) => (z - o.z) / (d.z || 1e-6)
        if (sh && sh.weapon.shield) {
          const s = toPlane(enemy.hand.z)
          const pt = { x: o.x + d.x * s, y: o.y + d.y * s }
          if (s > 0 && Math.hypot(pt.x - enemy.hand.x, pt.y - enemy.hand.y) < sh.weapon.shield.radius) len = s
        }
        if (len === 14) {
          const s = toPlane(enemy.body.z)
          if (s > 0) len = Math.min(14, s)
        }
      }
      g.position.set(o.x, o.y, o.z)
      g.lookAt(o.x + d.x, o.y + d.y, o.z + d.z)
      g.scale.set(1 + Math.sin(clock.elapsedTime * 40) * 0.15, 1 + Math.sin(clock.elapsedTime * 40) * 0.15, len)
    })
  })
  return (
    <group>
      {[0, 1].map((i) => (
        <group key={i} ref={(g) => { beams.current[i] = g }} visible={false}>
          <mesh position={[0, 0, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.007, 0.007, 1, 8, 1, true]} />
            <meshBasicMaterial color={new THREE.Color(4, 0.8, 1)} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 1, 10, 1, true]} />
            <meshBasicMaterial color={new THREE.Color(2.5, 0.2, 0.4)} toneMapped={false} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 🎁 Hộp Quà Bí Ẩn: a bobbing gift mid-field with a glowing halo; blinks before it vanishes. */
function GiftBox({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const group = useRef<THREE.Group>(null)
  const box = useRef<THREE.Group>(null)
  const halo = useRef<THREE.Mesh>(null)
  const R = DUEL_CONFIG.gifts.radius
  useFrame(({ clock }) => {
    const g = group.current
    const gift = rt.current.state.gift
    if (!g) return
    g.visible = !!gift
    if (!gift) return
    const t = clock.elapsedTime
    const left = gift.expiresAt - rt.current.state.time
    const born = Math.min(1, (rt.current.state.time - gift.spawnedAt) / 350)
    g.position.set(gift.pos.x, gift.pos.y + Math.sin(t * 2.4) * 0.06, gift.pos.z)
    g.scale.setScalar(born * (1 + Math.sin(t * 6) * 0.04))
    if (box.current) box.current.rotation.set(Math.sin(t * 1.3) * 0.25, t * 1.6, 0)
    if (halo.current) {
      halo.current.rotation.z = t * 0.8
      const blink = left < 2500 ? (Math.sin(t * 22) > 0 ? 1 : 0.25) : 1
      ;(halo.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * blink
      halo.current.lookAt(0, gift.pos.y, 0)
    }
  })
  const s = R * 0.9
  return (
    <group ref={group} visible={false}>
      <group ref={box}>
        <mesh>
          <boxGeometry args={[s, s * 0.8, s]} />
          <meshStandardMaterial color="#DC2626" roughness={0.45} emissive="#7F1D1D" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, s * 0.45, 0]}>
          <boxGeometry args={[s * 1.08, s * 0.18, s * 1.08]} />
          <meshStandardMaterial color="#B91C1C" roughness={0.4} />
        </mesh>
        {[0, 1].map((i) => (
          <mesh key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
            <boxGeometry args={[s * 1.1, s * 0.96, s * 0.16]} />
            <meshStandardMaterial color="#FDE047" roughness={0.3} metalness={0.4} emissive="#CA8A04" emissiveIntensity={0.6} />
          </mesh>
        ))}
        {[-1, 1].map((k) => (
          <mesh key={k} position={[k * s * 0.18, s * 0.66, 0]} rotation={[0, 0, k * 0.7]}>
            <torusGeometry args={[s * 0.16, s * 0.05, 8, 16]} />
            <meshStandardMaterial color="#FDE047" roughness={0.3} metalness={0.4} emissive="#CA8A04" emissiveIntensity={0.6} />
          </mesh>
        ))}
      </group>
      <mesh ref={halo}>
        <ringGeometry args={[R * 0.95, R * 1.12, 40]} />
        <meshBasicMaterial color={new THREE.Color(2.6, 2.1, 0.4)} toneMapped={false} transparent opacity={0.55} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight color="#FDE047" intensity={1.2} distance={2.2} />
    </group>
  )
}

export function Projectiles({ rt, arena = 'rooftop' }: { rt: React.MutableRefObject<Runtime>; arena?: ArenaId }) {
  const projectileIds = useIds(rt, (r) => r.state.projectiles)
  const look = useMemo<ProjectileLook>(() => {
    const r = readabilityFor(arena)
    return { halo: r.projectileHalo, glow: r.projectileGlow, groundDot: r.groundDot }
  }, [arena])
  const creatureIds = useIds(rt, (r) => r.state.creatures)
  return (
    <group>
      {projectileIds.map((id) => (
        <ProjectileView key={id} rt={rt} id={id} look={look} />
      ))}
      {creatureIds.map((id) => (
        <CreatureView key={id} rt={rt} id={id} />
      ))}
      <WebStrands rt={rt} />
      <IncomingMarkers rt={rt} />
      <Beams rt={rt} />
      <GiftBox rt={rt} />
    </group>
  )
}
