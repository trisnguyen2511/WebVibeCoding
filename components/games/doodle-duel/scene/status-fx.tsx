'use client'
// Status visuals on a fighter's 3D model, so you can SEE at a glance what is
// on it and for how long:
//   stun   → yellow stars orbiting above the head
//   chill  → icy blue frost shell + slowly orbiting ice shards
//   soaked → water drops trickling down the robe
//   stink  → greenish-brown wavy fumes rising (mắm tôm)
//   spicy  → little flames puffing out by the ears
//   haste  → cyan speed lines streaking off both sides
//   regen  → green plus signs floating up
// Each one is visible exactly while its status runs and shrinks over its last
// moments (statusFxStrength). Rendered inside the model's local space, so it
// follows the body sway and the boss scale. Everything is built once; useFrame
// only moves/scales existing objects (no per-frame allocation). With reduced
// motion the effects are frozen in a readable pose instead of animating.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { getFighter } from '@/lib/games/doodle-duel/engine'
import { statusFxStrength } from '@/lib/games/doodle-duel/status-visuals'
import { Runtime } from './runtime'

// Layout, in the model's local units (head centre ≈ y 1.68, robe y 0.1–1.4).
const STAR_COUNT = 4
const STAR_Y = 2.14
const STAR_RADIUS = 0.36
const SHARD_COUNT = 3
const DRIP_COUNT = 12
const FUME_PUFFS = 4
const FUME_LINES = 3
const SPEED_LINES = 6
const PLUS_COUNT = 4

const ROBE_TOP_Y = 1.4
const ROBE_BOTTOM_Y = 0.12
const ROBE_TOP_R = 0.24
const ROBE_BOTTOM_R = 0.55

// HDR colours (toneMapped off) so they pop like the other in-game FX.
const STAR_COLOR = new THREE.Color(3, 2.6, 0.4)
const SHARD_COLOR = new THREE.Color(1.2, 2.6, 3.2)
const FLAME_OUTER = new THREE.Color(3, 0.75, 0.12)
const FLAME_INNER = new THREE.Color(3, 2.5, 0.5)
const SPEED_COLOR = new THREE.Color(1.6, 2.8, 3.2)
const PLUS_COLOR = new THREE.Color(0.45, 2.8, 0.7)

/** Phase 0..1 of item i of n in a looping animation (fixed, evenly spread when still). */
function cycle(t: number, speed: number, i: number, n: number, still: boolean): number {
  if (still) return (i + 0.5) / n
  return (t * speed + i / n) % 1
}

function robeRadiusAt(y: number): number {
  const k = (y - ROBE_BOTTOM_Y) / (ROBE_TOP_Y - ROBE_BOTTOM_Y)
  return ROBE_BOTTOM_R + (ROBE_TOP_R - ROBE_BOTTOM_R) * Math.min(1, Math.max(0, k))
}

function makeStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  const outer = 0.085
  const inner = 0.038
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 === 0 ? outer : inner
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false })
  geo.center()
  return geo
}

function makeStinkLineGeometry(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = []
  for (let k = 0; k <= 8; k++) {
    const y = (k / 8) * 0.42
    pts.push(new THREE.Vector3(Math.sin(k * 1.6) * 0.05, y, 0))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.014, 5, false)
}

