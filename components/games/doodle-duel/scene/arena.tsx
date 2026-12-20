'use client'
// The duel arena: a Saigon-style rooftop at dusk. Terracotta tiles, a low
// parapet, a water tank, potted plants, red plastic stools, laundry lines,
// strings of festival lights and lanterns, and a city skyline with lit
// windows under a gradient sky. All procedural — no downloaded assets.

import { Stars } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ARENA_BY_ID, ArenaId, ArenaSpec } from '@/lib/games/doodle-duel/arenas'
import { HazardId } from '@/lib/games/doodle-duel/hazards'
import { Beach, NightMarket, Noel, PineHill, School, Tet, TrungThu } from './arena-props'
import { Runtime } from './runtime'

export const ARENA_X = 5.5
export const BACK_Z = -13
export const FRONT_Z = 3

/** Hex → the raw 0..1 numbers (shader uniforms here skip colour management). */
function rawColor(hex: string): THREE.Color {
  return new THREE.Color(hex).convertLinearToSRGB()
}

export function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

// ── Sky ──────────────────────────────────────────────────────

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const skyFrag = /* glsl */ `
uniform float uNight;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uLow;
uniform vec3 uGlow;
uniform vec3 uSunDir;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 top = mix(uTop, vec3(0.02, 0.02, 0.06), uNight);
  vec3 mid = mix(uMid, vec3(0.06, 0.04, 0.14), uNight);
  vec3 low = mix(uLow, vec3(0.12, 0.06, 0.18), uNight);
  vec3 col = h > 0.18 ? mix(mid, top, smoothstep(0.18, 0.6, h)) : mix(low, mid, smoothstep(-0.02, 0.18, h));
  // Glow around the sun / moon (behind the opponent).
  float g = pow(max(dot(vDir, normalize(uSunDir)), 0.0), 24.0);
  col += uGlow * g * (1.0 - uNight) * 0.9;
  gl_FragColor = vec4(col, 1.0);
}`

function Sky({ nightRef, spec }: { nightRef: React.MutableRefObject<number>; spec: ArenaSpec }) {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({
      uNight: { value: 0 },
      uTop: { value: rawColor(spec.sky.top) },
      uMid: { value: rawColor(spec.sky.mid) },
      uLow: { value: rawColor(spec.sky.low) },
      uGlow: { value: rawColor(spec.sky.glow) },
      uSunDir: { value: new THREE.Vector3(...spec.sunDir) },
    }),
    [spec]
  )
  useFrame(() => {
    uniforms.uNight.value = nightRef.current
  })
  return (
    <mesh scale={150} renderOrder={-10}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial ref={mat} uniforms={uniforms} vertexShader={skyVert} fragmentShader={skyFrag} side={THREE.BackSide} depthWrite={false} fog={false} />
    </mesh>
  )
}

function Sun({ nightRef, spec }: { nightRef: React.MutableRefObject<number>; spec: ArenaSpec }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (mat.current) mat.current.opacity = 1 - nightRef.current * 0.85
  })
  const d = new THREE.Vector3(...spec.sunDir).normalize().multiplyScalar(120)
  return (
    <mesh position={[d.x, d.y + 2, d.z]}>
      <circleGeometry args={[spec.disc.size, 48]} />
      <meshBasicMaterial ref={mat} color={new THREE.Color(...spec.disc.color)} toneMapped={false} fog={false} transparent />
    </mesh>
  )
}

// ── Skyline ──────────────────────────────────────────────────

function windowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 64, 128)
    const rnd = seeded(7)
    for (let y = 4; y < 124; y += 8) {
      for (let x = 4; x < 60; x += 8) {
        const r = rnd()
        if (r < 0.38) {
          ctx.fillStyle = r < 0.08 ? '#7dd3fc' : r < 0.14 ? '#f0abfc' : '#ffd38a'
          ctx.fillRect(x, y, 4, 5)
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function Skyline() {
  const tex = useMemo(() => windowTexture(), [])
  const buildings = useMemo(() => {
    const rnd = seeded(42)
    const out: { pos: [number, number, number]; size: [number, number, number]; rep: [number, number]; hue: string; tex: THREE.Texture | null }[] = []
    const ring = (count: number, dist: number, spread: number) => {
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + (i / (count - 1) - 0.5) * spread + (rnd() - 0.5) * 0.08
        const d = dist + rnd() * 10
        const w = 3 + rnd() * 5
        const h = 6 + rnd() * (dist > 40 ? 30 : 16)
        out.push({
          pos: [Math.cos(a) * d, h / 2 - 6, Math.sin(a) * d - 4],
          size: [w, h, w],
          rep: [Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 6))],
          hue: rnd() < 0.5 ? '#120c24' : '#0d0a1c',
          tex: null,
        })
      }
    }
    ring(16, 26, Math.PI * 1.25)
    ring(22, 48, Math.PI * 1.4)
    for (const b of out) {
      const t = tex.clone()
      t.repeat.set(b.rep[0], b.rep[1])
      t.needsUpdate = true
      b.tex = t
    }
    return out
  }, [tex])
  return (
    <group>
      {buildings.map((b, i) => (
        <mesh key={i} position={b.pos}>
          <boxGeometry args={b.size} />
          <meshStandardMaterial color={b.hue} emissive="#ffffff" emissiveMap={b.tex} emissiveIntensity={1.15} roughness={0.9} />
        </mesh>
      ))}
      {/* A couple of rooftop neon signs in the distance. */}
      <mesh position={[-14, 7.5, -30]}>
        <boxGeometry args={[4, 0.6, 0.1]} />
        <meshBasicMaterial color={new THREE.Color(2.5, 0.6, 1.6)} toneMapped={false} />
      </mesh>
      <mesh position={[17, 9, -34]}>
        <boxGeometry args={[0.5, 3.5, 0.1]} />
        <meshBasicMaterial color={new THREE.Color(0.5, 1.8, 2.5)} toneMapped={false} />
      </mesh>
    </group>
  )
}

// ── Rooftop ──────────────────────────────────────────────────

function floorTexture(kind: ArenaSpec['floor']): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  if (ctx && kind === 'asphalt') {
    const rnd = seeded(5)
    ctx.fillStyle = '#2b2b33'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2200; i++) {
      const l = 12 + rnd() * 22
      ctx.fillStyle = `hsl(240, 6%, ${l}%)`
      ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2)
    }
  } else if (ctx && kind === 'sand') {
    const rnd = seeded(8)
    ctx.fillStyle = '#d9b77e'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = `hsl(${34 + rnd() * 10}, ${40 + rnd() * 20}%, ${58 + rnd() * 22}%)`
      ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2)
    }
    // Soft ripples left by the wind.
    ctx.strokeStyle = 'rgba(150,110,60,0.18)'
    ctx.lineWidth = 3
    for (let y = 10; y < 256; y += 26) {
      ctx.beginPath()
      for (let x = 0; x <= 256; x += 8) ctx.lineTo(x, y + Math.sin(x / 20 + y) * 4)
      ctx.stroke()
    }
  } else if (ctx && kind === 'snow') {
    const rnd = seeded(17)
    ctx.fillStyle = '#e8eef7'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = `hsl(${205 + rnd() * 20}, ${20 + rnd() * 25}%, ${78 + rnd() * 20}%)`
      ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2)
    }
    // Footprints and soft drifts.
    ctx.fillStyle = 'rgba(148,163,184,0.22)'
    for (let i = 0; i < 14; i++) {
      ctx.beginPath()
      ctx.ellipse(rnd() * 256, rnd() * 256, 5, 9, rnd() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (ctx && kind === 'court') {
    // Schoolyard concrete with painted court lines.
    const rnd = seeded(23)
    ctx.fillStyle = '#9ca3af'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = `hsl(30, ${4 + rnd() * 6}%, ${52 + rnd() * 18}%)`
      ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2)
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'
    ctx.lineWidth = 2
    ctx.strokeRect(0, 0, 256, 256)
  } else if (ctx && kind === 'planks') {
    const rnd = seeded(13)
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = `hsl(${24 + rnd() * 8}, ${35 + rnd() * 12}%, ${26 + rnd() * 9}%)`
      ctx.fillRect(x * 32, 0, 32, 256)
      ctx.strokeStyle = 'rgba(30,16,8,0.25)'
      ctx.lineWidth = 1
      for (let g = 0; g < 5; g++) {
        const gx = x * 32 + 4 + rnd() * 24
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx + (rnd() - 0.5) * 6, 256)
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(20,10,4,0.9)'
      ctx.fillRect(x * 32, 0, 2, 256)
      const cut = rnd() * 256
      ctx.fillRect(x * 32, cut, 32, 2)
    }
  } else if (ctx) {
    const rnd = seeded(3)
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const l = 30 + rnd() * 10
        ctx.fillStyle = `hsl(${14 + rnd() * 8}, 55%, ${l}%)`
        ctx.fillRect(x * 32, y * 32, 32, 32)
        ctx.strokeStyle = 'rgba(20,8,6,0.85)'
        ctx.lineWidth = 2
        ctx.strokeRect(x * 32 + 1, y * 32 + 1, 30, 30)
      }
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  const tile = kind === 'tiles' ? 2.4 : kind === 'planks' ? 2.6 : 4
  tex.repeat.set((ARENA_X * 2) / tile, (FRONT_Z - BACK_Z) / tile)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function Floor({ kind }: { kind: ArenaSpec['floor'] }) {
  const tex = useMemo(() => floorTexture(kind), [kind])
  // Sand and asphalt run on past the arena so there's no edge in view.
  const wide = kind === 'sand' || kind === 'asphalt' || kind === 'snow' || kind === 'court'
  const w = wide ? ARENA_X * 8 : ARENA_X * 2
  const len = wide ? FRONT_Z - BACK_Z + 6 : FRONT_Z - BACK_Z
  if (wide) tex.repeat.set(w / 4, len / 4)
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (FRONT_Z + BACK_Z) / 2 - (wide ? 3 : 0)]} receiveShadow>
      <planeGeometry args={[w, len]} />
      <meshStandardMaterial map={tex} roughness={kind === 'asphalt' ? 0.75 : kind === 'sand' || kind === 'snow' ? 0.95 : 0.55} metalness={0.05} />
    </mesh>
  )
}

