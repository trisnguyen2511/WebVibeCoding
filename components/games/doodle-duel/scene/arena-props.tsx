'use client'
// Set dressing for the extra arenas: Chợ Đêm, Bãi Biển Vũng Tàu, Đồi Thông Đà Lạt, Đêm Noel, Sân Trường, Phố Tết, Đêm Rằm.
// Procedural, low-poly, instanced where there are many copies.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ARENA_X, BACK_Z, Lantern, LightString, Plant, Skyline, Stool, seeded } from './arena'
import { StarLantern } from './weapon-models'

// ── Chợ Đêm ──────────────────────────────────────────────────

function Stall({ position, side, awning, sign }: { position: [number, number, number]; side: 1 | -1 | 0; awning: string; sign: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, side === 1 ? -Math.PI / 2 : side === -1 ? Math.PI / 2 : 0, 0]}>
      {/* poles */}
      {[-0.9, 0.9].flatMap((x) =>
        [0, 1.1].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 1.1, z]}>
            <cylinderGeometry args={[0.03, 0.03, 2.2, 6]} />
            <meshStandardMaterial color="#a1a1aa" metalness={0.6} roughness={0.4} />
          </mesh>
        ))
      )}
      {/* striped awning */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[-0.75 + i * 0.3, 2.25, 0.55]} rotation={[0.28, 0, 0]}>
          <boxGeometry args={[0.3, 0.04, 1.4]} />
          <meshStandardMaterial color={i % 2 ? '#fafafa' : awning} roughness={0.7} />
        </mesh>
      ))}
      {/* counter + goods */}
      <mesh position={[0, 0.45, 1.05]}>
        <boxGeometry args={[1.9, 0.9, 0.5]} />
        <meshStandardMaterial color="#7c2d12" roughness={0.8} />
      </mesh>
      {[-0.6, -0.2, 0.2, 0.6].map((x, i) => (
        <mesh key={x} position={[x, 0.98, 1.05]}>
          <sphereGeometry args={[0.12, 10, 8]} />
          <meshStandardMaterial color={['#f97316', '#facc15', '#22c55e', '#ef4444'][i]} roughness={0.5} />
        </mesh>
      ))}
      {/* hanging bulb + neon sign */}
      <mesh position={[0, 1.95, 0.9]}>
        <sphereGeometry args={[0.07, 10, 8]} />
        <meshBasicMaterial color={new THREE.Color(2.4, 1.8, 1)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.62, 0.05]}>
        <boxGeometry args={[1.4, 0.32, 0.06]} />
        <meshBasicMaterial color={new THREE.Color(...sign)} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 1.7, 1.2]} color="#ffcf8a" intensity={2.2} distance={3.5} decay={1.8} />
    </group>
  )
}

/** A neon gate over the market street, behind the opponent. */
function NeonArch() {
  const ref = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.color.setRGB(2.4, 0.5 + Math.sin(clock.elapsedTime * 2) * 0.3, 1.6)
  })
  return (
    <group position={[0, 0, BACK_Z - 0.8]}>
      {[-3.2, 3.2].map((x) => (
        <mesh key={x} position={[x, 2, 0]}>
          <boxGeometry args={[0.18, 4, 0.18]} />
          <meshStandardMaterial color="#27272a" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 4, 0]} rotation={[0, 0, 0]}>
        <torusGeometry args={[3.2, 0.06, 8, 48, Math.PI]} />
        <meshBasicMaterial ref={ref} color={new THREE.Color(2.4, 0.5, 1.6)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.15, 0]}>
        <boxGeometry args={[3.4, 0.55, 0.08]} />
        <meshBasicMaterial color={new THREE.Color(0.4, 2.0, 2.4)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.15, 0.05]}>
        <boxGeometry args={[3.1, 0.38, 0.06]} />
        <meshBasicMaterial color="#0b1030" />
      </mesh>
      {[-1.1, -0.4, 0.3, 1.0].map((x, i) => (
        <mesh key={x} position={[x, 4.15, 0.09]}>
          <boxGeometry args={[0.42, 0.18, 0.02]} />
          <meshBasicMaterial color={new THREE.Color(...([[2.4, 1.6, 0.3], [2.4, 0.4, 0.6], [0.4, 2.4, 1.2], [2.4, 1.6, 0.3]][i] as [number, number, number]))} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

export function NightMarket() {
  const stalls: { z: number; side: 1 | -1; awning: string; sign: [number, number, number] }[] = [
    { z: -1.5, side: -1, awning: '#dc2626', sign: [2.4, 0.4, 1.2] },
    { z: -5.5, side: -1, awning: '#2563eb', sign: [0.4, 1.8, 2.4] },
    { z: -10, side: -1, awning: '#16a34a', sign: [2.4, 1.6, 0.3] },
    { z: -3.5, side: 1, awning: '#eab308', sign: [1.6, 0.4, 2.4] },
    { z: -8, side: 1, awning: '#db2777', sign: [0.4, 2.4, 1] },
    { z: -12, side: 1, awning: '#ea580c', sign: [2.4, 0.8, 0.4] },
  ]
  return (
    <group>
      <Skyline />
      {/* painted road markings */}
      {[-0.06, 0.06].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[ARENA_X - 0.6 + x, 0.005, -5]}>
          <planeGeometry args={[0.05, 18]} />
          <meshStandardMaterial color="#facc15" roughness={0.6} />
        </mesh>
      ))}
      {stalls.map((st) => (
        <Stall key={`${st.side}${st.z}`} position={[st.side * (ARENA_X - 0.4), 0, st.z]} side={st.side} awning={st.awning} sign={st.sign} />
      ))}
      {/* the row of stalls behind the opponent — what you actually see in portrait */}
      {[
        { x: -4.6, awning: '#dc2626', sign: [2.4, 0.5, 0.3] as [number, number, number] },
        { x: -2.3, awning: '#0891b2', sign: [0.3, 2.2, 2.4] as [number, number, number] },
        { x: 0, awning: '#eab308', sign: [2.4, 1.9, 0.4] as [number, number, number] },
        { x: 2.3, awning: '#c026d3', sign: [2.2, 0.4, 2.4] as [number, number, number] },
        { x: 4.6, awning: '#16a34a', sign: [0.5, 2.4, 0.8] as [number, number, number] },
      ].map((st) => (
        <Stall key={`back${st.x}`} position={[st.x, 0, BACK_Z - 2.6]} side={0} awning={st.awning} sign={st.sign} />
      ))}
      <NeonArch />
      <Stool position={[-3.4, 0, -2.2]} rot={0.3} />
      <Stool position={[-3.2, 0, -6.4]} rot={-0.4} />
      <Stool position={[3.4, 0, -4.2]} rot={0.8} />
      <Stool position={[3.1, 0, -8.8]} rot={0.1} />
      <LightString z={-2.5} y={3.4} sag={0.5} colors={['#fde68a', '#fca5a5', '#fde68a']} />
      <LightString z={-5} y={3.5} sag={0.6} colors={['#fca5a5', '#fde68a', '#f0abfc']} />
      <LightString z={-7.5} y={3.4} sag={0.5} colors={['#fde68a', '#a5f3fc', '#fca5a5']} />
      <LightString z={-11} y={3.6} sag={0.6} colors={['#fca5a5', '#fde68a']} />
      {[-3, -1.5, 1.5, 3].flatMap((x, i) => [
        <Lantern key={`a${x}`} position={[x, 3.3, -5]} phase={i * 1.3} />,
        <Lantern key={`b${x}`} position={[x * 0.8, 3.4, -2.5]} phase={i * 0.7 + 2} />,
      ])}
    </group>
  )
}

