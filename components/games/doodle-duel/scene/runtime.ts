// Mutable per-frame data shared between the battle controller (input, engine,
// bot) and the three.js scene. Lives in a ref: the scene reads it inside
// useFrame, so the 60fps loop never goes through React state.

import type { InkBoard } from '@/lib/games/doodle-duel/ink'
import { CameraModel, makeCamera } from '@/lib/games/doodle-duel/camera-model'
import { GameState } from '@/lib/games/doodle-duel/engine'
import { HAND_SCALE_DEFAULT } from '@/lib/games/doodle-duel/hand-size'
import { HandPose } from '@/lib/games/doodle-duel/hand-pose'
import type { HandSign } from '@/lib/games/doodle-duel/weapons'
import { Vec3 } from '@/lib/games/doodle-duel/vec'
import { ImpactFx, ParticleShape } from '@/lib/games/doodle-duel/weapon-fx'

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
  /** Particle look (default 'spark'). */
  shape?: ParticleShape
  /** Per-particle colours, picked by hash (default: just `color`). */
  colors?: string[]
  /** Downward pull; negative rises like smoke (default 4). */
  gravity?: number
  /** Seconds (default BURST_LIFE). */
  life?: number
  /** Particle size multiplier on top of `size` (default 1). */
  scale?: number
}

export const BURST_LIFE = 0.75
export const BURST_GRAVITY = 4
/** Most bursts alive at once; the oldest is dropped beyond this. */
export const MAX_BURSTS = 40

export interface BurstOpts {
  count?: number
  speed?: number
  ring?: boolean
  shape?: ParticleShape
  colors?: string[]
  gravity?: number
  life?: number
  scale?: number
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
  /** A template hand (touch / mouse), not a tracked one: the scene may turn it to show a grip better. */
  template?: boolean
}

export interface Runtime {
  state: GameState
  cam: CameraModel
  look: OpponentLook
  hand: PlayerHandView
  /** Cỡ bàn tay: the drawn hand (and held weapon) is scaled by this (live from the ⏸ menu). */
  handScale: number
  /** Thuận tay trái (settings): which hand the glove is — never guessed per frame from the tracker. */
  leftHanded: boolean
  /** World point where the bow is held (while drawing the string). */
  bowAnchor: Vec3 | null
  bowCharge: number
  eatProgress: number
  /** Siêu Anh Hùng: the hand sign the glove shows right now (null = the item's normal grip). */
  handSign: HandSign | null
  /** Tơ Nhện Bắn Tay: when your shooter last fired (performance.now(), drives the hand's kick). */
  recoilAt: number
  /** Where your wrist device is drawn this frame (the web strand starts here), and whether it is. */
  wrist: Vec3
  wristOk: boolean
  bursts: Burst[]
  nextBurstId: number
  /** performance.now() times. */
  shakeUntil: number
  hurtAt: number
  oppHitAt: number
  reducedMotion: boolean
  /** Mosquito positions (world), when that hazard is on. */
  mosquitoes: { pos: Vec3; vel: Vec3; phase: number }[]
  /**
   * PlayCanvas renderer only: where the HUD's card strip is (CSS px, relative to the scene canvas) so
   * the stone tablets can sit right under it, and which card the live drawing matches. Written by
   * battle.tsx; the three.js scene ignores them.
   */
  tabletRect?: { x: number; y: number; w: number; h: number } | null
  matchSlot?: number | null
  /**
   * PlayCanvas renderer only: where your four stone tablets are on screen this frame (CSS px,
   * like tabletRect; null = off-screen). Written by the scene so battle.tsx can keep the name
   * labels under the slabs; the three.js scene leaves it unset.
   */
  tabletScreen?: ({ x: number; y: number; w: number; h: number } | null)[]
  /**
   * PlayCanvas renderer only (party, 👀 Xem đối thủ vẽ on): the other players' live drawings by
   * fighter id, drawn as a glowing sigil in front of each of them. Written by battle.tsx; null = off.
   */
  inkBoards?: Readonly<Record<string, InkBoard>> | null
  /**
   * PlayCanvas renderer only: the 💬 smoke hint to show (null = none; a new id = a new puff) and how far
   * down (CSS px) it sits; your HP for the floor bar and where the DOM keeps its placeholder (CSS px,
   * like tabletRect). Drawn in the scene behind your hand. Written by battle.tsx.
   */
  hintWisp?: { id: number; text: string } | null
  hintTop?: number
  hpPlate?: { hp: number; maxHp: number; statuses: string } | null
  hpRect?: { x: number; y: number; w: number; h: number } | null
}

