'use client'
// Siêu Anh Hùng pack — original low-poly models (no real characters, logos or
// costume colour schemes): a graphite web cartridge, a teal-and-copper palm
// emitter, a stone fist, a jade bracer, a graphite throwing disc and a cyan
// spark ring.
//
// Worn gauntlets are authored at real hand size, origin on the wrist, +y up the
// fingers, +z out of the back of the hand (towards you), −z the palm side.
// Shields follow weapon-models.tsx: radius `r`, face towards you.

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

/**
 * Live values the battle loop writes every frame for the held gauntlet's glow
 * (presentation only — never read by the engine).
 */
export const HERO_LIVE = { charge: 0, snapAt: -1e9 }

function Glow({ color, intensity = 2.2, opacity }: { color: string; intensity?: number; opacity?: number }) {
  return (
    <meshStandardMaterial
      color={color}
      emissive={color}
      emissiveIntensity={intensity}
      toneMapped={false}
      transparent={opacity !== undefined}
      opacity={opacity ?? 1}
      depthWrite={opacity === undefined}
    />
  )
}

function Mat({ color, rough = 0.55, metal = 0.2 }: { color: string; rough?: number; metal?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
}

/** Palm centre above the wrist origin (m) for the template hand. */
const PALM_Y = 0.058

// ── Tơ Nhện Bắn Tay ──────────────────────────────────────────

function WebShooter() {
  return (
    <group>
      {/* Wrist band */}
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.034, 0.033, 0.026, 18, 1, true]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.006, 0]}>
        <torusGeometry args={[0.0345, 0.003, 6, 24]} />
        <Glow color="#2DD4BF" intensity={1.6} />
      </mesh>
      {/* Cartridge on the palm side, nozzle towards the fingers */}
      <mesh position={[0, 0.012, -0.034]}>
        <boxGeometry args={[0.024, 0.03, 0.012]} />
        <Mat color="#64748B" metal={0.7} rough={0.3} />
      </mesh>
      <mesh position={[0, 0.032, -0.036]}>
        <coneGeometry args={[0.006, 0.014, 8]} />
        <Mat color="#CBD5E1" metal={0.9} rough={0.2} />
      </mesh>
      <mesh position={[0, 0.012, -0.041]}>
        <circleGeometry args={[0.006, 12]} />
        <Glow color="#F8FAFC" intensity={1.4} />
      </mesh>
    </group>
  )
}

/** A flying blob of web: a white core with strands sticking out. */
function WebBlob() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * 5
  })
  return (
    <group ref={ref}>
      <mesh>
        <icosahedronGeometry args={[0.045, 0]} />
        <Glow color="#F8FAFC" intensity={1.6} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0]} rotation={[0, 0, a + Math.PI / 2]}>
            <cylinderGeometry args={[0.004, 0.004, 0.11, 4]} />
            <Glow color="#E2E8F0" intensity={1.2} opacity={0.85} />
          </mesh>
        )
      })}
      <mesh>
        <torusGeometry args={[0.08, 0.003, 4, 20]} />
        <Glow color="#E2E8F0" intensity={1.2} opacity={0.7} />
      </mesh>
    </group>
  )
}

// ── Găng Phản Lực ────────────────────────────────────────────

