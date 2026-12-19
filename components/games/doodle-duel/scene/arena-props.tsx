'use client'
// Set dressing for the extra arenas: Chợ Đêm, Bãi Biển Vũng Tàu, Đồi Thông Đà Lạt.
// Procedural, low-poly, instanced where there are many copies.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ARENA_X, BACK_Z, Lantern, LightString, Plant, Skyline, Stool, seeded } from './arena'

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
function Snowfall({ count = 700 }: { count?: number }) {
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
      arr[i * 3 + 1] -= dt * (0.6 + (i % 5) * 0.12)
      arr[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.15
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] += 12
    }
    a.needsUpdate = true
  })
  return (
    <points ref={pts} geometry={geo}>
      <pointsMaterial color="#f8fafc" size={0.07} sizeAttenuation transparent opacity={0.85} depthWrite={false} />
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
