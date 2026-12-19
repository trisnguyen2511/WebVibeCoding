'use client'
// Lobby preview of the selected glove: the same 3D hand as in the duel,
// slowly turning and cycling through the gestures you'll use.

import { Canvas, useFrame } from '@react-three/fiber'
import { useCallback, useMemo, useRef } from 'react'
import { GloveId, getGlove } from '@/lib/games/doodle-duel/gloves'
import { templateHand } from '@/lib/games/doodle-duel/hand-model'
import type { HandPose } from '@/lib/games/doodle-duel/hand-pose'
import { Vec3, lerp3, v3 } from '@/lib/games/doodle-duel/vec'
import { GloveHand, HandSource } from './scene/glove-hand'

const CYCLE: HandPose[] = ['open', 'point', 'grab', 'peace']
const HOLD_S = 1.5

function PreviewHand({ gloveId }: { gloveId: GloveId }) {
  const glove = getGlove(gloveId)
  const poses = useMemo(() => CYCLE.map((p) => templateHand(p)), [])
  const view = useRef<HandSource>({ visible: true, joints: poses[0], drawing: false, engaged: false })
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const i = Math.floor(t / HOLD_S) % CYCLE.length
    const next = (i + 1) % CYCLE.length
    const f = t / HOLD_S - Math.floor(t / HOLD_S)
    const k = f < 0.75 ? 0 : (1 - Math.cos(((f - 0.75) / 0.25) * Math.PI)) / 2
    const yaw = Math.sin(t * 0.6) * 0.45
    const roll = Math.sin(t * 0.9) * 0.08
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)
    const joints: Vec3[] = poses[i].map((a, j) => {
      const p = lerp3(a, poses[next][j], k)
      const x1 = p.x * cr - p.y * sr
      const y1 = p.x * sr + p.y * cr
      return v3(x1 * cy + p.z * sy, y1 + 0.015, -x1 * sy + p.z * cy)
    })
    view.current = { visible: true, joints, drawing: CYCLE[i] === 'point' && k === 0, engaged: CYCLE[i] === 'grab' }
  })
  const source = useCallback(() => view.current, [])
  return <GloveHand glove={glove} source={source} />
}

export function GlovePreview({ gloveId }: { gloveId: GloveId }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 34, near: 0.01, far: 10, position: [0, -0.005, 0.5] }} gl={{ alpha: true, antialias: true }}>
      <hemisphereLight args={['#c4a1ff', '#4a2a1a', 1.1]} />
      <directionalLight position={[1, 2, 1.5]} color="#ffd2a8" intensity={1.6} />
      <directionalLight position={[-1.5, 0.5, -1]} color="#a78bfa" intensity={1.2} />
      <PreviewHand gloveId={gloveId} />
    </Canvas>
  )
}
