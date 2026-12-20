'use client'
// Procedural low-poly models for every weapon (no asset downloads).
// Each model is about 0.25 m long, centred on its grip, pointing down -z
// (away from whoever holds it). Bright parts use emissive materials so the
// bloom pass makes them glow.

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { HERO_COLORS, HeroModel } from './hero-models'

interface GlowProps {
  color: string
  intensity?: number
  opacity?: number
}

function Glow({ color, intensity = 2.2, opacity }: GlowProps) {
  return (
    <meshStandardMaterial
      color={color}
      emissive={color}
      emissiveIntensity={intensity}
      toneMapped={false}
      transparent={opacity !== undefined}
      opacity={opacity ?? 1}
    />
  )
}

function Mat({ color, rough = 0.6, metal = 0 }: { color: string; rough?: number; metal?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
}

function Fireball() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 4
  })
  return (
    <group ref={ref}>
      <mesh>
        <icosahedronGeometry args={[0.07, 1]} />
        <Glow color="#FFF3B0" intensity={4} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.105, 1]} />
        <Glow color="#FF7A1A" intensity={2.4} opacity={0.7} />
      </mesh>
      <mesh rotation={[0.6, 0.3, 0]}>
        <icosahedronGeometry args={[0.135, 0]} />
        <Glow color="#FF3D2E" intensity={1.6} opacity={0.35} />
      </mesh>
    </group>
  )
}

function Dart() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.1]}>
        <coneGeometry args={[0.012, 0.06, 8]} />
        <Mat color="#D4D4D8" metal={0.9} rough={0.2} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.15, 8]} />
        <Mat color="#EF4444" />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 0, 0.085]} rotation={[0, 0, (i * Math.PI) / 2]}>
          <boxGeometry args={[0.002, 0.05, 0.05]} />
          <Glow color="#FDE047" intensity={1.4} />
        </mesh>
      ))}
    </group>
  )
}

function Arrow() {
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.005, 0.005, 0.42, 6]} />
        <Mat color="#A16207" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.23]}>
        <coneGeometry args={[0.016, 0.05, 6]} />
        <Glow color="#A78BFA" intensity={2.5} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 0, 0.18]} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
          <boxGeometry args={[0.002, 0.035, 0.06]} />
          <Mat color="#FAFAFA" />
        </mesh>
      ))}
    </group>
  )
}

const BOW_R = 0.22
/** Where the string meets the bow tips, in the bow's local frame (grip at origin). */
export const BOW_TIPS: [number, number, number][] = [
  [0, BOW_R * Math.sin(Math.PI * 0.45), BOW_R * (1 - Math.cos(Math.PI * 0.45))],
  [0, -BOW_R * Math.sin(Math.PI * 0.45), BOW_R * (1 - Math.cos(Math.PI * 0.45))],
]

/** The bow itself: upright arc, grip at the origin, bulging towards -z. */
export function BowFrame() {
  return (
    <group position={[0, 0, BOW_R]} rotation={[0, Math.PI / 2, 0]}>
      <mesh rotation={[0, 0, -Math.PI * 0.45]}>
        <torusGeometry args={[BOW_R, 0.012, 8, 24, Math.PI * 0.9]} />
        <Mat color="#7C2D12" rough={0.5} />
      </mesh>
      <mesh rotation={[0, 0, -Math.PI * 0.45]}>
        <torusGeometry args={[BOW_R + 0.002, 0.004, 6, 24, Math.PI * 0.9]} />
        <Glow color="#A78BFA" intensity={2} />
      </mesh>
    </group>
  )
}

function Bow() {
  const tips = BOW_TIPS
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(tips.map((t) => new THREE.Vector3(...t))), [tips])
  const line = useMemo(() => new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#E9D5FF' })), [geo])
  return (
    <group>
      <BowFrame />
      <primitive object={line} />
    </group>
  )
}

function WaterGun() {
  return (
    <group>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.05, 0.06, 0.16]} />
        <Mat color="#22D3EE" rough={0.3} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.01, -0.12]}>
        <cylinderGeometry args={[0.012, 0.014, 0.1, 10]} />
        <Mat color="#F97316" rough={0.3} />
      </mesh>
      <mesh position={[0, 0.065, 0.01]}>
        <sphereGeometry args={[0.045, 14, 10]} />
        <meshPhysicalMaterial color="#60A5FA" transmission={0.6} roughness={0.1} transparent opacity={0.75} />
      </mesh>
      <mesh position={[0, -0.06, 0.04]} rotation={[0.35, 0, 0]}>
        <boxGeometry args={[0.04, 0.09, 0.04]} />
        <Mat color="#FACC15" rough={0.4} />
      </mesh>
    </group>
  )
}

function Hammer() {
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.014, 0.016, 0.26, 8]} />
        <Mat color="#78350F" />
      </mesh>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[0.16, 0.085, 0.085]} />
        <Mat color="#A1A1AA" metal={0.85} rough={0.25} />
      </mesh>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[0.168, 0.02, 0.09]} />
        <Glow color="#7DD3FC" intensity={3} />
      </mesh>
      <mesh position={[0, -0.14, 0]}>
        <sphereGeometry args={[0.02, 8, 6]} />
        <Glow color="#7DD3FC" intensity={2} />
      </mesh>
    </group>
  )
}

function Claws() {
  return (
    <group>
      {/* A knuckle bar across the back of the fist (a ball here read as a lump in the hand). */}
      <mesh position={[0, 0.02, -0.03]}>
        <boxGeometry args={[0.1, 0.03, 0.045]} />
        <Mat color="#57534E" rough={0.9} />
      </mesh>
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[i * 0.03, 0.05, -0.05]} rotation={[-0.9, 0, i * 0.15]}>
          <coneGeometry args={[0.01, 0.12, 6]} />
          <Glow color="#E0F2FE" intensity={1.8} />
        </mesh>
      ))}
    </group>
  )
}

/** A swiping claw wave in flight: three bright crescents. */
function ClawWave() {
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[i * 0.06, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.16, 0.012, 6, 16, Math.PI * 0.7]} />
          <Glow color="#BAE6FD" intensity={3} />
        </mesh>
      ))}
    </group>
  )
}

function FlipFlop() {
  return (
    <group rotation={[0.2, 0, 0]}>
      <mesh scale={[1, 0.25, 2]}>
        <sphereGeometry args={[0.06, 16, 10]} />
        <Mat color="#2563EB" rough={0.8} />
      </mesh>
      <mesh position={[0, 0.012, 0]} scale={[0.92, 0.12, 1.92]}>
        <sphereGeometry args={[0.06, 16, 10]} />
        <Mat color="#FAFAFA" rough={0.9} />
      </mesh>
      <mesh position={[0, 0.02, -0.02]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.04, 0.008, 6, 14, Math.PI]} />
        <Mat color="#1D4ED8" />
      </mesh>
    </group>
  )
}

function Durian() {
  const spikes = useMemo(() => {
    const out: { pos: [number, number, number]; rot: THREE.Euler }[] = []
    const n = 40
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2
      const r = Math.sqrt(1 - y * y)
      const th = i * 2.399963
      const dir = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
      out.push({ pos: [dir.x * 0.085, dir.y * 0.1, dir.z * 0.085], rot: new THREE.Euler().setFromQuaternion(q) })
    }
    return out
  }, [])
  return (
    <group>
      <mesh scale={[1, 1.15, 1]}>
        <sphereGeometry args={[0.085, 16, 12]} />
        <Mat color="#65A30D" rough={0.9} />
      </mesh>
      {spikes.map((s, i) => (
        <mesh key={i} position={s.pos} rotation={s.rot}>
          <coneGeometry args={[0.012, 0.035, 5]} />
          <Mat color="#4D7C0F" rough={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.008, 0.01, 0.04, 6]} />
        <Mat color="#713F12" />
      </mesh>
    </group>
  )
}

function LaserGlasses() {
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.045, 0, 0]}>
          <torusGeometry args={[0.032, 0.008, 8, 20]} />
          <Mat color="#18181B" metal={0.6} rough={0.3} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`l${s}`} position={[s * 0.045, 0, 0]}>
          <circleGeometry args={[0.03, 20]} />
          <Glow color="#F43F5E" intensity={3} opacity={0.85} />
        </mesh>
      ))}
      <mesh>
        <boxGeometry args={[0.03, 0.008, 0.008]} />
        <Mat color="#18181B" />
      </mesh>
    </group>
  )
}