function Parapet() {
  const len = FRONT_Z - BACK_Z
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * ARENA_X, 0.45, (FRONT_Z + BACK_Z) / 2]}>
            <boxGeometry args={[0.3, 0.9, len]} />
            <meshStandardMaterial color="#d6cfc4" roughness={0.9} />
          </mesh>
          <mesh position={[s * ARENA_X, 0.93, (FRONT_Z + BACK_Z) / 2]}>
            <boxGeometry args={[0.42, 0.08, len]} />
            <meshStandardMaterial color="#a8a29e" roughness={0.8} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.45, BACK_Z]}>
        <boxGeometry args={[ARENA_X * 2, 0.9, 0.3]} />
        <meshStandardMaterial color="#d6cfc4" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.93, BACK_Z]}>
        <boxGeometry args={[ARENA_X * 2 + 0.3, 0.08, 0.42]} />
        <meshStandardMaterial color="#a8a29e" roughness={0.8} />
      </mesh>
    </group>
  )
}

function WaterTank({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {[-0.5, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.5, 0]}>
          <boxGeometry args={[0.1, 1, 1.2]} />
          <meshStandardMaterial color="#57534e" />
        </mesh>
      ))}
      <mesh position={[0, 1.6, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.75, 0.75, 2.1, 28]} />
        <meshStandardMaterial color="#d4d4d8" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 1.6, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.76, 0.03, 6, 28]} />
        <meshStandardMaterial color="#a1a1aa" metalness={0.9} roughness={0.3} />
      </mesh>
    </group>
  )
}

export function Plant({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.24, 0.18, 0.4, 14]} />
        <meshStandardMaterial color="#9a3412" roughness={0.8} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.3) * 0.12, 0.6 + (i % 3) * 0.16, Math.sin(i * 1.3) * 0.12]} rotation={[Math.cos(i) * 0.5, i, Math.sin(i) * 0.5]}>
          <icosahedronGeometry args={[0.2, 0]} />
          <meshStandardMaterial color={i % 2 ? '#15803d' : '#166534'} flatShading roughness={0.8} />
        </mesh>
      ))}
    </group>
  )
}

export function Stool({ position, rot = 0 }: { position: [number, number, number]; rot?: number }) {
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[0.36, 0.05, 0.36]} />
        <meshStandardMaterial color="#dc2626" roughness={0.4} />
      </mesh>
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <mesh key={`${x}${z}`} position={[x * 0.14, 0.2, z * 0.14]} rotation={[z * 0.08, 0, -x * 0.08]}>
            <boxGeometry args={[0.04, 0.42, 0.04]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.4} />
          </mesh>
        ))
      )}
    </group>
  )
}

