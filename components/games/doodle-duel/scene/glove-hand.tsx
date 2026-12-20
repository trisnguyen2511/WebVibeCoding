'use client'
// The player's hand, drawn as a solid gloved hand from 21 joints (MediaPipe
// layout): tapered finger segments, a closed padded palm shell (glove-shape.ts),
// knuckle caps, a stitched seam, a cuff and an emblem, lit by its own small key light + reflections and an edge glow so it
// reads clearly against the sky. The look comes from a GloveSpec (gloves.ts).
// Used in the duel and in the lobby's glove preview.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GloveSpec, GloveSurface } from '@/lib/games/doodle-duel/gloves'
import { JOINT_R, PALM_SEGMENTS, PALM_VERTS, REF_PALM, SEAM_ROW, createPalmScratch, palmShellIndex, seamSpans, writePalmShell } from '@/lib/games/doodle-duel/glove-shape'
import { HAND_BONES } from '@/lib/games/doodle-duel/hand-model'
import type { Vec3 } from '@/lib/games/doodle-duel/vec'

export interface HandSource {
  visible: boolean
  joints: Vec3[]
  drawing: boolean
  engaged: boolean
}

const TIPS = [4, 8, 12, 16, 20]
const KNUCKLES = [5, 9, 13, 17]
/** Rounded joints along the fingers (the wrist and knuckles are covered by the palm shell). */
const FINGER_JOINTS = [1, 2, 3, 6, 7, 10, 11, 14, 15, 18, 19]
/** The palm's own bones live inside the palm shell; only finger segments are drawn. */
const PALM_BONES = new Set(['0-1', '0-5', '0-17', '5-9', '9-13', '13-17'])
const FINGER_BONES = HAND_BONES.filter(([a, b]) => !PALM_BONES.has(`${a}-${b}`))
/** How far (× its radius) the thumb's base joint is sunk towards the palm side. */
const THUMB_SINK = 0.55
/** Finger segments taper: radius at the far joint ÷ radius at the near joint. */
const TAPER = 0.925
/** One stitch per outline span along the sides and wrist of the back. */
const STITCH_SPANS = seamSpans()
const STITCH_COUNT = STITCH_SPANS.length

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
      nails: glove.nails ? makeMaterial(glove.nails, glove, env) : null,
      stitch: glove.stitch
        ? new THREE.MeshStandardMaterial({
            color: glove.stitch.color,
            roughness: 0.7,
            metalness: 0,
            emissive: glove.stitch.color,
            emissiveIntensity: glove.stitch.glow ?? 0.12,
          })
        : null,
    }),
    [glove, env]
  )
  useEffect(
    () => () => {
      mats.base.dispose()
      mats.tips.dispose()
      mats.knuckles.dispose()
      mats.cuff?.dispose()
      mats.nails?.dispose()
      mats.stitch?.dispose()
    },
    [mats]
  )

  const bones = useRef<THREE.InstancedMesh>(null)
  const joints = useRef<THREE.InstancedMesh>(null)
  const tips = useRef<THREE.InstancedMesh>(null)
  const knuckles = useRef<THREE.InstancedMesh>(null)
  const nails = useRef<THREE.InstancedMesh>(null)
  const stitches = useRef<THREE.InstancedMesh>(null)
  const palm = useRef<THREE.Mesh>(null)
  const cuff = useRef<THREE.Group>(null)
  const emblem = useRef<THREE.Group>(null)
  const spark = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)

  const tmp = useMemo(() => new THREE.Object3D(), [])
  const v = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      d: new THREE.Vector3(),
      x: new THREE.Vector3(),
      y: new THREE.Vector3(),
      n: new THREE.Vector3(),
      nx: new THREE.Vector3(),
      ny: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      cam: { x: 0, y: 0, z: 0 },
    }),
    []
  )
  const shape = useMemo(() => createPalmScratch(), [])
  const palmGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PALM_VERTS * 3), 3))
    g.setIndex(palmShellIndex())
    return g
  }, [])
  useEffect(() => () => palmGeo.dispose(), [palmGeo])
  const boltGeo = useMemo(() => new THREE.ExtrudeGeometry(boltShape(), { depth: 0.25, bevelEnabled: false }), [])
  const sparkColor = useMemo(() => new THREE.Color(inkColor ?? glove.ink).multiplyScalar(3.2), [inkColor, glove.ink])
  const emblemColor = useMemo(() => (glove.emblem ? new THREE.Color(glove.emblem.color).multiplyScalar(2.2) : new THREE.Color()), [glove.emblem])

  useFrame(({ clock }) => {
    const src = source()
    let show = src.visible && src.joints.length === 21
    const J = src.joints
    const k = show ? Math.max(0.5, Math.min(2, Math.hypot(J[9].x - J[0].x, J[9].y - J[0].y, J[9].z - J[0].z) / REF_PALM)) * glove.thickness : 1
    // Closed palm shell (also gives the hand's frame: x across, y to the fingers, n = back).
    const pos = palmGeo.attributes.position as THREE.BufferAttribute
    if (show) {
      v.cam.x = camera.position.x
      v.cam.y = camera.position.y
      v.cam.z = camera.position.z
      show = writePalmShell(J, k, v.cam, shape, pos.array as Float32Array)
    }
    for (const o of [bones.current, joints.current, tips.current, knuckles.current, nails.current, stitches.current, palm.current, cuff.current, emblem.current]) {
      if (o) o.visible = show
    }
    if (spark.current) spark.current.visible = show && src.drawing
    if (light.current) {
      light.current.visible = show
      // Key light just above-left of your eye, so the back of the hand is never in shadow.
      light.current.position.copy(camera.position).add(v.a.set(-0.25, 0.3, 0).applyQuaternion(camera.quaternion))
    }
    if (!show) return
    pos.needsUpdate = true
    palmGeo.computeVertexNormals()
    palmGeo.computeBoundingSphere()
    const X = v.x.fromArray(shape.x)
    const Y = v.y.fromArray(shape.y)
    const N = v.n.fromArray(shape.n)
    const r = (i: number) => JOINT_R[i] * k
    // The thumb's base joint sits a little towards the palm, so it bulges under the
    // shell (thenar pad) instead of poking out of the back of the hand as a ball.
    const P = (i: number, out: THREE.Vector3) => {
      out.set(J[i].x, J[i].y, J[i].z)
      return i === 1 ? out.addScaledVector(N, -r(1) * THUMB_SINK) : out
    }

    // Finger segments: tapered tubes from joint to joint.
    const bm = bones.current
    if (bm) {
      FINGER_BONES.forEach(([a, b], i) => {
        P(a, v.a)
        P(b, v.b)
        v.c.subVectors(v.b, v.a)
        const length = v.c.length()
        const w = Math.max(r(a) * 0.98, r(b) / TAPER)
        tmp.position.addVectors(v.a, v.b).multiplyScalar(0.5)
        tmp.quaternion.setFromUnitVectors(UP, length > 1e-6 ? v.c.multiplyScalar(1 / length) : UP)
        tmp.scale.set(w, Math.max(1e-4, length), w)
        tmp.updateMatrix()
        bm.setMatrixAt(i, tmp.matrix)
      })
      bm.instanceMatrix.needsUpdate = true
    }
    const placeJoints = (mesh: THREE.InstancedMesh | null, ids: number[], grow: number) => {
      if (!mesh) return
      ids.forEach((ji, i) => {
        P(ji, tmp.position)
        tmp.quaternion.identity()
        tmp.scale.setScalar(r(ji) * grow)
        tmp.updateMatrix()
        mesh.setMatrixAt(i, tmp.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
    placeJoints(joints.current, FINGER_JOINTS, 1)
    placeJoints(tips.current, TIPS, 1.03)

    // Knuckle caps: flattened domes sitting on the back of the palm shell.
    const km = knuckles.current
    if (km) {
      v.m.makeBasis(X, Y, N)
      tmp.quaternion.setFromRotationMatrix(v.m)
      // Studs / caps in their own material stand out more than plain knuckles.
      const lift = glove.knuckles ? 0.42 : 0.3
      KNUCKLES.forEach((ji, i) => {
        const rr = r(ji)
        P(ji, tmp.position).addScaledVector(N, rr * lift)
        tmp.scale.set(rr * 1.1, rr * 0.96, rr * 0.7)
        tmp.updateMatrix()
        km.setMatrixAt(i, tmp.matrix)
      })
      km.instanceMatrix.needsUpdate = true
    }

    // Fingernails on the last segment's back (bent with the finger).
    const nm = nails.current
    if (nm) {
      TIPS.forEach((ti, i) => {
        P(ti, v.a)
        P(ti - 1, v.b)
        const d = v.c.subVectors(v.a, v.b)
        const segLen = d.length()
        d.multiplyScalar(1 / Math.max(1e-6, segLen))
        const up = v.nx.crossVectors(X, d)
        if (up.lengthSq() < 1e-8) up.copy(N)
        up.normalize()
        const side = v.ny.crossVectors(d, up)
        v.m.makeBasis(side, d, up)
        tmp.quaternion.setFromRotationMatrix(v.m)
        const rr = r(ti)
        tmp.position.copy(v.a).addScaledVector(d, -segLen * 0.3).addScaledVector(up, rr * 0.74)
        tmp.scale.set(rr * 0.74, Math.max(rr * 0.9, segLen * 0.42), rr * 0.32)
        tmp.updateMatrix()
        nm.setMatrixAt(i, tmp.matrix)
      })
      nm.instanceMatrix.needsUpdate = true
    }

    // Stitched seam around the back panel: short dashes along one ring of the shell.
    const sm = stitches.current
    if (sm) {
      const arr = pos.array as Float32Array
      const nrm = (palmGeo.attributes.normal as THREE.BufferAttribute).array as Float32Array
      const row = SEAM_ROW * PALM_SEGMENTS
      let n = 0
      for (const span of STITCH_SPANS) {
        // The shell walks the outline backwards when it is mirrored.
        const s0 = shape.ccw ? span : PALM_SEGMENTS - 1 - span
        const s1 = shape.ccw ? (span + 1) % PALM_SEGMENTS : (s0 + PALM_SEGMENTS - 1) % PALM_SEGMENTS
        const i0 = (row + s0) * 3
        const i1 = (row + s1) * 3
        v.a.fromArray(arr, i0)
        v.b.fromArray(arr, i1)
        v.c.subVectors(v.b, v.a)
        const segLen = v.c.length()
        v.c.multiplyScalar(1 / Math.max(1e-6, segLen))
        v.d.fromArray(nrm, i0).add(v.nx.fromArray(nrm, i1)).normalize()
        v.ny.crossVectors(v.c, v.d).normalize()
        v.d.crossVectors(v.ny, v.c)
        v.m.makeBasis(v.c, v.d, v.ny)
        tmp.quaternion.setFromRotationMatrix(v.m)
        tmp.position.lerpVectors(v.a, v.b, 0.5).addScaledVector(v.d, 0.00035 * k)
        tmp.scale.set(segLen * 0.55, 0.0009 * k, 0.0011 * k)
        tmp.updateMatrix()
        sm.setMatrixAt(n++, tmp.matrix)
      }
      sm.instanceMatrix.needsUpdate = true
    }

    // Cuff and emblem frame: y from the fingers towards the wrist, z = back of the hand.
    v.nx.copy(X).negate()
    v.ny.copy(Y).negate()
    v.m.makeBasis(v.nx, v.ny, N)
    P(0, v.a)
    const cg = cuff.current
    if (cg && glove.cuff) {
      const len = (glove.cuff.length * 0.75 * k) / glove.thickness
      const halfWidth = 0.023 * (k / glove.thickness) * glove.cuff.radius
      // Starts a little past the wrist joint so it overlaps the end of the palm.
      cg.position.copy(v.a).addScaledVector(Y, 0.004 * k)
      cg.quaternion.setFromRotationMatrix(v.m)
      cg.scale.set(halfWidth, len, halfWidth * 0.72)
    }
    const eg = emblem.current
    if (eg && glove.emblem) {
      const s = k / glove.thickness
      eg.position.fromArray(shape.back).addScaledVector(N, 0.0012 * s)
      eg.quaternion.setFromRotationMatrix(v.m)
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
      <mesh ref={palm} geometry={palmGeo} material={mats.base} frustumCulled={false} renderOrder={5} />
      <instancedMesh ref={bones} args={[undefined, mats.base, FINGER_BONES.length]} frustumCulled={false} renderOrder={5}>
        <cylinderGeometry args={[TAPER, 1, 1, 16, 1, true]} />
      </instancedMesh>
      <instancedMesh ref={joints} args={[undefined, mats.base, FINGER_JOINTS.length]} frustumCulled={false} renderOrder={5}>
        <sphereGeometry args={[1, 16, 12]} />
      </instancedMesh>
      <instancedMesh ref={tips} args={[undefined, mats.tips, TIPS.length]} frustumCulled={false} renderOrder={5}>
        <sphereGeometry args={[1, 16, 12]} />
      </instancedMesh>
      <instancedMesh ref={knuckles} args={[undefined, mats.knuckles, KNUCKLES.length]} frustumCulled={false} renderOrder={5}>
        <sphereGeometry args={[1, 16, 12]} />
      </instancedMesh>
      {mats.nails && (
        <instancedMesh ref={nails} args={[undefined, mats.nails, TIPS.length]} frustumCulled={false} renderOrder={5}>
          <sphereGeometry args={[1, 12, 8]} />
        </instancedMesh>
      )}
      {mats.stitch && (
        <instancedMesh ref={stitches} args={[undefined, mats.stitch, STITCH_COUNT]} frustumCulled={false} renderOrder={5}>
          <boxGeometry args={[1, 1, 1]} />
        </instancedMesh>
      )}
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