// ── Bãi Biển Vũng Tàu ────────────────────────────────────────

function Sea() {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const foam = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (foam.current) {
      foam.current.position.z = BACK_Z - 3 + Math.sin(t * 0.6) * 0.6
      const m = foam.current.material as THREE.MeshBasicMaterial
      m.opacity = 0.55 + Math.sin(t * 0.6 + 1) * 0.25
    }
  })
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, BACK_Z - 3 - 150]}>
        <planeGeometry args={[400, 300]} />
        <meshStandardMaterial ref={mat} color="#1d74b8" roughness={0.12} metalness={0.35} />
      </mesh>
      <mesh ref={foam} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, BACK_Z - 3]}>
        <planeGeometry args={[400, 1.2]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.6} />
      </mesh>
      {/* wet sand strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, BACK_Z - 1.6]}>
        <planeGeometry args={[400, 2.4]} />
        <meshStandardMaterial color="#b08a55" roughness={0.4} />
      </mesh>
      {/* far islands + the hill with the lighthouse */}
      {[
        [-60, -140, 30, 8],
        [-20, -170, 18, 5],
        [55, -150, 40, 11],
      ].map(([x, z, r, h], i) => (
        <mesh key={i} position={[x, 0, z]} scale={[1, h / r, 0.6]}>
          <sphereGeometry args={[r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#4f7a6a" roughness={1} />
        </mesh>
      ))}
      <mesh position={[49, 13, -148]}>
        <cylinderGeometry args={[0.8, 1.1, 6, 10]} />
        <meshStandardMaterial color="#fafafa" />
      </mesh>
      <mesh position={[49, 16.4, -148]}>
        <sphereGeometry args={[0.9, 10, 8]} />
        <meshBasicMaterial color={new THREE.Color(2.4, 1.2, 0.6)} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Palm({ position, lean = 0.25, rot = 0, height = 5 }: { position: [number, number, number]; lean?: number; rot?: number; height?: number }) {
  const segs = 7
  const parts = useMemo(() => {
    const out: { p: [number, number, number]; r: number }[] = []
    for (let i = 0; i < segs; i++) {
      const t = i / segs
      out.push({ p: [Math.sin(t * 1.4) * lean * height * 0.5, (i + 0.5) * (height / segs), 0], r: -Math.cos(t * 1.4) * lean * 0.9 })
    }
    return out
  }, [lean, height])
  const top = parts[parts.length - 1].p
  const leafRef = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (leafRef.current) leafRef.current.rotation.y = rot + Math.sin(clock.elapsedTime * 0.8 + position[0]) * 0.06
  })
  return (
    <group position={position} rotation={[0, rot, 0]}>
      {parts.map((s, i) => (
        <mesh key={i} position={s.p} rotation={[0, 0, s.r]}>
          <cylinderGeometry args={[0.13 - i * 0.008, 0.16 - i * 0.008, height / segs + 0.04, 8]} />
          <meshStandardMaterial color={i % 2 ? '#8b6a43' : '#7a5c38'} roughness={0.9} />
        </mesh>
      ))}
      <group ref={leafRef} position={[top[0], top[1] + 0.3, top[2]]}>
        {Array.from({ length: 8 }, (_, i) => (
          <group key={i} rotation={[0, (i / 8) * Math.PI * 2, 0]}>
            <mesh position={[0.95, -0.25, 0]} rotation={[0, 0, -0.5 - (i % 2) * 0.25]} scale={[1, 0.08, 0.32]}>
              <sphereGeometry args={[1, 10, 6]} />
              <meshStandardMaterial color={i % 2 ? '#2f8f3f' : '#3fa34d'} roughness={0.7} />
            </mesh>
          </group>
        ))}
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[Math.cos(i * 2.1) * 0.18, -0.25, Math.sin(i * 2.1) * 0.18]}>
            <sphereGeometry args={[0.14, 10, 8]} />
            <meshStandardMaterial color="#5b3b1a" roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Umbrella({ position, colors }: { position: [number, number, number]; colors: [string, string] }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 2.2, 6]} />
        <meshStandardMaterial color="#e4e4e7" />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[0, 2.15, 0]} rotation={[0, (i / 8) * Math.PI * 2, 0]}>
          <coneGeometry args={[1.1, 0.45, 8, 1, true, 0, Math.PI / 4]} />
          <meshStandardMaterial color={colors[i % 2]} side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0.4]} position={[0.5, 0.01, 0.4]}>
        <planeGeometry args={[0.7, 1.5]} />
        <meshStandardMaterial color={colors[0]} roughness={0.9} />
      </mesh>
    </group>
  )
}

function Gulls() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime
    g.children.forEach((c, i) => {
      const a = t * 0.25 + i * 2.1
      c.position.set(Math.cos(a) * (10 + i * 3), 9 + Math.sin(t + i) * 0.6, -26 + Math.sin(a) * 6)
      c.rotation.y = -a
      c.scale.y = 0.6 + Math.abs(Math.sin(t * 6 + i)) * 0.6
    })
  })
  return (
    <group ref={ref}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <coneGeometry args={[0.35, 0.08, 3]} />
          <meshBasicMaterial color="#f4f4f5" />
        </mesh>
      ))}
    </group>
  )
}

