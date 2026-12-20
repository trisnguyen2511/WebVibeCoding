// Playing with the phone held sideways (landscape) — the pure bits.
//
// • Screen angle: which way the screen is turned (0 / 90 / 180 / 270), from
//   screen.orientation.angle with the old window.orientation as fallback
//   (iOS < 16.4). The battle uses it to notice a rotation and re-settle the
//   gyro view and the tracked hand.
// • Hand metrics: MediaPipe gives landmarks normalised to the video frame
//   (x by its width, y by its height). Mobile browsers rotate the camera
//   frames with the screen, so the same hand at the same distance measures
//   differently upright (540×960) and sideways (960×540). `portraitMetric`
//   rescales them to portrait units so pose thresholds and the palm-size depth
//   estimate behave the same in both orientations (portrait: unchanged).
// • The lobby's "turn your phone" hint: when to show it.
//
// No DOM here — unit-tested.

import { Landmark } from './hand-pose'

export type ScreenAngle = 0 | 90 | 180 | 270

/** Any angle in degrees (negative, > 360, -90 from window.orientation…) → 0 / 90 / 180 / 270. */
export function normalizeScreenAngle(angle: number | null | undefined): ScreenAngle {
  if (typeof angle !== 'number' || !Number.isFinite(angle)) return 0
  const a = (((Math.round(angle / 90) * 90) % 360) + 360) % 360
  return a as ScreenAngle
}

/** screen.orientation.angle first, then the legacy window.orientation, else upright. */
export function readScreenAngle(screenOrientationAngle: number | null | undefined, windowOrientation: number | null | undefined): ScreenAngle {
  if (typeof screenOrientationAngle === 'number' && Number.isFinite(screenOrientationAngle)) return normalizeScreenAngle(screenOrientationAngle)
  return normalizeScreenAngle(windowOrientation)
}

/** After a rotation, wait this long for the phone to settle in the new grip before re-centring the gyro view. */
export const ROTATE_SETTLE_MS = 450

export const isSidewaysAngle = (a: ScreenAngle): boolean => a === 90 || a === 270

/**
 * Landmarks rescaled to portrait units: x in units of the frame's short side,
 * y in units of its long side — exactly the raw values for a portrait frame.
 * Only differences between landmarks are meaningful afterwards (use it for
 * pose / palm size, never for screen positions).
 */
export function portraitMetric(landmarks: Landmark[], videoW: number, videoH: number): Landmark[] {
  if (!(videoW > 0) || !(videoH > 0) || videoW <= videoH) return landmarks
  const short = Math.min(videoW, videoH)
  const long = Math.max(videoW, videoH)
  const kx = videoW / short
  const ky = videoH / long
  return landmarks.map((l) => (l.z === undefined ? { x: l.x * kx, y: l.y * ky } : { x: l.x * kx, y: l.y * ky, z: l.z }))
}

export const LANDSCAPE_HINT_KEY = 'doodle-duel-landscape-hint-v1'

/** "Xoay ngang điện thoại…" — only on a touch phone held upright, until dismissed once. */
export function shouldShowLandscapeHint(o: { coarsePointer: boolean; width: number; height: number; dismissed: boolean }): boolean {
  if (o.dismissed || !o.coarsePointer) return false
  // A phone, not a tablet: the short side is phone-sized.
  if (Math.min(o.width, o.height) > 600) return false
  return o.height > o.width
}
