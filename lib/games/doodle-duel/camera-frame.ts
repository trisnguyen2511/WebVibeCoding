// Using the whole camera picture for hand tracking.
//
// Two things used to throw most of the camera's view away:
//   1. We asked for a 16:9 picture. Phone sensors are 4:3, so a 16:9 picture is
//      a crop of the sensor (and the 60 fps modes crop even more, worst on the
//      0.5× lens). We now ask for 4:3 at 30 fps (the hand AI runs at ~30 anyway).
//   2. The hand was placed as if the video filled the screen (object-fit:
//      cover), so the strip of picture outside the screen was "off screen" even
//      though the camera still saw the hand. Now the whole usable picture maps
//      onto the whole screen: wherever the camera can still see your hand, the
//      drawn hand is on screen.
//
// Pure maths, no DOM — tested in __tests__/lib/doodle-duel-camera-frame.test.ts.

import type { Landmark } from './hand-pose'

export interface Size {
  w: number
  h: number
}

/** What we ask the camera for. Sensor-shaped (4:3) so nothing is cropped. */
export const CAMERA_CAPTURE = {
  /** Long side, in pixels (the browser turns it to match the phone's orientation). */
  width: 960,
  /** Short side, in pixels. 960×720 = 4:3. */
  height: 720,
  frameRate: 30,
  /** The hand AI reads at most 30 frames a second (hand-feed.ts): a 60 fps camera would only cost battery and heat. */
  maxFrameRate: 30,
} as const

export const CAMERA_FRAME = {
  /**
   * Fraction of the picture on each side that the palm can't really use: when
   * the palm is this close to the edge the fingers are already out of view and
   * tracking drops. The rest of the picture spans the whole screen.
   */
  edge: 0.12,
  /**
   * The picture and the screen rarely have the same shape (4:3 camera, ~9:19.5
   * phone). Stretching each axis to fit exactly would make drawing lopsided, so
   * one axis may move at most this many times faster than the other. The
   * stretched axis then reaches the screen edge a little before the picture edge.
   */
  maxStretch: 1.35,
  /** Where the palm may go on screen (fractions of the screen), so the hand never vanishes. */
  palmMinX: 0.02,
  palmMaxX: 0.98,
  palmMinY: 0.04,
  palmMaxY: 1.02,
} as const

export type FitMode = 'cover' | 'contain'

export interface Fit {
  /** Scale from video pixels to box pixels. */
  sc: number
  /** Top-left of the scaled video inside the box. */
  ox: number
  oy: number
  /** Size of the scaled video. */
  w: number
  h: number
}

/** Place a video inside a box with object-fit cover or contain. */
export function fitVideo(video: Size, box: Size, mode: FitMode): Fit {
  const vw = Math.max(1, video.w)
  const vh = Math.max(1, video.h)
  const sc = mode === 'cover' ? Math.max(box.w / vw, box.h / vh) : Math.min(box.w / vw, box.h / vh)
  const w = vw * sc
  const h = vh * sc
  return { sc, ox: (box.w - w) / 2, oy: (box.h - h) / 2, w, h }
}

/** A normalised video point inside a box shown with the given fit (mirrored for a front camera). */
export function videoPointInBox(l: Landmark, video: Size, box: Size, mirrored: boolean, mode: FitMode): { x: number; y: number } {
  const f = fitVideo(video, box, mode)
  const x = f.ox + l.x * f.w
  return { x: mirrored ? box.w - x : x, y: f.oy + l.y * f.h }
}

/**
 * Pixels on screen per video pixel for the hand's own shape. Taken as if the
 * video were turned to match the screen, so a sideways picture doesn't make the
 * hand huge. (Same size as before for a picture already the screen's way up.)
 */
export function handShapeScale(video: Size, screen: Size): number {
  const vLong = Math.max(1, video.w, video.h)
  const vShort = Math.max(1, Math.min(video.w, video.h))
  const sLong = Math.max(screen.w, screen.h)
  const sShort = Math.min(screen.w, screen.h)
  return Math.max(sLong / vLong, sShort / vShort)
}

/**
 * Screen pixels per video pixel for moving the palm, per axis: the usable part
 * of the picture spans the screen, with the two axes kept within `maxStretch`.
 */
export function palmTravelScale(video: Size, screen: Size): { x: number; y: number } {
  const use = 1 - 2 * CAMERA_FRAME.edge
  const fx = screen.w / (Math.max(1, video.w) * use)
  const fy = screen.h / (Math.max(1, video.h) * use)
  const r = Math.sqrt(CAMERA_FRAME.maxStretch)
  const g = Math.sqrt(fx * fy)
  return {
    x: Math.max(g / r, Math.min(g * r, fx)),
    y: Math.max(g / r, Math.min(g * r, fy)),
  }
}

/** Indices of the palm joints (wrist + finger bases) — their average is the palm centre. */
const PALM_JOINTS = [0, 5, 9, 13, 17]

export interface MappedPoint {
  x: number
  y: number
  z: number
}

/**
 * Tracked landmarks (normalised to the video) → screen points.
 *
 * The palm travels across the screen using the whole camera picture, times
 * `gain` (the hand-sensitivity setting) and kept on screen; the fingers keep
 * their real shape around it at `handShapeScale`.
 */
export function mapHandToScreen(landmarks: Landmark[], video: Size, screen: Size, mirrored: boolean, gain = 1): MappedPoint[] {
  const palm = palmOfLandmarks(landmarks)
  if (!palm) return []
  const vw = Math.max(1, video.w)
  const vh = Math.max(1, video.h)
  const { x: px, y: py } = palm

  const travel = palmTravelScale(video, screen)
  const dirX = mirrored ? -1 : 1
  const C = CAMERA_FRAME
  const palmX = Math.max(C.palmMinX * screen.w, Math.min(C.palmMaxX * screen.w, screen.w / 2 + dirX * (px - 0.5) * vw * travel.x * gain))
  const palmY = Math.max(C.palmMinY * screen.h, Math.min(C.palmMaxY * screen.h, screen.h / 2 + (py - 0.5) * vh * travel.y * gain))

  const s = handShapeScale(video, screen)
  return landmarks.map((l) => ({
    x: palmX + dirX * (l.x - px) * vw * s,
    y: palmY + (l.y - py) * vh * s,
    z: l.z ?? 0,
  }))
}

/** How much of the camera picture's width / height the palm can use before the drawn hand hits the screen edge (at gain 1). */
export function pictureCoverage(video: Size, screen: Size, gain = 1): { x: number; y: number } {
  const t = palmTravelScale(video, screen)
  return {
    x: Math.min(1, screen.w / (Math.max(1, video.w) * t.x * gain)),
    y: Math.min(1, screen.h / (Math.max(1, video.h) * t.y * gain)),
  }
}

/** Palm centre of tracked landmarks, normalised to the video (0…1). */
export function palmOfLandmarks(landmarks: Landmark[]): { x: number; y: number } | null {
  if (landmarks.length === 0) return null
  const joints = PALM_JOINTS.filter((i) => i < landmarks.length)
  const pick = joints.length > 0 ? joints.map((i) => landmarks[i]) : landmarks
  return { x: pick.reduce((s, l) => s + l.x, 0) / pick.length, y: pick.reduce((s, l) => s + l.y, 0) / pick.length }
}
