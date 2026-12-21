// Turns the player's hand motion into weapon actions.
//
// Input is one sample per frame — where the hand is on screen, whether it is
// "engaged" (fist / pinch with the camera, finger down on the touchscreen) —
// and the weapon currently held. Output is the hand's world position (for
// shields and launch points) plus actions for the engine: throw on a flick,
// fire on a pinch, release a pulled bow, slam on a fast downward move, etc.
// Pure logic (no DOM, no three.js) so every gesture is unit-testable.

import { CameraModel, gestureSpan, metresPerPixel, screenRay, screenToWorld, worldToScreen } from './camera-model'
import { DUEL_CONFIG } from './config'
import { aimVelocity } from './engine'
import { Vec3, add, dot, scale, sub, v3 } from './vec'
import { Weapon } from './weapons'

const C = DUEL_CONFIG

export interface HandSample {
  /** ms timestamp. */
  t: number
  /** Screen position of the hand (px). */
  x: number
  y: number
  /** 0 = far from the camera … 1 = close. */
  depth: number
  /** Fist / pinch (camera) or finger down (touch). */
  engaged: boolean
  tracked: boolean
  /**
   * Swings count even without a grip (camera: you just swing your hand; with
   * touch the finger has to be down, otherwise mouse hover would throw).
   */
  freeSwing?: boolean
  /**
   * The hand jumped here instead of moving (a new finger press lands wherever it
   * touches, far from the resting hand): the motion before this sample doesn't count
   * as a swing.
   */
  fresh?: boolean
  /** Găng Lục Ngọc: a snap happened on this sample (camera snap / touch double-tap). */
  snap?: boolean
}

export type HandAction =
  | { type: 'throw'; velocity: Vec3; power: number }
  | { type: 'weak-throw' }
  | { type: 'shot'; velocity: Vec3 }
  | { type: 'bow'; velocity: Vec3; charge: number }
  | { type: 'slam'; laneX: number }
  | { type: 'slash'; velocities: Vec3[] }
  | { type: 'beam'; on: boolean; origin: Vec3; dir: Vec3 }
  | { type: 'eat' }
  | { type: 'summon' }
  | { type: 'blast'; velocity: Vec3; charge: number }
  | { type: 'snap' }

export interface ControllerFrame {
  actions: HandAction[]
  handWorld: Vec3
  handVel: Vec3
  /** 0..1 bow draw, for the HUD/3D bow. */
  bowCharge: number
  /** 0..1 eating progress. */
  eatProgress: number
  /** 0..1 Găng Phản Lực charge (for the glow / HUD). */
  blastCharge: number
  /** Screen point the weapon is aimed at (gun / beam / bow), if any. */
  aim: { x: number; y: number } | null
}

export interface ControllerContext {
  cam: CameraModel
  weapon: Weapon | null
  /** Opponent body centre (world). */
  target: Vec3
  /** × gravity for this match (Thử Thách Hôm Nay: Trọng lực Mặt Trăng). Default 1. */
  gravity?: number
  /** 🎁 A gift floating mid-field (world), if any: a throw flicked at it goes for it. */
  gift?: Vec3 | null
  /**
   * Party circle: horizontal unit vector from you towards the target (the aim plane through the
   * target is square to it, misses spread along its right). Missing = the duel's (0, 0, -1).
   */
  aimNormal?: Vec3 | null
  /** Party circle: a slam's sideways lane (m) for a world point (engine `slamLaneAt`). Default `point.x`. */
  laneAt?: (point: Vec3) => number
}

/** Your right, for an aim normal (duel: +x). */
export function aimRight(normal: Vec3 | null | undefined): Vec3 {
  return normal ? v3(-normal.z, 0, normal.x) : v3(1, 0, 0)
}

/**
 * Where the ray through screen (x, y) meets the plane through `target` square to `normal`
 * (none: the duel's depth plane `z = target.z`, as `pointAtTargetDepth`).
 */
export function pointOnAimPlane(cam: CameraModel, x: number, y: number, target: Vec3, normal?: Vec3 | null): Vec3 {
  if (!normal) return pointAtTargetDepth(cam, x, y, target.z)
  const ray = screenRay(cam, x, y)
  const along = dot(ray, normal)
  const s = Math.max(1, dot(sub(target, cam.pos), normal) / (Math.abs(along) < 1e-6 ? 1e-6 : along))
  return add(cam.pos, scale(ray, s))
}

