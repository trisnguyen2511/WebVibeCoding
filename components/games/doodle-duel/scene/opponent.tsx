'use client'
// The opponent: an original floating mascot (one look per difficulty) with
// two magic gloves. You see it draw its glyph in the air (WHAT is coming —
// warm for attacks, cool for shields / food), then the weapon appears in its
// glove and it winds up (WHEN: the weapon glows and grows, the arm pulls
// back, a ring above its head fills and completes on release).

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { readabilityFor } from '@/lib/games/doodle-duel/arena-readability'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
import { dodgeLean, facingOf, getFighter } from '@/lib/games/doodle-duel/engine'
import { opponentLeanZ } from '@/lib/games/doodle-duel/dodge-ui'
import { GLYPHS } from '@/lib/games/doodle-duel/glyphs'
import { holdFor } from '@/lib/games/doodle-duel/grip'
import { WIND_UP_POSE, getWindUp, threatTone, windUpProgress } from '@/lib/games/doodle-duel/telegraph'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { applySilhouette, makeRimUniforms, softDotTexture } from './readability'
import { OPPONENT_ID, OpponentLook, Runtime } from './runtime'
import { StatusFx } from './status-fx'
import { WindUpTell, windUpColor } from './wind-up-tell'
import { MoonRabbit, WeaponModel } from './weapon-models'

interface LookSpec {
  robe: string
  trim: string
  skin: string
  eyes: THREE.Color
}

const LOOKS: Record<OpponentLook, LookSpec> = {
  sloth: { robe: '#4d6b3a', trim: '#d9b26f', skin: '#8b6b4a', eyes: new THREE.Color(0.2, 0.15, 0.1) },
  robot: { robe: '#52525b', trim: '#22d3ee', skin: '#a1a1aa', eyes: new THREE.Color(0.3, 2.4, 2.8) },
  boss: { robe: '#7f1d1d', trim: '#facc15', skin: '#6d28d9', eyes: new THREE.Color(3, 2.4, 0.3) },
  skull: { robe: '#18181b', trim: '#a78bfa', skin: '#f4f4f5', eyes: new THREE.Color(1.6, 0.6, 3.2) },
  dummy: { robe: '#a16207', trim: '#fde68a', skin: '#f97316', eyes: new THREE.Color(3, 1.8, 0.3) },
  // Practice on Đêm Noel: a snowman with a coal smile and a carrot nose.
  snowman: { robe: '#f1f5f9', trim: '#dc2626', skin: '#f8fafc', eyes: new THREE.Color(0.04, 0.04, 0.05) },
  // Multiplayer: your friend, as a hooded duel mage.
  rival: { robe: '#1e3a8a', trim: '#38bdf8', skin: '#1e1b4b', eyes: new THREE.Color(0.4, 2.6, 3.2) },
  // Đấu Trùm.
  landlady: { robe: '#be185d', trim: '#fde047', skin: '#f2c9a0', eyes: new THREE.Color(0.15, 0.1, 0.1) },
  proctor: { robe: '#1e3a5f', trim: '#e5e7eb', skin: '#e8c39e', eyes: new THREE.Color(0.4, 2.2, 3) },
  dragon: { robe: '#dc2626', trim: '#facc15', skin: '#ef4444', eyes: new THREE.Color(0.05, 0.05, 0.05) },
  alchemist: { robe: '#065f46', trim: '#a3e635', skin: '#d6b48c', eyes: new THREE.Color(0.6, 3, 0.8) },
  snowqueen: { robe: '#0c4a6e', trim: '#a5f3fc', skin: '#e0f2fe', eyes: new THREE.Color(0.5, 2.4, 3.2) },
  taoquan: { robe: '#b91c1c', trim: '#facc15', skin: '#f2c9a0', eyes: new THREE.Color(0.1, 0.08, 0.06) },
  chihang: { robe: '#e0e7ff', trim: '#fde68a', skin: '#fde7d6', eyes: new THREE.Color(0.08, 0.06, 0.1) },
}

const BOSS_LOOKS: OpponentLook[] = ['landlady', 'proctor', 'dragon', 'alchemist', 'snowqueen', 'taoquan', 'chihang']

/** Chị Hằng's jade rabbit, hopping in a slow circle round her head. */
function HangRabbit() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime * 0.9
    g.position.set(Math.cos(t) * 0.5, 0.1 + Math.abs(Math.sin(t * 4)) * 0.08, Math.sin(t) * 0.32)
    g.rotation.y = -t + Math.PI / 2
  })
  return (
    <group ref={ref}>
      <MoonRabbit scale={2.4} />
    </group>
  )
}

