'use client'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
// The 3D first-person duel: arena, opponent, your hand, projectiles, FX.
// The battle controller owns the game loop; `onTick` runs first each frame
// (input → engine → bot), then every layer reads the shared runtime.

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useRef } from 'react'
import * as THREE from 'three'
import { DEFAULT_FOV_V, resizeCamera } from '@/lib/games/doodle-duel/camera-model'
import { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import { Arena } from './arena'
import { Bursts, Weather } from './effects'
import { Opponent } from './opponent'
import { PlayerHand } from './player-hand'
import { Projectiles } from './projectiles'
import { Runtime } from './runtime'

interface DriverProps {
  rt: React.MutableRefObject<Runtime>
  onTick: React.MutableRefObject<(dtMs: number, now: number) => void>
}

/** Runs the game tick, then points the camera (with shake) like the camera model. */
function Driver({ rt, onTick }: DriverProps) {
  const { camera, size } = useThree()
  const shakeT = useRef(0)
  useFrame((_, delta) => {
    const r = rt.current
    // Size and FOV follow the canvas (portrait ↔ landscape) before input runs, so aim matches the view.
    r.cam = resizeCamera(r.cam, size.width, size.height)
    const now = performance.now()
    onTick.current(Math.min(100, delta * 1000), now)

    const cam = camera as THREE.PerspectiveCamera
    if (cam.fov !== r.cam.fovV) {
      cam.fov = r.cam.fovV
      cam.updateProjectionMatrix()
    }
    let sx = 0
    let sy = 0
    const quake = r.state.hazard?.id === 'quake'
    const shaking = now < r.shakeUntil || quake
    if (shaking && !r.reducedMotion) {
      shakeT.current += delta * 60
      const amp = quake ? 0.025 : 0.035
      sx = Math.sin(shakeT.current * 1.7) * amp
      sy = Math.cos(shakeT.current * 2.3) * amp
    }
    cam.position.set(r.cam.pos.x + sx, r.cam.pos.y + sy, r.cam.pos.z)
    cam.rotation.order = 'YXZ'
    cam.rotation.set(r.cam.pitch, r.cam.yaw, 0)
  })
  return null
}

interface DuelSceneProps {
  rt: React.MutableRefObject<Runtime>
  onTick: React.MutableRefObject<(dtMs: number, now: number) => void>
  quality: 'high' | 'low'
  glove: GloveSpec
  arena: ArenaId
}

export function DuelScene({ rt, onTick, quality, glove, arena }: DuelSceneProps) {
  const noFx = typeof window !== 'undefined' && window.location.search.includes('nofx')
  return (
    <Canvas
      className="absolute inset-0"
      dpr={quality === 'high' ? [1, 1.75] : [0.75, 1.25]}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: DEFAULT_FOV_V, near: 0.03, far: 400, position: [0, 1.6, 0] }}
    >
      <Driver rt={rt} onTick={onTick} />
      <Arena rt={rt} arena={arena} />
      <Opponent rt={rt} arena={arena} />
      <Projectiles rt={rt} arena={arena} />
      <Bursts rt={rt} />
      <Weather rt={rt} />
      <PlayerHand rt={rt} glove={glove} />
      {!noFx && (
      <EffectComposer multisampling={0} enableNormalPass={false} frameBufferType={THREE.UnsignedByteType}>
        <Bloom mipmapBlur intensity={quality === 'high' ? 1.1 : 0.8} luminanceThreshold={0.8} luminanceSmoothing={0.15} radius={0.65} />
        <Vignette eskil={false} offset={0.25} darkness={0.55} />
      </EffectComposer>
      )}
    </Canvas>
  )
}