/** Sagging string from (x0,y,z) to (x1,y,z) with coloured bulbs. */
export function LightString({ z, y, sag, colors }: { z: number; y: number; sag: number; colors: string[] }) {
  const { points, bulbs } = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const b: { p: THREE.Vector3; c: THREE.Color }[] = []
    const n = 40
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const x = -ARENA_X + t * ARENA_X * 2
      const yy = y - sag * 4 * t * (1 - t)
      pts.push(new THREE.Vector3(x, yy, z))
      if (i % 3 === 1) {
        const col = new THREE.Color(colors[(i / 3) % colors.length | 0]).multiplyScalar(1.5)
        b.push({ p: new THREE.Vector3(x, yy - 0.06, z), c: col })
      }
    }
    return { points: pts, bulbs: b }
  }, [z, y, sag, colors])
  const line = useMemo(
    () => new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: '#1c1917' })),
    [points]
  )
  const mesh = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const m = mesh.current
    if (!m) return
    const mat = new THREE.Matrix4()
    bulbs.forEach((b, i) => {
      mat.makeTranslation(b.p.x, b.p.y, b.p.z)
      m.setMatrixAt(i, mat)
      m.setColorAt(i, b.c)
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [bulbs])
  return (
    <group>
      <primitive object={line} />
      <instancedMesh ref={mesh} args={[undefined, undefined, bulbs.length]}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

export function Lantern({ position, phase }: { position: [number, number, number]; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.3 + phase) * 0.08
  })
  return (
    <group ref={ref} position={position}>
      <mesh position={[0, -0.15, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.3, 4]} />
        <meshBasicMaterial color="#1c1917" />
      </mesh>
      <mesh position={[0, -0.45, 0]} scale={[1, 1.2, 1]}>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color="#ef4444" emissive="#ff3b1f" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, -0.45 + s * 0.24, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.04, 12]} />
          <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, -0.8, 0]}>
        <cylinderGeometry args={[0.02, 0.005, 0.18, 6]} />
        <meshStandardMaterial color="#facc15" />
      </mesh>
    </group>
  )
}

