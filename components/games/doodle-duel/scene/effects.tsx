'use client'
// Impact particles (sparks, chunks, drops, shards, smoke puffs, confetti) and
// shock rings, and the weather hazards: rain, wind-blown leaves and buzzing
// mosquitoes (swat them with your hand).

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ParticleShape } from '@/lib/games/doodle-duel/weapon-fx'
import { BURST_GRAVITY, BURST_LIFE, Burst, Runtime, pickColor, puffScale } from './runtime'

const SHAPES: readonly ParticleShape[] = ['spark', 'chunk', 'drop', 'shard', 'puff', 'confetti']
/** Instance budget per shape — kept modest for phones. */
const CAP: Record<ParticleShape, number> = { spark: 420, chunk: 160, drop: 160, shard: 160, puff: 80, confetti: 160 }
/** Colour boost per shape (sparks glow, solid bits stay close to their colour). */
const BOOST: Record<ParticleShape, number> = { spark: 2.4, chunk: 1, drop: 1.3, shard: 1.15, puff: 1, confetti: 1.2 }
const RINGS = 8
/** Bits that land rest on the floor instead of sinking through it. */
const FLOOR_Y = 0.012

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

type MeshMap = Record<ParticleShape, THREE.InstancedMesh | null>
type Counts = Record<ParticleShape, number>

/** Shrinks to nothing over the last `tail` fraction of a life. */
function fadeOut(k: number, tail: number): number {
  return k < 1 - tail ? 1 : Math.max(0, (1 - k) / tail)
}

