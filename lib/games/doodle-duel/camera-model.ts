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
  /** Vertical field of view in degrees. */
  fovV: number
  width: number
  height: number
}

export const DEFAULT_CAMERA_POS: Vec3 = { x: 0, y: 1.6, z: 0 }
/** Wide enough that the arena feels open and the opponent sits further back. */
export const DEFAULT_FOV_V = 72
export const DEFAULT_PITCH = -0.07

export function makeCamera(width: number, height: number, yaw = 0, pitch = DEFAULT_PITCH): CameraModel {
  return { pos: DEFAULT_CAMERA_POS, yaw, pitch, fovV: DEFAULT_FOV_V, width, height }
}

function basis(cam: CameraModel) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw)
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch)
  const forward = v3(-sy * cp, sp, -cy * cp)
  const right = v3(cy, 0, -sy)
  // up = right × forward
  const up = v3(
    right.y * forward.z - right.z * forward.y,
    right.z * forward.x - right.x * forward.z,
    right.x * forward.y - right.y * forward.x
  )
  return { forward, right, up }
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