function Chicken() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 18) * 0.15
  })
  return (
    <group ref={ref}>
      <mesh scale={[1, 0.9, 1.2]}>
        <sphereGeometry args={[0.07, 16, 12]} />
        <Mat color="#FAFAFA" rough={0.9} />
      </mesh>
      <mesh position={[0, 0.07, -0.05]}>
        <sphereGeometry args={[0.04, 14, 10]} />
        <Mat color="#FAFAFA" rough={0.9} />
      </mesh>
      <mesh position={[0, 0.115, -0.05]} scale={[0.4, 1, 1]}>
        <sphereGeometry args={[0.022, 10, 8]} />
        <Mat color="#DC2626" />
      </mesh>
      <mesh position={[0, 0.07, -0.095]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.012, 0.03, 6]} />
        <Mat color="#F59E0B" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.016, 0.082, -0.08]}>
          <sphereGeometry args={[0.006, 6, 6]} />
          <Mat color="#09090B" />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`w${s}`} position={[s * 0.07, 0.01, 0.01]} rotation={[0, 0, s * 0.6]} scale={[0.3, 1, 1.2]}>
          <sphereGeometry args={[0.04, 10, 8]} />
          <Mat color="#E4E4E7" rough={0.9} />
        </mesh>
      ))}
    </group>
  )
}

function starShape(outer: number, inner: number, points = 5): THREE.Shape {
  const s = new THREE.Shape()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

/**
 * Shields are drawn at their real hit radius `r` (metres), facing ±z.
 * `ghost` = your own, held in front of your eyes: a solid rim and band, a see-through middle
 * (the glove grips a handle behind it, drawn by player-hand), and no handle of its own.
 */
function StarShield({ r, ghost }: { r: number; ghost?: boolean }) {
  const star = useMemo(() => starShape(r * 0.62, r * 0.27), [r])
  return (
    <group>
      <mesh>
        <circleGeometry args={[ghost ? r * 0.8 : r, 40]} />
        <meshStandardMaterial color="#7C3AED" emissive="#7C3AED" emissiveIntensity={0.6} transparent opacity={ghost ? 0.26 : 0.32} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      {ghost && <ShieldBand r={r} inner={0.8} color="#6D28D9" emissive="#7C3AED" />}
      <mesh>
        <torusGeometry args={[r, r * (ghost ? 0.075 : 0.06), 8, 48]} />
        <Glow color="#C4B5FD" intensity={2.6} />
      </mesh>
      <mesh position={[0, 0, -0.004]}>
        <shapeGeometry args={[star]} />
        <Glow color="#FDE68A" intensity={1.6} opacity={ghost ? 0.45 : 0.9} />
      </mesh>
    </group>
  )
}

/** The solid outer band of a held shield (its middle stays see-through). */
function ShieldBand({ r, inner, color, emissive, metal = 0.2 }: { r: number; inner: number; color: string; emissive?: string; metal?: number }) {
  return (
    <mesh>
      <ringGeometry args={[r * inner, r, 48, 1]} />
      <meshStandardMaterial color={color} emissive={emissive ?? '#000000'} emissiveIntensity={emissive ? 0.45 : 0} metalness={metal} roughness={0.45} side={THREE.DoubleSide} transparent opacity={0.88} depthWrite={false} />
    </mesh>
  )
}

function FryingPan({ r, ghost }: { r: number; ghost?: boolean }) {
  return (
    <group>
      {/* Held: the cast-iron wall is solid, the bottom see-through (your fist holds the handle — drawn by player-hand). */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r, r * 0.85, r * 0.22, 32, 1, true]} />
        <meshStandardMaterial color="#27272A" metalness={0.8} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0, r * 0.1]}>
        <circleGeometry args={[ghost ? r * 0.68 : r * 0.85, 32]} />
        <meshStandardMaterial color="#3F3F46" metalness={0.9} roughness={0.25} side={THREE.DoubleSide} transparent={ghost} opacity={ghost ? 0.38 : 1} depthWrite={!ghost} />
      </mesh>
      {ghost ? (
        <group position={[0, 0, r * 0.1]}>
          <ShieldBand r={r * 0.85} inner={0.8} color="#3F3F46" metal={0.9} />
        </group>
      ) : (
        <mesh position={[0, -r * 1.55, r * 0.05]}>
          <boxGeometry args={[0.03, r * 1.3, 0.025]} />
          <Mat color="#18181B" />
        </mesh>
      )}
      <mesh position={[0, 0, -r * 0.1]}>
        <torusGeometry args={[r * 0.98, 0.006, 6, 40]} />
        <Glow color="#FDBA74" intensity={1.6} />
      </mesh>
    </group>
  )
}

function Umbrella({ r, ghost }: { r: number; ghost?: boolean }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.02]}>
        <coneGeometry args={[r, r * 0.45, 8, 1, true]} />
        <meshStandardMaterial color="#EC4899" roughness={0.7} side={THREE.DoubleSide} transparent opacity={ghost ? 0.42 : 0.82} depthWrite={!ghost} />
      </mesh>
      {ghost && (
        <group position={[0, 0, -0.02 - r * 0.2]}>
          <ShieldBand r={r * 0.98} inner={0.82} color="#DB2777" />
        </group>
      )}
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} rotation={[0, 0, (i * Math.PI) / 4]} position={[0, 0, 0]}>
          <boxGeometry args={[0.004, r * 2, 0.004]} />
          <Mat color="#FAFAFA" />
        </mesh>
      ))}
      {!ghost && (
        <mesh position={[0, -0.03, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.26, 6]} />
          <Mat color="#18181B" />
        </mesh>
      )}
      <mesh>
        <torusGeometry args={[r, ghost ? 0.009 : 0.006, 6, 40]} />
        <Glow color="#F9A8D4" intensity={2} />
      </mesh>
    </group>
  )
}

function Coconut() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.x += dt * 5
  })
  return (
    <group ref={ref}>
      <mesh scale={[1, 0.92, 1]}>
        <sphereGeometry args={[0.085, 20, 16]} />
        <Mat color="#78350F" rough={0.95} />
      </mesh>
      {/* Hairy fibres and the three "eyes" */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} rotation={[0, (i * Math.PI) / 5, 0.4 + (i % 3) * 0.3]} position={[0, 0.01 * (i % 3), 0]}>
          <torusGeometry args={[0.083, 0.003, 4, 20, 1.6]} />
          <Mat color="#A16207" rough={1} />
        </mesh>
      ))}
      {[-0.022, 0.022, 0].map((x, i) => (
        <mesh key={i} position={[x, i === 2 ? -0.02 : 0.015, 0.079]}>
          <sphereGeometry args={[0.011, 8, 6]} />
          <Mat color="#1C1917" rough={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/** Cầu Tuyết: a lumpy packed snowball with a frosty glow. */
function Snowball() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.x += dt * 6
  })
  return (
    <group ref={ref}>
      <mesh>
        <icosahedronGeometry args={[0.072, 1]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.9} emissive="#BAE6FD" emissiveIntensity={0.35} flatShading />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.7) * 0.055, Math.sin(i * 2.3) * 0.05, Math.sin(i * 1.7) * 0.055]}>
          <icosahedronGeometry args={[0.03, 0]} />
          <meshStandardMaterial color="#E0F2FE" roughness={0.9} flatShading />
        </mesh>
      ))}
      <mesh>
        <icosahedronGeometry args={[0.1, 1]} />
        <Glow color="#A5F3FC" intensity={1.4} opacity={0.18} />
      </mesh>
    </group>
  )
}