export function Beach() {
  return (
    <group>
      <Sea />
      <Palm position={[-4.8, 0, -11.5]} lean={0.3} rot={0.4} height={5.5} />
      <Palm position={[5, 0, -10]} lean={0.35} rot={2.6} height={5} />
      <Palm position={[-5.6, 0, -4]} lean={0.25} rot={-0.2} height={4.6} />
      <Palm position={[5.8, 0, -2]} lean={0.3} rot={3.4} height={5.2} />
      <Palm position={[-9, 0, -16]} lean={0.2} rot={1} height={6} />
      <Palm position={[10, 0, -15]} lean={0.25} rot={2} height={6.4} />
      <Umbrella position={[-3.6, 0, -7.5]} colors={['#ef4444', '#fafafa']} />
      <Umbrella position={[3.8, 0, -5]} colors={['#2563eb', '#fde047']} />
      <Umbrella position={[-4.2, 0, -1]} colors={['#16a34a', '#fafafa']} />
      {/* sandcastle */}
      <group position={[2.6, 0, -11.2]}>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[0.7, 0.4, 0.5]} />
          <meshStandardMaterial color="#d2ad73" roughness={1} />
        </mesh>
        {[-0.3, 0.3].map((x) => (
          <mesh key={x} position={[x, 0.55, 0]}>
            <coneGeometry args={[0.15, 0.4, 8]} />
            <meshStandardMaterial color="#c9a26a" roughness={1} />
          </mesh>
        ))}
      </group>
      <Gulls />
    </group>
  )
}

// ── Đồi Thông Đà Lạt ─────────────────────────────────────────

function PineForest() {
  const trunks = useRef<THREE.InstancedMesh>(null)
  const leaves = useRef<THREE.InstancedMesh>(null)
  const trees = useMemo(() => {
    const rnd = seeded(21)
    const out: { x: number; z: number; h: number }[] = []
    // Near rows on both sides, then rings further away up the hills.
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1
      out.push({ x: side * (ARENA_X + 1 + rnd() * 3), z: 2 - i * 1.3 - rnd(), h: 4 + rnd() * 3 })
    }
    for (let i = 0; i < 70; i++) {
      const a = -Math.PI / 2 + (rnd() - 0.5) * Math.PI * 1.5
      const d = 16 + rnd() * 40
      out.push({ x: Math.cos(a) * d, z: Math.sin(a) * d - 6, h: 5 + rnd() * 5 })
    }
    return out
  }, [])
  useEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const col = new THREE.Color()
    trees.forEach((t, i) => {
      trunks.current?.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, t.h * 0.2, t.z), q, new THREE.Vector3(1, t.h * 0.4, 1)))
      for (let k = 0; k < 3; k++) {
        const s = (1.25 - k * 0.3) * (t.h / 6)
        leaves.current?.setMatrixAt(i * 3 + k, m.compose(new THREE.Vector3(t.x, t.h * (0.38 + k * 0.2), t.z), q, new THREE.Vector3(s, s * 1.1, s)))
        leaves.current?.setColorAt(i * 3 + k, col.set(k === 2 ? '#2f5d3a' : (i + k) % 2 ? '#264d31' : '#1f4229'))
      }
    })
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true
    if (leaves.current) {
      leaves.current.instanceMatrix.needsUpdate = true
      if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true
    }
  }, [trees])
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.12, 0.18, 1, 6]} />
        <meshStandardMaterial color="#4a3426" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[undefined, undefined, trees.length * 3]}>
        <coneGeometry args={[1.3, 2, 7]} />
        <meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>
    </group>
  )
}

