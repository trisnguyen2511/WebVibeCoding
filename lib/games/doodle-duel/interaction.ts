// Turns the player's hand motion into weapon actions.
//
// Input is one sample per frame — where the hand is on screen, whether it is
// "engaged" (fist / pinch with the camera, finger down on the touchscreen) —
// and the weapon currently held. Output is the hand's world position (for
// shields and launch points) plus actions for the engine: throw on a flick,
// fire on a pinch, release a pulled bow, slam on a fast downward move, etc.
// Pure logic (no DOM, no three.js) so every gesture is unit-testable.

import { CameraModel, metresPerPixel, screenRay, screenToWorld, worldToScreen } from './camera-model'
import { DUEL_CONFIG } from './config'
import { aimVelocity } from './engine'
import { Vec3, add, scale, sub, v3 } from './vec'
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

export interface ControllerFrame {
  actions: HandAction[]
  handWorld: Vec3
  handVel: Vec3
  /** 0..1 bow draw, for the HUD/3D bow. */
  bowCharge: number
  /** 0..1 eating progress. */
  eatProgress: number
  /** Screen point the weapon is aimed at (gun / beam / bow), if any. */
  aim: { x: number; y: number } | null
}

export interface ControllerContext {
  cam: CameraModel
  weapon: Weapon | null
  /** Opponent body centre (world). */
  target: Vec3
}

interface Hist {
  t: number
  x: number
  y: number
  world: Vec3
}

const HISTORY_MS = 140

/** Distance from the camera to the hand, from its apparent depth. */
export function handDistance(depth: number): number {
  return 0.78 - 0.33 * Math.max(0, Math.min(1, depth))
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

  reset() {
    this.hist = []
    this.prevEngaged = false
    this.bowGrab = null
    this.eatSince = null
    this.usedThisGrab = false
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

  update(s: HandSample, ctx: ControllerContext): ControllerFrame {
    const { cam, weapon, target } = ctx
    // A shield is held out at arm's length (same screen point, further away) so it
    // doesn't cover the whole view; everything else sits in your hand.
    const holdDist = weapon?.use === 'shield' ? C.shield.holdDistance : handDistance(s.depth)
    const handWorld = screenToWorld(cam, s.x, s.y, holdDist)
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
    }

    const frame: ControllerFrame = {
      actions: [],
      handWorld,
      handVel: this.worldVelocity(),
      bowCharge: 0,
      eatProgress: 0,
      aim: null,
    }
    const rising = s.engaged && !this.prevEngaged
    const falling = !s.engaged && this.prevEngaged
    if (rising) this.usedThisGrab = false
    this.prevEngaged = s.engaged
    if (!weapon || !s.tracked) {
      if (weapon?.use === 'beam') frame.actions.push({ type: 'beam', on: false, origin: cam.pos, dir: v3(0, 0, -1) })
      return frame
    }

    const { vx, vy } = this.screenVelocity()
    const tgt = worldToScreen(cam, target)
    const targetZ = target.z

    switch (weapon.use) {
      case 'throw':
      case 'summon': {
        if (falling && !this.usedThisGrab) {
          this.usedThisGrab = true
          if (weapon.use === 'summon') {
            frame.actions.push({ type: 'summon' })
            break
          }
          const upSpeed = -vy / cam.height
          if (upSpeed < C.throw.minFlickSpeed) {
            frame.actions.push({ type: 'weak-throw' })
            break
          }
          const spec = weapon.projectile
          if (!spec) break
          // Extend the flick on screen up to the opponent's height and see how far off it lands.
          const tParam = vy < 0 ? Math.max(0, (tgt.y - s.y) / vy) : 0
          const landX = s.x + vx * tParam
          const missPx = Math.max(-cam.width, Math.min(cam.width, landX - tgt.x))
          const missM = missPx * metresPerPixel(cam, Math.max(1, tgt.depth)) * (1 - C.throw.aimAssist)
          const power = upSpeed / C.throw.idealFlickSpeed
          const aimPoint = add(target, v3(missM, (Math.max(0.6, Math.min(1.5, power)) - 1) * C.throw.powerVerticalError, 0))
          const speed = spec.speed * Math.max(0.75, Math.min(1.3, power))
          frame.actions.push({ type: 'throw', velocity: aimVelocity(handWorld, aimPoint, speed, spec.gravity), power })
        }
        break
      }
      case 'gun': {
        frame.aim = { x: s.x, y: s.y }
        if (rising && weapon.projectile) {
          const aimPoint = pointAtTargetDepth(cam, s.x, s.y, targetZ)
          frame.actions.push({ type: 'shot', velocity: aimVelocity(handWorld, aimPoint, weapon.projectile.speed, weapon.projectile.gravity) })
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
              const aimPoint = pointAtTargetDepth(cam, grab.x, grab.y, targetZ)
              const from = screenToWorld(cam, grab.x, grab.y, handDistance(s.depth))
              const speed = weapon.projectile.speed * (0.55 + 0.45 * charge)
              frame.actions.push({ type: 'bow', velocity: aimVelocity(from, aimPoint, speed, weapon.projectile.gravity), charge })
            }
          }
        }
        break
      }
      case 'slam': {
        if (s.engaged && !this.usedThisGrab && vy / cam.height > C.slam.minSpeed) {
          this.usedThisGrab = true
          frame.actions.push({ type: 'slam', laneX: pointAtTargetDepth(cam, s.x, tgt.y, targetZ).x })
        }
        break
      }
      case 'slash': {
        if (s.engaged && !this.usedThisGrab && Math.abs(vx) / cam.width > C.slash.minSpeed && weapon.projectile) {
          this.usedThisGrab = true
          const base = pointAtTargetDepth(cam, s.x, tgt.y, targetZ)
          const n = C.slash.waves
          const velocities: Vec3[] = []
          for (let i = 0; i < n; i++) {
            const off = (i - (n - 1) / 2) * C.slash.spreadM
            velocities.push(aimVelocity(handWorld, add(base, v3(off, 0, 0)), weapon.projectile.speed, 0))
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
      case 'shield':
        break
    }
    return frame
  }
}