interface Hist {
  t: number
  x: number
  y: number
  world: Vec3
}

const HISTORY_MS = C.swing.historyMs
const SWING_VELOCITY_MS = C.swing.velocityWindowMs
const SWING_MEMORY_MS = C.swing.memoryMs
const RELEASE_GRACE_MS = C.swing.releaseGraceMs
/** A weapon can't be swung for this long after it appears (the gesture that summoned it isn't a swing). */
export const ARM_DELAY_MS = C.swing.armDelayMs
const FREE_SWING_FACTOR = C.swing.freeSwingFactor

interface SwingPeak {
  /**
   * Peak speed in the weapon's direction (screen heights or widths per second),
   * divided by how much faster this kind of swing has to be (free swings) — only
   * used to decide whether the swing counts.
   */
  speed: number
  /** The hand's real peak speed — what a throw's power is measured from. */
  raw: number
  vx: number
  vy: number
  x: number
  y: number
  t: number
}

const NO_PEAK: SwingPeak = { speed: 0, raw: 0, vx: 0, vy: 0, x: 0, y: 0, t: -1e9 }

/**
 * Distance from the camera to the hand, from its apparent depth. Held a bit
 * further out than arm's length so the glove stays small on screen and the
 * arena stays visible (the hand still sits exactly under the finger).
 */
export const HAND_NEAR_M = 0.92
export const HAND_PUSH_M = 0.36
export function handDistance(depth: number): number {
  return HAND_NEAR_M - HAND_PUSH_M * Math.max(0, Math.min(1, depth))
}

/** Point where the ray through screen (x, y) reaches the target's depth plane. */
export function pointAtTargetDepth(cam: CameraModel, x: number, y: number, targetZ: number): Vec3 {
  const ray = screenRay(cam, x, y)
  const s = Math.max(1, (targetZ - cam.pos.z) / (ray.z || -1e-6))
  return add(cam.pos, scale(ray, s))
}

export class HandController {
  private hist: Hist[] = []
  private prevEngaged = false
  private bowGrab: { x: number; y: number } | null = null
  private eatSince: number | null = null
  private usedThisGrab = false
  private lastWeaponId: string | null = null
  private armedAt = 0
  private fired = false
  private releasedAt = -1e9
  private peak: SwingPeak = NO_PEAK
  private blastSince: number | null = null

  reset() {
    this.blastSince = null
    this.hist = []
    this.prevEngaged = false
    this.bowGrab = null
    this.eatSince = null
    this.usedThisGrab = false
    this.fired = false
    this.peak = NO_PEAK
  }