/** Tường Băng: a big frosted ice pane with crystal cracks. */
function IceWall({ r, ghost }: { r: number; ghost?: boolean }) {
  const crack = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3
      pts.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, 0))
    }
    return new THREE.BufferGeometry().setFromPoints(pts)
  }, [r])
  return (
    <group>
      <mesh>
        <circleGeometry args={[r, 6]} />
        <meshPhysicalMaterial color="#BAE6FD" roughness={0.15} transmission={0.5} transparent opacity={ghost ? 0.25 : 0.5} side={THREE.DoubleSide} depthWrite={false} emissive="#38BDF8" emissiveIntensity={0.25} />
      </mesh>
      {ghost && (
        <mesh>
          <ringGeometry args={[r * 0.8, r, 6, 1]} />
          <meshStandardMaterial color="#7DD3FC" emissive="#38BDF8" emissiveIntensity={0.4} roughness={0.2} side={THREE.DoubleSide} transparent opacity={0.75} depthWrite={false} />
        </mesh>
      )}
      <lineSegments geometry={crack} position={[0, 0, 0.003]}>
        <lineBasicMaterial color="#F0F9FF" transparent opacity={ghost ? 0.4 : 0.9} />
      </lineSegments>
      <mesh>
        <torusGeometry args={[r, r * 0.05, 6, 6]} />
        <Glow color="#A5F3FC" intensity={2.4} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[Math.cos((i / 6) * Math.PI * 2) * r, Math.sin((i / 6) * Math.PI * 2) * r, 0]} rotation={[0, 0, (i / 6) * Math.PI * 2]}>
          <coneGeometry args={[r * 0.08, r * 0.3, 4]} />
          <Glow color="#E0F2FE" intensity={1.6} />
        </mesh>
      ))}
    </group>
  )
}

/** Bánh Chưng: a square green leaf-wrapped cake tied with bamboo strings — used as a shield. */
function BanhChung({ r, ghost }: { r: number; ghost?: boolean }) {
  const side = r * 1.55
  const op = ghost ? 0.45 : 1
  return (
    <group>
      <mesh>
        <boxGeometry args={[side, side, side * 0.38]} />
        <meshStandardMaterial color="#15803D" roughness={0.75} transparent={ghost} opacity={op} depthWrite={!ghost} />
      </mesh>
      {/* lighter leaf folds on the face */}
      <mesh position={[0, 0, side * 0.192]}>
        <planeGeometry args={[side * 0.82, side * 0.82]} />
        <meshStandardMaterial color="#22C55E" roughness={0.8} transparent opacity={ghost ? 0.3 : 0.55} depthWrite={false} />
      </mesh>
      {/* bamboo strings: two each way, wrapping the cake */}
      {[-0.22, 0.22].map((o) => (
        <group key={o}>
          <mesh position={[side * o, 0, 0]}>
            <boxGeometry args={[side * 0.05, side * 1.02, side * 0.4]} />
            <meshStandardMaterial color="#FDE68A" roughness={0.6} />
          </mesh>
          <mesh position={[0, side * o, 0]}>
            <boxGeometry args={[side * 1.02, side * 0.05, side * 0.4]} />
            <meshStandardMaterial color="#FDE68A" roughness={0.6} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0, -side * 0.21]}>
        <torusGeometry args={[side * 0.72, 0.006, 4, 4]} />
        <Glow color="#4ADE80" intensity={1.8} />
      </mesh>
    </group>
  )
}

/** Bao Lì Xì: a red envelope with a gold flap and a gold coin seal. */
function LiXi() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 3) * 0.12
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.085, 0.13, 0.008]} />
        <Mat color="#DC2626" rough={0.45} />
      </mesh>
      {/* gold flap (triangle) */}
      <mesh position={[0, 0.042, 0.005]} rotation={[0, 0, Math.PI]}>
        <circleGeometry args={[0.05, 3, Math.PI / 2]} />
        <meshStandardMaterial color="#B91C1C" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.042, 0.0055]} rotation={[0, 0, Math.PI]}>
        <ringGeometry args={[0.044, 0.05, 3, 1, Math.PI / 2]} />
        <Glow color="#FDE047" intensity={1.4} />
      </mesh>
      <mesh position={[0, 0.012, 0.007]}>
        <circleGeometry args={[0.018, 20]} />
        <meshStandardMaterial color="#FACC15" metalness={0.7} roughness={0.25} emissive="#CA8A04" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 0.012, 0.0075]}>
        <planeGeometry args={[0.007, 0.007]} />
        <Mat color="#B91C1C" />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * 0.025, -0.04, 0.005]}>
          <circleGeometry args={[0.008, 5]} />
          <Glow color="#FDE047" intensity={1.2} />
        </mesh>
      ))}
      <mesh>
        <boxGeometry args={[0.11, 0.155, 0.03]} />
        <Glow color="#F87171" intensity={1.2} opacity={0.14} />
      </mesh>
    </group>
  )
}

/** Ca Cao Nóng: a mug of hot cocoa with a marshmallow and steam. */
function Cocoa() {
  const steam = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = steam.current
    if (!g) return
    g.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.6 + i / 3) % 1
      c.position.y = 0.06 + t * 0.09
      c.scale.setScalar(0.6 + t)
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial
      m.opacity = 0.45 * (1 - t)
    })
  })
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.048, 0.042, 0.1, 20]} />
        <Mat color="#B91C1C" rough={0.4} />
      </mesh>
      <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.042, 20]} />
        <Mat color="#5C2E14" rough={0.3} />
      </mesh>
      <mesh position={[0.012, 0.055, -0.01]}>
        <boxGeometry args={[0.022, 0.016, 0.022]} />
        <Mat color="#FAFAFA" rough={0.8} />
      </mesh>
      <mesh position={[0.055, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.024, 0.007, 8, 16, Math.PI]} />
        <Mat color="#B91C1C" rough={0.4} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <torusGeometry args={[0.0485, 0.004, 6, 24]} />
        <Glow color="#FDE68A" intensity={1.2} />
      </mesh>
      <group ref={steam}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[(i - 1) * 0.015, 0.06, 0]}>
            <sphereGeometry args={[0.012, 8, 6]} />
            <meshBasicMaterial color="#F5F5F4" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Kite() {
  const tail = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = tail.current
    if (!g) return
    g.children.forEach((c, i) => {
      c.position.x = Math.sin(clock.elapsedTime * 6 - i * 0.9) * 0.015 * i
    })
  })
  return (
    <group>
      {/* Diamond sail: two triangles, red and yellow like a Vietnamese kite */}
      <mesh rotation={[0, 0, Math.PI / 4]} scale={[1, 1.35, 1]}>
        <planeGeometry args={[0.13, 0.13]} />
        <meshStandardMaterial color="#DC2626" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0, 0.002]} rotation={[0, 0, Math.PI / 4]} scale={[0.5, 0.67, 1]}>
        <planeGeometry args={[0.13, 0.13]} />
        <meshStandardMaterial color="#FACC15" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* Bamboo cross */}
      <mesh>
        <boxGeometry args={[0.004, 0.25, 0.004]} />
        <Mat color="#A16207" />
      </mesh>
      <mesh>
        <boxGeometry args={[0.18, 0.004, 0.004]} />
        <Mat color="#A16207" />
      </mesh>
      {/* Flute (sáo) on top */}
      <mesh position={[0, 0.06, 0.01]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.007, 0.007, 0.09, 8]} />
        <Mat color="#D6D3D1" />
      </mesh>
      <group ref={tail} position={[0, -0.13, 0]}>
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={i} position={[0, -i * 0.035, 0]} rotation={[0, 0, Math.PI / 4]}>
            <planeGeometry args={[0.02, 0.02]} />
            <meshStandardMaterial color={i % 2 ? '#FACC15' : '#DC2626'} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function PalmFan({ r, ghost }: { r: number; ghost?: boolean }) {
  const op = ghost ? 0.45 : 0.92
  return (
    <group>
      {/* Areca-sheath fan: a broad leaf blade with ribs, on a short handle */}
      <mesh scale={[1, 1.15, 1]}>
        <circleGeometry args={[r, 28]} />
        <meshStandardMaterial color="#D6B98C" roughness={0.9} side={THREE.DoubleSide} transparent opacity={op} depthWrite={!ghost} />
      </mesh>
      {[-0.6, -0.3, 0, 0.3, 0.6].map((a) => (
        <mesh key={a} position={[Math.sin(a) * r * 0.45, -Math.cos(a) * r * 0.1, 0.003]} rotation={[0, 0, a]}>
          <boxGeometry args={[0.004, r * 1.7, 0.002]} />
          <Mat color="#A16207" />
        </mesh>
      ))}
      {ghost ? (
        <group scale={[1, 1.15, 1]}>
          <ShieldBand r={r} inner={0.82} color="#B08A57" />
        </group>
      ) : (
        <mesh position={[0, -r * 1.2, 0]}>
          <cylinderGeometry args={[0.009, 0.011, r * 0.8, 8]} />
          <Mat color="#78350F" />
        </mesh>
      )}
      <mesh scale={[1, ghost ? 1.15 : 1, 1]}>
        <torusGeometry args={[r, ghost ? 0.008 : 0.005, 6, 40]} />
        <Glow color="#FDE68A" intensity={1.8} />
      </mesh>
    </group>
  )
}

