// Thin wrapper around MediaPipe's HandLandmarker (loaded lazily, client-only).
// The WASM runtime comes from MediaPipe's versioned CDN and the model from
// Google's model storage, so nothing big is shipped in our own bundle.

import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { classifyPose, HandPose, INDEX_TIP, Landmark, palmCenter, palmSize } from './hand-pose'
import { portraitMetric } from './orientation'

/** Must match the installed @mediapipe/tasks-vision version. */
const WASM_VERSION = '1.5.0'

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export interface HandFrame {
  /** Index fingertip in normalised video coordinates (0..1), or null when no hand. */
  tip: Landmark | null
  pose: HandPose | 'none'
  /** All 21 landmarks (normalised video coords), for drawing the virtual hand. */
  landmarks: Landmark[] | null
  palm: Landmark | null
  /** Wrist → middle knuckle distance (normalised, portrait units — same upright or sideways); bigger = hand closer. */
  palmSize: number
}

const NO_HAND: HandFrame = { tip: null, pose: 'none', landmarks: null, palm: null, palmSize: 0 }

export class HandTracker {
  private lastVideoTime = -1
  private lastFrame: HandFrame = NO_HAND

  private constructor(private readonly landmarker: HandLandmarker) {}

  static async create(): Promise<HandTracker> {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    const make = (fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>, delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      })
    // MediaPipe's own CDN first, a public npm CDN as fallback; GPU first, CPU as fallback.
    const sources = [undefined, `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${WASM_VERSION}/wasm`]
    let lastError: unknown = null
    for (const base of sources) {
      try {
        const fileset = await FilesetResolver.forVisionTasks(base)
        try {
          return new HandTracker(await make(fileset, 'GPU'))
        } catch {
          return new HandTracker(await make(fileset, 'CPU'))
        }
      } catch (e) {
        lastError = e
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Hand tracker failed to load')
  }

  /** Run detection on the current video frame (re-uses the last result if the frame hasn't changed). */
  detect(video: HTMLVideoElement, nowMs: number): HandFrame {
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) return this.lastFrame
    this.lastVideoTime = video.currentTime
    const result = this.landmarker.detectForVideo(video, nowMs)
    const hand = result.landmarks[0]
    // Pose and palm size in portrait units, so a sideways phone (rotated camera frames) reads the hand the same.
    const metric = hand ? portraitMetric(hand, video.videoWidth, video.videoHeight) : null
    this.lastFrame = hand && metric
      ? {
          tip: hand[INDEX_TIP],
          pose: classifyPose(metric),
          landmarks: hand.map((l) => ({ x: l.x, y: l.y, z: l.z })),
          palm: palmCenter(hand),
          palmSize: palmSize(metric),
        }
      : NO_HAND
    return this.lastFrame
  }

  close() {
    this.landmarker.close()
  }
}