  /** Screen velocity (px/s) over just the last few samples — keeps the peak of a flick. */
  private recentVelocity(): { vx: number; vy: number } {
    const n = this.hist.length
    if (n < 2) return { vx: 0, vy: 0 }
    const b = this.hist[n - 1]
    let i = n - 2
    while (i > 0 && b.t - this.hist[i].t < SWING_VELOCITY_MS) i--
    const a = this.hist[i]
    const dt = Math.max(1, b.t - a.t) / 1000
    return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt }
  }

  /**
   * Track the fastest moment of the current swing. `speed` is the hand speed
   * in the weapon's direction; only moments when the swing counts are kept.
   */
  private trackSwing(s: HandSample, speed: number, vx: number, vy: number): SwingPeak | null {
    const gripped = s.engaged || s.t - this.releasedAt < RELEASE_GRACE_MS
    const need = gripped ? 1 : s.freeSwing ? FREE_SWING_FACTOR : Infinity
    if (s.t - this.peak.t > SWING_MEMORY_MS) this.peak = NO_PEAK
    if (s.t >= this.armedAt && Number.isFinite(need) && speed / need > this.peak.speed) {
      this.peak = { speed: speed / need, raw: speed, vx, vy, x: s.x, y: s.y, t: s.t }
    }
    return this.peak.speed > 0 ? this.peak : null
  }

  /** Screen velocity (px/s) over the recent history. */
  private screenVelocity(): { vx: number; vy: number } {
    if (this.hist.length < 2) return { vx: 0, vy: 0 }
    const a = this.hist[0]
    const b = this.hist[this.hist.length - 1]
    const dt = Math.max(1, b.t - a.t) / 1000
    return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt }
  }

  private worldVelocity(): Vec3 {
    if (this.hist.length < 2) return v3()
    const a = this.hist[0]
    const b = this.hist[this.hist.length - 1]
    const dt = Math.max(1, b.t - a.t) / 1000
    return scale(sub(b.world, a.world), 1 / dt)
  }

  /**
   * Swing up (towards the opponent): it flies at the swing's fastest moment — when the hand
   * starts slowing down, or when you let go, whichever comes first. `factor` × the flick speed
   * needed (a throwable shield needs a harder flick, so moving it around never throws it).
   */
  private flick(s: HandSample, ctx: ControllerContext, frame: ControllerFrame, spec: NonNullable<Weapon['projectile']>, handWorld: Vec3, falling: boolean, factor: number, weakHint: boolean) {
    const { cam, target } = ctx
    const span = gestureSpan(cam)
    const tgt = worldToScreen(cam, target)
    const rv = this.recentVelocity()
    const up = -rv.vy / span.h
    const peak = this.trackSwing(s, up, rv.vx, rv.vy)
    const strong = peak && peak.speed >= C.throw.minFlickSpeed * factor
    const slowing = strong && peak && up < peak.raw * C.throw.releaseSlowdown
    if (strong && peak && (slowing || falling) && s.t >= this.armedAt) {
      this.fired = true
      // Extend the flick on screen up to the opponent's height and see how far off it lands.
      const tParam = peak.vy < 0 ? Math.max(0, (tgt.y - peak.y) / peak.vy) : 0
      const landX = peak.x + peak.vx * tParam
      const missPx = Math.max(-cam.width, Math.min(cam.width, landX - tgt.x))
      const missM = missPx * metresPerPixel(cam, Math.max(1, tgt.depth)) * (1 - C.throw.aimAssist)
      // Power from the real hand speed: an open-hand (camera) swing has to be faster to
      // count at all, but once it does it hits as hard as the same swing with a fist.
      const power = peak.raw / C.throw.idealFlickSpeed
      let aimPoint = add(add(target, scale(aimRight(ctx.aimNormal), missM)), v3(0, (Math.max(0.6, Math.min(1.5, power)) - 1) * C.throw.powerVerticalError, 0))
      // 🎁 Flicked closer to the gift than to the opponent: it goes for the gift.
      if (ctx.gift) {
        const g = worldToScreen(cam, ctx.gift)
        const tG = peak.vy < 0 ? Math.max(0, (g.y - peak.y) / peak.vy) : 0
        const missG = peak.x + peak.vx * tG - g.x
        if (Math.abs(missG) < Math.abs(missPx) && Math.abs(missG) < span.w * C.throw.giftAimShare) {
          aimPoint = add(ctx.gift, v3(missG * metresPerPixel(cam, Math.max(1, g.depth)) * (1 - C.throw.aimAssist), 0, 0))
        }
      }
      const speed = spec.speed * Math.max(0.75, Math.min(1.3, power))
      frame.actions.push({ type: 'throw', velocity: aimVelocity(handWorld, aimPoint, speed, spec.gravity * (ctx.gravity ?? 1)), power })
    } else if (weakHint && falling && s.t >= this.armedAt && !strong) {
      frame.actions.push({ type: 'weak-throw' })
    }
  }

  update(s: HandSample, ctx: ControllerContext): ControllerFrame {
    const { cam, weapon, target } = ctx
    // A shield is held out at arm's length (same screen point, further away) so it
    // doesn't cover the whole view; everything else sits in your hand.
    const holdDist = weapon?.use === 'shield' ? C.shield.holdDistance : handDistance(s.depth)
    const handWorld = screenToWorld(cam, s.x, s.y, holdDist)
    if (s.fresh) this.hist = []
    if (s.tracked) {
      this.hist.push({ t: s.t, x: s.x, y: s.y, world: handWorld })
      while (this.hist.length > 2 && s.t - this.hist[0].t > HISTORY_MS) this.hist.shift()
    } else {
      this.hist = []
    }

    if ((weapon?.id ?? null) !== this.lastWeaponId) {
      // New weapon in hand: require a fresh grab before it can be used, so the
      // gesture that finished the drawing doesn't instantly fire it.
      this.lastWeaponId = weapon?.id ?? null
      this.bowGrab = null
      this.eatSince = null
      this.usedThisGrab = s.engaged
      this.prevEngaged = s.engaged
      this.armedAt = s.t + ARM_DELAY_MS
      this.fired = false
      this.peak = NO_PEAK
      this.blastSince = null
    }

    const frame: ControllerFrame = {
      actions: [],
      handWorld,
      handVel: this.worldVelocity(),
      bowCharge: 0,
      eatProgress: 0,
      blastCharge: 0,
      aim: null,
    }
    const rising = s.engaged && !this.prevEngaged
    const falling = !s.engaged && this.prevEngaged
    if (rising) this.usedThisGrab = false
    if (falling) this.releasedAt = s.t
    this.prevEngaged = s.engaged
    if (!weapon || !s.tracked) {
      if (weapon?.use === 'beam') frame.actions.push({ type: 'beam', on: false, origin: cam.pos, dir: v3(0, 0, -1) })
      return frame
    }

    const { vx, vy } = this.screenVelocity()
    // Swing speeds are measured against the portrait-shaped span, so a flick is
    // just as strong with the phone held sideways (see gestureSpan).
    const span = gestureSpan(cam)
    const tgt = worldToScreen(cam, target)
    const aimAt = (x: number, y: number) => pointOnAimPlane(cam, x, y, target, ctx.aimNormal)

    switch (weapon.use) {
      case 'summon': {
        // Grab the dragon, let go to release it.
        if (falling && s.t >= this.armedAt && !this.fired) {
          this.fired = true
          frame.actions.push({ type: 'summon' })
        }
        break
      }
      case 'throw': {
        if (this.fired || !weapon.projectile) break
        this.flick(s, ctx, frame, weapon.projectile, handWorld, falling, 1, true)
        break
      }
      case 'gun': {
        frame.aim = { x: s.x, y: s.y }
        if (rising && weapon.projectile) {
          const aimPoint = aimAt(s.x, s.y)
          frame.actions.push({ type: 'shot', velocity: aimVelocity(handWorld, aimPoint, weapon.projectile.speed, weapon.projectile.gravity * (ctx.gravity ?? 1)) })
        }
        break
      }
      case 'bow': {
        if (rising) this.bowGrab = { x: s.x, y: s.y }
        const grab = this.bowGrab
        if (grab) {
          frame.aim = grab
          const pull = Math.max(0, (s.y - grab.y) / cam.height)
          const charge = Math.max(0, Math.min(1, (pull - C.bow.minPull) / (C.bow.fullPull - C.bow.minPull)))
          frame.bowCharge = s.engaged ? charge : 0
          if (falling && weapon.projectile) {
            this.bowGrab = null
            if (pull >= C.bow.minPull) {
              const aimPoint = aimAt(grab.x, grab.y)
              const from = screenToWorld(cam, grab.x, grab.y, handDistance(s.depth))
              const speed = weapon.projectile.speed * (0.55 + 0.45 * charge)
              frame.actions.push({ type: 'bow', velocity: aimVelocity(from, aimPoint, speed, weapon.projectile.gravity * (ctx.gravity ?? 1)), charge })
            }
          }
        }
        break
      }
      case 'slam': {
        if (this.fired) break
        const rv = this.recentVelocity()
        const peak = this.trackSwing(s, rv.vy / span.h, rv.vx, rv.vy)
        if (peak && peak.speed >= C.slam.minSpeed) {
          this.fired = true
          const at = aimAt(peak.x, tgt.y)
          frame.actions.push({ type: 'slam', laneX: ctx.laneAt ? ctx.laneAt(at) : at.x })
        }
        break
      }
      case 'slash': {
        if (this.fired || !weapon.projectile) break
        const rv = this.recentVelocity()
        const peak = this.trackSwing(s, Math.abs(rv.vx) / span.w, rv.vx, rv.vy)
        if (peak && peak.speed >= C.slash.minSpeed) {
          this.fired = true
          const base = aimAt(s.x, tgt.y)
          const n = C.slash.waves
          const velocities: Vec3[] = []
          for (let i = 0; i < n; i++) {
            const off = (i - (n - 1) / 2) * C.slash.spreadM
            velocities.push(aimVelocity(handWorld, add(base, scale(aimRight(ctx.aimNormal), off)), weapon.projectile.speed, 0))
          }
          frame.actions.push({ type: 'slash', velocities })
        }
        break
      }
      case 'beam': {
        frame.aim = { x: s.x, y: s.y }
        // The beam leaves your glasses a little below eye level, along the aim ray.
        const dir = screenRay(cam, s.x, s.y)
        const origin = add(add(cam.pos, v3(0, -0.12, 0)), scale(dir, 0.45))
        frame.actions.push({ type: 'beam', on: s.engaged, origin, dir })
        break
      }
      case 'eat': {
        // You have to hold the food (fist / finger down) to your mouth — a resting hand never eats by accident.
        if (s.engaged && s.y > cam.height * C.eat.mouthZoneY) {
          if (this.eatSince === null) this.eatSince = s.t
          frame.eatProgress = Math.min(1, (s.t - this.eatSince) / C.eat.holdMs)
          if (frame.eatProgress >= 1) {
            this.eatSince = null
            frame.actions.push({ type: 'eat' })
          }
        } else {
          this.eatSince = null
        }
        break
      }
      case 'shield': {
        // Khiên Bay Hồi Lực: a hard flick with the hand gripped (fist / finger down) throws it.
        if (this.fired || !weapon.projectile || !weapon.shield?.throws) break
        this.flick({ ...s, freeSwing: false }, ctx, frame, weapon.projectile, handWorld, falling, C.heroes.shieldFlickFactor, false)
        break
      }
      case 'blast': {
        // Găng Phản Lực: hold (palm sign / finger down) to charge; full → it fires; let go earlier → a weaker blast.
        frame.aim = { x: s.x, y: s.y }
        const spec = weapon.projectile
        if (!spec) break
        const H = C.heroes
        const fire = (charge: number) => {
          const aimPoint = aimAt(s.x, s.y)
          frame.actions.push({ type: 'blast', velocity: aimVelocity(handWorld, aimPoint, spec.speed, spec.gravity * (ctx.gravity ?? 1)), charge })
        }
        if (s.engaged && !this.usedThisGrab && s.t >= this.armedAt) {
          if (this.blastSince === null) this.blastSince = s.t
          const charge = Math.min(1, (s.t - this.blastSince) / H.blastChargeMs)
          frame.blastCharge = charge
          if (charge >= 1) {
            fire(1)
            this.blastSince = null
            this.usedThisGrab = true
          }
        } else if (!s.engaged && this.blastSince !== null) {
          const charge = Math.min(1, (s.t - this.blastSince) / H.blastChargeMs)
          this.blastSince = null
          if (charge >= H.blastMinCharge) fire(charge)
        }
        break
      }
      case 'snap': {
        if (s.snap && s.t >= this.armedAt && !this.fired) {
          this.fired = true
          frame.actions.push({ type: 'snap' })
        }
        break
      }
    }
    return frame
  }
}