function Hills() {
  return (
    <group>
      {[
        [-40, -70, 38, 14, '#3f5a45'],
        [25, -85, 48, 18, '#4a6550'],
        [-5, -110, 60, 22, '#5e7563'],
        [60, -60, 30, 10, '#3a543f'],
      ].map(([x, z, r, h, c], i) => (
        <mesh key={i} position={[x as number, -1, z as number]} scale={[1, (h as number) / (r as number), 0.8]}>
          <sphereGeometry args={[r as number, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={c as string} roughness={1} />
        </mesh>
      ))}
      {/* the grassy ground around the deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -20]}>
        <planeGeometry args={[200, 120]} />
        <meshStandardMaterial color="#4b6b3c" roughness={1} />
      </mesh>
    </group>
  )
}

function Railing() {
  const posts: [number, number][] = []
  for (let z = 2; z >= BACK_Z; z -= 1.5) {
    posts.push([-ARENA_X, z], [ARENA_X, z])
  }
  for (let x = -ARENA_X; x <= ARENA_X; x += 1.375) posts.push([x, BACK_Z])
  return (
    <group>
      {posts.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.5, z]}>
          <boxGeometry args={[0.1, 1, 0.1]} />
          <meshStandardMaterial color="#6b4a2f" roughness={0.9} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * ARENA_X, 0.98, (2 + BACK_Z) / 2]}>
          <boxGeometry args={[0.12, 0.08, 2 - BACK_Z]} />
          <meshStandardMaterial color="#7c5637" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.98, BACK_Z]}>
        <boxGeometry args={[ARENA_X * 2, 0.08, 0.12]} />
        <meshStandardMaterial color="#7c5637" roughness={0.8} />
      </mesh>
    </group>
  )
}

function Hydrangeas() {
  const bushes = useMemo(() => {
    const rnd = seeded(31)
    const cols = ['#93c5fd', '#c4b5fd', '#f9a8d4', '#a5b4fc']
    return Array.from({ length: 10 }, (_, i) => ({
      p: [(i % 2 ? 1 : -1) * (ARENA_X + 0.6), 0.35, 1 - i * 1.4] as [number, number, number],
      c: cols[Math.floor(rnd() * cols.length)],
    }))
  }, [])
  return (
    <group>
      {bushes.map((b, i) => (
        <group key={i} position={b.p}>
          <mesh>
            <icosahedronGeometry args={[0.42, 0]} />
            <meshStandardMaterial color="#2f5d3a" flatShading roughness={0.9} />
          </mesh>
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} position={[Math.cos(k * 1.6) * 0.25, 0.25 + (k % 2) * 0.08, Math.sin(k * 1.6) * 0.25]}>
              <icosahedronGeometry args={[0.16, 1]} />
              <meshStandardMaterial color={b.c} roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function MistBand() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.x = Math.sin(clock.elapsedTime * 0.05) * 6
  })
  return (
    <mesh ref={ref} position={[0, 4, -38]}>
      <planeGeometry args={[160, 8]} />
      <meshBasicMaterial color="#e2e8f0" transparent opacity={0.35} depthWrite={false} />
    </mesh>
  )
}

export function PineHill() {
  return (
    <group>
      <Hills />
      <PineForest />
      <MistBand />
      <Railing />
      <Hydrangeas />
      <Plant position={[-4.6, 0, -11.6]} scale={1.2} />
      <Plant position={[4.6, 0, -11.6]} scale={1.2} />
      {/* a small wooden gazebo roof behind the opponent */}
      <group position={[0, 0, -12.2]}>
        {[-1.6, 1.6].map((x) => (
          <mesh key={x} position={[x, 1.5, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 3, 8]} />
            <meshStandardMaterial color="#5b3b22" />
          </mesh>
        ))}
        <mesh position={[0, 3.35, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[2.6, 0.9, 4]} />
          <meshStandardMaterial color="#7f1d1d" roughness={0.8} />
        </mesh>
      </group>
    </group>
  )
}

// ── Đêm Noel ─────────────────────────────────────────────────

function XmasTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const ornaments = useRef<THREE.InstancedMesh>(null)
  const star = useRef<THREE.Mesh>(null)
  const balls = useMemo(() => {
    const rnd = seeded(41)
    const cols = ['#ef4444', '#facc15', '#60a5fa', '#f472b6', '#fafafa', '#34d399']
    const out: { p: THREE.Vector3; c: THREE.Color }[] = []
    for (let i = 0; i < 90; i++) {
      const h = rnd() * 0.92
      const r = (1 - h) * 2.3 + 0.12
      const a = rnd() * Math.PI * 2
      out.push({ p: new THREE.Vector3(Math.cos(a) * r, 0.9 + h * 5.2, Math.sin(a) * r), c: new THREE.Color(cols[i % cols.length]).multiplyScalar(1.3) })
    }
    return out
  }, [])
  useEffect(() => {
    const m = ornaments.current
    if (!m) return
    const mat = new THREE.Matrix4()
    balls.forEach((b, i) => {
      m.setMatrixAt(i, mat.makeTranslation(b.p.x, b.p.y, b.p.z))
      m.setColorAt(i, b.c)
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [balls])
  useFrame(({ clock }) => {
    if (star.current) {
      star.current.rotation.y = clock.elapsedTime * 0.8
      const k = 1 + Math.sin(clock.elapsedTime * 3) * 0.08
      star.current.scale.setScalar(k)
    }
  })
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.28, 0.36, 1, 10]} />
        <meshStandardMaterial color="#5b3b22" roughness={0.9} />
      </mesh>
      {[0, 1, 2, 3].map((k) => (
        <group key={k}>
          <mesh position={[0, 1.6 + k * 1.25, 0]}>
            <coneGeometry args={[2.5 - k * 0.55, 2.1, 14]} />
            <meshStandardMaterial color={k % 2 ? '#14532d' : '#166534'} roughness={0.85} />
          </mesh>
          {/* snow on the branches */}
          <mesh position={[0, 1.6 + k * 1.25 + 0.55, 0]}>
            <coneGeometry args={[(2.5 - k * 0.55) * 0.55, 0.35, 14, 1, true]} />
            <meshStandardMaterial color="#f8fafc" roughness={1} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={ornaments} args={[undefined, undefined, balls.length]}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh ref={star} position={[0, 6.75, 0]}>
        <octahedronGeometry args={[0.38, 0]} />
        <meshBasicMaterial color={new THREE.Color(3, 2.4, 0.6)} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 6.7, 0.6]} color="#fde68a" intensity={4} distance={8} decay={1.6} />
    </group>
  )
}

function Gift({ position, color, ribbon, size = 0.5, rot = 0 }: { position: [number, number, number]; color: string; ribbon: string; size?: number; rot?: number }) {
  return (
    <group position={[position[0], position[1] + size / 2, position[2]]} rotation={[0, rot, 0]}>
      <mesh>
        <boxGeometry args={[size, size, size]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh>
        <boxGeometry args={[size * 1.02, size * 1.02, size * 0.16]} />
        <meshStandardMaterial color={ribbon} roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh>
        <boxGeometry args={[size * 0.16, size * 1.02, size * 1.02]} />
        <meshStandardMaterial color={ribbon} roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh position={[0, size * 0.56, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[size * 0.14, size * 0.05, 6, 12]} />
        <meshStandardMaterial color={ribbon} roughness={0.3} metalness={0.4} />
      </mesh>
    </group>
  )
}

function Snowman({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  return (
    <group position={position} rotation={[0, rot, 0]}>
      {[
        [0.55, 0.5],
        [0.4, 1.25],
        [0.28, 1.83],
      ].map(([r, y]) => (
        <mesh key={y} position={[0, y, 0]}>
          <sphereGeometry args={[r, 18, 14]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 1.82, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.045, 0.28, 8]} />
        <meshStandardMaterial color="#f97316" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.1, 1.92, 0.24]}>
          <sphereGeometry args={[0.035, 8, 6]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      ))}
      {/* red scarf and a top hat */}
      <mesh position={[0, 1.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.27, 0.06, 8, 20]} />
        <meshStandardMaterial color="#dc2626" roughness={0.8} />
      </mesh>
      <mesh position={[0, 2.12, 0]}>
        <cylinderGeometry args={[0.32, 0.32, 0.04, 16]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh position={[0, 2.3, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.34, 16]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
    </group>
  )
}

/** Gentle snowfall around the arena (looks only; it never hides the opponent). */
function Snowfall({ count = 700, color = '#f8fafc', size = 0.07, speed = 1 }: { count?: number; color?: string; size?: number; speed?: number }) {
  const pts = useRef<THREE.Points>(null)
  const geo = useMemo(() => {
    const rnd = seeded(77)
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rnd() - 0.5) * 30
      pos[i * 3 + 1] = rnd() * 12
      pos[i * 3 + 2] = BACK_Z - 8 + rnd() * 22
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [count])
  useFrame(({ clock }, dt) => {
    const p = pts.current
    if (!p) return
    const a = p.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = a.array as Float32Array
    const t = clock.elapsedTime
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= dt * (0.6 + (i % 5) * 0.12) * speed
      arr[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.15
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] += 12
    }
    a.needsUpdate = true
  })
  return (
    <points ref={pts} geometry={geo}>
      <pointsMaterial color={color} size={size} sizeAttenuation transparent opacity={0.85} depthWrite={false} />
    </points>
  )
}

export function Noel() {
  return (
    <group>
      <PineForest />
      <Snowfall />
      {/* The big tree stands off to the side so the opponent stays easy to read. */}
      <XmasTree position={[-3.3, 0, BACK_Z + 0.4]} scale={0.95} />
      <XmasTree position={[3.6, 0, BACK_Z - 1.5]} scale={0.6} />
      <Gift position={[-1.6, 0, BACK_Z + 1.5]} color="#dc2626" ribbon="#facc15" size={0.55} rot={0.3} />
      <Gift position={[-1.0, 0, BACK_Z + 1.9]} color="#2563eb" ribbon="#f8fafc" size={0.4} rot={-0.4} />
      <Gift position={[2.2, 0, BACK_Z + 1.3]} color="#16a34a" ribbon="#ef4444" size={0.5} rot={0.8} />
      <Gift position={[2.7, 0, BACK_Z + 1.8]} color="#a855f7" ribbon="#fde68a" size={0.34} rot={0.1} />
      <Snowman position={[-ARENA_X + 0.9, 0, -6.5]} rot={0.6} />
      <Snowman position={[ARENA_X - 1, 0, -2.5]} rot={-0.7} />
      <LightString z={-4} y={3.7} sag={0.6} colors={['#ef4444', '#facc15', '#22c55e', '#60a5fa']} />
      <LightString z={-7.5} y={3.4} sag={0.7} colors={['#facc15', '#ef4444', '#f8fafc']} />
    </group>
  )
}

// ── Sân Trường ───────────────────────────────────────────────

/** Two-storey yellow classroom block with a red tiled roof, behind the opponent. */
function SchoolBuilding() {
  const windows = useRef<THREE.InstancedMesh>(null)
  const W = 24
  const z = BACK_Z - 9
  const slots = useMemo(() => {
    const out: [number, number][] = []
    for (let floor = 0; floor < 2; floor++) for (let i = 0; i < 9; i++) if (!(floor === 0 && i === 4)) out.push([-W / 2 + 1.8 + i * ((W - 3.6) / 8), 1.5 + floor * 2.6])
    return out
  }, [])
  useEffect(() => {
    const m = windows.current
    if (!m) return
    const mat = new THREE.Matrix4()
    slots.forEach(([x, y], i) => m.setMatrixAt(i, mat.makeTranslation(x, y, z + 1.02)))
    m.instanceMatrix.needsUpdate = true
  }, [slots, z])
  const sign = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 96
    const ctx = c.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#1e3a8a'
      ctx.fillRect(0, 0, 512, 96)
      ctx.strokeStyle = '#fde047'
      ctx.lineWidth = 6
      ctx.strokeRect(6, 6, 500, 84)
      ctx.fillStyle = '#fde047'
      ctx.font = 'bold 44px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('TRƯỜNG VẼ PHÉP', 256, 50)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  return (
    <group>
      <mesh position={[0, 2.9, z]}>
        <boxGeometry args={[W, 5.8, 2]} />
        <meshStandardMaterial color="#e9c46a" roughness={0.9} />
      </mesh>
      {/* corridor ledge between the floors */}
      <mesh position={[0, 2.75, z + 1.1]}>
        <boxGeometry args={[W, 0.18, 0.4]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.7} />
      </mesh>
      {/* red tiled roof */}
      {/* (a triangular prism laid along x, ridge up) */}
      <group position={[0, 6.45, z]} rotation={[0, 0, Math.PI / 2]}>
        <mesh rotation={[0, Math.PI / 2, 0]} scale={[1, 1, 0.75]}>
          <cylinderGeometry args={[1.5, 1.5, W + 0.8, 3, 1]} />
          <meshStandardMaterial color="#b4432b" roughness={0.8} flatShading />
        </mesh>
      </group>
      <instancedMesh ref={windows} args={[undefined, undefined, slots.length]}>
        <boxGeometry args={[1.3, 1.5, 0.06]} />
        <meshStandardMaterial color="#1e3a5f" roughness={0.25} metalness={0.3} emissive="#0f172a" emissiveIntensity={0.3} />
      </instancedMesh>
      {/* main door + sign */}
      <mesh position={[slots.length ? 0 : 0, 1.2, z + 1.02]}>
        <boxGeometry args={[1.8, 2.4, 0.06]} />
        <meshStandardMaterial color="#7c2d12" roughness={0.6} />
      </mesh>
      <mesh position={[0, 5.25, z + 1.04]}>
        <planeGeometry args={[5.2, 0.98]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Cây phượng: a wide canopy full of red-orange blossoms. */
const PHUONG = ['#dc2626', '#ef4444', '#f97316', '#b91c1c', '#ef4444', '#dc2626', '#15803d']

function PhuongTree({ position, scale = 1, seed = 3, palette = PHUONG }: { position: [number, number, number]; scale?: number; seed?: number; palette?: string[] }) {
  const blossoms = useRef<THREE.InstancedMesh>(null)
  const clumps = useMemo(() => {
    const rnd = seeded(seed)
    const out: { p: THREE.Vector3; s: number; c: THREE.Color }[] = []
    const cols = palette
    for (let i = 0; i < 120; i++) {
      const a = rnd() * Math.PI * 2
      const r = Math.sqrt(rnd()) * 2.6
      out.push({ p: new THREE.Vector3(Math.cos(a) * r, 3.6 + rnd() * 1.1 - r * 0.18, Math.sin(a) * r * 0.8), s: 0.28 + rnd() * 0.3, c: new THREE.Color(cols[Math.floor(rnd() * cols.length)]) })
    }
    return out
  }, [seed, palette])
  useEffect(() => {
    const m = blossoms.current
    if (!m) return
    const o = new THREE.Object3D()
    clumps.forEach((b, i) => {
      o.position.copy(b.p)
      o.scale.setScalar(b.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, b.c)
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [clumps])
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.6, 0]} rotation={[0, 0, 0.06]}>
        <cylinderGeometry args={[0.2, 0.32, 3.2, 8]} />
        <meshStandardMaterial color="#57534e" roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.8, 3.2, 0]} rotation={[0, 0, -s * 0.9]}>
          <cylinderGeometry args={[0.08, 0.13, 1.9, 6]} />
          <meshStandardMaterial color="#57534e" roughness={0.95} />
        </mesh>
      ))}
      <instancedMesh ref={blossoms} args={[undefined, undefined, clumps.length]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      {/* round brick planter */}
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.9, 0.95, 0.4, 16]} />
        <meshStandardMaterial color="#9a3412" roughness={0.9} />
      </mesh>
    </group>
  )
}

/** Trống trường on its wooden stand. */
function SchoolDrum({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  return (
    <group position={position} rotation={[0, rot, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.55, 0.75, 0]}>
          <boxGeometry args={[0.1, 1.5, 0.1]} />
          <meshStandardMaterial color="#78350f" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 1.25, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.5, 0.5, 0.9, 20]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.46, 1.25, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.51, 0.51, 0.04, 20]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.7} />
        </mesh>
      ))}
    </group>
  )
}

