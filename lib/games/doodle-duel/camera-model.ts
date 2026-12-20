// The player's first-person camera, shared by the 3D renderer and the input
// logic so that "where your hand is on screen" and "where it is in the world"
// always agree.

import { Vec3, add, norm, scale, v3 } from './vec'

export interface CameraModel {
  pos: Vec3
  /** Radians; 0 = looking down -z (towards the opponent). Positive = turn left. */
  yaw: number
  /** Radians; positive = look up. */
  pitch: number
  /** Radians around the view axis, like three.js rotation.z: positive = head tilts left (Nghiêng & né). Default 0. */
  roll?: number
  /** Vertical field of view in degrees. */
  fovV: number
  width: number
  height: number
}

export const DEFAULT_CAMERA_POS: Vec3 = { x: 0, y: 1.6, z: 0 }
/** Wide enough that the arena feels open and the opponent sits further back. */
export const DEFAULT_FOV_V = 72
export const DEFAULT_PITCH = -0.07

/**
 * Phone held sideways: a fixed 72° vertical view would open up to ~115°
 * horizontally (fish-eye stretch at the edges, a tiny opponent). Instead the
 * view keeps a natural ~90° horizontal panorama and the vertical angle
 * narrows to fit — wider than portrait, the opponent framed bigger.
 */
export const LANDSCAPE_FOV_H = 90
/** Never zoom in more than this, however wide the window (desktop, split screen). */
export const MIN_FOV_V = 46

const RAD = Math.PI / 180

/**
 * Vertical FOV (deg) for a screen of this size. Portrait and square-ish
 * screens keep DEFAULT_FOV_V exactly; wider screens hold LANDSCAPE_FOV_H
 * horizontally. Continuous, so rotating the phone never jumps the framing.
 */
export function fovForAspect(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return DEFAULT_FOV_V
  const aspect = width / height
  const fitH = (2 * Math.atan(Math.tan((LANDSCAPE_FOV_H / 2) * RAD) / aspect)) / RAD
  return Math.max(MIN_FOV_V, Math.min(DEFAULT_FOV_V, fitH))
}

/** Horizontal FOV (deg) the camera actually shows. */
export function horizontalFov(cam: Pick<CameraModel, 'fovV' | 'width' | 'height'>): number {
  const aspect = cam.width / Math.max(1, cam.height)
  return (2 * Math.atan(Math.tan((cam.fovV / 2) * RAD) * aspect)) / RAD
}

/**
 * Orientation-free screen span for gesture speeds: the short side across,
 * the long side up/down — exactly width × height in portrait. With the phone
 * sideways, the same physical flick then measures the same as upright
 * (dividing by the 390px landscape height would double every flick).
 */
export function gestureSpan(cam: Pick<CameraModel, 'width' | 'height'>): { w: number; h: number } {
  return { w: Math.min(cam.width, cam.height), h: Math.max(cam.width, cam.height) }
}

export function makeCamera(width: number, height: number, yaw = 0, pitch = DEFAULT_PITCH): CameraModel {
  return { pos: DEFAULT_CAMERA_POS, yaw, pitch, fovV: fovForAspect(width, height), width, height }
}

/** The same camera on a resized / rotated screen (FOV follows the new aspect). */
export function resizeCamera(cam: CameraModel, width: number, height: number): CameraModel {
  if (cam.width === width && cam.height === height) return cam
  return { ...cam, width, height, fovV: fovForAspect(width, height) }
}

function basis(cam: CameraModel) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw)
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch)
  const forward = v3(-sy * cp, sp, -cy * cp)
  const right0 = v3(cy, 0, -sy)
  // up = right × forward
  const up0 = v3(
    right0.y * forward.z - right0.z * forward.y,
    right0.z * forward.x - right0.x * forward.z,
    right0.x * forward.y - right0.y * forward.x
  )
  const r = cam.roll ?? 0
  if (r === 0) return { forward, right: right0, up: up0 }
  // Tilt the screen axes around the view direction (same as three.js's Euler 'YXZ' z angle).
  const cr = Math.cos(r), sr = Math.sin(r)
  return { forward, right: add(scale(right0, cr), scale(up0, sr)), up: add(scale(up0, cr), scale(right0, -sr)) }
}

/** Direction (unit) of the ray through screen pixel (x, y). */
export function screenRay(cam: CameraModel, x: number, y: number): Vec3 {
  const { forward, right, up } = basis(cam)
  const tanV = Math.tan(((cam.fovV / 2) * Math.PI) / 180)
  const aspect = cam.width / cam.height
  const nx = (x / cam.width) * 2 - 1
  const ny = 1 - (y / cam.height) * 2
  return norm(add(forward, add(scale(right, nx * tanV * aspect), scale(up, ny * tanV))))
}

/** World point at `distance` metres along the ray through screen pixel (x, y). */
export function screenToWorld(cam: CameraModel, x: number, y: number, distance: number): Vec3 {
  return add(cam.pos, scale(screenRay(cam, x, y), distance))
}

/** Screen pixel of a world point (behind = true when it is behind the camera). */
export function worldToScreen(cam: CameraModel, p: Vec3): { x: number; y: number; depth: number; behind: boolean } {
  const { forward, right, up } = basis(cam)
  const d = { x: p.x - cam.pos.x, y: p.y - cam.pos.y, z: p.z - cam.pos.z }
  const depth = d.x * forward.x + d.y * forward.y + d.z * forward.z
  const rx = d.x * right.x + d.y * right.y + d.z * right.z
  const uy = d.x * up.x + d.y * up.y + d.z * up.z
  const tanV = Math.tan(((cam.fovV / 2) * Math.PI) / 180)
  const aspect = cam.width / cam.height
  const safe = Math.max(depth, 1e-4)
  return {
    x: ((rx / (safe * tanV * aspect)) + 1) * 0.5 * cam.width,
    y: (1 - uy / (safe * tanV)) * 0.5 * cam.height,
    depth,
    behind: depth <= 0,
  }
}

/** World metres per screen pixel at a given depth. */
export function metresPerPixel(cam: CameraModel, depth: number): number {
  return (2 * depth * Math.tan(((cam.fovV / 2) * Math.PI) / 180)) / cam.height
}
