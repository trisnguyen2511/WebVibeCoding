'use client'
// The player's hand, drawn as a solid gloved hand from 21 joints (MediaPipe
// layout): rounded finger segments, a padded palm, knuckle caps, a cuff and an
// emblem, lit by its own small key light + reflections and an edge glow so it
// reads clearly against the sky. The look comes from a GloveSpec (gloves.ts).
// Used in the duel and in the lobby's glove preview.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GloveSpec, GloveSurface } from '@/lib/games/doodle-duel/gloves'
import { HAND_BONES } from '@/lib/games/doodle-duel/hand-model'
import type { Vec3 } from '@/lib/games/doodle-duel/vec'

export interface HandSource {
  visible: boolean
  joints: Vec3[]
  drawing: boolean
  engaged: boolean
}

/** Joint radii (m) for a hand whose wrist → middle-knuckle length is REF_PALM. */
const JOINT_R = [
  0.017, // wrist
  0.0125, 0.0118, 0.0108, 0.0098, // thumb
  0.0104, 0.0096, 0.0089, 0.0083, // index
  0.0107, 0.0098, 0.009, 0.0084, // middle
  0.0102, 0.0093, 0.0086, 0.008, // ring
  0.0094, 0.0084, 0.0077, 0.0071, // pinky
]
const REF_PALM = 0.0774
const PALM_HALF = 0.0115
const TIPS = [4, 8, 12, 16, 20]
const KNUCKLES = [5, 9, 13, 17]
const OTHER_JOINTS = [0, 1, 2, 3, 6, 7, 10, 11, 14, 15, 18, 19]
const PALM_RING = [0, 1, 5, 9, 13, 17]
/** Bones along the palm's edge get the palm's thickness so the palm looks padded. */
const PALM_EDGE = new Set(['0-1', '0-5', '0-17', '5-9', '9-13', '13-17'])

// ── materials ────────────────────────────────────────────────

/** Fresnel edge glow, added to a standard material's emissive light. */
function addRim(m: THREE.MeshPhysicalMaterial, color: string, strength: number) {
  const rim = new THREE.Color(color).multiplyScalar(strength)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rim }
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uRim;\nvoid main() {')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += uRim * pow(rimF, 2.6);`
      )
  }
  m.customProgramCacheKey = () => 'dd-rim'
}

function makeMaterial(s: GloveSurface, g: GloveSpec, env: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: s.color,
    roughness: s.roughness,
    metalness: s.metalness,
    clearcoat: s.clearcoat ?? 0,
    clearcoatRoughness: 0.15,
    emissive: s.emissive ?? '#000000',
    emissiveIntensity: s.emissiveIntensity ?? 0,
    sheen: s.sheen ? 1 : 0,
    sheenColor: s.sheen ?? '#000000',
    sheenRoughness: 0.7,
    envMap: env,
    envMapIntensity: 0.9,
  })
  addRim(m, g.rim, g.rimStrength)
  return m
}

/** A small neutral studio reflection, so metal and rubber gloves have something to reflect. */
function useHandEnvironment(): THREE.Texture | null {
  const { gl } = useThree()
  const tex = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const t = pmrem.fromScene(room, 0.04).texture
    pmrem.dispose()
    return t
  }, [gl])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

// ── geometry helpers ─────────────────────────────────────────

const UP = new THREE.Vector3(0, 1, 0)

function boltShape(): THREE.Shape {
  const s = new THREE.Shape()
  const pts: [number, number][] = [[0.2, 1], [-0.45, -0.05], [-0.02, -0.05], [-0.25, -1], [0.45, 0.15], [0.02, 0.15]]
  s.moveTo(pts[0][0], pts[0][1])
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y)
  s.closePath()
  return s
}

// ── particles ────────────────────────────────────────────────

interface Particle {
  p: THREE.Vector3
  v: THREE.Vector3
  life: number
  max: number
}
const FX_COUNT = 26