/** A green chalkboard covered in the game's glyphs, chalk-drawn. */
function Chalkboard({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 256
    const ctx = c.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#14532d'
      ctx.fillRect(0, 0, 512, 256)
      ctx.strokeStyle = 'rgba(248,250,252,0.85)'
      ctx.lineWidth = 5
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      // circle, zigzag, star, heart, spiral — the glyphs you draw in a duel
      ctx.beginPath()
      ctx.arc(70, 80, 38, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(140, 50)
      ctx.lineTo(170, 110)
      ctx.lineTo(200, 50)
      ctx.lineTo(230, 110)
      ctx.lineTo(260, 50)
      ctx.stroke()
      ctx.beginPath()
      for (let i = 0; i <= 5; i++) {
        const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5
        ctx.lineTo(340 + Math.cos(a) * 40, 82 + Math.sin(a) * 40)
      }
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(440, 120)
      ctx.bezierCurveTo(380, 80, 410, 30, 440, 62)
      ctx.bezierCurveTo(470, 30, 500, 80, 440, 120)
      ctx.stroke()
      ctx.beginPath()
      for (let k = 0; k < 60; k++) {
        const a = k * 0.32
        ctx.lineTo(90 + Math.cos(a) * k * 0.7, 190 + Math.sin(a) * k * 0.7)
      }
      ctx.stroke()
      ctx.font = 'bold 34px sans-serif'
      ctx.fillStyle = 'rgba(248,250,252,0.85)'
      ctx.fillText('Bài 1: Vẽ cho đẹp!', 170, 205)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh position={[0, 1.7, 0]}>
        <boxGeometry args={[3.1, 1.65, 0.08]} />
        <meshStandardMaterial color="#78350f" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.7, 0.045]}>
        <planeGeometry args={[2.9, 1.45]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.35, 0.5, 0]}>
          <boxGeometry args={[0.08, 1, 0.08]} />
          <meshStandardMaterial color="#78350f" roughness={0.8} />
        </mesh>
      ))}
    </group>
  )
}

