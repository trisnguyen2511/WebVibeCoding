'use client'
// Lobby preview of a glove: the same 3D hand as in the duel. By default it turns
// slowly and cycles through the gestures you'll use; the picker can pin a pose,
// stop the auto-spin (prefers-reduced-motion) and let you drag to rotate it.

import { Canvas, useFrame } from '@react-three/fiber'
import { useCallback, useMemo, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { GloveId, getGlove } from '@/lib/games/doodle-duel/gloves'
import { templateHand } from '@/lib/games/doodle-duel/hand-model'
import type { HandPose } from '@/lib/games/doodle-duel/hand-pose'
import { Vec3, lerp3, v3 } from '@/lib/games/doodle-duel/vec'
import { GloveHand, HandSource } from './scene/glove-hand'

/** 'auto' cycles open → point → grab → peace; the others hold one gesture. */
export type PreviewPose = 'auto' | 'open' | 'grab' | 'point'

const CYCLE: HandPose[] = ['open', 'point', 'grab', 'peace']
const HOLD_S = 1.5
/** Radians of turn per px dragged. */
const DRAG_GAIN = 0.012
const MAX_DRAG_YAW = 1.4

function PreviewHand({ gloveId, pose, spin, dragYaw }: { gloveId: GloveId; pose: PreviewPose; spin: boolean; dragYaw: { current: number } }) {
  const glove = getGlove(gloveId)
  const poses = useMemo(() => CYCLE.map((p) => templateHand(p)), [])
  const view = useRef<HandSource>({ visible: true, joints: poses[0], drawing: false, engaged: false })
  /** Un-rotated joints shown last frame, so pose changes blend instead of snapping. */
  const shown = useRef<Vec3[]>(poses[0])
  const yawNow = useRef(0)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    let target: Vec3[]
    let held: HandPose
    let k = 0
    if (pose === 'auto') {
      const i = Math.floor(t / HOLD_S) % CYCLE.length
      const next = (i + 1) % CYCLE.length
      const f = t / HOLD_S - Math.floor(t / HOLD_S)
      k = f < 0.75 ? 0 : (1 - Math.cos(((f - 0.75) / 0.25) * Math.PI)) / 2
      target = poses[i].map((a, j) => lerp3(a, poses[next][j], k))
      held = CYCLE[i]
    } else {
      target = poses[CYCLE.indexOf(pose)]
      held = pose
    }
    const blend = 1 - Math.exp(-Math.min(dt, 0.1) * 12)
    shown.current = shown.current.map((p, j) => lerp3(p, target[j], blend))
    const wantYaw = dragYaw.current + (spin ? Math.sin(t * 0.6) * 0.45 : 0)
    yawNow.current += (wantYaw - yawNow.current) * blend
    const yaw = yawNow.current
    const roll = spin ? Math.sin(t * 0.9) * 0.08 : 0
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)
    const joints: Vec3[] = shown.current.map((p) => {
      const x1 = p.x * cr - p.y * sr
      const y1 = p.x * sr + p.y * cr
      return v3(x1 * cy + p.z * sy, y1 + 0.015, -x1 * sy + p.z * cy)
    })
    view.current = { visible: true, joints, drawing: held === 'point' && k === 0, engaged: held === 'grab' }
  })
  const source = useCallback(() => view.current, [])
  return <GloveHand glove={glove} source={source} />
}

export function GlovePreview({ gloveId, pose = 'auto', spin = true, draggable = false }: { gloveId: GloveId; pose?: PreviewPose; spin?: boolean; draggable?: boolean }) {
  const dragYaw = useRef(0)
  const drag = useRef<{ id: number; x: number; yaw: number } | null>(null)
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable) return
    drag.current = { id: e.pointerId, x: e.clientX, yaw: dragYaw.current }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    dragYaw.current = Math.max(-MAX_DRAG_YAW, Math.min(MAX_DRAG_YAW, d.yaw + (e.clientX - d.x) * DRAG_GAIN))
  }
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null
  }
  return (
    <div
      className={`h-full w-full ${draggable ? 'cursor-grab touch-pan-y active:cursor-grabbing' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <Canvas dpr={[1, 2]} camera={{ fov: 34, near: 0.01, far: 10, position: [0, -0.005, 0.5] }} gl={{ alpha: true, antialias: true }}>
        <hemisphereLight args={['#c4a1ff', '#4a2a1a', 1.1]} />
        <directionalLight position={[1, 2, 1.5]} color="#ffd2a8" intensity={1.6} />
        <directionalLight position={[-1.5, 0.5, -1]} color="#a78bfa" intensity={1.2} />
        <PreviewHand gloveId={gloveId} pose={pose} spin={spin} dragYaw={dragYaw} />
      </Canvas>
    </div>
  )
}
