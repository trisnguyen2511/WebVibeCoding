// Classify a MediaPipe hand (21 landmarks) into the few poses the game
// cares about. Pure geometry — no MediaPipe import, so it is unit-testable.
//
//   point → only the index finger is up: the pen is DOWN (drawing)
//   open  → open palm: pen up
//   fist / other → pen up

export interface Landmark {
  x: number
  y: number
  z?: number
}

export type HandPose = 'point' | 'open' | 'fist' | 'other'

const WRIST = 0
const FINGERS = {
  index: { pip: 6, tip: 8 },
  middle: { pip: 10, tip: 12 },
  ring: { pip: 14, tip: 16 },
  pinky: { pip: 18, tip: 20 },
} as const

const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y)

function isExtended(lm: Landmark[], f: { pip: number; tip: number }): boolean {
  return dist(lm[WRIST], lm[f.tip]) > dist(lm[WRIST], lm[f.pip]) * 1.12
}

export function classifyPose(lm: Landmark[]): HandPose {
  if (lm.length < 21) return 'other'
  const index = isExtended(lm, FINGERS.index)
  const middle = isExtended(lm, FINGERS.middle)
  const ring = isExtended(lm, FINGERS.ring)
  const pinky = isExtended(lm, FINGERS.pinky)
  if (index && !middle && !ring) return 'point'
  if (index && middle && ring && pinky) return 'open'
  if (!index && !middle && !ring && !pinky) return 'fist'
  return 'other'
}

export const INDEX_TIP = FINGERS.index.tip
