// Mutable per-frame data shared between the battle controller (input, engine,
// bot) and the three.js scene. Lives in a ref: the scene reads it inside
// useFrame, so the 60fps loop never goes through React state.

import { CameraModel, makeCamera } from '@/lib/games/doodle-duel/camera-model'
import { GameState } from '@/lib/games/doodle-duel/engine'
import { HandPose } from '@/lib/games/doodle-duel/hand-pose'
import { Vec3 } from '@/lib/games/doodle-duel/vec'

export const PLAYER_ID = 'me'
export const OPPONENT_ID = 'opp'

export type OpponentLook = 'sloth' | 'robot' | 'boss' | 'skull' | 'dummy' | 'snowman' | 'rival' | 'landlady' | 'proctor' | 'dragon' | 'alchemist' | 'snowqueen' | 'taoquan' | 'chihang'

export interface Burst {
  id: number
  pos: Vec3
  color: string
  count: number
  speed: number
  born: number
  /** Expanding ring (shield block / shockwave) instead of sparks. */
  ring?: boolean
  /** Spark / ring size multiplier (small for effects right in front of the camera). */
  size: number
}

export interface PlayerHandView {
  visible: boolean
  /** 21 joints in world space (MediaPipe order). */
  joints: Vec3[]
  pose: HandPose | 'none'
  /** Fist / pinch / finger down. */
  engaged: boolean
  /** Index finger is drawing. */
  drawing: boolean
}

export interface Runtime {
  state: GameState
  cam: CameraModel
  look: OpponentLook
  hand: PlayerHandView
  /** World point where the bow is held (while drawing the string). */
  bowAnchor: Vec3 | null
  bowCharge: number
  eatProgress: number
  bursts: Burst[]
  nextBurstId: number
  /** performance.now() times. */
  shakeUntil: number
  hurtAt: number
  oppHitAt: number
  reducedMotion: boolean
  /** Mosquito positions (world), when that hazard is on. */
  mosquitoes: { pos: Vec3; vel: Vec3; phase: number }[]
}

export function createRuntime(state: GameState, look: OpponentLook): Runtime {
  return {
    state,
    cam: makeCamera(390, 844),
    look,
    hand: { visible: false, joints: [], pose: 'none', engaged: false, drawing: false },
    bowAnchor: null,
    bowCharge: 0,
    eatProgress: 0,
    bursts: [],
    nextBurstId: 1,
    shakeUntil: 0,
    hurtAt: -1e9,
    oppHitAt: -1e9,
    reducedMotion: false,
    mosquitoes: [],
  }
}

export function spawnBurst(rt: Runtime, pos: Vec3, color: string, now: number, opts: { count?: number; speed?: number; ring?: boolean } = {}) {
  // Effects close to the camera (your hand, your shield) are scaled down so they don't fill the screen.
  const d = Math.hypot(pos.x - rt.cam.pos.x, pos.y - rt.cam.pos.y, pos.z - rt.cam.pos.z)
  const size = Math.max(0.12, Math.min(1, d / 4))
  rt.bursts.push({ id: rt.nextBurstId++, pos, color, born: now, count: opts.count ?? 18, speed: (opts.speed ?? 3) * size, ring: opts.ring, size })
  if (rt.bursts.length > 24) rt.bursts.shift()
}