/**
 * Where the touch-mode hand rests when you're not touching (screen px): on the drawing-hand side.
 * Holding something it rests high enough that the item shows above the weapon panel and card tray
 * (portrait: the item around 55 % of the height, the wrist tucked behind the panel; a short landscape
 * screen's HUD takes a bigger share, so a little higher still). An empty hand tucks low, out of the
 * way of the opponent.
 */
export const TOUCH_REST = { x: 0.76, portraitY: 0.64, landscapeY: 0.62, emptyPortraitY: 0.84, emptyLandscapeY: 0.66, wornLiftPortrait: 0.08, wornLiftLandscape: 0.05 } as const
/** `holding: 'worn'` (Siêu Anh Hùng gauntlets on the wrist): a little higher still, so the wrist device clears the panel. */
export function touchRestPoint(w: number, h: number, leftHanded: boolean, holding: boolean | 'worn' = true): { x: number; y: number } {
  const x = w * (leftHanded ? 1 - TOUCH_REST.x : TOUCH_REST.x)
  const land = w > h
  let y = holding ? (land ? TOUCH_REST.landscapeY : TOUCH_REST.portraitY) : land ? TOUCH_REST.emptyLandscapeY : TOUCH_REST.emptyPortraitY
  if (holding === 'worn') y -= land ? TOUCH_REST.wornLiftLandscape : TOUCH_REST.wornLiftPortrait
  return { x, y: h * y }
}
