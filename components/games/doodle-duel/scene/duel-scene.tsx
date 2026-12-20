'use client'
import type { ArenaId } from '@/lib/games/doodle-duel/arenas'
// The 3D first-person duel: arena, opponent, your hand, projectiles, FX.
// The battle controller owns the game loop; `onTick` runs first each frame
// (input → engine → bot), then every layer reads the shared runtime.

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import type { EffectComposer as PostComposer } from 'postprocessing'
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { DprConfig, clampDpr, meterFrame, newDprMeter } from '@/lib/games/doodle-duel/adaptive-dpr'
import { DEFAULT_FOV_V, resizeCamera } from '@/lib/games/doodle-duel/camera-model'
import { GloveSpec } from '@/lib/games/doodle-duel/gloves'
import { Arena } from './arena'
import { Bursts, Weather } from './effects'
import { Opponents } from './opponents'
import { PlayerHand } from './player-hand'
import { Projectiles } from './projectiles'
import { releaseSharedTextures } from './readability'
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
    // resizeCamera returns the same object when the size is unchanged (no per-frame allocation).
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
    cam.rotation.set(r.cam.pitch, r.cam.yaw, r.cam.roll ?? 0)
  })
  return null
}

/** DPR range per quality level (the device's own pixel ratio caps the top). */
const DPR_RANGE: Record<'high' | 'low', [number, number]> = { high: [1, 1.75], low: [0.75, 1.25] }

type ComposerRef = React.MutableRefObject<PostComposer | null>

/** Drops the render resolution a notch while frames are slow, and restores it once they're fast. */
function AdaptiveDpr({ quality, composer }: { quality: 'high' | 'low'; composer: ComposerRef }) {
  const setDpr = useThree((s) => s.setDpr)
  const cfg = useMemo<DprConfig>(() => {
    const [lo, hi] = DPR_RANGE[quality]
    const max = Math.min(hi, Math.max(lo, window.devicePixelRatio || 1))
    return { min: Math.min(lo, max), max }
  }, [quality])
  const meter = useRef(newDprMeter(cfg))
  useFrame((state, delta) => {
    const m = meter.current
    // A canvas resize re-applies the <Canvas dpr> range: follow it rather than fight it.
    if (state.viewport.dpr !== m.dpr) m.dpr = clampDpr(state.viewport.dpr, cfg)
    const before = m.dpr
    const next = meterFrame(m, delta * 1000, cfg)
    if (next === before) return
    setDpr(next)
    // The post-processing buffers are sized from the renderer's pixel ratio.
    composer.current?.setSize(state.size.width, state.size.height)
  })
  return null
}

/** Bloom + vignette. Disposed with the scene: @react-three/postprocessing never disposes its
 *  composer, and the composer's shared full-screen triangle would otherwise keep every past
 *  match's WebGL renderer alive. */
function PostFx({ quality, composer }: { quality: 'high' | 'low'; composer: ComposerRef }) {
  useEffect(
    () => () => {
      composer.current?.dispose()
      composer.current = null
      // Module-level textures hold a dispose listener per renderer that used them.
      releaseSharedTextures()
    },
    [composer]
  )
  return (
    <EffectComposer
      ref={(c: PostComposer | null) => {
        if (c) composer.current = c
      }}
      multisampling={0}
      enableNormalPass={false}
      frameBufferType={THREE.UnsignedByteType}
    >
      <Bloom mipmapBlur intensity={quality === 'high' ? 1.1 : 0.8} luminanceThreshold={0.8} luminanceSmoothing={0.15} radius={0.65} />
      <Vignette eskil={false} offset={0.25} darkness={0.55} />
    </EffectComposer>
  )
}

/** Releases module-level shared GPU resources when the scene goes away (no-fx path). */
function SharedCleanup() {
  useEffect(() => () => releaseSharedTextures(), [])
  return null
}

interface DuelSceneProps {
  rt: React.MutableRefObject<Runtime>
  onTick: React.MutableRefObject<(dtMs: number, now: number) => void>
  quality: 'high' | 'low'
  glove: GloveSpec
  arena: ArenaId
}

/** Memoised: the battle screen re-renders ~10×/s for its HUD, and every re-render here would
 *  reconcile the whole three.js tree. All props are refs or stable values. */
export const DuelScene = memo(function DuelScene({ rt, onTick, quality, glove, arena }: DuelSceneProps) {
  const noFx = typeof window !== 'undefined' && window.location.search.includes('nofx')
  const composer = useRef<PostComposer | null>(null)
  return (
    <Canvas
      className="absolute inset-0"
      dpr={DPR_RANGE[quality]}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: DEFAULT_FOV_V, near: 0.03, far: 400, position: [0, 1.6, 0] }}
    >
      <Driver rt={rt} onTick={onTick} />
      <Arena rt={rt} arena={arena} />
      <Opponents rt={rt} arena={arena} />
      <Projectiles rt={rt} arena={arena} />
      <Bursts rt={rt} />
      <Weather rt={rt} />
      <PlayerHand rt={rt} glove={glove} />
      <AdaptiveDpr quality={quality} composer={composer} />
      {noFx ? <SharedCleanup /> : <PostFx quality={quality} composer={composer} />}
    </Canvas>
  )
})