export function StatusFx({ rt, fighterId }: { rt: React.MutableRefObject<Runtime>; fighterId: string }) {
  const root = useRef<THREE.Group>(null)
  const stars = useRef<THREE.Group>(null)
  const frost = useRef<THREE.Group>(null)
  const frostMat = useRef<THREE.MeshStandardMaterial>(null)
  const shards = useRef<THREE.Group>(null)
  const drips = useRef<THREE.InstancedMesh>(null)
  const fumes = useRef<THREE.Group>(null)
  const fumeMats = useRef<(THREE.MeshBasicMaterial | null)[]>([])
  const flames = useRef<THREE.Group>(null)
  const speed = useRef<THREE.Group>(null)
  const plus = useRef<THREE.Group>(null)
  const web = useRef<THREE.Group>(null)

  const starGeo = useMemo(makeStarGeometry, [])
  const stinkGeo = useMemo(makeStinkLineGeometry, [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useEffect(
    () => () => {
      starGeo.dispose()
      stinkGeo.dispose()
    },
    [starGeo, stinkGeo],
  )

  useFrame(({ clock }) => {
    const g = root.current
    if (!g) return
    const r = rt.current
    const f = getFighter(r.state, fighterId)
    if (!f || f.hp <= 0) {
      g.visible = false
      return
    }
    g.visible = true
    const now = r.state.time
    const still = r.reducedMotion
    const t = still ? 0 : clock.elapsedTime

    // Stun: stars circling above the head, always turned to face the camera.
    const sStun = statusFxStrength(f.status.stun, now)
    const st = stars.current
    if (st) {
      st.visible = sStun > 0
      if (st.visible) {
        st.scale.setScalar(sStun)
        st.rotation.y = still ? 0.4 : t * 3.2
        for (let i = 0; i < st.children.length; i++) {
          const c = st.children[i]
          c.position.y = Math.sin(t * 4 + i * 1.7) * 0.035
          c.rotation.set(0, -st.rotation.y, still ? 0 : t * 2.5 + i)
        }
      }
    }

    // Webbed: white strands wrapped round the body, tugging a little.
    const sWeb = statusFxStrength(f.status.webbed, now)
    const wb = web.current
    if (wb) {
      wb.visible = sWeb > 0
      if (wb.visible) {
        wb.scale.setScalar(0.9 + 0.1 * sWeb)
        wb.rotation.y = still ? 0 : Math.sin(t * 2) * 0.08
      }
    }

    // Chill: frosty shell that breathes a little + ice shards drifting round.
    const sChill = statusFxStrength(f.status.chill, now)
    const fr = frost.current
    if (fr) {
      fr.visible = sChill > 0
      if (fr.visible) {
        fr.scale.setScalar(0.85 + 0.15 * sChill)
        if (frostMat.current) frostMat.current.opacity = (0.2 + Math.sin(t * 1.8) * 0.04) * (0.4 + 0.6 * sChill)
        const sh = shards.current
        if (sh) {
          sh.rotation.y = still ? 0.6 : t * 0.7
          for (let i = 0; i < sh.children.length; i++) {
            const c = sh.children[i]
            c.position.y = Math.sin(t * 1.1 + i * 2.1) * 0.25
            c.rotation.y = still ? i : t * 1.5 + i
          }
        }
      }
    }

    // Soaked: drops running down the outside of the robe, speeding up.
    const sWet = statusFxStrength(f.status.soaked, now)
    const dr = drips.current
    if (dr) {
      dr.visible = sWet > 0
      if (dr.visible) {
        for (let i = 0; i < DRIP_COUNT; i++) {
          const k = cycle(t, 0.75, i, DRIP_COUNT, still)
          const startY = ROBE_TOP_Y + 0.08 - (i % 3) * 0.12
          const y = startY - (startY - ROBE_BOTTOM_Y) * k * k
          const a = ((i * 2.4) % 2.6) - 1.3 // mostly on the side facing the player
          const rad = robeRadiusAt(y) + 0.035
          const s = sWet * (k > 0.85 ? (1 - k) / 0.15 : 1)
          dummy.position.set(Math.sin(a) * rad, y, Math.cos(a) * rad)
          dummy.scale.set(s, s * (1 + k * 0.8), s)
          dummy.updateMatrix()
          dr.setMatrixAt(i, dummy.matrix)
        }
        dr.instanceMatrix.needsUpdate = true
      }
    }

    // Stink: wavy fumes and puffs rising, fading as they go.
    const sStink = statusFxStrength(f.status.stink, now)
    const fu = fumes.current
    if (fu) {
      fu.visible = sStink > 0
      if (fu.visible) {
        fu.scale.setScalar(sStink)
        const n = fu.children.length
        for (let i = 0; i < n; i++) {
          const c = fu.children[i]
          const k = cycle(t, 0.45, i, n, still)
          const isLine = i < FUME_LINES
          const a = i * 2.3
          const rad = isLine ? 0.42 : 0.3
          c.position.set(Math.sin(a) * rad + Math.sin(t * 2 + i) * 0.06, k * 1.3, Math.abs(Math.cos(a)) * rad * 0.8)
          c.scale.setScalar(isLine ? 0.9 + k * 0.6 : 0.5 + k * 1.1)
          const m = fumeMats.current[i]
          if (m) m.opacity = (isLine ? 0.85 : 0.42) * Math.sin(Math.PI * Math.max(0.08, k))
        }
      }
    }

    // Spicy: flames flickering out by the ears.
    const sHot = statusFxStrength(f.status.spicy, now)
    const fl = flames.current
    if (fl) {
      fl.visible = sHot > 0
      if (fl.visible) {
        for (let i = 0; i < fl.children.length; i++) {
          const c = fl.children[i]
          const flick = still ? 1 : 1 + Math.sin(t * 17 + i * 2.3) * 0.18 + Math.sin(t * 29 + i) * 0.1
          c.scale.set(sHot * (1.05 - (flick - 1) * 0.5), sHot * flick, sHot)
        }
      }
    }

    // Haste: speed lines streaking outwards on both sides.
    const sFast = statusFxStrength(f.status.haste, now)
    const sp = speed.current
    if (sp) {
      sp.visible = sFast > 0
      if (sp.visible) {
        sp.scale.setScalar(sFast)
        const n = sp.children.length
        for (let i = 0; i < n; i++) {
          const c = sp.children[i]
          const k = cycle(t, 1.9, i, n, still)
          const side = i % 2 === 0 ? 1 : -1
          const y = -0.45 + ((i * 0.37) % 1) * 1.05
          c.position.set(side * (0.62 + k * 0.55), y, 0.1)
          c.scale.set(Math.max(0.05, 1 - k), 1, 1)
        }
      }
    }

    // Regen: green plus signs floating up and popping.
    const sHeal = statusFxStrength(f.status.regen, now)
    const pl = plus.current
    if (pl) {
      pl.visible = sHeal > 0
      if (pl.visible) {
        const n = pl.children.length
        for (let i = 0; i < n; i++) {
          const c = pl.children[i]
          const k = cycle(t, 0.5, i, n, still)
          const a = -1.1 + (i / Math.max(1, n - 1)) * 2.2
          c.position.set(Math.sin(a) * 0.62, 0.35 + k * 1.75, Math.cos(a) * 0.4)
          c.scale.setScalar(sHeal * (0.35 + 0.65 * Math.sin(Math.PI * k)))
        }
      }
    }
  })

  return (
    <group ref={root}>
      <group ref={stars} position={[0, STAR_Y, 0]} visible={false}>
        {Array.from({ length: STAR_COUNT }, (_, i) => {
          const a = (i / STAR_COUNT) * Math.PI * 2
          return (
            <mesh key={i} geometry={starGeo} position={[Math.cos(a) * STAR_RADIUS, 0, Math.sin(a) * STAR_RADIUS]}>
              <meshBasicMaterial color={STAR_COLOR} toneMapped={false} />
            </mesh>
          )
        })}
      </group>

      <group ref={web} position={[0, 0.98, 0]} visible={false}>
        {[-0.45, -0.15, 0.15, 0.45].map((y, i) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2 + (i % 2 ? 0.35 : -0.35), 0, i]}>
            <torusGeometry args={[0.68 - Math.abs(y) * 0.25, 0.012, 4, 28]} />
            <meshBasicMaterial color="#F8FAFC" toneMapped={false} transparent opacity={0.9} />
          </mesh>
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={`s${i}`} position={[Math.cos(i) * 0.66, 0, Math.sin(i) * 0.66]} rotation={[0, -i, 0.25 * (i % 2 ? 1 : -1)]}>
            <cylinderGeometry args={[0.008, 0.008, 1.2, 3]} />
            <meshBasicMaterial color="#E2E8F0" toneMapped={false} transparent opacity={0.75} />
          </mesh>
        ))}
      </group>

      <group ref={frost} position={[0, 0.98, 0]} visible={false}>
        <mesh>
          <capsuleGeometry args={[0.62, 0.86, 6, 18]} />
          <meshStandardMaterial
            ref={frostMat}
            color="#bae6fd"
            emissive="#38bdf8"
            emissiveIntensity={0.7}
            roughness={0.08}
            metalness={0.1}
            transparent
            opacity={0.2}
            depthWrite={false}
          />
        </mesh>
        <group ref={shards}>
          {Array.from({ length: SHARD_COUNT }, (_, i) => {
            const a = (i / SHARD_COUNT) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8]} scale={[0.55, 1.7, 0.55]}>
                <octahedronGeometry args={[0.08, 0]} />
                <meshBasicMaterial color={SHARD_COLOR} toneMapped={false} transparent opacity={0.9} />
              </mesh>
            )
          })}
        </group>
      </group>

      <instancedMesh ref={drips} args={[undefined, undefined, DRIP_COUNT]} frustumCulled={false} visible={false}>
        <sphereGeometry args={[0.042, 8, 6]} />
        <meshStandardMaterial color="#7dd3fc" emissive="#2563eb" emissiveIntensity={0.7} roughness={0.05} transparent opacity={0.9} />
      </instancedMesh>

      <group ref={fumes} position={[0, 1.0, 0]} visible={false}>
        {Array.from({ length: FUME_LINES + FUME_PUFFS }, (_, i) =>
          i < FUME_LINES ? (
            <mesh key={i} geometry={stinkGeo}>
              <meshBasicMaterial
                ref={(m) => {
                  fumeMats.current[i] = m
                }}
                color="#8a8f2c"
                transparent
                opacity={0.8}
                depthWrite={false}
              />
            </mesh>
          ) : (
            <mesh key={i}>
              <sphereGeometry args={[0.12, 10, 8]} />
              <meshBasicMaterial
                ref={(m) => {
                  fumeMats.current[i] = m
                }}
                color={i % 2 ? '#6b7a24' : '#7c6a2a'}
                transparent
                opacity={0.4}
                depthWrite={false}
              />
            </mesh>
          ),
        )}
      </group>

      <group ref={flames} visible={false}>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.4, 1.76, 0.04]} rotation={[0, 0, -s * 0.55]}>
            <mesh position={[0, 0.09, 0]}>
              <coneGeometry args={[0.07, 0.24, 10]} />
              <meshBasicMaterial color={FLAME_OUTER} toneMapped={false} transparent opacity={0.92} />
            </mesh>
            <mesh position={[0, 0.06, 0.02]}>
              <coneGeometry args={[0.04, 0.15, 8]} />
              <meshBasicMaterial color={FLAME_INNER} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      <group ref={speed} position={[0, 1.0, 0]} visible={false}>
        {Array.from({ length: SPEED_LINES }, (_, i) => (
          <mesh key={i}>
            <boxGeometry args={[0.42, 0.018, 0.018]} />
            <meshBasicMaterial color={SPEED_COLOR} toneMapped={false} transparent opacity={0.75} depthWrite={false} />
          </mesh>
        ))}
      </group>

      <group ref={plus} visible={false}>
        {Array.from({ length: PLUS_COUNT }, (_, i) => (
          <group key={i}>
            <mesh>
              <boxGeometry args={[0.14, 0.042, 0.042]} />
              <meshBasicMaterial color={PLUS_COLOR} toneMapped={false} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.042, 0.14, 0.042]} />
              <meshBasicMaterial color={PLUS_COLOR} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}