/** Táo Quân's golden carp, circling his head. */
function TaoCarp() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime * 1.3
    g.position.set(Math.cos(t) * 0.48, 0.05 + Math.sin(t * 2) * 0.06, Math.sin(t) * 0.3)
    g.rotation.y = -t
    g.rotation.z = Math.sin(t * 6) * 0.15
  })
  return (
    <group ref={ref}>
      <mesh scale={[1, 0.6, 0.45]}>
        <sphereGeometry args={[0.09, 12, 10]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.6} roughness={0.3} emissive="#b45309" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0, -0.11]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.3]}>
        <coneGeometry args={[0.06, 0.08, 4]} />
        <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.6} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.03, 0.02, 0.07]}>
          <sphereGeometry args={[0.01, 6, 6]} />
          <meshBasicMaterial color="#18181b" />
        </mesh>
      ))}
    </group>
  )
}

function Head({ look, spec }: { look: OpponentLook; spec: LookSpec }) {
  const eyes = (
    <>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.1, 0.03, 0.25]}>
          <sphereGeometry args={[look === 'skull' ? 0.065 : 0.045, 12, 10]} />
          <meshBasicMaterial color={spec.eyes} toneMapped={false} />
        </mesh>
      ))}
    </>
  )
  switch (look) {
    case 'landlady':
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.28, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.7} />
          </mesh>
          {/* Hair cap + bun with pink curlers */}
          <mesh position={[0, 0.08, -0.04]} scale={[1.06, 0.9, 1.04]}>
            <sphereGeometry args={[0.29, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#1c1917" roughness={0.8} />
          </mesh>
          {[-0.14, 0, 0.14].map((x, i) => (
            <mesh key={i} position={[x, 0.3, 0.02]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.05, 0.05, 0.12, 12]} />
              <meshStandardMaterial color={i === 1 ? '#f472b6' : '#f9a8d4'} roughness={0.4} />
            </mesh>
          ))}
          {eyes}
          {/* Red lipstick, a stern line */}
          <mesh position={[0, -0.12, 0.25]} scale={[1, 0.35, 1]}>
            <torusGeometry args={[0.055, 0.018, 6, 14]} />
            <meshStandardMaterial color="#dc2626" roughness={0.3} />
          </mesh>
          {/* Little hoop earrings */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.28, -0.08, 0]}>
              <torusGeometry args={[0.035, 0.008, 6, 14]} />
              <meshStandardMaterial color="#facc15" metalness={1} roughness={0.2} />
            </mesh>
          ))}
        </group>
      )
    case 'proctor':
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.27, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.7} />
          </mesh>
          {/* Neat side-parted hair */}
          <mesh position={[0.02, 0.1, -0.03]} rotation={[0, 0, -0.12]} scale={[1.05, 0.75, 1.05]}>
            <sphereGeometry args={[0.28, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#27272a" roughness={0.5} />
          </mesh>
          {/* Big square glasses with glowing lenses */}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.1, 0.03, 0.26]}>
              <mesh>
                <boxGeometry args={[0.13, 0.1, 0.012]} />
                <meshBasicMaterial color={spec.eyes} toneMapped={false} transparent opacity={0.85} />
              </mesh>
              <mesh position={[0, 0, 0.008]}>
                <torusGeometry args={[0.075, 0.012, 4, 4]} />
                <meshStandardMaterial color="#09090b" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.03, 0.27]}>
            <boxGeometry args={[0.06, 0.015, 0.015]} />
            <meshStandardMaterial color="#09090b" />
          </mesh>
          {/* Moustache */}
          <mesh position={[0, -0.1, 0.25]} rotation={[0, 0, Math.PI / 2]} scale={[0.5, 1, 0.6]}>
            <capsuleGeometry args={[0.03, 0.12, 4, 8]} />
            <meshStandardMaterial color="#27272a" roughness={0.7} />
          </mesh>
        </group>
      )
    case 'dragon':
      return (
        <group>
          {/* Lion-dance head: big red box with a gold brow and a wide grin */}
          <mesh scale={[1, 0.9, 1]}>
            <boxGeometry args={[0.6, 0.48, 0.52]} />
            <meshStandardMaterial color={spec.skin} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.2, 0.2]}>
            <boxGeometry args={[0.62, 0.08, 0.16]} />
            <meshStandardMaterial color={spec.trim} metalness={0.7} roughness={0.25} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.15, 0.06, 0.25]}>
              <mesh>
                <sphereGeometry args={[0.09, 14, 12]} />
                <meshStandardMaterial color="#fafafa" roughness={0.3} />
              </mesh>
              <mesh position={[0, 0, 0.07]}>
                <sphereGeometry args={[0.045, 10, 8]} />
                <meshBasicMaterial color={spec.eyes} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -0.13, 0.27]} rotation={[0, 0, Math.PI]} scale={[1.6, 0.6, 1]}>
            <torusGeometry args={[0.1, 0.025, 6, 16, Math.PI]} />
            <meshStandardMaterial color="#fafafa" />
          </mesh>
          {/* Horn, whiskers and a golden mane */}
          <mesh position={[0, 0.36, 0.02]}>
            <coneGeometry args={[0.06, 0.22, 10]} />
            <meshStandardMaterial color={spec.trim} metalness={0.8} roughness={0.2} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.38, -0.05, 0.22]} rotation={[0, 0, s * 0.3]}>
              <cylinderGeometry args={[0.008, 0.004, 0.3, 4]} />
              <meshStandardMaterial color={spec.trim} />
            </mesh>
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} position={[Math.cos((i / 8) * Math.PI * 2) * 0.34, Math.sin((i / 8) * Math.PI * 2) * 0.28, -0.2]}>
              <sphereGeometry args={[0.07, 8, 6]} />
              <meshStandardMaterial color={i % 2 ? '#fde047' : '#fb923c'} roughness={0.9} />
            </mesh>
          ))}
        </group>
      )
    case 'alchemist':
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.27, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.75} />
          </mesh>
          {/* Wild white hair puffs */}
          {Array.from({ length: 7 }, (_, i) => {
            const a = Math.PI * (0.05 + (i / 6) * 0.9)
            return (
              <mesh key={i} position={[Math.cos(a) * 0.27, Math.sin(a) * 0.2 + 0.08, -0.08]}>
                <sphereGeometry args={[0.1, 10, 8]} />
                <meshStandardMaterial color="#f4f4f5" roughness={0.95} />
              </mesh>
            )
          })}
          {/* Brass goggles pushed up on the forehead, lenses glowing */}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.1, 0.17, 0.21]} rotation={[-0.5, 0, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.065, 0.065, 0.05, 16]} />
                <meshStandardMaterial color="#b45309" metalness={0.9} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0, 0.027]}>
                <circleGeometry args={[0.05, 16]} />
                <meshStandardMaterial color="#14532d" emissive="#22c55e" emissiveIntensity={0.5} metalness={0.3} roughness={0.1} />
              </mesh>
            </group>
          ))}
          {eyes}
          {/* Long beard */}
          <mesh position={[0, -0.2, 0.22]} rotation={[Math.PI - 0.55, 0, 0]}>
            <coneGeometry args={[0.13, 0.34, 12]} />
            <meshStandardMaterial color="#e4e4e7" roughness={0.95} />
          </mesh>
        </group>
      )
    case 'taoquan':
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.27, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.7} />
          </mesh>
          {/* Mũ cánh chuồn: black cap with two flat wings sticking out sideways */}
          <mesh position={[0, 0.19, -0.02]}>
            <cylinderGeometry args={[0.22, 0.27, 0.2, 20]} />
            <meshStandardMaterial color="#18181b" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.27, -0.1]}>
            <cylinderGeometry args={[0.16, 0.2, 0.16, 18]} />
            <meshStandardMaterial color="#18181b" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.12, 0.02]} rotation={[Math.PI / 2 - 0.15, 0, 0]}>
            <torusGeometry args={[0.255, 0.018, 6, 28]} />
            <meshStandardMaterial color={spec.trim} metalness={0.8} roughness={0.25} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.36, 0.25, -0.1]} rotation={[0, 0, s * 0.12]}>
              <mesh>
                <boxGeometry args={[0.28, 0.1, 0.012]} />
                <meshStandardMaterial color="#18181b" roughness={0.5} />
              </mesh>
              <mesh position={[s * 0.08, 0, 0.008]}>
                <circleGeometry args={[0.03, 12]} />
                <meshStandardMaterial color={spec.trim} metalness={0.7} roughness={0.3} />
              </mesh>
            </group>
          ))}
          {eyes}
          {/* Rosy cheeks */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.17, -0.05, 0.2]} scale={[1, 0.7, 0.4]}>
              <sphereGeometry args={[0.05, 10, 8]} />
              <meshStandardMaterial color="#f87171" roughness={0.8} transparent opacity={0.7} />
            </mesh>
          ))}
          {/* Long thin mustache and a little goatee */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.1, -0.09, 0.25]} rotation={[0, 0, s * -1.1]}>
              <cylinderGeometry args={[0.012, 0.004, 0.2, 5]} />
              <meshStandardMaterial color="#18181b" />
            </mesh>
          ))}
          <mesh position={[0, -0.25, 0.2]} rotation={[Math.PI - 0.4, 0, 0]}>
            <coneGeometry args={[0.04, 0.16, 8]} />
            <meshStandardMaterial color="#18181b" roughness={0.9} />
          </mesh>
          {/* A golden carp swimming around his head */}
          <TaoCarp />
        </group>
      )
    case 'chihang':
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.26, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.45} />
          </mesh>
          {/* Black hair: a cap of hair and a high bun with a gold crescent pin */}
          <mesh position={[0, 0.03, -0.05]} scale={[1.07, 1.08, 1]}>
            <sphereGeometry args={[0.27, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color="#111827" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.3, -0.08]}>
            <sphereGeometry args={[0.12, 16, 12]} />
            <meshStandardMaterial color="#111827" roughness={0.5} />
          </mesh>
          <mesh position={[0.08, 0.36, -0.02]} rotation={[0, 0, -0.6]}>
            <torusGeometry args={[0.07, 0.014, 6, 20, Math.PI * 1.3]} />
            <meshStandardMaterial color={spec.trim} emissive="#f59e0b" emissiveIntensity={1.2} metalness={0.7} roughness={0.2} toneMapped={false} />
          </mesh>
          {/* Moon halo behind her head */}
          <mesh position={[0, 0.12, -0.22]}>
            <ringGeometry args={[0.36, 0.42, 40]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={1.6} transparent opacity={0.85} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
          {eyes}
          {/* Rosy cheeks + red lips */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.15, -0.06, 0.2]} scale={[1, 0.6, 0.4]}>
              <sphereGeometry args={[0.04, 10, 8]} />
              <meshStandardMaterial color="#fda4af" roughness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, -0.12, 0.235]} scale={[1.3, 0.5, 0.6]}>
            <sphereGeometry args={[0.025, 10, 8]} />
            <meshStandardMaterial color="#e11d48" roughness={0.3} />
          </mesh>
          <HangRabbit />
        </group>
      )
    case 'snowqueen':
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.26, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.35} />
          </mesh>
          {/* Long white hair falling behind */}
          <mesh position={[0, 0.02, -0.06]} scale={[1.08, 1.12, 1]}>
            <sphereGeometry args={[0.27, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.22, -0.14]} scale={[1, 1.4, 0.5]}>
            <sphereGeometry args={[0.24, 14, 10]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
          </mesh>
          {/* Ice crown */}
          {Array.from({ length: 7 }, (_, i) => {
            const a = Math.PI * (0.15 + (i / 6) * 0.7)
            const tall = i === 3 ? 0.24 : i % 2 ? 0.12 : 0.17
            return (
              <mesh key={i} position={[Math.cos(a) * 0.2, 0.25 + tall / 2, Math.sin(a) * 0.1]}>
                <coneGeometry args={[0.03, tall, 5]} />
                <meshStandardMaterial color="#a5f3fc" emissive="#38bdf8" emissiveIntensity={1.4} toneMapped={false} roughness={0.1} />
              </mesh>
            )
          })}
          <mesh position={[0, 0.25, 0.02]} rotation={[Math.PI / 2 - 0.25, 0, 0]}>
            <torusGeometry args={[0.2, 0.018, 6, 24]} />
            <meshStandardMaterial color="#e0f2fe" metalness={0.6} roughness={0.15} />
          </mesh>
          {eyes}
          {/* Frosty blue lips */}
          <mesh position={[0, -0.11, 0.235]} scale={[1.4, 0.5, 0.6]}>
            <sphereGeometry args={[0.025, 10, 8]} />
            <meshStandardMaterial color="#60a5fa" roughness={0.3} />
          </mesh>
        </group>
      )
    case 'robot':
      return (
        <group>
          <mesh>
            <boxGeometry args={[0.5, 0.42, 0.44]} />
            <meshStandardMaterial color={spec.skin} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.03, 0.225]}>
            <boxGeometry args={[0.4, 0.12, 0.02]} />
            <meshBasicMaterial color={spec.eyes} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.32, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.22, 6]} />
            <meshStandardMaterial color="#3f3f46" />
          </mesh>
          <mesh position={[0, 0.45, 0]}>
            <sphereGeometry args={[0.045, 10, 8]} />
            <meshBasicMaterial color={new THREE.Color(3, 0.4, 0.4)} toneMapped={false} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.27, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.08, 0.08, 0.05, 14]} />
              <meshStandardMaterial color="#3f3f46" metalness={0.8} roughness={0.3} />
            </mesh>
          ))}
        </group>
      )
    case 'skull':
      return (
        <group>
          <mesh scale={[1, 1.05, 1]}>
            <sphereGeometry args={[0.28, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.2, 0.08]}>
            <boxGeometry args={[0.24, 0.12, 0.2]} />
            <meshStandardMaterial color={spec.skin} roughness={0.5} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.1, 0.03, 0.22]}>
              <sphereGeometry args={[0.075, 12, 10]} />
              <meshBasicMaterial color="#09090b" />
            </mesh>
          ))}
          {eyes}
          <mesh position={[0, 0.3, 0]} rotation={[-0.15, 0, 0.1]}>
            <coneGeometry args={[0.3, 0.6, 20]} />
            <meshStandardMaterial color="#4c1d95" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.3, 0.025, 8, 24]} />
            <meshBasicMaterial color={new THREE.Color(1.2, 0.7, 2.6)} toneMapped={false} />
          </mesh>
        </group>
      )
    case 'rival':
      return (
        <group>
          {/* Hood with a dark face and glowing eyes */}
          <mesh scale={[1, 1.08, 1]}>
            <sphereGeometry args={[0.3, 22, 18]} />
            <meshStandardMaterial color={spec.robe} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.02, 0.12]} scale={[0.85, 0.85, 0.7]}>
            <sphereGeometry args={[0.24, 18, 14]} />
            <meshStandardMaterial color={spec.skin} roughness={0.9} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.085, 0.02, 0.29]} scale={[1.3, 0.7, 1]}>
              <sphereGeometry args={[0.04, 12, 10]} />
              <meshBasicMaterial color={spec.eyes} toneMapped={false} />
            </mesh>
          ))}
          {/* Tall bent wizard hat with a glowing band */}
          <mesh position={[0, 0.42, -0.02]} rotation={[-0.25, 0, 0.12]}>
            <coneGeometry args={[0.26, 0.62, 24]} />
            <meshStandardMaterial color={spec.robe} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.31, 0.06, 10, 28]} />
            <meshStandardMaterial color={spec.robe} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.21, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.235, 0.018, 8, 28]} />
            <meshBasicMaterial color={new THREE.Color(0.5, 2.2, 3)} toneMapped={false} />
          </mesh>
          <mesh position={[0.02, 0.33, 0.2]} rotation={[0, 0, Math.PI / 4]}>
            <octahedronGeometry args={[0.05, 0]} />
            <meshBasicMaterial color={new THREE.Color(3, 2.6, 0.6)} toneMapped={false} />
          </mesh>
        </group>
      )
    case 'snowman':
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.27, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.95} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.09, 0.06, 0.25]}>
              <sphereGeometry args={[0.03, 10, 8]} />
              <meshBasicMaterial color={spec.eyes} />
            </mesh>
          ))}
          {/* carrot nose */}
          <mesh position={[0, -0.01, 0.33]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.035, 0.16, 10]} />
            <meshStandardMaterial color="#f97316" roughness={0.6} />
          </mesh>
          {/* coal smile */}
          {[-2, -1, 0, 1, 2].map((k) => (
            <mesh key={k} position={[k * 0.045, -0.1 + Math.abs(k) * 0.017, 0.245 - Math.abs(k) * 0.012]}>
              <sphereGeometry args={[0.016, 8, 6]} />
              <meshBasicMaterial color={spec.eyes} />
            </mesh>
          ))}
          {/* top hat */}
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.02, 24]} />
            <meshStandardMaterial color="#111827" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.37, 0]}>
            <cylinderGeometry args={[0.12, 0.13, 0.24, 24]} />
            <meshStandardMaterial color="#111827" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.29, 0]}>
            <cylinderGeometry args={[0.132, 0.132, 0.05, 24]} />
            <meshStandardMaterial color={spec.trim} roughness={0.6} />
          </mesh>
          {/* scarf */}
          <mesh position={[0, -0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.2, 0.045, 10, 24]} />
            <meshStandardMaterial color={spec.trim} roughness={0.85} />
          </mesh>
          <mesh position={[0.12, -0.36, 0.17]} rotation={[0.2, 0, 0.15]}>
            <boxGeometry args={[0.08, 0.2, 0.03]} />
            <meshStandardMaterial color={spec.trim} roughness={0.85} />
          </mesh>
        </group>
      )
    case 'dummy':
      return (
        <group>
          <mesh scale={[1.15, 0.9, 1.1]}>
            <sphereGeometry args={[0.28, 18, 14]} />
            <meshStandardMaterial color={spec.skin} roughness={0.6} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.11, 0.05, 0.27]} rotation={[0, 0, Math.PI]}>
              <coneGeometry args={[0.05, 0.07, 3]} />
              <meshBasicMaterial color={spec.eyes} toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[0, -0.08, 0.28]} scale={[1, 0.4, 1]}>
            <torusGeometry args={[0.08, 0.02, 6, 12, Math.PI]} />
            <meshBasicMaterial color={spec.eyes} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.025, 0.035, 0.1, 6]} />
            <meshStandardMaterial color="#365314" />
          </mesh>
        </group>
      )
    default: {
      // sloth (nón lá) and boss (crown + horns)
      return (
        <group>
          <mesh>
            <sphereGeometry args={[0.28, 20, 16]} />
            <meshStandardMaterial color={spec.skin} roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.02, 0.17]} scale={[1, 0.8, 0.6]}>
            <sphereGeometry args={[0.17, 16, 12]} />
            <meshStandardMaterial color={look === 'sloth' ? '#d6c3a5' : '#8b5cf6'} roughness={0.8} />
          </mesh>
          {eyes}
          {look === 'sloth' && (
            <>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * 0.1, 0.06, 0.26]} rotation={[0.3, 0, 0]}>
                  <boxGeometry args={[0.1, 0.03, 0.03]} />
                  <meshStandardMaterial color={spec.skin} />
                </mesh>
              ))}
              <mesh position={[0, 0.25, 0]}>
                <coneGeometry args={[0.5, 0.26, 28, 1, true]} />
                <meshStandardMaterial color="#e7d39b" roughness={0.9} side={THREE.DoubleSide} />
              </mesh>
            </>
          )}
          {look === 'boss' && (
            <>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * 0.2, 0.22, 0]} rotation={[0, 0, -s * 0.5]}>
                  <coneGeometry args={[0.05, 0.25, 8]} />
                  <meshStandardMaterial color="#f5f5f4" roughness={0.4} />
                </mesh>
              ))}
              <mesh position={[0, 0.27, 0]}>
                <cylinderGeometry args={[0.16, 0.18, 0.1, 6, 1, true]} />
                <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, -0.18, 0.2]} rotation={[0.4, 0, 0]}>
                <coneGeometry args={[0.09, 0.2, 8]} />
                <meshStandardMaterial color="#e7e5e4" />
              </mesh>
            </>
          )}
        </group>
      )
    }
  }
}