function StoneBench({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[1.6, 0.1, 0.45]} />
        <meshStandardMaterial color="#d6d3d1" roughness={0.9} />
      </mesh>
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, 0.2, 0]}>
          <boxGeometry args={[0.14, 0.4, 0.4]} />
          <meshStandardMaterial color="#a8a29e" roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

export function School() {
  return (
    <group>
      <SchoolBuilding />
      <PhuongTree position={[-4.6, 0, -8.5]} scale={0.95} seed={5} />
      <PhuongTree position={[4.4, 0, -14.5]} scale={1.1} seed={9} />
      <Snowfall count={160} color="#ef4444" size={0.09} speed={0.45} />
      <SchoolDrum position={[-2.9, 0, BACK_Z - 1.5]} rot={0.3} />
      <Chalkboard position={[2.9, 0, BACK_Z + 0.3]} rot={-0.3} />
      <StoneBench position={[-ARENA_X + 0.8, 0, -3.5]} rot={1.4} />
      <StoneBench position={[2.8, 0, BACK_Z + 0.6]} rot={0.15} />
    </group>
  )
}

// ── Phố Tết ──────────────────────────────────────────────────

const MAI = ['#facc15', '#fde047', '#eab308', '#f59e0b', '#fde047', '#facc15', '#65a30d']

/** A row of old-quarter shophouses with lit windows, lanterns and a New Year banner. */
function OldQuarter() {
  const z = BACK_Z - 8
  const houses = useMemo(() => {
    const rnd = seeded(31)
    const walls = ['#d9a441', '#eed27a', '#c2703d', '#f1e2b8', '#e0b04f', '#cf8a4a']
    const out: { x: number; w: number; h: number; c: string }[] = []
    let x = -15
    while (x < 15) {
      const w = 3.2 + rnd() * 1.6
      out.push({ x: x + w / 2, w, h: 3.8 + rnd() * 2, c: walls[out.length % walls.length] })
      x += w + 0.1
    }
    return out
  }, [])
  const banner = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 96
    const ctx = c.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#b91c1c'
      ctx.fillRect(0, 0, 512, 96)
      ctx.strokeStyle = '#facc15'
      ctx.lineWidth = 5
      ctx.strokeRect(8, 8, 496, 80)
      ctx.fillStyle = '#fde047'
      ctx.font = 'bold 42px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('CHÚC MỪNG NĂM MỚI', 256, 50)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  return (
    <group>
      {houses.map((h, i) => (
        <group key={i} position={[h.x, 0, z]}>
          <mesh position={[0, h.h / 2, 0]}>
            <boxGeometry args={[h.w, h.h, 2]} />
            <meshStandardMaterial color={h.c} roughness={0.9} />
          </mesh>
          {/* dark tiled roof (prism along x) */}
          <group position={[0, h.h + 0.45, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh rotation={[0, Math.PI / 2, 0]} scale={[1, 1, 0.55]}>
              <cylinderGeometry args={[1.2, 1.2, h.w + 0.3, 3, 1]} />
              <meshStandardMaterial color="#5b2a1c" roughness={0.85} flatShading />
            </mesh>
          </group>
          {/* lit upstairs window with shutters + shop door */}
          <mesh position={[0, h.h - 1.3, 1.02]}>
            <planeGeometry args={[1.1, 1]} />
            <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.2} toneMapped={false} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.8, h.h - 1.3, 1.03]}>
              <planeGeometry args={[0.45, 1.05]} />
              <meshStandardMaterial color="#166534" roughness={0.7} />
            </mesh>
          ))}
          <mesh position={[0, 1.1, 1.02]}>
            <planeGeometry args={[h.w * 0.6, 2.2]} />
            <meshStandardMaterial color="#7c2d12" emissive="#9a3412" emissiveIntensity={0.35} roughness={0.6} />
          </mesh>
          <Lantern position={[-h.w * 0.32, 2.75, 1.35]} phase={i * 1.7} />
          <Lantern position={[h.w * 0.32, 2.75, 1.35]} phase={i * 1.7 + 1} />
        </group>
      ))}
      <mesh position={[0, 3.35, z + 1.25]}>
        <planeGeometry args={[5.4, 1]} />
        <meshBasicMaterial map={banner} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Câu đối: a pair of tall red scrolls with gold brush marks, on wooden poles. */
function CauDoi({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 320
    const ctx = c.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#b91c1c'
      ctx.fillRect(0, 0, 64, 320)
      ctx.strokeStyle = '#facc15'
      ctx.lineWidth = 3
      ctx.strokeRect(4, 4, 56, 312)
      ctx.lineCap = 'round'
      ctx.lineWidth = 5
      const rnd = seeded(91)
      for (let k = 0; k < 6; k++) {
        const cy = 30 + k * 50
        for (let st = 0; st < 3; st++) {
          ctx.beginPath()
          ctx.moveTo(16 + rnd() * 10, cy - 12 + rnd() * 24)
          ctx.quadraticCurveTo(32, cy - 14 + rnd() * 28, 48 - rnd() * 10, cy - 12 + rnd() * 24)
          ctx.stroke()
        }
      }
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh position={[0, 1.6, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 3.2, 6]} />
        <meshStandardMaterial color="#78350f" roughness={0.8} />
      </mesh>
      <mesh position={[0, 3.1, 0.06]}>
        <cylinderGeometry args={[0.03, 0.03, 0.62, 6]} />
        <meshStandardMaterial color="#78350f" />
      </mesh>
      <mesh position={[0, 2.05, 0.07]}>
        <planeGeometry args={[0.5, 2.1]} />
        <meshStandardMaterial map={tex} roughness={0.6} side={THREE.DoubleSide} emissive="#7f1d1d" emissiveIntensity={0.25} />
      </mesh>
    </group>
  )
}

