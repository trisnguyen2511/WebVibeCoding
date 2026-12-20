// 3D joints of the player's virtual hand (MediaPipe's 21-joint layout).
// With the camera: tracked landmarks are lifted into the world in front of the
// game camera. Without it (touch / mouse): a template hand in the right pose is
// placed under your finger. Either way the scene draws the same hand.

import { CameraModel, screenRay, screenToWorld } from './camera-model'
import { HandPose, Landmark } from './hand-pose'
import { Vec3, add, norm, scale, v3 } from './vec'

/** Real wrist → middle-knuckle length (m), used to scale MediaPipe's relative depth. */
const PALM_M = 0.09

// Template right hand, back of the hand towards you, fingers up.
// Local frame: x right, y up, z towards the viewer (metres, palm centre at origin).
type J = [number, number, number]
const STRAIGHT: Record<'thumb' | 'index' | 'middle' | 'ring' | 'pinky', J[]> = {
  thumb: [[-0.03, -0.065, 0.005], [-0.055, -0.04, 0.008], [-0.074, -0.012, 0.01], [-0.088, 0.012, 0.01]],
  index: [[-0.03, 0.0, 0], [-0.035, 0.045, 0], [-0.037, 0.07, 0], [-0.038, 0.093, 0]],
  middle: [[-0.006, 0.006, 0], [-0.006, 0.056, 0], [-0.006, 0.084, 0], [-0.006, 0.108, 0]],
  ring: [[0.017, 0.0, 0], [0.021, 0.046, 0], [0.023, 0.07, 0], [0.024, 0.09, 0]],
  pinky: [[0.037, -0.012, 0], [0.044, 0.022, 0], [0.047, 0.04, 0], [0.05, 0.057, 0]],
}
const WRIST: J = [0.002, -0.085, 0.004]

function curl(f: J[]): J[] {
  const [mcp] = f
  return [mcp, [mcp[0], mcp[1] + 0.03, -0.02], [mcp[0], mcp[1] + 0.012, -0.045], [mcp[0], mcp[1] - 0.012, -0.036]]
}

export function templateHand(pose: HandPose | 'none'): Vec3[] {
  const fingers = { ...STRAIGHT }
  if (pose === 'grab' || pose === 'point' || pose === 'pinch' || pose === 'peace') {
    fingers.middle = curl(STRAIGHT.middle)
    fingers.ring = curl(STRAIGHT.ring)
    fingers.pinky = curl(STRAIGHT.pinky)
  }
  if (pose === 'grab') {
    fingers.index = curl(STRAIGHT.index)
    fingers.thumb = [STRAIGHT.thumb[0], [-0.05, -0.035, -0.015], [-0.035, -0.02, -0.035], [-0.012, -0.012, -0.042]]
  }
  if (pose === 'pinch') {
    fingers.index = [STRAIGHT.index[0], [-0.036, 0.04, -0.012], [-0.04, 0.055, -0.03], [-0.045, 0.05, -0.045]]
    fingers.thumb = [STRAIGHT.thumb[0], [-0.058, -0.03, -0.01], [-0.055, 0.01, -0.03], [-0.047, 0.045, -0.044]]
  }
  if (pose === 'peace') {
    // Index and middle up in a V.
    fingers.index = [STRAIGHT.index[0], [-0.04, 0.044, 0], [-0.047, 0.068, 0], [-0.053, 0.09, 0]]
    fingers.middle = [STRAIGHT.middle[0], [0.002, 0.055, 0], [0.007, 0.082, 0], [0.012, 0.105, 0]]
    fingers.thumb = [STRAIGHT.thumb[0], [-0.05, -0.035, -0.015], [-0.035, -0.02, -0.03], [-0.02, -0.005, -0.035]]
  }
  if (pose === 'point') {
    fingers.thumb = [STRAIGHT.thumb[0], [-0.05, -0.035, -0.015], [-0.035, -0.02, -0.03], [-0.02, -0.005, -0.035]]
  }
  const out: J[] = [WRIST, ...fingers.thumb, ...fingers.index, ...fingers.middle, ...fingers.ring, ...fingers.pinky]
  return out.map(([x, y, z]) => v3(x, y, z))
}

