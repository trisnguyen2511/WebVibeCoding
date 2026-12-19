'use client'
// Everything that flies: projectiles (with comet trails), summoned dragons,
// beams, and the red warning rings that show where an incoming attack will
// cross your shield plane — that is your cue to put the shield there.

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { predictCrossing } from '@/lib/games/doodle-duel/bot'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { activeShield, enemyOf, getFighter } from '@/lib/games/doodle-duel/engine'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { PLAYER_ID, Runtime } from './runtime'
import { HornetSwarm, PaperDragon, WEAPON_COLOR, WeaponModel } from './weapon-models'

const TRAIL = 12
const SPINNING = new Set(['flip-flop', 'durian', 'chicken', 'dart', 'mam-tom'])
const FLY_SCALE: Record<string, number> = { 'thunder-hammer': 1, claws: 1.4, 'water-gun': 1.2, 'paper-dragon': 1.4, bow: 2, hornets: 0.8, 'mam-tom': 2.6 }
/** These spin flat (around their own up axis) instead of tumbling. */
const SPIN_FLAT = new Set(['non-la'])

/** Re-render a list only when the set of ids changes. */
function useIds<T extends { id: number }>(rt: React.MutableRefObject<Runtime>, pick: (r: Runtime) => T[]): number[] {
  const [ids, setIds] = useState<number[]>([])
  const key = useRef('')
  useFrame(() => {
    const list = pick(rt.current)
    const k = list.map((p) => p.id).join(',')
    if (k !== key.current) {
      key.current = k
      setIds(list.map((p) => p.id))
    }
  })
  return ids
}

function ProjectileView({ rt, id }: { rt: React.MutableRefObject<Runtime>; id: number }) {
  const group = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const trail = useRef<THREE.InstancedMesh>(null)
  const history = useRef<THREE.Vector3[]>([])
  const p0 = rt.current.state.projectiles.find((p) => p.id === id)
  const weaponId = p0?.weaponId ?? 'dart'
  const kind = p0?.kind ?? 'missile'
  const laneWidth = p0?.laneWidth ?? 1
  const spark = !!p0?.spark
  const color = useMemo(() => new THREE.Color(WEAPON_COLOR[weaponId] ?? '#A78BFA').multiplyScalar(2.2), [weaponId])
  const tmp = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, dt) => {
    const p = rt.current.state.projectiles.find((x) => x.id === id)
    const g = group.current
    if (!p || !g) return
    g.position.set(p.pos.x, p.pos.y, p.pos.z)
    if (kind === 'ground') {
      g.rotation.set(0, 0, 0)
    } else {
      const look = new THREE.Vector3(p.pos.x - p.vel.x, p.pos.y - p.vel.y, p.pos.z - p.vel.z)
      g.lookAt(look)
    }
    if (spin.current && SPINNING.has(weaponId)) spin.current.rotation.x -= dt * 14
    if (spin.current && SPIN_FLAT.has(weaponId)) spin.current.rotation.z += dt * 20
    const h = history.current
    h.unshift(new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z))
    if (h.length > TRAIL) h.pop()
    const m = trail.current
    if (m) {
      const cam = rt.current.cam.pos
      for (let i = 0; i < TRAIL; i++) {
        const q = h[Math.min(i, h.length - 1)]
        tmp.position.copy(q)
        // No trail right in front of your eyes; thinner close up.
        const d = Math.hypot(q.x - cam.x, q.y - cam.y, q.z - cam.z)
        const near = Math.max(0, Math.min(1, (d - 1.2) / 2))
        tmp.scale.setScalar(kind === 'ground' ? 0 : (1 - i / TRAIL) * 0.08 * near)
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
      <instancedMesh ref={trail} args={[undefined, undefined, TRAIL]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
      </instancedMesh>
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
    const target = getFighter(state, c.targetId)
    if (target) g.lookAt(2 * c.pos.x - target.body.x, 2 * c.pos.y - target.body.y, 2 * c.pos.z - target.body.z)
    if (hpBar.current) hpBar.current.scale.x = Math.max(0.01, c.hp / c.maxHp)
  })
  return (
    <group ref={group}>
      {weaponId === 'hornets' ? <HornetSwarm scale={mine ? 3 : 4.5} /> : <PaperDragon scale={mine ? 3 : 4} />}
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
        const cross = predictCrossing(p, planeZ)
        if (!cross || cross.t > 1.8) continue
        const ring = rings.current[n++]
        if (!ring) continue
        ring.visible = true
        const y = p.kind === 'ground' ? me.body.y - 0.42 : cross.y
        ring.position.set(cross.x, y, planeZ)
        const s = 0.1 + cross.t * 0.25
        ring.scale.setScalar(s * (1 + Math.sin(clock.elapsedTime * 20) * 0.08))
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

export function Projectiles({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const projectileIds = useIds(rt, (r) => r.state.projectiles)
  const creatureIds = useIds(rt, (r) => r.state.creatures)
  return (
    <group>
      {projectileIds.map((id) => (
        <ProjectileView key={id} rt={rt} id={id} />
      ))}
      {creatureIds.map((id) => (
        <CreatureView key={id} rt={rt} id={id} />
      ))}
      <IncomingMarkers rt={rt} />
      <Beams rt={rt} />
    </group>
  )
}