/** A stack of bánh chưng tied with bamboo strings. */
function BanhChungStack({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  const cakes: [number, number, number][] = [
    [-0.27, 0.2, 0],
    [0.27, 0.2, 0.05],
    [0, 0.6, 0.02],
  ]
  return (
    <group position={position} rotation={[0, rot, 0]}>
      {cakes.map((p, i) => (
        <group key={i} position={p} rotation={[0, i * 0.3, 0]}>
          <mesh>
            <boxGeometry args={[0.5, 0.4, 0.5]} />
            <meshStandardMaterial color="#15803d" roughness={0.8} />
          </mesh>
          {[-0.12, 0.12].map((o) => (
            <group key={o}>
              <mesh position={[o, 0, 0]}>
                <boxGeometry args={[0.03, 0.41, 0.51]} />
                <meshStandardMaterial color="#fde68a" />
              </mesh>
              <mesh position={[0, 0, o]}>
                <boxGeometry args={[0.51, 0.41, 0.03]} />
                <meshStandardMaterial color="#fde68a" />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

/** Fireworks bursting high in the sky behind the street, on a loop. */
function SkyFireworks() {
  const N = 4
  const P = 70
  const refs = useRef<(THREE.Points | null)[]>([])
  const dirs = useMemo(() => {
    const rnd = seeded(57)
    const arr = new Float32Array(P * 3)
    for (let i = 0; i < P; i++) {
      const u = rnd() * 2 - 1
      const a = rnd() * Math.PI * 2
      const r = Math.sqrt(1 - u * u)
      arr[i * 3] = Math.cos(a) * r
      arr[i * 3 + 1] = u
      arr[i * 3 + 2] = Math.sin(a) * r
    }
    return arr
  }, [])
  const geos = useMemo(
    () =>
      Array.from({ length: N }, () => {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P * 3), 3))
        return g
      }),
    [],
  )
  const colors = ['#f87171', '#facc15', '#f472b6', '#4ade80']
  // Round, soft sparks instead of square points.
  const dot = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 32
    c.height = 32
    const ctx = c.getContext('2d')
    if (ctx) {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.4, 'rgba(255,255,255,0.8)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 32, 32)
    }
    return new THREE.CanvasTexture(c)
  }, [])
  const spots = useMemo(() => {
    const rnd = seeded(5)
    return Array.from({ length: 12 }, () => new THREE.Vector3((rnd() - 0.5) * 26, 11 + rnd() * 7, BACK_Z - 18 - rnd() * 8))
  }, [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let k = 0; k < N; k++) {
      const pts = refs.current[k]
      if (!pts) continue
      const cycle = 2.6
      const local = (t + k * (cycle / N)) % cycle
      const round = Math.floor((t + k * (cycle / N)) / cycle)
      const life = Math.min(1, local / 1.6)
      const c = spots[(round * N + k) % spots.length]
      const radius = 0.4 + Math.sqrt(life) * 4.2
      const attr = pts.geometry.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < P; i++) {
        arr[i * 3] = c.x + dirs[i * 3] * radius
        arr[i * 3 + 1] = c.y + dirs[i * 3 + 1] * radius - life * life * 1.2
        arr[i * 3 + 2] = c.z + dirs[i * 3 + 2] * radius
      }
      attr.needsUpdate = true
      const m = pts.material as THREE.PointsMaterial
      m.opacity = local < 1.6 ? 1 - life * 0.85 : 0
    }
  })
  return (
    <group>
      {geos.map((g, k) => (
        <points
          key={k}
          ref={(el) => {
            refs.current[k] = el
          }}
          geometry={g}
        >
          <pointsMaterial map={dot} color={colors[k % colors.length]} size={0.7} sizeAttenuation transparent opacity={1} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
        </points>
      ))}
    </group>
  )
}

export function Tet() {
  return (
    <group>
      <OldQuarter />
      <SkyFireworks />
      <PhuongTree position={[-4.4, 0, BACK_Z + 0.2]} scale={0.6} seed={21} palette={MAI} />
      <PhuongTree position={[4.3, 0, BACK_Z - 2.2]} scale={0.7} seed={13} palette={MAI} />
      <CauDoi position={[-2.6, 0, BACK_Z + 1.4]} rot={0.35} />
      <CauDoi position={[2.6, 0, BACK_Z + 1.4]} rot={-0.35} />
      <BanhChungStack position={[-ARENA_X + 1, 0, -4.2]} rot={0.6} />
      <BanhChungStack position={[ARENA_X - 1.1, 0, -6.5]} rot={-0.4} />
      <Snowfall count={120} color="#facc15" size={0.08} speed={0.35} />
      <LightString z={-4} y={3.7} sag={0.6} colors={['#ef4444', '#facc15']} />
      <LightString z={-7.5} y={3.4} sag={0.7} colors={['#facc15', '#ef4444', '#f97316']} />
    </group>
  )
}

// ── Đêm Rằm Trung Thu ────────────────────────────────────────

/** Cây đa: a wide old banyan with hanging roots — and chú Cuội sitting at its foot. */
function Banyan({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const canopy = useMemo(() => {
    const rnd = seeded(88)
    return Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2
      const r = 1.2 + rnd() * 1.3
      return { p: [Math.cos(a) * r, 4.2 + rnd() * 1.4, Math.sin(a) * r * 0.7] as [number, number, number], s: 1.1 + rnd() * 0.7, c: rnd() > 0.5 ? '#14532d' : '#166534' }
    })
  }, [])
  const roots = useMemo(() => {
    const rnd = seeded(89)
    return Array.from({ length: 9 }, () => ({ x: (rnd() - 0.5) * 4.4, z: (rnd() - 0.5) * 2, h: 1.6 + rnd() * 1.8 }))
  }, [])
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 2, 0]}>
        <cylinderGeometry args={[0.45, 0.8, 4, 10]} />
        <meshStandardMaterial color="#3f2a1d" roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.9, 3.6, 0]} rotation={[0, 0, s * -0.9]}>
          <cylinderGeometry args={[0.18, 0.28, 2.2, 8]} />
          <meshStandardMaterial color="#3f2a1d" roughness={0.95} />
        </mesh>
      ))}
      {canopy.map((c, i) => (
        <mesh key={i} position={c.p} scale={[c.s, c.s * 0.7, c.s]}>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color={c.c} roughness={0.9} flatShading />
        </mesh>
      ))}
      {roots.map((r, i) => (
        <mesh key={i} position={[r.x, 4.2 - r.h / 2, r.z]}>
          <cylinderGeometry args={[0.025, 0.02, r.h, 4]} />
          <meshStandardMaterial color="#57534e" roughness={1} />
        </mesh>
      ))}
      {/* chú Cuội, sitting with his knees up */}
      <group position={[0.75, 0, 0.75]} rotation={[0, -0.6, 0]}>
        <mesh position={[0, 0.35, 0]}>
          <capsuleGeometry args={[0.16, 0.3, 4, 8]} />
          <meshStandardMaterial color="#1e3a8a" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.82, 0]}>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial color="#fcd9b6" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.95, 0]} rotation={[0, 0, 0]}>
          <coneGeometry args={[0.28, 0.14, 12]} />
          <meshStandardMaterial color="#d6b26e" roughness={0.8} />
        </mesh>
      </group>
    </group>
  )
}