function Glove({ color }: { color: string }) {
  return (
    <group>
      <mesh scale={[1, 1.1, 0.8]}>
        <sphereGeometry args={[0.1, 14, 10]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.5} />
      </mesh>
      <mesh position={[0.08, 0.02, 0.02]} scale={[0.5, 0.7, 0.6]}>
        <sphereGeometry args={[0.07, 10, 8]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.5} />
      </mesh>
      <mesh position={[0, -0.1, 0]}>
        <torusGeometry args={[0.07, 0.018, 6, 16]} />
        <meshBasicMaterial color={new THREE.Color(1.4, 0.8, 2.6)} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** The glyph the opponent is drawing, revealed stroke by stroke. */
/** Glyph stroke colour by what it will become: warm attack, cool shield, green food/support. */
const GLYPH_TONE = {
  attack: new THREE.Color(3, 1.1, 0.25),
  defense: new THREE.Color(0.35, 1.7, 3),
  support: new THREE.Color(0.5, 2.6, 0.8),
} as const

function glyphColor(weaponId: string): THREE.Color {
  const w = getWeapon(weaponId)
  if (threatTone(w) === 'attack') return GLYPH_TONE.attack
  return w.category === 'support' ? GLYPH_TONE.support : GLYPH_TONE.defense
}

function AirGlyph({ glyph, color, progressRef }: { glyph: keyof typeof GLYPHS; color: THREE.Color; progressRef: React.MutableRefObject<number> }) {
  const { geo, segs } = useMemo(() => {
    const pts = GLYPHS[glyph].points.map((p) => new THREE.Vector3((p.x - 0.5) * 0.95, (0.5 - p.y) * 0.95, 0))
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2)
    const tubular = 96
    return { geo: new THREE.TubeGeometry(curve, tubular, 0.022, 6, false), segs: tubular }
  }, [glyph])
  const tip = useRef<THREE.Mesh>(null)
  const curvePts = useMemo(() => GLYPHS[glyph].points, [glyph])
  useFrame(() => {
    const p = Math.max(0, Math.min(1, progressRef.current))
    geo.setDrawRange(0, Math.floor(p * segs) * 6 * 6)
    if (tip.current) {
      const i = Math.min(curvePts.length - 1, Math.floor(p * (curvePts.length - 1)))
      tip.current.position.set((curvePts[i].x - 0.5) * 0.95, (0.5 - curvePts[i].y) * 0.95, 0)
    }
  })
  return (
    <group>
      <mesh geometry={geo}>
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh ref={tip}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshBasicMaterial color={new THREE.Color(3, 3, 3)} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Party ring colours: a teammate (2-team rooms) and everyone else in the circle. */
const ALLY_RING = new THREE.Color(0.35, 1.6, 3)
const FOE_RING = new THREE.Color(3, 0.55, 0.3)

/**
 * One opponent. `fighterId` picks which (several opponents = one of these each).
 * `ring` (party only): a coloured ring at its feet — 'ally' for a teammate, 'foe' otherwise.
 */
export function Opponent({
  rt,
  arena = 'rooftop',
  fighterId = OPPONENT_ID,
  look: lookProp,
  ring: ringKind,
}: {
  rt: React.MutableRefObject<Runtime>
  arena?: ArenaId
  fighterId?: string
  look?: OpponentLook
  ring?: 'ally' | 'foe'
}) {
  const body = useRef<THREE.Group>(null)
  const handR = useRef<THREE.Group>(null)
  const handL = useRef<THREE.Group>(null)
  const gloveR = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  // Readability: a per-arena silhouette edge so the body reads against busy
  // backdrops, and a soft contact shadow that anchors it to the floor.
  const read = useMemo(() => readabilityFor(arena), [arena])
  const rimU = useMemo(() => makeRimUniforms(read.rim, read.rimStrength), [read])
  const dotTex = useMemo(() => softDotTexture(), [])
  const glyphGroup = useRef<THREE.Group>(null)
  const flash = useRef<THREE.MeshBasicMaterial>(null)
  const progressRef = useRef(0)
  const [held, setHeld] = useState<string | null>(null)
  const [intent, setIntent] = useState<string | null>(null)
  const look = lookProp ?? rt.current.look
  const spec = LOOKS[look]
  const teamRing = useRef<THREE.Mesh>(null)
  const isBoss = BOSS_LOOKS.includes(look)
  const aura = useRef<THREE.Mesh>(null)
  const auraMat = useRef<THREE.MeshBasicMaterial>(null)
  // Wind-up: the held weapon swells and a glow builds in the glove.
  const heldGroup = useRef<THREE.Group>(null)
  const charge = useRef<THREE.Mesh>(null)
  const chargeMat = useRef<THREE.MeshBasicMaterial>(null)
  const chargeColor = useMemo(() => new THREE.Color(), [])
  const handGoal = useMemo(() => new THREE.Vector3(), [])

  useLayoutEffect(() => {
    for (const g of [body.current, handL.current, gloveR.current]) if (g) applySilhouette(g, rimU)
  }, [rimU, look])

  useFrame(({ clock }) => {
    const { state } = rt.current
    const f = getFighter(state, fighterId)
    if (!f) return
    const t = clock.elapsedTime
    const alive = f.hp > 0
    const heldId = f.held?.weaponId ?? null
    if (heldId !== held) setHeld(heldId)
    const intentId = f.intent?.weaponId ?? null
    if (intentId !== intent) setIntent(intentId)

    const bob = alive ? Math.sin(t * 2.2) * 0.06 : 0
    const still = rt.current.reducedMotion
    const wind = alive && f.held ? getWindUp(state, fighterId) : null
    const wp = wind ? windUpProgress(wind, state.time) : 0
    // Ease-out so the pull-back is clear early, then holds until the release snaps it forward.
    const pull = wind ? 1 - (1 - wp) * (1 - wp) : 0
    if (shadow.current) {
      // Smaller and lighter as the mascot bobs up; gone once it topples.
      shadow.current.position.set(f.body.x, 0.025, f.body.z)
      shadow.current.scale.setScalar((isBoss ? 1.25 : 1.05) * (1 - bob * 0.6))
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = alive ? read.shadowOpacity * (1 - bob * 1.5) : read.shadowOpacity * 0.5
    }
    // Facing: the duel's (0,0,1) gives yaw 0; in the party circle each seat faces the centre.
    const F = facingOf(f)
    const yaw = Math.atan2(F.x, F.z)
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    if (teamRing.current) {
      teamRing.current.position.set(f.body.x, 0.04, f.body.z)
      teamRing.current.visible = alive
    }
    if (body.current) {
      body.current.position.set(f.body.x, bob, f.body.z)
      // Yaw first (world), then lean/topple in the body's own frame.
      body.current.rotation.order = 'YXZ'
      body.current.rotation.y = yaw
      // KO: topple over. Winding up an attack: lean back into it.
      const lean = wind && wind.tone === 'attack' ? -0.14 * pull : 0
      const targetRot = alive ? Math.sin(t * 1.3) * 0.04 + lean : -1.35
      body.current.rotation.x += (targetRot - body.current.rotation.x) * 0.08
      // Nghiêng & né: it tips over the way it is about to step (the lean is the telegraph), then slides.
      body.current.rotation.z = alive ? Math.sin(t * 0.9) * 0.05 + opponentLeanZ(dodgeLean(f.dodge, state.time)) : 0
    }
    if (f.intent) {
      progressRef.current = (state.time - f.intent.startedAt) / Math.max(1, f.intent.castAt - f.intent.startedAt)
    }
    if (handR.current) {
      if (f.intent && glyphGroup.current) {
        // Glove follows the tip of the glyph being drawn.
        const tip = glyphGroup.current.children[0]?.children[1]
        if (tip) {
          // handGoal doubles as scratch here (it's only read in the other branch): no per-frame vectors.
          tip.getWorldPosition(handGoal)
          handGoal.z += 0.12
          handR.current.position.lerp(handGoal, 0.5)
        }
      } else {
        handGoal.set(f.hand.x, f.hand.y + bob, f.hand.z)
        if (wind) {
          // Pull the glove back (away from you) and up; on release it snaps forward = the throw.
          const pose = WIND_UP_POSE[wind.use]
          const side = Math.sign(f.hand.x - f.body.x) || 1
          handGoal.x += side * pose.x * pull
          handGoal.y += pose.y * pull
          handGoal.x -= F.x * pose.back * pull
          handGoal.z -= F.z * pose.back * pull
        }
        handR.current.position.lerp(handGoal, 0.6)
      }
    }
    if (heldGroup.current) {
      // The weapon grows up to +35% as the release nears (a little tremble at the end).
      const tremble = wind && wp > 0.75 && !still ? Math.sin(t * 40) * 0.04 : 0
      heldGroup.current.scale.setScalar((heldGroup.current.userData.base as number) * (1 + 0.35 * pull + tremble))
    }
    if (charge.current && chargeMat.current) {
      charge.current.visible = !!wind
      if (wind) {
        windUpColor(wind, wp, chargeColor)
        chargeMat.current.color.copy(chargeColor).multiplyScalar(1.8)
        chargeMat.current.opacity = 0.18 + 0.5 * wp
        const pulse = still ? 1 : 1 + Math.sin(t * (wp > 0.75 ? 24 : 8)) * 0.08
        charge.current.scale.setScalar((0.12 + 0.13 * wp) * pulse)
      }
    }
    if (handL.current) {
      // Offset (-0.5, 0.35) in the body's frame, turned by its yaw.
      handL.current.position.set(f.body.x - 0.5 * cy + 0.35 * sy, f.body.y - 0.1 + Math.sin(t * 2.6) * 0.07 + bob, f.body.z + 0.5 * sy + 0.35 * cy)
    }
    if (glyphGroup.current) {
      glyphGroup.current.position.set(f.body.x + 0.4 * sy, 2.75 + bob, f.body.z + 0.4 * cy)
      // Circle: turn the glyph to face you so it reads from any seat (duel: it already does).
      if (state.circle) glyphGroup.current.rotation.y = Math.atan2(-glyphGroup.current.position.x, -glyphGroup.current.position.z)
    }
    if (aura.current && auraMat.current) {
      // Đấu Trùm: a fiery ring that grows with every phase.
      const phase = state.boss?.phase ?? 0
      aura.current.visible = alive && phase > 0
      aura.current.position.set(f.body.x, 0.08, f.body.z)
      const pulse = 1 + Math.sin(t * (3 + phase * 2)) * 0.08
      aura.current.scale.setScalar((0.9 + phase * 0.25) * pulse)
      auraMat.current.color.setRGB(3, phase > 1 ? 0.35 : 1.3, 0.2)
    }
    if (flash.current) {
      const since = performance.now() - rt.current.oppHitAt
      flash.current.opacity = Math.max(0, 0.55 - since / 300)
    }
  })

  const w = held ? getWeapon(held) : null
  const glyph = intent ? getWeapon(intent).glyph : null
  const heldScale = w ? (w.use === 'shield' ? 1 : 2.2) : 1
  const hold = useMemo(() => (w ? holdFor(w) : null), [w])

  return (
    <group>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[2.5, 2.5]} />
        <meshBasicMaterial map={dotTex} color="#000000" transparent opacity={read.shadowOpacity} depthWrite={false} toneMapped={false} />
      </mesh>
      {ringKind && (
        <mesh ref={teamRing} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.62, 0.74, 40]} />
          <meshBasicMaterial color={ringKind === 'ally' ? ALLY_RING : FOE_RING} transparent opacity={0.75} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh ref={aura} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.75, 0.95, 40]} />
        <meshBasicMaterial ref={auraMat} transparent opacity={0.7} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <group ref={body}>
        <group scale={isBoss ? 1.35 : 1.15}>
        {/* Robe */}
        <mesh position={[0, 0.75, 0]}>
          <cylinderGeometry args={[0.24, 0.55, 1.3, 24, 1, true]} />
          <meshStandardMaterial color={spec.robe} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.53, 0.03, 8, 32]} />
          <meshStandardMaterial color={spec.trim} metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.38, 0]}>
          <sphereGeometry args={[0.25, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={spec.robe} roughness={0.85} />
        </mesh>
        {/* Belt rune */}
        <mesh position={[0, 0.95, 0.42]} rotation={[-0.33, 0, 0]}>
          <ringGeometry args={[0.07, 0.1, 6]} />
          <meshBasicMaterial color={new THREE.Color(1.4, 0.8, 2.8)} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <group position={[0, 1.68, 0]}>
          <Head look={look} spec={spec} />
        </group>
        {/* Hit flash shell */}
        <mesh position={[0, 1.1, 0]}>
          <sphereGeometry args={[0.75, 16, 12]} />
          <meshBasicMaterial ref={flash} color="#ff4d4d" transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
        {/* Stun / chill / soaked / stink / spicy / haste / regen, for exactly as long as they last */}
        <StatusFx rt={rt} fighterId={fighterId} />
        </group>
      </group>

      <group ref={handR}>
        <group ref={gloveR}>
          <Glove color={spec.trim} />
        </group>
        {w && (
          <group ref={heldGroup} rotation={[0, Math.PI, 0]} position={[0, 0.02, 0.06]} scale={heldScale} userData={{ base: heldScale }}>
            {/* Held by its handle / grip, posed like in your own hand (grip.ts). */}
            <group rotation={hold && w.use !== 'shield' ? [hold.rot[0], hold.rot[1], hold.rot[2]] : [0, 0, 0]}>
              <group position={hold && w.use !== 'shield' ? [-hold.pivot[0], -hold.pivot[1], -hold.pivot[2]] : [0, 0, 0]}>
                <WeaponModel weaponId={w.id} shieldRadius={w.shield?.radius} />
              </group>
            </group>
          </group>
        )}
        {/* Wind-up glow around the glove + weapon */}
        <mesh ref={charge} visible={false} position={[0, 0.03, 0.06]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial ref={chargeMat} transparent opacity={0} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
      <group ref={handL}>
        <Glove color={spec.trim} />
      </group>

      <group ref={glyphGroup}>{glyph && intent && <AirGlyph key={glyph} glyph={glyph} color={glyphColor(intent)} progressRef={progressRef} />}</group>
      <WindUpTell rt={rt} fighterId={fighterId} height={isBoss ? 3.05 : 2.65} />
    </group>
  )
}