function RepulsorGlove() {
  const glow = useRef<THREE.MeshStandardMaterial>(null)
  const halo = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const c = HERO_LIVE.charge
    if (glow.current) glow.current.emissiveIntensity = 1.6 + c * 4 + Math.sin(clock.elapsedTime * 6) * 0.2
    if (halo.current) {
      halo.current.visible = c > 0.02
      halo.current.scale.setScalar(0.6 + c * 1.1)
    }
  })
  const tri = useMemo(() => {
    const s = new THREE.Shape()
    const r = 0.016
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i / 3) * Math.PI * 2
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    s.closePath()
    return s
  }, [])
  return (
    <group>
      {/* Cuff */}
      <mesh position={[0, 0.004, 0]}>
        <cylinderGeometry args={[0.036, 0.034, 0.03, 16, 1, true]} />
        <meshStandardMaterial color="#115E59" roughness={0.4} metalness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <torusGeometry args={[0.035, 0.003, 6, 20]} />
        <Mat color="#B45309" metal={0.8} rough={0.3} />
      </mesh>
      {/* Plate over the back of the hand */}
      <mesh position={[0, PALM_Y, 0.016]}>
        <boxGeometry args={[0.05, 0.056, 0.006]} />
        <Mat color="#0D9488" metal={0.55} rough={0.35} />
      </mesh>
      <mesh position={[0, PALM_Y + 0.01, 0.021]}>
        <boxGeometry args={[0.032, 0.008, 0.004]} />
        <Mat color="#D97706" metal={0.8} rough={0.3} />
      </mesh>
      {/* Triangular emitter in the palm (its glow shows round the hand) */}
      <mesh position={[0, PALM_Y, -0.02]} rotation={[0, Math.PI, 0]}>
        <shapeGeometry args={[tri]} />
        <meshStandardMaterial ref={glow} color="#A5F3FC" emissive="#22D3EE" emissiveIntensity={1.6} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={halo} position={[0, PALM_Y, -0.024]} visible={false}>
        <ringGeometry args={[0.03, 0.06, 3, 1]} />
        <Glow color="#67E8F9" intensity={3} opacity={0.55} />
      </mesh>
    </group>
  )
}

/** The blast in flight: a bright bolt with a triangular shock ring. */
function RepulsorBolt() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * 8
  })
  return (
    <group ref={ref}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.05, 0.16, 4, 10]} />
        <Glow color="#E0F2FE" intensity={4} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.085, 0.2, 4, 10]} />
        <Glow color="#22D3EE" intensity={2.2} opacity={0.45} />
      </mesh>
      <mesh position={[0, 0, 0.12]}>
        <ringGeometry args={[0.09, 0.13, 3, 1]} />
        <Glow color="#67E8F9" intensity={2.6} opacity={0.6} />
      </mesh>
    </group>
  )
}

// ── Nắm Đấm Cuồng Nộ ─────────────────────────────────────────

/** A stone shell round the fist, glowing cracks. Origin on the knuckles. */
function RageFist() {
  const cracks = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (cracks.current) cracks.current.emissiveIntensity = 2 + Math.sin(clock.elapsedTime * 5) * 0.8
  })
  return (
    <group>
      <mesh scale={[1.25, 1, 0.95]}>
        <dodecahedronGeometry args={[0.058, 0]} />
        <Mat color="#8A817C" rough={0.85} metal={0.05} />
      </mesh>
      {[-0.03, -0.01, 0.01, 0.03].map((x, i) => (
        <mesh key={x} position={[x * 1.3, 0.04 - Math.abs(x) * 0.3, -0.035]} rotation={[0.3, 0, i * 0.4]}>
          <dodecahedronGeometry args={[0.02, 0]} />
          <Mat color="#A8A29E" rough={0.8} metal={0.05} />
        </mesh>
      ))}
      <mesh position={[0, 0.0, 0.052]} rotation={[0, 0, 0.5]}>
        <boxGeometry args={[0.07, 0.006, 0.004]} />
        <meshStandardMaterial ref={cracks} color="#FDBA74" emissive="#F97316" emissiveIntensity={2} toneMapped={false} />
      </mesh>
      <mesh position={[0.012, -0.018, 0.05]} rotation={[0, 0, -0.7]}>
        <boxGeometry args={[0.05, 0.005, 0.004]} />
        <Glow color="#F97316" intensity={2.2} />
      </mesh>
      {/* Wrist guard */}
      <mesh position={[0, -0.075, 0]}>
        <cylinderGeometry args={[0.04, 0.036, 0.035, 10]} />
        <Mat color="#44403C" rough={0.8} metal={0.1} />
      </mesh>
    </group>
  )
}