/** Đình làng: a village communal house with a sweeping tiled roof and a warm-lit doorway. */
function Dinh() {
  const z = BACK_Z - 7
  return (
    <group position={[1.5, 0, z]}>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[11, 0.5, 4]} />
        <meshStandardMaterial color="#57534e" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.6, -0.3]}>
        <boxGeometry args={[9.6, 2.2, 3]} />
        <meshStandardMaterial color="#78350f" roughness={0.85} />
      </mesh>
      {[-4.3, -2.2, 0, 2.2, 4.3].map((x) => (
        <mesh key={x} position={[x, 1.6, 1.3]}>
          <cylinderGeometry args={[0.13, 0.13, 2.2, 10]} />
          <meshStandardMaterial color="#991b1b" roughness={0.6} />
        </mesh>
      ))}
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 1.45, 1.21]}>
          <planeGeometry args={[1.5, 1.9]} />
          <meshStandardMaterial color="#fdba74" emissive="#f59e0b" emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
      ))}
      {/* two roof slopes + the ridge */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 3.35, s * 1.05]} rotation={[s * 0.55, 0, 0]}>
          <boxGeometry args={[11.4, 0.18, 2.9]} />
          <meshStandardMaterial color="#7f1d1d" roughness={0.75} />
        </mesh>
      ))}
      <mesh position={[0, 4.05, 0]}>
        <boxGeometry args={[10, 0.22, 0.3]} />
        <meshStandardMaterial color="#713f12" roughness={0.7} />
      </mesh>
      {/* upturned roof corners (đầu đao) */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * 5.75, 2.75, sz * 2.25]} rotation={[sz * 0.4, 0, sx * -0.9]}>
            <coneGeometry args={[0.14, 0.9, 6]} />
            <meshStandardMaterial color="#7f1d1d" roughness={0.75} />
          </mesh>
        )),
      )}
      {/* two dragons' pearl on the ridge */}
      <mesh position={[0, 4.4, 0]}>
        <sphereGeometry args={[0.28, 14, 10]} />
        <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={1.2} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** A star lantern on a tall bamboo pole, bobbing gently. */
function StarLanternPole({ position, phase = 0 }: { position: [number, number, number]; phase?: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = 2.3 + Math.sin(clock.elapsedTime * 1.4 + phase) * 0.06
  })
  return (
    <group position={position}>
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 2.2, 6]} />
        <meshStandardMaterial color="#a16207" roughness={0.8} />
      </mesh>
      <group ref={ref} position={[0, 2.3, 0]}>
        <StarLantern scale={4.5} />
        <pointLight color="#fb923c" intensity={1.6} distance={4} decay={2} />
      </group>
    </group>
  )
}

/** Đoàn rước đèn: kids carrying star lanterns, walking across the back of the yard. */
function LanternParade() {
  const ref = useRef<THREE.Group>(null)
  const kids = useMemo(() => {
    const shirts = ['#f472b6', '#38bdf8', '#facc15', '#4ade80', '#fb923c', '#a78bfa']
    return shirts.map((c, i) => ({ x: i * 1.3, c }))
  }, [])
  useFrame(({ clock }) => {
    if (!ref.current) return
    // Loops across the yard; starts in view.
    ref.current.position.x = ((clock.elapsedTime * 0.75 + 11) % 22) - 15
    ref.current.children.forEach((k, i) => (k.position.y = Math.abs(Math.sin(clock.elapsedTime * 4 + i)) * 0.06))
  })
  return (
    <group ref={ref} position={[0, 0, BACK_Z - 2.6]}>
      {kids.map((k, i) => (
        <group key={i} position={[k.x, 0, 0]}>
          <mesh position={[0, 0.45, 0]}>
            <capsuleGeometry args={[0.16, 0.4, 4, 8]} />
            <meshStandardMaterial color={k.c} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.98, 0]}>
            <sphereGeometry args={[0.15, 12, 10]} />
            <meshStandardMaterial color="#fcd9b6" roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.06, -0.02]} scale={[1, 0.6, 1]}>
            <sphereGeometry args={[0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#1c1917" roughness={0.9} />
          </mesh>
          <group position={[0.25, 1.55, 0]}>
            <StarLantern scale={3} />
          </group>
        </group>
      ))}
    </group>
  )
}

/** Mâm cỗ: a low table with mooncakes, a pomelo and a paper star. */
function MamCo({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.35, 0]}>
        <boxGeometry args={[1.3, 0.08, 0.8]} />
        <meshStandardMaterial color="#7c2d12" roughness={0.7} />
      </mesh>
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <mesh key={`${x}${z}`} position={[x * 0.55, 0.16, z * 0.3]}>
            <boxGeometry args={[0.07, 0.32, 0.07]} />
            <meshStandardMaterial color="#7c2d12" />
          </mesh>
        )),
      )}
      {[-0.4, -0.15, 0.1].map((x, i) => (
        <mesh key={x} position={[x, 0.43, i % 2 ? 0.15 : -0.12]}>
          <cylinderGeometry args={[0.11, 0.11, 0.07, 16]} />
          <meshStandardMaterial color="#b45309" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0.38, 0.55, 0]}>
        <sphereGeometry args={[0.19, 16, 12]} />
        <meshStandardMaterial color="#65a30d" roughness={0.55} />
      </mesh>
      <mesh position={[0.38, 0.75, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.06, 6]} />
        <meshStandardMaterial color="#3f6212" />
      </mesh>
    </group>
  )
}

export function TrungThu() {
  return (
    <group>
      <Dinh />
      <Banyan position={[-4.6, 0, BACK_Z + 1.5]} scale={0.9} />
      <LanternParade />
      <StarLanternPole position={[-ARENA_X + 0.8, 0, -4.5]} phase={0} />
      <StarLanternPole position={[ARENA_X - 0.8, 0, -5.5]} phase={1.7} />
      <StarLanternPole position={[3.2, 0, BACK_Z + 1.2]} phase={3.1} />
      <MamCo position={[ARENA_X - 1.3, 0, -8]} rot={-0.5} />
      <LightString z={-5} y={3.8} sag={0.6} colors={['#fde68a', '#fb923c', '#f87171']} />
      {[-3, -1, 1, 3].map((x, i) => (
        <Lantern key={x} position={[x, 3.5, -7.5]} phase={i * 1.3} />
      ))}
      {/* fireflies */}
      <Snowfall count={70} color="#fde68a" size={0.06} speed={0.12} />
    </group>
  )
}