export function createRuntime(state: GameState, look: OpponentLook): Runtime {
  return {
    state,
    cam: makeCamera(390, 844),
    look,
    hand: { visible: false, joints: [], pose: 'none', engaged: false, drawing: false },
    handScale: HAND_SCALE_DEFAULT,
    leftHanded: false,
    bowAnchor: null,
    bowCharge: 0,
    eatProgress: 0,
    handSign: null,
    recoilAt: -1e9,
    wrist: { x: 0, y: 0, z: 0 },
    wristOk: false,
    bursts: [],
    nextBurstId: 1,
    shakeUntil: 0,
    hurtAt: -1e9,
    oppHitAt: -1e9,
    reducedMotion: false,
    mosquitoes: [],
  }
}

export function spawnBurst(rt: Runtime, pos: Vec3, color: string, now: number, opts: BurstOpts = {}) {
  // Effects close to the camera (your hand, your shield) are scaled down so they don't fill the screen.
  const d = Math.hypot(pos.x - rt.cam.pos.x, pos.y - rt.cam.pos.y, pos.z - rt.cam.pos.z)
  const size = Math.max(0.12, Math.min(1, d / 4))
  const b: Burst = { id: rt.nextBurstId++, pos, color, born: now, count: opts.count ?? 18, speed: (opts.speed ?? 3) * size, ring: opts.ring, size }
  if (opts.shape && opts.shape !== 'spark') b.shape = opts.shape
  if (opts.colors && opts.colors.length > 0) b.colors = opts.colors
  if (opts.gravity !== undefined) b.gravity = opts.gravity
  if (opts.life !== undefined && opts.life > 0) b.life = opts.life
  if (opts.scale !== undefined && opts.scale > 0) b.scale = opts.scale
  rt.bursts.push(b)
  while (rt.bursts.length > MAX_BURSTS) rt.bursts.shift()
}

/** A weapon's own impact: one burst per particle layer, plus its shock ring. */
export function spawnImpact(rt: Runtime, pos: Vec3, fx: ImpactFx, now: number) {
  for (const l of fx.layers) {
    if (l.count <= 0 || l.colors.length === 0) continue
    spawnBurst(rt, pos, l.colors[0], now, {
      count: l.count,
      speed: l.speed,
      shape: l.shape,
      colors: l.colors,
      gravity: l.gravity,
      life: l.life,
      scale: l.size,
    })
  }
  if (fx.ring) spawnBurst(rt, pos, fx.ring, now, { count: 0, ring: true, scale: fx.heavy ? 1.5 : 1 })
}

/** Deterministic colour pick: h in [0, 1) chooses one of `colors` (falls back to `fallback`). */
export function pickColor(colors: readonly string[] | undefined, h: number, fallback: string): string {
  if (!colors || colors.length === 0) return fallback
  const i = Math.min(colors.length - 1, Math.max(0, Math.floor(h * colors.length)))
  return colors[i]
}

/** Smoke-puff size curve over its life k in [0, 1]: swells quickly, then shrinks away. */
export function puffScale(k: number): number {
  if (k <= 0) return 0.4
  if (k >= 1) return 0
  if (k < 0.3) return 0.4 + 0.6 * (k / 0.3)
  const t = (k - 0.3) / 0.7
  return 1 - t * t
}
