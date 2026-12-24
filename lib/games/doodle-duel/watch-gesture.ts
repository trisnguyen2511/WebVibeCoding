// 👁️ "I'm watching you" (✌️→👀→👉): the hand sign that looks straight back at the
// opponent. Pure.
//
//   1. Point two fingers (index + middle) back at yourself — at the phone — with
//      the hand close to the camera, for a moment ("armed").
//   2. Then turn them towards the opponent while pulling the hand away.
//   → the camera looks straight at the opponent again (same as 🧭 Nhìn thẳng lại).
//
// MediaPipe gives each landmark a depth (z, about the same scale as x; smaller =
// nearer the camera, the wrist is 0). Fingers aimed at the camera have their tips
// well in front of their knuckles (z much smaller), which the flat 2D poses can't
// see (to them the fingers look curled). So this works on 3D finger vectors.
// While armed (and just after), the battle screen ignores the hand's other
// gestures, so the sign never drops your item or throws it.

import type { Landmark } from './hand-pose'

export const WATCH = {
  /** Fingers count as pointing back at you when their direction's z share is below this (−1 = straight at the camera). */
  towardZ: -0.5,
  /** …and as turned towards the opponent once it is above this. */
  awayZ: -0.1,
  /** Hold the "pointing at me" sign this long to arm (ms). */
  holdMs: 160,
  /** After arming, finish the turn-and-pull within this long (ms). */
  windowMs: 1600,
  /** Pulling away: the palm must shrink to this share of its size while armed. */
  shrink: 0.8,
  /** No hand for this long (ms) cancels. */
  lostMs: 350,
  /** Hand gestures stay ignored this long after the sign fires (ms), while the hand settles. */
  settleMs: 650,
  /** Can't fire again for this long (ms). */
  cooldownMs: 1500,
} as const

const WRIST = 0
const FINGER = {
  index: { mcp: 5, pip: 6, tip: 8 },
  middle: { mcp: 9, pip: 10, tip: 12 },
  ring: { mcp: 13, pip: 14, tip: 16 },
  pinky: { mcp: 17, pip: 18, tip: 20 },
} as const

type V3 = { x: number; y: number; z: number }
const v3 = (l: Landmark): V3 => ({ x: l.x, y: l.y, z: l.z ?? 0 })
const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const len = (a: V3) => Math.hypot(a.x, a.y, a.z)
const d3 = (a: Landmark, b: Landmark) => len(sub(v3(a), v3(b)))

function extended3(lm: Landmark[], f: { pip: number; tip: number }): boolean {
  return d3(lm[WRIST], lm[f.tip]) > d3(lm[WRIST], lm[f.pip]) * 1.08
}

/** Index and middle out, ring and pinky folded — measured in 3D, so it holds when the fingers aim at the camera. */
export function twoFingers3d(lm: Landmark[]): boolean {
  if (lm.length < 21) return false
  return extended3(lm, FINGER.index) && extended3(lm, FINGER.middle) && !extended3(lm, FINGER.ring) && !extended3(lm, FINGER.pinky)
}

/** Where the two fingers point: z share of their mean knuckle→tip direction (−1 at the camera / you, +1 away). */
export function fingerAimZ(lm: Landmark[]): number {
  if (lm.length < 21) return 0
  const a = sub(v3(lm[FINGER.index.tip]), v3(lm[FINGER.index.mcp]))
  const b = sub(v3(lm[FINGER.middle.tip]), v3(lm[FINGER.middle.mcp]))
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }
  const l = len(m)
  return l > 1e-6 ? m.z / l : 0
}

export interface WatchGesture {
  phase: 'idle' | 'holding' | 'armed'
  /** When the current phase started (ms). */
  since: number
  /** Biggest palm size seen while pointing at yourself. */
  nearPalm: number
  /** Last time a hand was seen (ms). */
  seenAt: number
  /** Last time it fired (ms). */
  firedAt: number
}

export function createWatchGesture(): WatchGesture {
  return { phase: 'idle', since: 0, nearPalm: 0, seenAt: -Infinity, firedAt: -Infinity }
}

export interface WatchFrame {
  /** The sign was completed on this frame: look straight at the opponent. */
  fired: boolean
  /** Step 1 done — waiting for the turn towards the opponent. */
  armed: boolean
  /** Other hand gestures should be ignored now (pointing at yourself, armed, or settling after it fired). */
  busy: boolean
}

/**
 * Feed one camera reading: `lm` = the 21 landmarks in portrait units (or null: no hand),
 * `palm` = palm size (bigger = nearer), `now` in ms.
 */
export function watchUpdate(g: WatchGesture, lm: Landmark[] | null, palm: number, now: number): WatchFrame {
  const settling = now - g.firedAt < WATCH.settleMs
  if (!lm || lm.length < 21) {
    if (g.phase !== 'idle' && now - g.seenAt > WATCH.lostMs) g.phase = 'idle'
    return { fired: false, armed: g.phase === 'armed', busy: g.phase !== 'idle' || settling }
  }
  g.seenAt = now
  const two = twoFingers3d(lm)
  const aim = fingerAimZ(lm)
  const atMe = two && aim < WATCH.towardZ
  if (now - g.firedAt < WATCH.cooldownMs) {
    g.phase = 'idle'
    return { fired: false, armed: false, busy: settling }
  }
  if (g.phase === 'idle') {
    if (atMe) {
      g.phase = 'holding'
      g.since = now
      g.nearPalm = palm
    }
  } else if (g.phase === 'holding') {
    if (!atMe) g.phase = 'idle'
    else {
      g.nearPalm = Math.max(g.nearPalm, palm)
      if (now - g.since >= WATCH.holdMs) {
        g.phase = 'armed'
        g.since = now
      }
    }
  } else {
    // Armed: still pointing at yourself keeps it armed (and the near size fresh); turned away and pulled back fires.
    if (atMe) {
      g.nearPalm = Math.max(g.nearPalm, palm)
      g.since = now
    } else if (now - g.since > WATCH.windowMs) g.phase = 'idle'
    else if (aim > WATCH.awayZ && palm <= g.nearPalm * WATCH.shrink) {
      g.phase = 'idle'
      g.firedAt = now
      return { fired: true, armed: false, busy: true }
    }
  }
  return { fired: false, armed: g.phase === 'armed', busy: g.phase !== 'idle' || settling }
}
