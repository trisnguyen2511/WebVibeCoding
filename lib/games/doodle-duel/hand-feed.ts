// Feeding camera frames to the hand-tracking worker. Pure.
//
// The hand AI runs in a Web Worker so the 3D view never waits for it. The game
// loop asks "send this frame?" every frame: only a new camera frame, only one
// frame in flight at a time (a busy worker simply skips frames instead of
// queueing them — the reading stays fresh and the phone isn't swamped), and
// no more than HAND_FEED.maxHz a second (set high, so it never adds delay). If an answer never comes back (the
// worker hiccuped), the frame counts as lost after `stallMs` and feeding goes on.

export const HAND_FEED = {
  /** Most frames a second sent to the hand AI. High enough never to hold a frame back: one frame in flight is the real limit. */
  maxHz: 60,
  /**
   * No answer after this long (ms): give up on that frame. Only for a lost message — the worker always
   * answers, so this must be far above the slowest phone's reading time, or frames would pile up in it.
   */
  stallMs: 3000,
  /** Frames are scaled so their long side is at most this (px) before going to the worker. */
  longSide: 640,
  /**
   * This many frames in a row the worker couldn't read (or that couldn't even be made for it): the worker
   * doesn't work in this browser — read the hand on the page instead (before, it just never saw a hand).
   */
  failLimit: 8,
} as const

export interface HandFeed {
  /** A frame is with the worker (sent at this time, ms), or -1. */
  inFlightSince: number
  /** When the last frame was sent (ms). */
  lastSent: number
  /** The camera time of the last frame sent (video.currentTime). */
  lastVideoTime: number
  /** Frames in a row that failed. */
  fails: number
}

export function createHandFeed(): HandFeed {
  return { inFlightSince: -1, lastSent: -Infinity, lastVideoTime: -1, fails: 0 }
}

/** Should the frame at camera time `videoTime` go to the worker now? Marks it sent when it should. */
export function takeFrame(f: HandFeed, now: number, videoTime: number, maxHz: number = HAND_FEED.maxHz): boolean {
  if (f.inFlightSince >= 0) {
    if (now - f.inFlightSince < HAND_FEED.stallMs) return false
    f.inFlightSince = -1
  }
  if (videoTime === f.lastVideoTime) return false
  // A little slack so a 30 Hz camera isn't skipped by timer jitter.
  if (now - f.lastSent < (1000 / maxHz) * 0.85) return false
  f.inFlightSince = now
  f.lastSent = now
  f.lastVideoTime = videoTime
  return true
}

/** The worker answered (or the frame couldn't be sent): ready for the next one. `ok` false = that frame failed. */
export function frameDone(f: HandFeed, ok = true): void {
  f.inFlightSince = -1
  f.fails = ok ? 0 : f.fails + 1
}

/** Too many failed frames in a row: the worker can't read this camera here. */
export function feedBroken(f: HandFeed): boolean {
  return f.fails >= HAND_FEED.failLimit
}

export type HandMode = 'main' | 'worker' | 'worker-cpu'

/**
 * Where to run the hand AI. iPhone / iPad (every browser there is WebKit) and Safari: on the page, as
 * before v127 — WebKit's workers can't reliably make scaled camera bitmaps or a WebGL context for the AI,
 * and the hand was never seen. Everywhere else: its own worker (smooth 3D view).
 * For testing: `?hand=main`, `?hand=worker`, `?hand=cpu` (worker, CPU only).
 */
export function handMode(ua: string, maxTouchPoints: number, query: string): HandMode {
  if (/[?&]hand=main\b/.test(query)) return 'main'
  if (/[?&]hand=cpu\b/.test(query)) return 'worker-cpu'
  if (/[?&]hand=worker\b/.test(query)) return 'worker'
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
  const webkitOnly = /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua)
  return ios || webkitOnly ? 'main' : 'worker'
}

/** Size to scale a `w`×`h` camera frame to before sending (aspect kept, never enlarged). */
export function feedSize(w: number, h: number, longSide: number = HAND_FEED.longSide): { w: number; h: number } {
  const long = Math.max(w, h)
  if (!(long > longSide)) return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }
  const k = longSide / long
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

/** detectForVideo needs strictly increasing timestamps (ms). */
export function nextTimestamp(last: number, ts: number): number {
  return ts > last ? ts : last + 1
}
