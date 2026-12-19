'use client'
// Impact sparks / shock rings, and the weather hazards: rain, wind-blown
// leaves and buzzing mosquitoes (swat them with your hand).

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Runtime } from './runtime'

const SPARKS = 420
const SPARK_LIFE = 0.75
const RINGS = 8

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

export function Bursts({ rt }: { rt: React.MutableRefObject<Runtime> }) {
  const sparks = useRef<THREE.InstancedMesh>(null)
  const rings = useRef<(THREE.Mesh | null)[]>([])
  const tmp = useMemo(() => new THREE.Object3D(), [])
  const col = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const r = rt.current
    const now = performance.now()
    r.bursts = r.bursts.filter((b) => (now - b.born) / 1000 < SPARK_LIFE)
    const m = sparks.current
    if (!m) return
    let n = 0
    let ringN = 0
    for (const b of r.bursts) {
      const age = (now - b.born) / 1000
      const k = age / SPARK_LIFE
      if (b.ring) {
        const ring = rings.current[ringN++]
        if (ring) {
          ring.visible = true
          ring.position.set(b.pos.x, b.pos.y, b.pos.z)
          ring.scale.setScalar((0.1 + k * 1.4) * b.size)
          const mat = ring.material as THREE.MeshBasicMaterial
          mat.opacity = 1 - k
          mat.color.set(b.color).multiplyScalar(2.5)
        }
      }
      col.set(b.color).multiplyScalar(2.4)
      for (let i = 0; i < b.count && n < SPARKS; i++) {
        const s = b.id * 97 + i
        const th = hash(s) * Math.PI * 2
        const ph = Math.acos(2 * hash(s + 0.5) - 1)
        const sp = b.speed * (0.4 + hash(s + 0.9) * 0.8)
        tmp.position.set(
          b.pos.x + Math.sin(ph) * Math.cos(th) * sp * age,
          b.pos.y + Math.cos(ph) * sp * age - 4 * age * age,
          b.pos.z + Math.sin(ph) * Math.sin(th) * sp * age
        )
        tmp.scale.setScalar((0.035 * (1 - k) + 0.004) * b.size)
        tmp.updateMatrix()
        m.setMatrixAt(n, tmp.matrix)
        m.setColorAt(n, col)
        n++
      }
    }
    for (let i = n; i < SPARKS; i++) {
      tmp.position.set(0, -100, 0)
      tmp.scale.setScalar(0)
      tmp.updateMatrix()
      m.setMatrixAt(i, tmp.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    for (let i = ringN; i < RINGS; i++) {
      const ring = rings.current[i]
      if (ring) ring.visible = false
    }
  })

  return (
    <group>
      <instancedMesh ref={sparks} args={[undefined, undefined, SPARKS]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial toneMapped={false} />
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