function BanhMi() {
  return (
    <group rotation={[0, 0.3, Math.PI / 2]}>
      <mesh scale={[1, 1, 0.75]}>
        <capsuleGeometry args={[0.035, 0.2, 6, 12]} />
        <Mat color="#D97706" rough={0.8} />
      </mesh>
      {[-0.06, 0, 0.06].map((y) => (
        <mesh key={y} position={[0.02, y, 0.022]} rotation={[0, 0, 0.5]}>
          <boxGeometry args={[0.008, 0.035, 0.004]} />
          <Mat color="#FDE68A" />
        </mesh>
      ))}
      <mesh position={[-0.03, 0, 0]} scale={[0.4, 1, 0.6]}>
        <capsuleGeometry args={[0.02, 0.18, 4, 8]} />
        <Mat color="#16A34A" />
      </mesh>
    </group>
  )
}

function MilkTea() {
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.045, 0.036, 0.13, 20, 1, true]} />
        <meshPhysicalMaterial color="#FAFAFA" transmission={0.4} transparent opacity={0.5} roughness={0.15} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.01, 0]}>
        <cylinderGeometry args={[0.042, 0.034, 0.1, 20]} />
        <Mat color="#C08457" rough={0.5} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[Math.cos(i * 2.3) * 0.025, -0.05 + (i % 2) * 0.012, Math.sin(i * 2.3) * 0.025]}>
          <sphereGeometry args={[0.009, 8, 6]} />
          <Mat color="#1C1917" rough={0.3} />
        </mesh>
      ))}
      <mesh position={[0.012, 0.1, 0]} rotation={[0, 0, -0.15]}>
        <cylinderGeometry args={[0.007, 0.007, 0.13, 8]} />
        <Glow color="#F472B6" intensity={1.4} />
      </mesh>
      <mesh position={[0, 0.067, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.046, 20]} />
        <Glow color="#A78BFA" intensity={0.8} opacity={0.6} />
      </mesh>
    </group>
  )
}

/** Folded-paper dragon: a wiggling chain of red/gold diamonds. */
export function PaperDragon({ scale = 1 }: { scale?: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    g.children.forEach((c, i) => {
      if (i === 0) return
      c.position.y = Math.sin(clock.elapsedTime * 7 - i * 0.7) * 0.025
      c.position.x = Math.cos(clock.elapsedTime * 5 - i * 0.6) * 0.015
    })
  })
  return (
    <group ref={ref} scale={scale}>
      <group position={[0, 0, -0.02]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.04, 0.09, 4]} />
          <meshStandardMaterial color="#DC2626" flatShading />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.02, 0.02, -0.01]}>
            <sphereGeometry args={[0.008, 6, 6]} />
            <Glow color="#FDE047" intensity={4} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`h${s}`} position={[s * 0.025, 0.04, 0.03]} rotation={[0.6, 0, s * 0.4]}>
            <coneGeometry args={[0.008, 0.05, 4]} />
            <Mat color="#FBBF24" />
          </mesh>
        ))}
      </group>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[0, 0, 0.05 + i * 0.045]} rotation={[0, Math.PI / 4, 0]} scale={1 - i * 0.11}>
          <octahedronGeometry args={[0.035, 0]} />
          <meshStandardMaterial color={i % 2 ? '#FBBF24' : '#DC2626'} flatShading emissive={i % 2 ? '#78350F' : '#450A0A'} />
        </mesh>
      ))}
    </group>
  )
}


/** Tết firework rocket: red tube, gold cone, fizzing fuse. */
function Firework() {
  const fuse = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (fuse.current) fuse.current.scale.setScalar(0.8 + Math.sin(clock.elapsedTime * 40) * 0.35)
  })
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.16, 12]} />
        <Mat color="#DC2626" rough={0.5} />
      </mesh>
      {[-0.04, 0.03].map((z) => (
        <mesh key={z} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, z]}>
          <cylinderGeometry args={[0.0235, 0.0235, 0.012, 12]} />
          <Glow color="#FBBF24" intensity={1.2} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.105]}>
        <coneGeometry args={[0.026, 0.05, 12]} />
        <Mat color="#FBBF24" metal={0.6} rough={0.3} />
      </mesh>
      <mesh ref={fuse} position={[0, 0, 0.095]}>
        <sphereGeometry args={[0.014, 8, 6]} />
        <Glow color="#FFF3B0" intensity={5} />
      </mesh>
    </group>
  )
}

/** A firework spark after the burst. */
function Spark() {
  return (
    <group>
      <mesh>
        <octahedronGeometry args={[0.03, 0]} />
        <Glow color="#FFF3B0" intensity={5} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.05, 8, 6]} />
        <Glow color="#F472B6" intensity={2} opacity={0.5} />
      </mesh>
    </group>
  )
}

/** Conical palm-leaf hat (nón lá), flies spinning flat. */
function NonLa() {
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh>
        <coneGeometry args={[0.13, 0.08, 28, 1, true]} />
        <meshStandardMaterial color="#E7D39B" roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {[0.012, -0.018].map((y, i) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.13 * (0.5 - y / 0.08) * (i ? 1 : 0.68), 0.002, 4, 32]} />
          <Mat color="#B45309" />
        </mesh>
      ))}
      <mesh position={[0, -0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.13, 0.004, 6, 36]} />
        <Glow color="#FDE68A" intensity={1.4} />
      </mesh>
    </group>
  )
}

/** Shrimp-paste bomb: a purple jar with a lit wick and a stink cloud. */
function MamTom() {
  const cloud = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (cloud.current) cloud.current.rotation.y = clock.elapsedTime * 1.5
  })
  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.07, 18, 14]} />
        <Mat color="#7E22CE" rough={0.4} />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 0.03, 14]} />
        <Mat color="#3B0764" />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <sphereGeometry args={[0.012, 8, 6]} />
        <Glow color="#FDBA74" intensity={4} />
      </mesh>
      <group ref={cloud}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.cos(i * 1.6) * 0.08, 0.02 + (i % 2) * 0.03, Math.sin(i * 1.6) * 0.08]}>
            <sphereGeometry args={[0.03, 8, 6]} />
            <Glow color="#A3E635" intensity={1} opacity={0.45} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Oval magic mirror with a silver frame. */
