// Classify a MediaPipe hand (21 landmarks) into the poses the game uses.
// Pure geometry — no MediaPipe import, so it is unit-testable.
//
//   point → only the index finger up: pen DOWN (drawing a spell)
//   pinch → thumb tip touching index tip: bow string / trigger / beam
//   grab  → fist: holding a weapon (open your hand to throw)
//   open  → open palm: pen up / release

export interface Landmark {
  x: number
  y: number
  z?: number
}

export type HandPose = 'point' | 'pinch' | 'grab' | 'open' | 'other'

const WRIST = 0
const THUMB_TIP = 4
const MIDDLE_MCP = 9
const FINGERS = {
  index: { pip: 6, tip: 8 },
  middle: { pip: 10, tip: 12 },
  ring: { pip: 14, tip: 16 },
  pinky: { pip: 18, tip: 20 },
} as const

export const INDEX_TIP = FINGERS.index.tip

const d2 = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y)

function isExtended(lm: Landmark[], f: { pip: number; tip: number }): boolean {
  return d2(lm[WRIST], lm[f.tip]) > d2(lm[WRIST], lm[f.pip]) * 1.12
}

/** Wrist → middle-finger knuckle: a scale reference (bigger = hand closer to the camera). */
export function palmSize(lm: Landmark[]): number {
  return lm.length >= 21 ? d2(lm[WRIST], lm[MIDDLE_MCP]) : 0
}

/** Centre of the palm (between wrist and middle knuckle). */
export function palmCenter(lm: Landmark[]): Landmark {
  return { x: (lm[WRIST].x + lm[MIDDLE_MCP].x) / 2, y: (lm[WRIST].y + lm[MIDDLE_MCP].y) / 2 }
}

export function classifyPose(lm: Landmark[]): HandPose {
  if (lm.length < 21) return 'other'
  const palm = palmSize(lm) || 1
  const index = isExtended(lm, FINGERS.index)
  const middle = isExtended(lm, FINGERS.middle)
  const ring = isExtended(lm, FINGERS.ring)
  const pinky = isExtended(lm, FINGERS.pinky)
  // A fist also brings the thumb near the index tip — a pinch needs the index finger reaching out.
  const indexReach = d2(lm[WRIST], lm[INDEX_TIP]) > palm * 1.15
  if (d2(lm[THUMB_TIP], lm[INDEX_TIP]) < palm * 0.32 && indexReach) return 'pinch'
  if (index && !middle && !ring) return 'point'
  if (index && middle && ring && pinky) return 'open'
  if (!index && !middle && !ring && !pinky) return 'grab'
  return 'other'
}
