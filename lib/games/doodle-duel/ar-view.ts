// Pseudo-AR: with the phone's gyroscope we know where the rear camera is
// pointing, so the opponent can be "pinned" to a direction in the room —
// turn the phone away and it slides off-screen. No WebXR needed (works on
// iOS Safari too), just DeviceOrientation + a bit of trigonometry.

export interface CameraAngles {
  /** Compass-like heading of the rear camera, degrees (-180..180). */
  yaw: number
  /** Up/down tilt of the rear camera, degrees (+ = looking up). */
  pitch: number
}

const rad = (d: number) => (d * Math.PI) / 180
const degOf = (r: number) => (r * 180) / Math.PI

/**
 * Direction the rear camera looks at, from DeviceOrientation angles
 * (W3C intrinsic Z-X'-Y'' rotation). The camera looks along the device's -Z.
 *
 * Works the same whichever way the screen is turned (portrait, landscape
 * either side, upside down): the full rotation is rebuilt, and only the
 * camera's own axis is used — turning the phone sideways spins it *around*
 * that axis, which changes neither heading nor tilt. (Reading beta / gamma
 * directly as pitch / yaw would break in landscape, where their roles swap;
 * this never does.) Roll is ignored, so the horizon stays level on screen.
 */
export function cameraAngles(alpha: number, beta: number, gamma: number): CameraAngles {
  const cA = Math.cos(rad(alpha)), sA = Math.sin(rad(alpha))
  const cB = Math.cos(rad(beta)), sB = Math.sin(rad(beta))
  const cG = Math.cos(rad(gamma)), sG = Math.sin(rad(gamma))
  // -1 × third column of R = Rz(alpha)·Rx(beta)·Ry(gamma)
  const dx = -(cA * sG + cG * sA * sB)
  const dy = -(sA * sG - cA * cG * sB)
  const dz = -(cB * cG)
  return { yaw: degOf(Math.atan2(dx, dy)), pitch: degOf(Math.asin(Math.max(-1, Math.min(1, dz)))) }
}

/** Signed smallest difference a - b in degrees, in (-180, 180]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % 360
  if (d > 180) d -= 360
  if (d <= -180) d += 360
  return d
}

/** Approximate horizontal field of view of a phone's rear camera in portrait. */
export const PORTRAIT_FOV_DEG = 55

export interface ScreenPoint {
  x: number
  y: number
  onScreen: boolean
}

/** Where a world direction lands on screen. `horizonY` is the screen y (0..1) of pitch == cam.pitch. */
export function projectDirection(
  yaw: number,
  pitch: number,
  cam: CameraAngles,
  width: number,
  height: number,
  horizonY = 0.36
): ScreenPoint {
  const pxPerDeg = width / PORTRAIT_FOV_DEG
  const x = width / 2 + angleDiff(yaw, cam.yaw) * pxPerDeg
  const y = height * horizonY - (pitch - cam.pitch) * pxPerDeg
  const margin = width * 0.08
  return { x, y, onScreen: x > -margin && x < width + margin && y > -margin && y < height + margin }
}

/**
 * Damage multiplier from how well the target is framed: 1 at the centre,
 * 0.5 at the edges, 0 when it is off-screen (the shot misses).
 */
export function aimMultiplier(p: ScreenPoint, width: number, height: number): number {
  if (!p.onScreen) return 0
  const dx = Math.abs(p.x - width / 2) / (width / 2)
  const dy = Math.abs(p.y - height * 0.36) / (height / 2)
  const off = Math.min(1, Math.hypot(dx, dy))
  return 1 - 0.5 * off
}