function GloveFx({ glove, source }: { glove: GloveSpec; source: () => HandSource }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo<Particle[]>(
    () => Array.from({ length: FX_COUNT }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1 })),
    []
  )
  const tmp = useMemo(() => new THREE.Object3D(), [])
  const fx = glove.fx
  useFrame((_, delta) => {
    const m = mesh.current
    const src = source()
    if (!m || !fx) return
    m.visible = src.visible
    if (!src.visible) return
    const dt = Math.min(0.05, delta)
    const j = src.joints
    const scale = Math.max(0.5, Math.min(2, Math.hypot(j[9].x - j[0].x, j[9].y - j[0].y, j[9].z - j[0].z) / REF_PALM))
    parts.forEach((q, i) => {
      q.life -= dt
      if (q.life <= 0) {
        // Respawn: embers and sparkles at the fingertips, snow around the whole hand.
        const at = fx === 'snow' || fx === 'petal' ? j[(i * 7) % 21] : j[TIPS[i % TIPS.length]]
        q.p.set(at.x, at.y, at.z).add(new THREE.Vector3((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03).multiplyScalar(scale))
        if (fx === 'ember') q.v.set((Math.random() - 0.5) * 0.04, 0.08 + Math.random() * 0.08, (Math.random() - 0.5) * 0.04)
        else if (fx === 'snow') q.v.set((Math.random() - 0.5) * 0.03, -0.03 - Math.random() * 0.03, (Math.random() - 0.5) * 0.02)
        // Petals drift sideways as they fall.
        else if (fx === 'petal') q.v.set(0.03 + Math.random() * 0.04, -0.025 - Math.random() * 0.025, (Math.random() - 0.5) * 0.03)
        else q.v.set((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03)
        q.max = fx === 'sparkle' ? 0.5 + Math.random() * 0.6 : 0.7 + Math.random() * 0.7
        q.life = q.max * (0.3 + Math.random())
      }
      q.p.addScaledVector(q.v, dt)
      const k = q.life / q.max
      const size = (fx === 'sparkle' ? Math.sin(k * Math.PI) * 0.0022 : fx === 'snow' ? 0.0022 : fx === 'petal' ? 0.003 : k * 0.0032) * scale
      tmp.position.copy(q.p)
      tmp.rotation.set(q.life * 3, q.life * 2, 0)
      tmp.scale.setScalar(Math.max(0.0001, size))
      // A petal is a flat, slightly long flake that flutters.
      if (fx === 'petal') tmp.scale.set(size, size * 0.35, size * 1.4)
      tmp.updateMatrix()
      m.setMatrixAt(i, tmp.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  if (!fx) return null
  const color =
    fx === 'ember'
      ? new THREE.Color(3, 1.3, 0.3)
      : fx === 'snow'
        ? new THREE.Color(1.6, 1.6, 1.7)
        : fx === 'petal'
          ? new THREE.Color(1.6, 0.75, 1.1)
          : new THREE.Color(glove.rim).multiplyScalar(1.8)
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, FX_COUNT]} frustumCulled={false} renderOrder={6}>
      {fx === 'sparkle' ? <octahedronGeometry args={[1, 0]} /> : <sphereGeometry args={[1, 6, 5]} />}
      <meshBasicMaterial color={color} toneMapped={false} transparent opacity={fx === 'snow' || fx === 'petal' ? 0.85 : 1} blending={fx === 'snow' || fx === 'petal' ? THREE.NormalBlending : THREE.AdditiveBlending} depthWrite={false} />
    </instancedMesh>
  )
}

// ── the hand ─────────────────────────────────────────────────

export function GloveHand({ glove, source, inkColor }: { glove: GloveSpec; source: () => HandSource; inkColor?: string }) {
  const { camera } = useThree()
  const env = useHandEnvironment()
  const mats = useMemo(
    () => ({
      base: makeMaterial(glove.base, glove, env),
      tips: makeMaterial(glove.tips ?? glove.base, glove, env),
      knuckles: makeMaterial(glove.knuckles ?? glove.base, glove, env),
      cuff: glove.cuff ? makeMaterial(glove.cuff, glove, env) : null,
    }),
    [glove, env]
  )
  useEffect(
    () => () => {
      mats.base.dispose()
      mats.tips.dispose()
      mats.knuckles.dispose()
      mats.cuff?.dispose()
    },
    [mats]
  )

  const bones = useRef<THREE.InstancedMesh>(null)
  const joints = useRef<THREE.InstancedMesh>(null)
  const tips = useRef<THREE.InstancedMesh>(null)
  const knuckles = useRef<THREE.InstancedMesh>(null)
  const palm = useRef<THREE.Mesh>(null)
  const cuff = useRef<THREE.Group>(null)
  const emblem = useRef<THREE.Group>(null)
  const spark = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)

  const tmp = useMemo(() => new THREE.Object3D(), [])
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3(), x: new THREE.Vector3(), m: new THREE.Matrix4() }), [])
  const palmGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const n = PALM_RING.length
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n * 2 + 2) * 3), 3))
    const idx: number[] = []
    const top = (i: number) => i % n
    const bot = (i: number) => n + (i % n)
    const ct = n * 2
    const cb = n * 2 + 1
    for (let i = 0; i < n; i++) {
      idx.push(ct, top(i), top(i + 1))
      idx.push(cb, bot(i + 1), bot(i))
      idx.push(top(i), bot(i), bot(i + 1), top(i), bot(i + 1), top(i + 1))
    }
    g.setIndex(idx)
    return g
  }, [])
  const boltGeo = useMemo(() => new THREE.ExtrudeGeometry(boltShape(), { depth: 0.25, bevelEnabled: false }), [])
  const sparkColor = useMemo(() => new THREE.Color(inkColor ?? glove.ink).multiplyScalar(3.2), [inkColor, glove.ink])
  const emblemColor = useMemo(() => (glove.emblem ? new THREE.Color(glove.emblem.color).multiplyScalar(2.2) : new THREE.Color()), [glove.emblem])

  useFrame(({ clock }) => {
    const src = source()
    const show = src.visible && src.joints.length === 21
    for (const o of [bones.current, joints.current, tips.current, knuckles.current, palm.current, cuff.current, emblem.current]) {
      if (o) o.visible = show
    }
    if (spark.current) spark.current.visible = show && src.drawing
    if (light.current) {
      light.current.visible = show
      // Key light just above-left of your eye, so the back of the hand is never in shadow.
      light.current.position.copy(camera.position).add(v.a.set(-0.25, 0.3, 0).applyQuaternion(camera.quaternion))
    }
    if (!show) return
    const J = src.joints
    const P = (i: number, out: THREE.Vector3) => out.set(J[i].x, J[i].y, J[i].z)
    const k = Math.max(0.5, Math.min(2, Math.hypot(J[9].x - J[0].x, J[9].y - J[0].y, J[9].z - J[0].z) / REF_PALM)) * glove.thickness
    const r = (i: number) => JOINT_R[i] * k
    const palmHalf = PALM_HALF * k

    // Finger segments + padded palm edges.
    const bm = bones.current
    if (bm) {
      HAND_BONES.forEach(([a, b], i) => {
        P(a, v.a)
        P(b, v.b)
        v.c.subVectors(v.b, v.a)
        const length = v.c.length()
        const edge = PALM_EDGE.has(`${a}-${b}`)
        const w = edge ? palmHalf : Math.min(r(a), r(b))
        tmp.position.addVectors(v.a, v.b).multiplyScalar(0.5)
        tmp.quaternion.setFromUnitVectors(UP, v.c.normalize())
        tmp.scale.set(w, Math.max(1e-4, length), w)
        tmp.updateMatrix()
        bm.setMatrixAt(i, tmp.matrix)
      })
      bm.instanceMatrix.needsUpdate = true
    }
    const placeJoints = (mesh: THREE.InstancedMesh | null, ids: number[], grow: number, radius?: (i: number) => number) => {
      if (!mesh) return
      ids.forEach((ji, i) => {
        tmp.position.set(J[ji].x, J[ji].y, J[ji].z)
        tmp.quaternion.identity()
        tmp.scale.setScalar((radius ? radius(ji) : r(ji)) * grow)
        tmp.updateMatrix()
        mesh.setMatrixAt(i, tmp.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
    placeJoints(joints.current, OTHER_JOINTS, 1, (ji) => (ji === 0 || ji === 1 ? Math.max(r(ji), palmHalf) : r(ji)))
    placeJoints(tips.current, TIPS, 1.02)
    placeJoints(knuckles.current, KNUCKLES, 1.14, (ji) => Math.max(r(ji), palmHalf))

    // Palm slab between the palm-edge joints, thickness along the palm normal.
    P(0, v.a)
    P(5, v.b)
    P(17, v.c)
    v.n.subVectors(v.b, v.a).cross(v.d.subVectors(v.c, v.a)).normalize()
    // Make the normal point at the camera: that side is the back of the hand you see.
    if (v.n.dot(v.d.subVectors(camera.position, v.a)) < 0) v.n.negate()
    const pos = palmGeo.attributes.position as THREE.BufferAttribute
    const n = PALM_RING.length
    v.x.set(0, 0, 0)
    PALM_RING.forEach((ji, i) => {
      P(ji, v.b)
      v.x.add(v.b)
      pos.setXYZ(i, v.b.x + v.n.x * palmHalf, v.b.y + v.n.y * palmHalf, v.b.z + v.n.z * palmHalf)
      pos.setXYZ(n + i, v.b.x - v.n.x * palmHalf, v.b.y - v.n.y * palmHalf, v.b.z - v.n.z * palmHalf)
    })
    v.x.multiplyScalar(1 / n)
    pos.setXYZ(n * 2, v.x.x + v.n.x * palmHalf * 1.15, v.x.y + v.n.y * palmHalf * 1.15, v.x.z + v.n.z * palmHalf * 1.15)
    pos.setXYZ(n * 2 + 1, v.x.x - v.n.x * palmHalf, v.x.y - v.n.y * palmHalf, v.x.z - v.n.z * palmHalf)
    pos.needsUpdate = true
    palmGeo.computeVertexNormals()
    palmGeo.computeBoundingSphere()

    // Basis of the hand: y = from the fingers towards the wrist (the cuff's axis), z = palm normal.
    P(0, v.a)
    P(9, v.b)
    const yAxis = v.c.subVectors(v.a, v.b).normalize()
    const xAxis = v.d.copy(yAxis).cross(v.n).normalize()
    const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis)
    v.m.makeBasis(xAxis, yAxis, zAxis)

    const cg = cuff.current
    if (cg && glove.cuff) {
      const len = (glove.cuff.length * 0.75 * k) / glove.thickness
      const halfWidth = 0.023 * (k / glove.thickness) * glove.cuff.radius
      cg.position.copy(v.a).addScaledVector(yAxis, -0.006 * k)
      cg.quaternion.setFromRotationMatrix(v.m)
      cg.scale.set(halfWidth, len, halfWidth * 0.72)
    }
    const eg = emblem.current
    if (eg && glove.emblem) {
      eg.position.copy(v.x).addScaledVector(v.n, palmHalf * 1.2)
      eg.quaternion.setFromRotationMatrix(v.m)
      const s = k / glove.thickness
      eg.scale.setScalar(s)
      eg.children.forEach((c) => {
        c.rotation.z = glove.emblem?.kind === 'gem' ? clock.elapsedTime * 0.8 : 0
      })
    }
    if (spark.current && src.drawing) {
      spark.current.position.set(J[8].x, J[8].y, J[8].z)
      spark.current.scale.setScalar((1 + Math.sin(clock.elapsedTime * 28) * 0.25) * k)
    }
  })

  return (
    <group>
      <pointLight ref={light} color="#fff1e0" intensity={1.6} distance={1.6} decay={2} />
      <instancedMesh ref={bones} args={[undefined, mats.base, HAND_BONES.length]} frustumCulled={false} renderOrder={5}>
        <cylinderGeometry args={[1, 1, 1, 14, 1, true]} />
      </instancedMesh>
      <instancedMesh ref={joints} args={[undefined, mats.base, OTHER_JOINTS.length]} frustumCulled={false} renderOrder={5}>
        <sphereGeometry args={[1, 16, 12]} />
      </instancedMesh>
      <instancedMesh ref={tips} args={[undefined, mats.tips, TIPS.length]} frustumCulled={false} renderOrder={5}>
        <sphereGeometry args={[1, 16, 12]} />
      </instancedMesh>
      <instancedMesh ref={knuckles} args={[undefined, mats.knuckles, KNUCKLES.length]} frustumCulled={false} renderOrder={5}>
        <sphereGeometry args={[1, 16, 12]} />
      </instancedMesh>
      <mesh ref={palm} geometry={palmGeo} material={mats.base} frustumCulled={false} renderOrder={5} />
      {glove.cuff && mats.cuff && (
        <group ref={cuff}>
          {/* Unit cuff: radius 1, from the wrist (y = 0) back along +y. */}
          <mesh position={[0, 0.5, 0]} material={mats.cuff}>
            <cylinderGeometry args={[1.18, 1, 1, 24, 1, false]} />
          </mesh>
          {glove.cuff.rim && (
            <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.cuff}>
              <torusGeometry args={[1.02, 0.14, 10, 28]} />
            </mesh>
          )}
        </group>
      )}
      {glove.emblem && (
        <group ref={emblem}>
          {glove.emblem.kind === 'gem' && (
            <mesh scale={[0.0085, 0.011, 0.005]}>
              <octahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={emblemColor} emissive={emblemColor} emissiveIntensity={0.6} metalness={0.3} roughness={0.1} toneMapped={false} envMap={env} />
            </mesh>
          )}
          {glove.emblem.kind === 'ring' && (
            <mesh>
              <torusGeometry args={[0.011, 0.0018, 8, 32]} />
              <meshBasicMaterial color={emblemColor} toneMapped={false} />
            </mesh>
          )}
          {glove.emblem.kind === 'bolt' && (
            <mesh geometry={boltGeo} scale={[0.011, 0.013, 0.006]}>
              <meshStandardMaterial color={emblemColor} emissive={emblemColor} emissiveIntensity={0.4} metalness={0.6} roughness={0.3} toneMapped={false} />
            </mesh>
          )}
        </group>
      )}
      <mesh ref={spark} visible={false}>
        <sphereGeometry args={[0.012, 12, 10]} />
        <meshBasicMaterial color={sparkColor} toneMapped={false} />
      </mesh>
      <GloveFx glove={glove} source={source} />
    </group>
  )
}