function MagicMirror({ r, ghost }: { r: number; ghost?: boolean }) {
  return (
    <group scale={[1, 1.25, 1]}>
      <mesh>
        <circleGeometry args={[r, 40]} />
        <meshStandardMaterial color="#E0F2FE" emissive="#7DD3FC" emissiveIntensity={0.9} metalness={1} roughness={0.05} transparent opacity={ghost ? 0.35 : 0.9} side={THREE.DoubleSide} depthWrite={!ghost} toneMapped={false} />
      </mesh>
      <mesh>
        <torusGeometry args={[r, r * (ghost ? 0.11 : 0.09), 10, 48]} />
        <Mat color="#E5E7EB" metal={1} rough={0.2} />
      </mesh>
      <mesh position={[0, r * 1.05, 0]}>
        <octahedronGeometry args={[r * 0.16, 0]} />
        <Glow color="#F0ABFC" intensity={3} />
      </mesh>
      <mesh position={[-r * 0.35, r * 0.35, -0.003]} rotation={[0, 0, 0.7]}>
        <planeGeometry args={[r * 0.12, r * 0.6]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.6} />
      </mesh>
    </group>
  )
}

/** A steaming bowl of phở. */
function PhoBo() {
  const steam = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = steam.current
    if (!g) return
    g.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.6 + i / 3) % 1
      c.position.y = 0.05 + t * 0.12
      c.scale.setScalar(0.6 + t)
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial
      m.opacity = 0.35 * (1 - t)
    })
  })
  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.08, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#FAFAFA" roughness={0.3} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.075, 24]} />
        <Mat color="#B45309" rough={0.3} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[Math.cos(i * 2.1) * 0.035, 0.004, Math.sin(i * 2.1) * 0.035]} rotation={[-Math.PI / 2, 0, i]}>
          <planeGeometry args={[0.035, 0.022]} />
          <Mat color={i === 1 ? '#7F1D1D' : '#16A34A'} />
        </mesh>
      ))}
      <mesh position={[0, -0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.08, 0.005, 6, 32]} />
        <Glow color="#38BDF8" intensity={1.2} />
      </mesh>
      <group ref={steam}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[(i - 1) * 0.025, 0.06, 0]}>
            <sphereGeometry args={[0.018, 8, 6]} />
            <meshBasicMaterial color="#FFFFFF" transparent opacity={0.3} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** A papery hornet nest (held) — the swarm uses <HornetSwarm>. */
function Hive() {
  return (
    <group>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 0.045 - i * 0.03, 0]} scale={[1 - Math.abs(i - 1.3) * 0.18, 0.5, 1 - Math.abs(i - 1.3) * 0.18]}>
          <sphereGeometry args={[0.065, 16, 10]} />
          <Mat color={i % 2 ? '#A16207' : '#CA8A04'} rough={0.9} />
        </mesh>
      ))}
      <mesh position={[0, -0.03, 0.055]}>
        <circleGeometry args={[0.018, 12]} />
        <meshBasicMaterial color="#1C1917" />
      </mesh>
    </group>
  )
}

/** A buzzing ball of hornets (the summoned creature). */
/** Mèo Thần Tài: a white beckoning cat with a red collar, gold bell and a waving paw. */
export function LuckyCat({ scale = 1 }: { scale?: number }) {
  const paw = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (paw.current) paw.current.rotation.x = -0.4 + Math.sin(clock.elapsedTime * 7) * 0.6
  })
  return (
    <group scale={scale}>
      <mesh position={[0, -0.02, 0]} scale={[1, 1.05, 0.85]}>
        <sphereGeometry args={[0.045, 16, 12]} />
        <Mat color="#FAFAFA" rough={0.35} />
      </mesh>
      <mesh position={[0, 0.045, 0]}>
        <sphereGeometry args={[0.035, 16, 12]} />
        <Mat color="#FAFAFA" rough={0.35} />
      </mesh>
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <mesh position={[sx * 0.022, 0.078, 0]} rotation={[0, 0, sx * -0.3]}>
            <coneGeometry args={[0.012, 0.022, 4]} />
            <Mat color="#FAFAFA" />
          </mesh>
          <mesh position={[sx * 0.022, 0.076, 0.004]} rotation={[0, 0, sx * -0.3]}>
            <coneGeometry args={[0.007, 0.014, 4]} />
            <Mat color="#FDA4AF" />
          </mesh>
          {/* closed happy eyes */}
          <mesh position={[sx * 0.013, 0.05, 0.033]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.006, 0.0018, 4, 8, Math.PI]} />
            <meshBasicMaterial color="#18181B" />
          </mesh>
          <mesh position={[sx * 0.022, 0.036, 0.028]}>
            <sphereGeometry args={[0.006, 8, 6]} />
            <meshBasicMaterial color="#FDA4AF" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.04, 0.035]}>
        <sphereGeometry args={[0.0035, 6, 6]} />
        <meshBasicMaterial color="#F43F5E" />
      </mesh>
      {/* red collar + gold bell */}
      <mesh position={[0, 0.014, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.03, 0.005, 6, 20]} />
        <Mat color="#DC2626" />
      </mesh>
      <mesh position={[0, 0.006, 0.032]}>
        <sphereGeometry args={[0.009, 10, 8]} />
        <meshStandardMaterial color="#FACC15" metalness={0.8} roughness={0.2} emissive="#CA8A04" emissiveIntensity={0.6} />
      </mesh>
      {/* gold coin held in front */}
      <mesh position={[0.018, -0.03, 0.038]} rotation={[0, 0, 0.2]}>
        <cylinderGeometry args={[0.017, 0.017, 0.004, 16]} />
        <meshStandardMaterial color="#FACC15" metalness={0.8} roughness={0.25} emissive="#A16207" emissiveIntensity={0.5} />
      </mesh>
      {/* waving paw */}
      <group ref={paw} position={[-0.035, 0.03, 0.01]}>
        <mesh position={[0, 0.02, 0]}>
          <capsuleGeometry args={[0.009, 0.03, 4, 8]} />
          <Mat color="#FAFAFA" />
        </mesh>
      </group>
      <mesh>
        <sphereGeometry args={[0.08, 12, 10]} />
        <Glow color="#FDE047" intensity={1.2} opacity={0.12} />
      </mesh>
    </group>
  )
}