/**
 * Roll (rad) of the touch template hand — a constant, so the hand (and what it holds)
 * never rocks as you drag it across the screen (placeTemplateHand mirrors it for a left hand).
 */
export const TEMPLATE_ROLL = -0.25

/** Camera basis vectors (right, up = right × forward, back) for orienting the template hand. */
function camBasis(cam: CameraModel) {
  const fwd = screenRay(cam, cam.width / 2, cam.height / 2)
  const right = norm(v3(-fwd.z, 0, fwd.x))
  const up = v3(
    right.y * fwd.z - right.z * fwd.y,
    right.z * fwd.x - right.x * fwd.z,
    right.x * fwd.y - right.y * fwd.x
  )
  return { right, up, back: scale(fwd, -1) }
}

/**
 * Place the template hand so its palm centre is under screen point (x, y),
 * `distance` metres from the camera, rolled by `roll` radians.
 */
export function placeTemplateHand(cam: CameraModel, x: number, y: number, distance: number, pose: HandPose | 'none', roll = 0, leftHanded = false): Vec3[] {
  const centre = screenToWorld(cam, x, y, distance)
  const { right, up, back } = camBasis(cam)
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  // A left hand is the right-hand template mirrored left ↔ right.
  const mx = leftHanded ? -1 : 1
  return templateHand(pose).map((j) => {
    const lx = (j.x * c - j.y * s) * mx
    const ly = j.x * s + j.y * c
    return add(centre, add(scale(right, lx * 0.85), add(scale(up, ly * 0.85), scale(back, j.z * 0.85))))
  })
}

/**
 * Lift tracked landmarks into the world: each lands on its own screen point,
 * at the palm's distance plus MediaPipe's relative depth.
 */
export function landmarksToWorld(
  cam: CameraModel,
  landmarks: Landmark[],
  toScreen: (l: Landmark) => { x: number; y: number },
  distance: number,
  palmSizeNorm: number
): Vec3[] {
  const k = PALM_M / Math.max(0.02, palmSizeNorm)
  const z0 = landmarks[0]?.z ?? 0
  return landmarks.map((l) => {
    const s = toScreen(l)
    return screenToWorld(cam, s.x, s.y, distance + ((l.z ?? 0) - z0) * k)
  })
}

/**
 * Map a normalised video coordinate to the game screen, as if the video were
 * shown with object-fit: cover (and mirrored for a front camera).
 */
export function videoToScreen(l: Landmark, video: { w: number; h: number }, screen: { w: number; h: number }, mirrored: boolean): { x: number; y: number } {
  const sc = Math.max(screen.w / video.w, screen.h / video.h)
  const ox = (screen.w - video.w * sc) / 2
  const oy = (screen.h - video.h * sc) / 2
  const x = l.x * video.w * sc + ox
  return { x: mirrored ? screen.w - x : x, y: l.y * video.h * sc + oy }
}

/**
 * 0 = hand far from the camera … 1 = close, from its apparent palm size.
 * `lensScale` < 1 for a wide-angle lens, where the same hand looks smaller.
 */
export function depthFromPalm(palmSizeNorm: number, lensScale = 1): number {
  const size = palmSizeNorm / Math.max(0.2, lensScale)
  return Math.max(0, Math.min(1, (size - 0.08) / 0.17))
}

/**
 * "Reach" gain: how much further the virtual hand moves than the real one.
 * Returns the screen offset to add to every joint so the palm lands at
 * centre + (palm − centre) × gain — the hand itself keeps its size.
 */
export function reachOffset(palm: { x: number; y: number }, screen: { w: number; h: number }, gain: number): { x: number; y: number } {
  const cx = screen.w / 2
  const cy = screen.h / 2
  const tx = Math.max(-0.05 * screen.w, Math.min(1.05 * screen.w, cx + (palm.x - cx) * gain))
  const ty = Math.max(-0.05 * screen.h, Math.min(1.05 * screen.h, cy + (palm.y - cy) * gain))
  return { x: tx - palm.x, y: ty - palm.y }
}

/** Bones to draw between joints. */
export const HAND_BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [9, 10], [10, 11], [11, 12],
  [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
]

/** Palm polygon (triangle fan around joint 0). */
export const PALM_OUTLINE = [0, 1, 5, 9, 13, 17]
