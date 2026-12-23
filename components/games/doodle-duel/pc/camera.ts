// Places the PlayCanvas camera exactly like the camera model (lib/.../camera-model.ts)
// and the old three.js Driver: rotation order YXZ (yaw, then pitch, then roll),
// plus the same screen shake (hits, the quake hazard), skipped under reduced motion.

import * as pc from 'playcanvas'
import type { CameraModel } from '@/lib/games/doodle-duel/camera-model'
import type { FrameCamera } from './types'

const RAD = 180 / Math.PI
const AX = new pc.Vec3(1, 0, 0)
const AY = new pc.Vec3(0, 1, 0)
const AZ = new pc.Vec3(0, 0, 1)
const qy = new pc.Quat()
const qx = new pc.Quat()
const qz = new pc.Quat()

/** q = qY(yaw) · qX(pitch) · qZ(roll) — three.js Euler 'YXZ'. */
export function cameraQuat(yaw: number, pitch: number, roll: number, out: pc.Quat): pc.Quat {
  qy.setFromAxisAngle(AY, yaw * RAD)
  qx.setFromAxisAngle(AX, pitch * RAD)
  qz.setFromAxisAngle(AZ, roll * RAD)
  return out.copy(qy).mul(qx).mul(qz)
}

export interface ShakeState {
  t: number
}

/** Shake offset (m) this frame: (sx, sy) added to the camera position. */
export function shakeOffset(s: ShakeState, dt: number, now: number, shakeUntil: number, quake: boolean, reduced: boolean): [number, number] {
  const shaking = now < shakeUntil || quake
  if (!shaking || reduced) return [0, 0]
  s.t += dt * 60
  const amp = quake ? 0.025 : 0.035
  return [Math.sin(s.t * 1.7) * amp, Math.cos(s.t * 2.3) * amp]
}

export function createFrameCamera(): FrameCamera {
  return {
    pos: new pc.Vec3(0, 1.6, 0),
    rot: new pc.Quat(),
    right: new pc.Vec3(1, 0, 0),
    up: new pc.Vec3(0, 1, 0),
    forward: new pc.Vec3(0, 0, -1),
    fovV: 72,
    aspect: 390 / 844,
    width: 390,
    height: 844,
  }
}

/** Fill `fc` from the camera model + shake and apply it to the camera entity. */
export function placeCamera(entity: pc.Entity, cam: CameraModel, shake: [number, number], fc: FrameCamera) {
  fc.pos.set(cam.pos.x + shake[0], cam.pos.y + shake[1], cam.pos.z)
  cameraQuat(cam.yaw, cam.pitch, cam.roll ?? 0, fc.rot)
  fc.rot.transformVector(AX, fc.right)
  fc.rot.transformVector(AY, fc.up)
  fc.rot.transformVector(AZ, fc.forward)
  fc.forward.mulScalar(-1)
  fc.fovV = cam.fovV
  fc.width = cam.width
  fc.height = cam.height
  fc.aspect = cam.width / Math.max(1, cam.height)
  entity.setPosition(fc.pos)
  entity.setRotation(fc.rot)
  const c = entity.camera
  if (c && c.fov !== cam.fovV) c.fov = cam.fovV
}

/** Camera-local point (x right, y up, −z forward) for screen pixel (sx, sy) at distance d along −z. */
export function screenToCameraLocal(fc: FrameCamera, sx: number, sy: number, d: number, out: pc.Vec3): pc.Vec3 {
  const tanV = Math.tan((fc.fovV * Math.PI) / 360)
  const nx = (sx / fc.width) * 2 - 1
  const ny = 1 - (sy / fc.height) * 2
  return out.set(nx * tanV * fc.aspect * d, ny * tanV * d, -d)
}