export function HornetSwarm({ scale = 1 }: { scale?: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime
    g.children.forEach((c, i) => {
      c.position.set(Math.sin(t * (5 + i) + i) * 0.07, Math.cos(t * (6 + i * 0.7) + i * 2) * 0.05, Math.sin(t * (4 + i * 0.5) + i * 3) * 0.06)
    })
  })
  return (
    <group ref={ref} scale={scale}>
      {Array.from({ length: 7 }, (_, i) => (
        <group key={i}>
          <mesh scale={[0.8, 0.8, 1.4]}>
            <sphereGeometry args={[0.014, 8, 6]} />
            <meshStandardMaterial color={i % 2 ? '#FACC15' : '#1C1917'} emissive={i % 2 ? '#854D0E' : '#000000'} />
          </mesh>
          <mesh position={[0, 0.012, 0]} rotation={[0, 0, 0.4]}>
            <planeGeometry args={[0.028, 0.012]} />
            <meshBasicMaterial color="#E0F2FE" transparent opacity={0.6} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Shockwave travelling along the ground (hammer slam). */
function GroundWave({ width }: { width: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.y = 0.8 + Math.sin(clock.elapsedTime * 30) * 0.25
  })
  return (
    <group ref={ref}>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[width, 0.24, 0.06]} />
        <Glow color="#7DD3FC" intensity={2.6} opacity={0.75} />
      </mesh>
      {[-0.35, 0, 0.35].map((x) => (
        <mesh key={x} position={[x * width, 0.25, 0]} rotation={[0, 0, Math.PI / 2 + x]}>
          <coneGeometry args={[0.05, 0.3, 4]} />
          <Glow color="#E0F2FE" intensity={3.5} />
        </mesh>
      ))}
    </group>
  )
}

/** Small water pellet from the water gun / fire spit from a dragon. */
function Pellet({ color }: { color: string }) {
  return (
    <mesh>
      <sphereGeometry args={[0.045, 10, 8]} />
      <Glow color={color} intensity={2.4} />
    </mesh>
  )
}

/** A wobbling water balloon with a knot. */
function WaterBalloon() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = clock.elapsedTime * 7
    m.scale.set(1 + Math.sin(t) * 0.06, 1.1 - Math.sin(t) * 0.06, 1 + Math.cos(t) * 0.05)
  })
  return (
    <group>
      <mesh ref={ref}>
        <sphereGeometry args={[0.075, 24, 18]} />
        <meshPhysicalMaterial color="#38BDF8" roughness={0.05} metalness={0} transmission={0.5} thickness={0.05} clearcoat={1} transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, -0.085, 0]}>
        <coneGeometry args={[0.014, 0.025, 8]} />
        <Mat color="#0EA5E9" rough={0.4} />
      </mesh>
      <mesh position={[-0.025, 0.03, 0.06]}>
        <sphereGeometry args={[0.012, 8, 6]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.8} />
      </mesh>
    </group>
  )
}

/** Where the slingshot's band is tied, in the fork's own frame. */
export const SLING_SCALE = 1.1
export const SLING_TIPS: [number, number, number][] = [
  [-0.05 * SLING_SCALE, 0.058 * SLING_SCALE, 0],
  [0.05 * SLING_SCALE, 0.058 * SLING_SCALE, 0],
]

/** Just the wooden Y-fork (the band is drawn separately while you pull it). */
export function SlingshotFork() {
  return (
    <group scale={SLING_SCALE}>
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[0.012, 0.014, 0.11, 8]} />
        <Mat color="#92400E" rough={0.8} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.028, 0.025, 0]} rotation={[0, 0, -s * 0.5]}>
          <cylinderGeometry args={[0.01, 0.012, 0.075, 8]} />
          <Mat color="#A16207" rough={0.8} />
        </mesh>
      ))}
    </group>
  )
}

/** Y-shaped wooden slingshot with a rubber band. */
function Slingshot() {
  return (
    <group>
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[0.012, 0.014, 0.11, 8]} />
        <Mat color="#92400E" rough={0.8} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.028, 0.025, 0]} rotation={[0, 0, -s * 0.5]}>
          <cylinderGeometry args={[0.01, 0.012, 0.075, 8]} />
          <Mat color="#A16207" rough={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.055, 0.006]}>
        <boxGeometry args={[0.09, 0.006, 0.006]} />
        <Mat color="#DC2626" rough={0.5} />
      </mesh>
      <mesh position={[0, 0.055, 0.012]}>
        <sphereGeometry args={[0.012, 8, 6]} />
        <Mat color="#A8A29E" rough={0.9} />
      </mesh>
    </group>
  )
}

function Pebble() {
  return (
    <mesh scale={[1, 0.8, 0.9]}>
      <icosahedronGeometry args={[0.035, 0]} />
      <meshStandardMaterial color="#A8A29E" roughness={0.9} flatShading emissive="#FDE047" emissiveIntensity={0.25} />
    </mesh>
  )
}

/** Horseshoe magnet held up like a shield, crackling at the poles. */
function Magnet({ r, ghost }: { r: number; ghost?: boolean }) {
  const field = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (field.current) field.current.rotation.z = clock.elapsedTime * 2
  })
  const op = 1
  // In your own view the glove hides the middle: lift the magnet above your fingers.
  return (
    <group position={[0, ghost ? r * 0.8 : 0, 0]}>
      <mesh rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[r, r * 0.26, 12, 32, Math.PI]} />
        <meshStandardMaterial color="#DC2626" roughness={0.35} metalness={0.3} transparent={ghost} opacity={op} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * r, r * 0.3, 0]}>
            <cylinderGeometry args={[r * 0.26, r * 0.26, r * 0.6, 16]} />
            <meshStandardMaterial color="#DC2626" roughness={0.35} metalness={0.3} transparent={ghost} opacity={op} />
          </mesh>
          <mesh position={[s * r, r * 0.72, 0]}>
            <cylinderGeometry args={[r * 0.26, r * 0.26, r * 0.26, 16]} />
            <meshStandardMaterial color="#E5E7EB" roughness={0.2} metalness={1} transparent={ghost} opacity={op} />
          </mesh>
        </group>
      ))}
      <mesh ref={field} position={[0, r * 0.45, 0]}>
        <torusGeometry args={[r * 1.35, r * 0.03, 6, 40]} />
        <Glow color="#F87171" intensity={2.4} opacity={ghost ? 0.25 : 0.6} />
      </mesh>
    </group>
  )
}

/** A clay pot of bubbling red tom-yum with chillies. */
function LauThai() {
  const bubbles = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    bubbles.current?.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.9 + i / 4) % 1
      c.position.y = 0.035 + t * 0.09
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial
      m.opacity = 0.5 * (1 - t)
    })
  })
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.085, 0.07, 0.07, 24, 1, true]} />
        <meshStandardMaterial color="#78350F" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.07, 24]} />
        <Mat color="#78350F" />
      </mesh>
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.08, 24]} />
        <Glow color="#EF4444" intensity={0.9} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[Math.cos(i * 2.2) * 0.04, 0.03, Math.sin(i * 2.2) * 0.04]} rotation={[0, i, Math.PI / 2]}>
          <capsuleGeometry args={[0.007, 0.03, 4, 8]} />
          <Mat color={i === 1 ? '#16A34A' : '#DC2626'} rough={0.4} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.092, 0.015, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.014, 0.004, 6, 12]} />
          <Mat color="#451A03" />
        </mesh>
      ))}
      <group ref={bubbles}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.cos(i * 1.7) * 0.03, 0.04, Math.sin(i * 1.7) * 0.03]}>
            <sphereGeometry args={[0.014, 8, 6]} />
            <meshBasicMaterial color="#FECACA" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Đèn Ông Sao: a red five-pointed star lantern glowing from a candle inside, on a bamboo stick, gently spinning. */
export function StarLantern({ scale = 1 }: { scale?: number }) {
  const spin = useRef<THREE.Group>(null)
  const geo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(starShape(0.075, 0.034), { depth: 0.028, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 })
    g.center()
    return g
  }, [])
  useFrame(({ clock }) => {
    if (spin.current) spin.current.rotation.y = Math.sin(clock.elapsedTime * 2.2) * 0.6
  })
  return (
    <group scale={scale}>
      <group ref={spin}>
        <mesh geometry={geo}>
          <meshStandardMaterial color="#EF4444" emissive="#F97316" emissiveIntensity={1.1} roughness={0.35} transparent opacity={0.92} toneMapped={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.022, 12, 10]} />
          <Glow color="#FDE68A" intensity={4} />
        </mesh>
        {/* yellow tassels on the two lower points */}
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * 0.045, -0.075, 0]}>
            <coneGeometry args={[0.008, 0.035, 6]} />
            <Glow color="#FACC15" intensity={1.4} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, -0.1, 0.03]} rotation={[0.5, 0, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.11, 6]} />
        <Mat color="#A16207" rough={0.8} />
      </mesh>
    </group>
  )
}

/** Bánh trung thu: a golden-brown mooncake with a pressed flower pattern. */
function MoonCake({ scale = 1 }: { scale?: number }) {
  return (
    <group scale={scale}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.024, 16]} />
        <Mat color="#B45309" rough={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.0125]}>
        <torusGeometry args={[0.026, 0.004, 6, 16]} />
        <Mat color="#D97706" rough={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.013]}>
        <circleGeometry args={[0.011, 12]} />
        <Glow color="#FDE68A" intensity={1.2} />
      </mesh>
    </group>
  )
}

