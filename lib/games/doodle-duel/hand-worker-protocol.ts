// Shared between the hand-tracking worker and the page: messages and the
// MediaPipe settings both sides use. Types and constants only.

import type { Landmark } from './hand-pose'

/** Must match the installed @mediapipe/tasks-vision version. */
export const HAND_WASM_VERSION = '1.5.0'

export const HAND_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

/** MediaPipe's own CDN first (undefined = its default), a public npm CDN as fallback. */
export const HAND_WASM_SOURCES: (string | undefined)[] = [undefined, `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${HAND_WASM_VERSION}/wasm`]

export const HAND_OPTIONS = {
  runningMode: 'VIDEO' as const,
  numHands: 1,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
}

export type HandDelegate = 'GPU' | 'CPU'

/** `delegates`: tried in order (default GPU, then CPU). */
export type HandWorkerIn = { t: 'init'; delegates?: HandDelegate[] } | { t: 'frame'; frame: ImageBitmap; ts: number }

export type HandWorkerOut =
  | { t: 'ready'; delegate: HandDelegate }
  | { t: 'error'; message: string }
  | { t: 'result'; landmarks: Landmark[] | null; ts: number; delegate: HandDelegate; /** The AI couldn't read this frame (not just: no hand in it). */ failed?: boolean }