export function Bursts({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const meshes = useRef<MeshMap>({ spark: null, chunk: null, drop: null, shard: null, puff: null, confetti: null })
  const rings = useRef<(THREE.Mesh | null)[]>([])
  const tmp = useMemo(() => new THREE.Object3D(), [])
  const col = useMemo(() => new THREE.Color(), [])
  const vel = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const used = useMemo<Counts>(() => ({ spark: 0, chunk: 0, drop: 0, shard: 0, puff: 0, confetti: 0 }), [])
  // Parsed colours, so each particle's colour string is only parsed once ever.
  const palette = useMemo(() => new Map<string, THREE.Color>(), [])

  const colorOf = (hex: string): THREE.Color => {
    let c = palette.get(hex)
    if (!c) {
      c = new THREE.Color(hex)
      palette.set(hex, c)
    }
    return c
  }

  const bind = (shape: ParticleShape) => (m: THREE.InstancedMesh | null) => {
    meshes.current[shape] = m
    if (m && !m.instanceColor) {
      // Allocate the colour buffer up front so the material compiles with instance colours.
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP[shape] * 3).fill(1), 3)
      m.count = 0
    }
  }

  /** Writes one burst's particles into its shape's instanced mesh. */
  const drawBurst = (b: Burst, now: number) => {
    const shape = b.shape ?? 'spark'
    const m = meshes.current[shape]
    if (!m || b.count <= 0) return
    const cap = CAP[shape]
    const age = (now - b.born) / 1000
    const k = age / (b.life ?? BURST_LIFE)
    const g = b.gravity ?? BURST_GRAVITY
    const sc = b.size * (b.scale ?? 1)
    const boost = BOOST[shape]
    const px = b.pos.x
    const py = b.pos.y
    const pz = b.pos.z
    for (let i = 0; i < b.count; i++) {
      const n = used[shape]
      if (n >= cap) break
      const s = b.id * 97 + i
      const th = hash(s) * Math.PI * 2
      const ph = Math.acos(2 * hash(s + 0.5) - 1)
      const sp = b.speed * (0.4 + hash(s + 0.9) * 0.8)
      const dx = Math.sin(ph) * Math.cos(th)
      const dy = Math.cos(ph)
      const dz = Math.sin(ph) * Math.sin(th)
      const h1 = hash(s + 1.3)
      const h2 = hash(s + 1.7)
      tmp.rotation.set(0, 0, 0)
      tmp.scale.setScalar(1)

      if (shape === 'spark') {
        tmp.position.set(px + dx * sp * age, py + dy * sp * age - g * age * age, pz + dz * sp * age)
        tmp.scale.setScalar((0.035 * (1 - k) + 0.004) * sc)
      } else if (shape === 'chunk' || shape === 'shard') {
        // Pops up a little, tumbles, then falls and rests on the floor.
        const vy = dy * 0.6 + 0.5
        const y = py + vy * sp * age - g * age * age
        const landed = y <= FLOOR_Y
        tmp.position.set(px + dx * sp * age, landed ? FLOOR_Y : y, pz + dz * sp * age)
        const spin = landed ? 0 : age
        const a = (shape === 'chunk' ? 0.045 : 0.04) * sc * (0.7 + h1 * 0.6) * fadeOut(k, 0.3)
        tmp.rotation.set(h1 * 6 + spin * (5 + h2 * 9), h2 * 6 + spin * 7, h1 * 3 + spin * (3 + h1 * 6))
        if (shape === 'chunk') tmp.scale.set(a, a * (0.6 + h2 * 0.6), a * (0.75 + h1 * 0.5))
        else tmp.scale.set(a * 0.55, a * 1.6, a * 0.55)
      } else if (shape === 'drop') {
        // Splashes up and out; stretched along its motion; flattens into a splat on the floor.
        const vy0 = dy * 0.6 + 0.55
        const y = py + vy0 * sp * age - g * age * age
        const r = 0.022 * sc * (0.75 + h1 * 0.5) * fadeOut(k, 0.25)
        if (y <= FLOOR_Y) {
          tmp.position.set(px + dx * sp * age, FLOOR_Y * 0.5, pz + dz * sp * age)
          tmp.scale.set(r * 1.7, r * 0.22, r * 1.7)
        } else {
          tmp.position.set(px + dx * sp * age, y, pz + dz * sp * age)
          vel.set(dx * sp, vy0 * sp - 2 * g * age, dz * sp)
          const speed = vel.length()
          if (speed > 1e-4) tmp.quaternion.setFromUnitVectors(up, vel.multiplyScalar(1 / speed))
          tmp.scale.set(r, r * (1 + Math.min(2.2, speed * 0.35)), r)
        }
      } else if (shape === 'puff') {
        // Drifts out, slowed by drag; rises (negative gravity); swells then shrinks away.
        const drift = (sp * (1 - Math.exp(-3 * age))) / 3
        tmp.position.set(px + dx * drift, Math.max(FLOOR_Y, py + dy * 0.6 * drift - g * age * age), pz + dz * drift)
        tmp.scale.setScalar(0.11 * sc * (0.7 + h1 * 0.6) * puffScale(k))
      } else {
        // Confetti: pops out, then flutters down at a gentle terminal speed, tumbling.
        const pop = (sp * (1 - Math.exp(-2.5 * age))) / 2.5
        const sway = Math.sin(age * 9 + h1 * 6) * 0.06 * sc
        const y = py + (dy * 0.5 + 0.55) * pop - g * 0.35 * age
        const landed = y <= FLOOR_Y
        tmp.position.set(px + dx * pop + (landed ? 0 : sway), landed ? FLOOR_Y : y, pz + dz * pop + (landed ? 0 : sway * 0.5))
        if (landed) tmp.rotation.set(-Math.PI / 2, 0, h2 * 6)
        else tmp.rotation.set(h1 * 6 + age * (5 + h2 * 8), h2 * 6 + age * 3, Math.sin(age * 10 + h1 * 6) * 0.8)
        tmp.scale.setScalar(0.055 * sc * (0.8 + h2 * 0.4) * fadeOut(k, 0.2))
      }

      tmp.updateMatrix()
      m.setMatrixAt(n, tmp.matrix)
      col.copy(colorOf(pickColor(b.colors, hash(s + 2.9), b.color))).multiplyScalar(boost)
      m.setColorAt(n, col)
      used[shape] = n + 1
    }
  }

  useFrame(() => {
    const r = rt.current
    const now = performance.now()
    // Drop finished bursts in place (no per-frame array allocation).
    const list = r.bursts
    let w = 0
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if ((now - b.born) / 1000 < (b.life ?? BURST_LIFE)) list[w++] = b
    }
    list.length = w

    for (let j = 0; j < SHAPES.length; j++) used[SHAPES[j]] = 0
    let ringN = 0
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.ring && ringN < RINGS) {
        const ring = rings.current[ringN++]
        if (ring) {
          const k = (now - b.born) / 1000 / (b.life ?? BURST_LIFE)
          ring.visible = true
          ring.position.set(b.pos.x, b.pos.y, b.pos.z)
          ring.scale.setScalar((0.1 + k * 1.4) * b.size * (b.scale ?? 1))
          const mat = ring.material as THREE.MeshBasicMaterial
          mat.opacity = 1 - k
          mat.color.copy(colorOf(b.color)).multiplyScalar(2.5)
        }
      }
      drawBurst(b, now)
    }

    for (let j = 0; j < SHAPES.length; j++) {
      const shape = SHAPES[j]
      const m = meshes.current[shape]
      if (!m) continue
      const n = used[shape]
      m.count = n
      m.visible = n > 0
      if (n > 0) {
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) m.instanceColor.needsUpdate = true
      }
    }
    for (let i = ringN; i < RINGS; i++) {
      const ring = rings.current[i]
      if (ring) ring.visible = false
    }
  })

  return (
    <group>
      <instancedMesh ref={bind('spark')} args={[undefined, undefined, CAP.spark]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={bind('chunk')} args={[undefined, undefined, CAP.chunk]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial flatShading roughness={0.75} />
      </instancedMesh>
      <instancedMesh ref={bind('drop')} args={[undefined, undefined, CAP.drop]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial toneMapped={false} transparent opacity={0.85} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={bind('shard')} args={[undefined, undefined, CAP.shard]} frustumCulled={false}>
        <tetrahedronGeometry args={[1, 0]} />
        <meshStandardMaterial flatShading roughness={0.3} metalness={0.1} />
      </instancedMesh>
      <instancedMesh ref={bind('puff')} args={[undefined, undefined, CAP.puff]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshBasicMaterial transparent opacity={0.45} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={bind('confetti')} args={[undefined, undefined, CAP.confetti]} frustumCulled={false}>
        <planeGeometry args={[1, 0.6]} />
        <meshBasicMaterial toneMapped={false} side={THREE.DoubleSide} />
      </instancedMesh>
      {Array.from({ length: RINGS }, (_, i) => (
        <mesh key={i} ref={(m) => { rings.current[i] = m }} visible={false}>
          <ringGeometry args={[0.85, 1, 40]} />
          <meshBasicMaterial transparent toneMapped={false} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
    </group>
  )
}

const DROPS = 700

function Rain({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const drops = useMemo(
    () => Array.from({ length: DROPS }, (_, i) => new THREE.Vector3((hash(i) - 0.5) * 12, hash(i + 0.3) * 7, 2 - hash(i + 0.7) * 16)),
    []
  )
  const tmp = useMemo(() => new THREE.Object3D(), [])
  const strength = useRef(0)
  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    const on = rt.current.state.hazard?.id === 'rain'
    strength.current += ((on ? 1 : 0) - strength.current) * Math.min(1, dt * 2)
    m.visible = strength.current > 0.02
    if (!m.visible) return
    const visibleCount = Math.floor(DROPS * strength.current)
    drops.forEach((d, i) => {
      d.y -= dt * 11
      d.x -= dt * 1.2
      if (d.y < 0) {
        d.y += 7
        d.x = (hash(i + d.z) - 0.5) * 12
      }
      tmp.position.copy(d)
      tmp.rotation.set(0, 0, 0.1)
      tmp.scale.set(1, i < visibleCount ? 1 : 0, 1)
      tmp.updateMatrix()
      m.setMatrixAt(i, tmp.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, DROPS]} frustumCulled={false}>
      <boxGeometry args={[0.008, 0.32, 0.008]} />
      <meshBasicMaterial color="#c7d2fe" transparent opacity={0.55} depthWrite={false} />
    </instancedMesh>
  )
}

const LEAVES = 70

function Wind({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const leaves = useMemo(
    () => Array.from({ length: LEAVES }, (_, i) => ({ p: new THREE.Vector3((hash(i) - 0.5) * 12, 0.2 + hash(i + 1) * 3.5, 1 - hash(i + 2) * 13), r: hash(i + 3) * 6 })),
    []
  )
  const tmp = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    const { state } = rt.current
    const on = state.hazard?.id === 'wind'
    m.visible = on
    if (!on) return
    const dir = state.windDir || 1
    leaves.forEach((l, i) => {
      l.p.x += dir * dt * (5 + hash(i) * 3)
      l.p.y += Math.sin(performance.now() / 300 + i) * dt * 0.6
      l.r += dt * 6
      if (Math.abs(l.p.x) > 7) l.p.x = -dir * 7
      tmp.position.copy(l.p)
      tmp.rotation.set(l.r, l.r * 0.7, l.r * 0.3)
      tmp.updateMatrix()
      m.setMatrixAt(i, tmp.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, LEAVES]} frustumCulled={false}>
      <planeGeometry args={[0.12, 0.07]} />
      <meshStandardMaterial color="#84cc16" side={THREE.DoubleSide} />
    </instancedMesh>
  )
}

const MOSQ = 10

function Mosquitoes({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const groups = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => {
    const list = rt.current.mosquitoes
    for (let i = 0; i < MOSQ; i++) {
      const g = groups.current[i]
      if (!g) continue
      const mq = list[i]
      g.visible = !!mq
      if (!mq) continue
      g.position.set(mq.pos.x, mq.pos.y, mq.pos.z)
      const wings = g.children[1]
      if (wings) wings.rotation.z = Math.sin(clock.elapsedTime * 80 + mq.phase) * 0.6
    }
  })
  return (
    <group>
      {Array.from({ length: MOSQ }, (_, i) => (
        <group key={i} ref={(g) => { groups.current[i] = g }} visible={false}>
          <mesh scale={[0.5, 0.5, 1.4]}>
            <sphereGeometry args={[0.018, 8, 6]} />
            <meshStandardMaterial color="#0a0a0a" />
          </mesh>
          <group>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.018, 0.008, 0]} rotation={[0, 0, s * 0.4]}>
                <planeGeometry args={[0.03, 0.012]} />
                <meshBasicMaterial color="#e4e4e7" transparent opacity={0.6} side={THREE.DoubleSide} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  )
}

export function Weather({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  return (
    <group>
      <Rain rt={rt} />
      <Wind rt={rt} />
      <Mosquitoes rt={rt} />
    </group>
  )
}