/** Thỏ Ngọc: the jade moon rabbit — white, long pink-lined ears, holding a mooncake. */
export function MoonRabbit({ scale = 1 }: { scale?: number }) {
  const ears = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ears.current) ears.current.rotation.z = Math.sin(clock.elapsedTime * 5) * 0.12
  })
  return (
    <group scale={scale}>
      <mesh position={[0, -0.02, 0]} scale={[1, 1.1, 0.9]}>
        <sphereGeometry args={[0.042, 16, 12]} />
        <meshStandardMaterial color="#F0FDF4" emissive="#BBF7D0" emissiveIntensity={0.25} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.042, 0.004]}>
        <sphereGeometry args={[0.032, 16, 12]} />
        <meshStandardMaterial color="#F0FDF4" emissive="#BBF7D0" emissiveIntensity={0.25} roughness={0.4} />
      </mesh>
      <group ref={ears} position={[0, 0.07, 0]}>
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * 0.014, 0.03, 0]} rotation={[0, 0, sx * -0.18]}>
            <mesh>
              <capsuleGeometry args={[0.009, 0.05, 4, 8]} />
              <Mat color="#F0FDF4" rough={0.4} />
            </mesh>
            <mesh position={[0, 0, 0.006]} scale={[0.55, 0.85, 0.5]}>
              <capsuleGeometry args={[0.009, 0.05, 4, 8]} />
              <Mat color="#FDA4AF" />
            </mesh>
          </group>
        ))}
      </group>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * 0.012, 0.048, 0.03]}>
          <sphereGeometry args={[0.0045, 8, 6]} />
          <meshBasicMaterial color="#E11D48" />
        </mesh>
      ))}
      <mesh position={[0, 0.038, 0.034]}>
        <sphereGeometry args={[0.004, 6, 6]} />
        <meshBasicMaterial color="#FDA4AF" />
      </mesh>
      <group position={[0, -0.02, 0.04]}>
        <MoonCake scale={0.7} />
      </group>
    </group>
  )
}

/** Kẹo gậy: a red-and-white striped candy cane. */
function CandyCane() {
  const stripes = 9
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      {Array.from({ length: stripes }, (_, i) => (
        <mesh key={i} position={[0, -0.09 + i * 0.022, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.022, 10]} />
          <Mat color={i % 2 ? '#FAFAFA' : '#DC2626'} rough={0.25} />
        </mesh>
      ))}
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 6) * Math.PI
        return (
          <mesh key={`h${i}`} position={[0.035 - Math.cos(a) * 0.035, 0.11 + Math.sin(a) * 0.035, 0]}>
            <sphereGeometry args={[0.0145, 10, 8]} />
            <Mat color={i % 2 ? '#FAFAFA' : '#DC2626'} rough={0.25} />
          </mesh>
        )
      })}
    </group>
  )
}

/** A wrapped gift box with a gold ribbon (what Santa throws). */
function GiftBox({ scale = 1 }: { scale?: number }) {
  return (
    <group scale={scale}>
      <mesh>
        <boxGeometry args={[0.06, 0.05, 0.06]} />
        <Mat color="#16A34A" rough={0.5} />
      </mesh>
      <mesh>
        <boxGeometry args={[0.064, 0.054, 0.014]} />
        <Glow color="#FACC15" intensity={0.8} />
      </mesh>
      <mesh>
        <boxGeometry args={[0.014, 0.054, 0.064]} />
        <Glow color="#FACC15" intensity={0.8} />
      </mesh>
    </group>
  )
}

/** Ông Già Noel: round red suit, white beard, pompom hat, waving. */
export function Santa({ scale = 1 }: { scale?: number }) {
  const arm = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (arm.current) arm.current.rotation.z = -0.6 + Math.sin(clock.elapsedTime * 6) * 0.5
  })
  return (
    <group scale={scale}>
      <mesh position={[0, -0.02, 0]} scale={[1, 1.05, 0.9]}>
        <sphereGeometry args={[0.046, 16, 12]} />
        <Mat color="#DC2626" rough={0.6} />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.044, 0.007, 6, 20]} />
        <Mat color="#18181B" />
      </mesh>
      <mesh position={[0, 0.045, 0]}>
        <sphereGeometry args={[0.03, 14, 10]} />
        <Mat color="#FCD9B6" rough={0.6} />
      </mesh>
      <mesh position={[0, 0.028, 0.02]} rotation={[Math.PI - 0.35, 0, 0]}>
        <coneGeometry args={[0.03, 0.05, 12]} />
        <Mat color="#FAFAFA" rough={0.9} />
      </mesh>
      <mesh position={[0, 0.082, -0.004]} rotation={[-0.25, 0, 0]}>
        <coneGeometry args={[0.03, 0.055, 12]} />
        <Mat color="#DC2626" rough={0.6} />
      </mesh>
      <mesh position={[0, 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.03, 0.007, 6, 18]} />
        <Mat color="#FAFAFA" rough={0.9} />
      </mesh>
      <mesh position={[0, 0.11, -0.016]}>
        <sphereGeometry args={[0.009, 8, 6]} />
        <Mat color="#FAFAFA" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.01, 0.05, 0.027]}>
          <sphereGeometry args={[0.0035, 6, 6]} />
          <meshBasicMaterial color="#18181B" />
        </mesh>
      ))}
      <group ref={arm} position={[0.04, 0.0, 0]}>
        <mesh position={[0.018, 0.012, 0]}>
          <capsuleGeometry args={[0.009, 0.03, 4, 8]} />
          <Mat color="#DC2626" />
        </mesh>
      </group>
      <group position={[-0.05, -0.03, 0.02]}>
        <GiftBox scale={0.7} />
      </group>
    </group>
  )
}

/** Hợp Thể: a fused weapon wears a spinning ring of light in its two colours. */
function FusionAura({ a, b, r = 0.11, children }: { a: string; b: string; r?: number; children: React.ReactNode }) {
  const ring = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!ring.current) return
    // Spins in its own plane only: a wobbling tilt read as the item jittering in the hand.
    ring.current.rotation.z = clock.elapsedTime * 3
  })
  return (
    <group>
      {children}
      <group ref={ring}>
        <mesh>
          <torusGeometry args={[r, r * 0.05, 6, 32, Math.PI]} />
          <Glow color={a} intensity={2.6} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[r, r * 0.05, 6, 32, Math.PI]} />
          <Glow color={b} intensity={2.6} />
        </mesh>
      </group>
    </group>
  )
}

export type ModelVariant = 'held' | 'flying'

interface WeaponModelProps {
  weaponId: string
  variant?: ModelVariant
  /** Shield radius (m) — shields are drawn at the size they block. */
  shieldRadius?: number
  laneWidth?: number
  /** See-through version (your own shield, held in front of your eyes). */
  ghost?: boolean
  /** A small fragment (firework spark). */
  spark?: boolean
}