/** The shockwave: rock spikes bursting out of the ground along a glowing seam. */
function RockWave({ width }: { width: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.y = 0.85 + Math.sin(clock.elapsedTime * 26) * 0.2
  })
  return (
    <group ref={ref}>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[width, 0.08, 0.1]} />
        <Glow color="#F97316" intensity={2.4} opacity={0.7} />
      </mesh>
      {[-0.42, -0.2, 0, 0.2, 0.42].map((x, i) => (
        <mesh key={x} position={[x * width, 0.14 + (i % 2) * 0.05, 0]} rotation={[0, i, 0]}>
          <coneGeometry args={[0.07, 0.3 + (i % 2) * 0.1, 5]} />
          <Mat color="#57534E" rough={0.9} metal={0} />
        </mesh>
      ))}
    </group>
  )
}

// ── Găng Lục Ngọc ────────────────────────────────────────────

const GEMS = ['#34D399', '#6EE7B7', '#A7F3D0', '#10B981', '#F0FDFA', '#059669']

function SixGemGauntlet() {
  const gems = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = gems.current
    if (!g) return
    const since = performance.now() - HERO_LIVE.snapAt
    const flash = since >= 0 && since < 500 ? 1 - since / 500 : 0
    g.children.forEach((c, i) => {
      const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial
      m.emissiveIntensity = 1.4 + flash * 5 + Math.sin(clock.elapsedTime * 3 + i) * 0.35
    })
  })
  return (
    <group>
      {/* Jade bracer with a pale metal edge */}
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.037, 0.034, 0.04, 16, 1, true]} />
        <meshStandardMaterial color="#065F46" roughness={0.35} metalness={0.45} side={THREE.DoubleSide} />
      </mesh>
      {[0.026, -0.014].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <torusGeometry args={[0.036, 0.0028, 6, 22]} />
          <Mat color="#D6D3D1" metal={0.85} rough={0.25} />
        </mesh>
      ))}
      {/* A leaf-shaped plate up the back of the hand */}
      <mesh position={[0, PALM_Y - 0.004, 0.017]} scale={[1, 1.35, 0.25]}>
        <sphereGeometry args={[0.03, 14, 10]} />
        <Mat color="#047857" metal={0.4} rough={0.35} />
      </mesh>
      <group ref={gems}>
        {GEMS.map((c, i) => {
          // Five along the knuckle arc, one big on the back of the hand.
          const big = i === 5
          const a = ((i - 2) / 4) * 1.1
          const pos: [number, number, number] = big ? [0, PALM_Y - 0.008, 0.026] : [Math.sin(a) * 0.03, PALM_Y + 0.026 + Math.cos(a) * 0.006, 0.022]
          return (
            <mesh key={i} position={pos} scale={big ? 1.5 : 1}>
              <octahedronGeometry args={[0.0065, 0]} />
              <meshStandardMaterial color={c} emissive={c} emissiveIntensity={1.4} toneMapped={false} roughness={0.15} />
            </mesh>
          )
        })}
      </group>
    </group>
  )
}

// ── Khiên Bay Hồi Lực ────────────────────────────────────────

function BoomerangShield({ r, ghost, spin }: { r: number; ghost?: boolean; spin?: boolean }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (spin && ref.current) ref.current.rotation.z += dt * 14
  })
  const blade = useMemo(() => {
    // A curved blade (one of three) — the disc's emblem.
    const s = new THREE.Shape()
    s.moveTo(0, r * 0.1)
    s.quadraticCurveTo(r * 0.38, r * 0.3, r * 0.2, r * 0.72)
    s.quadraticCurveTo(r * 0.12, r * 0.38, -r * 0.08, r * 0.14)
    s.closePath()
    return s
  }, [r])
  return (
    <group ref={ref}>
      <mesh>
        <circleGeometry args={[ghost ? r * 0.78 : r, 40]} />
        <meshStandardMaterial color="#1F2937" emissive="#0EA5E9" emissiveIntensity={0.25} metalness={0.6} roughness={0.35} transparent opacity={ghost ? 0.3 : 0.95} side={THREE.DoubleSide} depthWrite={!ghost} />
      </mesh>
      {ghost && (
        <mesh>
          <ringGeometry args={[r * 0.78, r, 48, 1]} />
          <meshStandardMaterial color="#374151" metalness={0.7} roughness={0.3} side={THREE.DoubleSide} transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
      <mesh>
        <torusGeometry args={[r, r * 0.07, 8, 48]} />
        <Glow color="#38BDF8" intensity={2.2} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]} position={[0, 0, 0.004]}>
          <shapeGeometry args={[blade]} />
          <Glow color="#FBBF24" intensity={1.5} opacity={ghost ? 0.55 : 0.95} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.006]}>
        <circleGeometry args={[r * 0.12, 16]} />
        <Mat color="#E5E7EB" metal={0.9} rough={0.2} />
      </mesh>
    </group>
  )
}