function Laundry() {
  const cloths = useMemo(() => {
    const rnd = seeded(11)
    const colors = ['#60a5fa', '#f472b6', '#fde047', '#4ade80', '#fafafa', '#f97316']
    return Array.from({ length: 6 }, (_, i) => ({
      x: -3.5 + i * 0.55 + rnd() * 0.15,
      h: 0.35 + rnd() * 0.35,
      w: 0.3 + rnd() * 0.2,
      c: colors[i % colors.length],
    }))
  }, [])
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    ref.current?.children.forEach((c, i) => {
      if (i > 0) c.rotation.x = Math.sin(clock.elapsedTime * 2 + i) * 0.12
    })
  })
  return (
    <group ref={ref} position={[0, 2.3, -11.5]}>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[-2, 0, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 4, 4]} />
        <meshBasicMaterial color="#27272a" />
      </mesh>
      {cloths.map((c, i) => (
        <mesh key={i} position={[c.x, -c.h / 2, 0]}>
          <planeGeometry args={[c.w, c.h]} />
          <meshStandardMaterial color={c.c} side={THREE.DoubleSide} roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/** Glowing rune circle under a fighter. */
export function RuneCircle({ position, radius = 1.1, color = [1.1, 0.6, 2.4] }: { position: [number, number, number]; radius?: number; color?: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * 0.4
  })
  const rays = 12
  return (
    <group position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <group ref={ref}>
        <mesh>
          <ringGeometry args={[radius * 0.94, radius, 64]} />
          <meshBasicMaterial color={new THREE.Color(...color)} toneMapped={false} transparent opacity={0.9} />
        </mesh>
        <mesh>
          <ringGeometry args={[radius * 0.7, radius * 0.73, 6]} />
          <meshBasicMaterial color={new THREE.Color(color[0] * 0.82, color[1] * 0.82, color[2] * 0.82)} toneMapped={false} transparent opacity={0.8} />
        </mesh>
        {Array.from({ length: rays }, (_, i) => (
          <mesh key={i} rotation={[0, 0, (i / rays) * Math.PI * 2]} position={[0, 0, 0.001]}>
            <planeGeometry args={[0.03, radius * 0.5]} />
            <meshBasicMaterial color={new THREE.Color(color[0] * 0.75, color[1] * 0.75, color[2] * 0.75)} toneMapped={false} transparent opacity={0.5} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0, -0.002]}>
        <circleGeometry args={[radius, 48]} />
        <meshBasicMaterial color="#7C3AED" transparent opacity={0.12} depthWrite={false} />
      </mesh>
    </group>
  )
}

// ── Lights, fog and hazard moods ─────────────────────────────

function Atmosphere({ rt, nightRef, spec }: { rt: React.MutableRefObject<Runtime>; nightRef: React.MutableRefObject<number>; spec: ArenaSpec }) {
  const { scene } = useThree()
  const hemi = useRef<THREE.HemisphereLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const fog = useMemo(() => new THREE.Fog(spec.fog.color, spec.fog.near, spec.fog.far), [spec])
  const fogK = useRef(0)
  useEffect(() => {
    scene.fog = fog
    return () => {
      scene.fog = null
    }
  }, [scene, fog])
  const dusk = useMemo(() => new THREE.Color(spec.fog.color), [spec])
  const nightCol = useMemo(() => new THREE.Color('#05040c'), [])
  const fogCol = useMemo(() => new THREE.Color('#9b93a8'), [])
  useFrame((_, dt) => {
    const hz: HazardId | undefined = rt.current.state.hazard?.id
    const wantNight = hz === 'night' ? 1 : hz === 'rain' ? 0.45 : 0
    const wantFog = hz === 'fog' ? 1 : 0
    nightRef.current += (wantNight - nightRef.current) * Math.min(1, dt * 1.5)
    fogK.current += (wantFog - fogK.current) * Math.min(1, dt * 1.2)
    const k = fogK.current
    fog.near = THREE.MathUtils.lerp(spec.fog.near, 1.5, k)
    fog.far = THREE.MathUtils.lerp(spec.fog.far, 11, k)
    fog.color.copy(dusk).lerp(nightCol, nightRef.current).lerp(fogCol, k * 0.8)
    const n = nightRef.current
    if (hemi.current) hemi.current.intensity = THREE.MathUtils.lerp(spec.light.hemi, 0.25, n)
    if (sun.current) sun.current.intensity = THREE.MathUtils.lerp(spec.light.sunIntensity, 0.15, n)
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={[spec.light.sky, spec.light.ground, spec.light.hemi]} />
      <directionalLight ref={sun} position={[spec.sunDir[0] * 20, 5 + spec.sunDir[1] * 12, -14]} color={spec.light.sun} intensity={spec.light.sunIntensity} />
      <pointLight position={[0, 3, -9]} color="#a78bfa" intensity={6} distance={7} decay={1.6} />
      <pointLight position={[0, 2.6, -1.5]} color="#ffcf8a" intensity={2.5} distance={6} decay={1.6} />
    </>
  )
}

export function Arena({ rt, arena = 'rooftop' }: { rt: React.MutableRefObject<Runtime>; arena?: ArenaId }) {
  const nightRef = useRef(0)
  const spec = ARENA_BY_ID[arena]
  return (
    <group>
      <Atmosphere rt={rt} nightRef={nightRef} spec={spec} />
      <Sky nightRef={nightRef} spec={spec} />
      <Sun nightRef={nightRef} spec={spec} />
      {spec.stars && <Stars radius={110} depth={30} count={1500} factor={4} saturation={0.4} fade speed={0.6} />}
      <Floor kind={spec.floor} />
      <RuneCircle position={[0, 0.02, -9]} radius={1.3} color={spec.rune} />
      {arena === 'rooftop' && <Rooftop />}
      {arena === 'night-market' && <NightMarket />}
      {arena === 'beach' && <Beach />}
      {arena === 'pine-hill' && <PineHill />}
      {arena === 'noel' && <Noel />}
      {arena === 'school' && <School />}
      {arena === 'tet' && <Tet />}
      {arena === 'trung-thu' && <TrungThu />}
    </group>
  )
}

function Rooftop() {
  return (
    <group>
      <Skyline />
      <Parapet />
      <WaterTank position={[-4.3, 0, -12]} />
      <Plant position={[4.7, 0, -11.8]} scale={1.3} />
      <Plant position={[4.8, 0, -6]} />
      <Plant position={[-4.8, 0, -4]} scale={0.9} />
      <Plant position={[-4.8, 0, 0.5]} />
      <Stool position={[3.6, 0, -10.6]} rot={0.4} />
      <Stool position={[4.1, 0, -9.9]} rot={-0.2} />
      <Stool position={[-3.6, 0, -4.5]} rot={0.7} />
      <Laundry />
      <LightString z={-3.6} y={3.6} sag={0.6} colors={['#fde68a', '#fca5a5', '#a5f3fc', '#c4b5fd']} />
      <LightString z={-6} y={3.3} sag={0.7} colors={['#fca5a5', '#fde68a', '#86efac', '#f0abfc']} />
      <LightString z={-10.2} y={3.5} sag={0.5} colors={['#a5f3fc', '#fde68a', '#fca5a5']} />
      <Lantern position={[-2.4, 3.2, -6]} phase={0} />
      <Lantern position={[2.6, 3.2, -6]} phase={1.7} />
      <Lantern position={[-1.2, 3.5, -3.6]} phase={3.1} />
      <Lantern position={[1.4, 3.5, -3.6]} phase={4.2} />
    </group>
  )
}