/** The 3D model of a weapon, held in a hand or flying as a projectile. */
export function WeaponModel({ weaponId, variant = 'held', shieldRadius = 0.17, laneWidth = 1, ghost = false, spark = false }: WeaponModelProps) {
  switch (weaponId) {
    case 'fireworks':
      return spark ? <Spark /> : <Firework />
    case 'non-la':
      return <NonLa />
    case 'mam-tom':
      return <MamTom />
    case 'magic-mirror':
      return <MagicMirror r={shieldRadius} ghost={ghost} />
    case 'pho-bo':
      return <PhoBo />
    case 'hornets':
      return variant === 'flying' ? <Pellet color="#FACC15" /> : <Hive />
    case 'fireball':
      return <Fireball />
    case 'dart':
      return <Dart />
    case 'bow':
      return variant === 'flying' ? <Arrow /> : <Bow />
    case 'water-gun':
      return variant === 'flying' ? <Pellet color="#38BDF8" /> : <WaterGun />
    case 'thunder-hammer':
      return variant === 'flying' ? <GroundWave width={laneWidth} /> : <Hammer />
    case 'claws':
      return variant === 'flying' ? <ClawWave /> : <Claws />
    case 'flip-flop':
      return <FlipFlop />
    case 'durian':
      return <Durian />
    case 'laser-glasses':
      return <LaserGlasses />
    case 'chicken':
      return <Chicken />
    case 'star-shield':
      return <StarShield r={shieldRadius} ghost={ghost} />
    case 'frying-pan':
      return <FryingPan r={shieldRadius} ghost={ghost} />
    case 'umbrella':
      return <Umbrella r={shieldRadius} ghost={ghost} />
    case 'palm-fan':
      return <PalmFan r={shieldRadius} ghost={ghost} />
    case 'coconut':
      return <Coconut />
    case 'kite':
      return <Kite />
    case 'snowball':
      return <Snowball />
    case 'ice-wall':
      return <IceWall r={shieldRadius} ghost={ghost} />
    case 'cocoa':
      return <Cocoa />
    case 'banh-chung':
      return <BanhChung r={shieldRadius} ghost={ghost} />
    case 'li-xi':
      return <LiXi />
    case 'lucky-cat':
      return <LuckyCat scale={1.6} />
    case 'cat-fortune':
      return (
        <FusionAura a="#FACC15" b="#DC2626" r={0.13}>
          <LuckyCat scale={1.9} />
        </FusionAura>
      )
    case 'keo-gay':
      return <CandyCane />
    case 'ong-gia-noel':
      return variant === 'flying' ? <GiftBox scale={1.4} /> : <Santa scale={1.5} />
    case 'ong-gia-tuyet':
      return variant === 'flying' ? (
        <Snowball />
      ) : (
        <FusionAura a="#DC2626" b="#7DD3FC" r={0.13}>
          <Santa scale={1.6} />
        </FusionAura>
      )
    case 'den-ong-sao':
      return <StarLantern />
    case 'ruoc-den':
      return (
        <FusionAura a="#FACC15" b="#EF4444" r={0.13}>
          <StarLantern scale={1.35} />
        </FusionAura>
      )
    case 'tho-ngoc':
      return variant === 'flying' ? <MoonCake scale={1.4} /> : <MoonRabbit scale={1.5} />
    case 'firecracker':
      return spark ? (
        <Spark />
      ) : (
        <FusionAura a="#DC2626" b="#FACC15" r={0.11}>
          <Firework />
        </FusionAura>
      )
    case 'banh-mi':
      return <BanhMi />
    case 'milk-tea':
      return <MilkTea />
    case 'paper-dragon':
      return variant === 'flying' ? <Pellet color="#FB923C" /> : <PaperDragon />
    case 'water-balloon':
      return <WaterBalloon />
    case 'slingshot':
      return variant === 'flying' ? (
        <Pebble />
      ) : (
        <group scale={1.8} position={[0, 0.07, 0]}>
          <Slingshot />
        </group>
      )
    case 'magnet':
      return <Magnet r={shieldRadius} ghost={ghost} />
    case 'lau-thai':
      return <LauThai />
    // ── Hợp Thể ──
    case 'fire-arrow':
      return variant === 'flying' ? (
        <FusionAura a="#F97316" b="#FDE047" r={0.06}>
          <Arrow />
        </FusionAura>
      ) : (
        <FusionAura a="#F97316" b="#FDE047" r={0.16}>
          <Bow />
        </FusionAura>
      )
    case 'ice-arrow':
      return variant === 'flying' ? (
        <FusionAura a="#A5F3FC" b="#F0F9FF" r={0.06}>
          <Arrow />
          <group scale={0.5}>
            <Snowball />
          </group>
        </FusionAura>
      ) : (
        <FusionAura a="#A5F3FC" b="#F0F9FF" r={0.16}>
          <Bow />
        </FusionAura>
      )
    case 'ice-gun':
      return variant === 'flying' ? (
        <group scale={0.55}>
          <Snowball />
        </group>
      ) : (
        <FusionAura a="#38BDF8" b="#F0F9FF" r={0.12}>
          <WaterGun />
        </FusionAura>
      )
    case 'steam-bomb':
      return (
        <FusionAura a="#F97316" b="#38BDF8" r={0.11}>
          <group scale={1.2}>
            <WaterBalloon />
          </group>
          <Fireball />
        </FusionAura>
      )
    case 'storm-hammer':
      return variant === 'flying' ? (
        <GroundWave width={laneWidth} />
      ) : (
        <FusionAura a="#38BDF8" b="#FDE047" r={0.13}>
          <Hammer />
        </FusionAura>
      )
    case 'magnet-pan':
      return (
        <FusionAura a="#F87171" b="#A1A1AA" r={shieldRadius * 1.15}>
          <FryingPan r={shieldRadius} ghost={ghost} />
          <group position={[0, shieldRadius * 0.9, 0.02]} scale={0.45}>
            <Magnet r={shieldRadius} />
          </group>
        </FusionAura>
      )
    case 'hotpot-deluxe':
      return (
        <FusionAura a="#EF4444" b="#FDE68A" r={0.12}>
          <group scale={1.2}>
            <LauThai />
          </group>
        </FusionAura>
      )
    // ── Siêu Anh Hùng (hero-models.tsx) ──
    case 'web-shooter':
    case 'repulsor-glove':
    case 'rage-fist':
    case 'six-gem-gauntlet':
    case 'boomerang-shield':
    case 'portal-ring':
      return <HeroModel weaponId={weaponId} variant={variant} shieldRadius={shieldRadius} laneWidth={laneWidth} ghost={ghost} />
    default:
      return <Pellet color="#A78BFA" />
  }
}

/** Colour of a weapon's trail / impact sparks. */
export const WEAPON_COLOR: Record<string, string> = {
  fireball: '#FF7A1A',
  dart: '#FDE047',
  bow: '#A78BFA',
  'water-gun': '#38BDF8',
  'thunder-hammer': '#7DD3FC',
  claws: '#BAE6FD',
  'flip-flop': '#60A5FA',
  durian: '#A3E635',
  'laser-glasses': '#F43F5E',
  chicken: '#FAFAFA',
  'paper-dragon': '#FB923C',
  fireworks: '#F472B6',
  'non-la': '#FDE68A',
  'mam-tom': '#A3E635',
  'magic-mirror': '#7DD3FC',
  hornets: '#FACC15',
  'water-balloon': '#38BDF8',
  slingshot: '#E5E7EB',
  magnet: '#F87171',
  'lau-thai': '#EF4444',
  coconut: '#A16207',
  kite: '#DC2626',
  'palm-fan': '#FDE68A',
  snowball: '#A5F3FC',
  'ice-wall': '#7DD3FC',
  cocoa: '#B45309',
  'banh-chung': '#22C55E',
  'li-xi': '#DC2626',
  'lucky-cat': '#FDE047',
  'cat-fortune': '#FACC15',
  firecracker: '#EF4444',
  'den-ong-sao': '#F97316',
  'keo-gay': '#F87171',
  'ong-gia-noel': '#DC2626',
  'ong-gia-tuyet': '#7DD3FC',
  'ruoc-den': '#FACC15',
  'tho-ngoc': '#BBF7D0',
  'fire-arrow': '#F97316',
  'steam-bomb': '#FDBA74',
  'storm-hammer': '#38BDF8',
  'magnet-pan': '#F87171',
  'hotpot-deluxe': '#EF4444',
  'ice-arrow': '#A5F3FC',
  'ice-gun': '#7DD3FC',
  ...HERO_COLORS,
}