// ── Vòng Cổng Không Gian ─────────────────────────────────────

function PortalRing({ r, ghost }: { r: number; ghost?: boolean }) {
  const swirl = useRef<THREE.Group>(null)
  const sparks = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (swirl.current) swirl.current.rotation.z -= dt * 2.4
    if (sparks.current) sparks.current.rotation.z += dt * 4
  })
  return (
    <group>
      <mesh>
        <circleGeometry args={[r * 0.95, 40]} />
        <meshStandardMaterial color="#020617" emissive="#4C1D95" emissiveIntensity={0.5} transparent opacity={ghost ? 0.32 : 0.7} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group ref={swirl}>
        {[0.35, 0.6, 0.82].map((k, i) => (
          <mesh key={k} rotation={[0, 0, i * 1.3]}>
            <torusGeometry args={[r * k, r * 0.018, 4, 32, Math.PI * 1.3]} />
            <Glow color={i === 1 ? '#E879F9' : '#67E8F9'} intensity={2.4} opacity={0.8} />
          </mesh>
        ))}
      </group>
      <mesh>
        <torusGeometry args={[r, r * 0.055, 6, 48]} />
        <Glow color="#22D3EE" intensity={3} />
      </mesh>
      <group ref={sparks}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06, 0]}>
              <octahedronGeometry args={[r * 0.05, 0]} />
              <Glow color={i % 2 ? '#F0ABFC' : '#FFFFFF'} intensity={3} />
            </mesh>
          )
        })}
      </group>
    </group>
  )
}

export const HERO_MODEL_IDS = ['web-shooter', 'repulsor-glove', 'rage-fist', 'six-gem-gauntlet', 'boomerang-shield', 'portal-ring'] as const

/** The hero items' models, held / worn or flying (null for an id that isn't one of them). */
export function HeroModel({ weaponId, variant, shieldRadius, laneWidth, ghost }: { weaponId: string; variant: 'held' | 'flying'; shieldRadius: number; laneWidth: number; ghost: boolean }) {
  switch (weaponId) {
    case 'web-shooter':
      return variant === 'flying' ? <WebBlob /> : <WebShooter />
    case 'repulsor-glove':
      return variant === 'flying' ? <RepulsorBolt /> : <RepulsorGlove />
    case 'rage-fist':
      return variant === 'flying' ? <RockWave width={laneWidth} /> : <RageFist />
    case 'six-gem-gauntlet':
      return <SixGemGauntlet />
    case 'boomerang-shield':
      return variant === 'flying' ? <BoomerangShield r={0.2} spin /> : <BoomerangShield r={shieldRadius} ghost={ghost} />
    case 'portal-ring':
      return <PortalRing r={shieldRadius} ghost={ghost} />
    default:
      return null
  }
}

/** Trail / spark colours of the hero items. */
export const HERO_COLORS: Record<string, string> = {
  'web-shooter': '#F8FAFC',
  'repulsor-glove': '#22D3EE',
  'rage-fist': '#F97316',
  'six-gem-gauntlet': '#34D399',
  'boomerang-shield': '#38BDF8',
  'portal-ring': '#E879F9',
}
