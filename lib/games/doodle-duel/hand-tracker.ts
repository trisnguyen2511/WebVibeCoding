// Thin wrapper around MediaPipe's HandLandmarker (loaded lazily, client-only).
// The WASM runtime comes from MediaPipe's versioned CDN and the model from
// Google's model storage, so nothing big is shipped in our own bundle.

import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { classifyPose, HandPose, INDEX_TIP, Landmark } from './hand-pose'

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export interface HandFrame {
  /** Index fingertip in normalised video coordinates (0..1), or null when no hand. */
  tip: Landmark | null
  pose: HandPose | 'none'
}

export class HandTracker {
  private lastVideoTime = -1
  private lastFrame: HandFrame = { tip: null, pose: 'none' }

  private constructor(private readonly landmarker: HandLandmarker) {}

  static async create(): Promise<HandTracker> {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    const fileset = await FilesetResolver.forVisionTasks()
    const make = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      })
    let landmarker: HandLandmarker
    try {
      landmarker = await make('GPU')
    } catch {
      landmarker = await make('CPU')
    }
    return new HandTracker(landmarker)
  }

  /** Run detection on the current video frame (re-uses the last result if the frame hasn't changed). */
  detect(video: HTMLVideoElement, nowMs: number): HandFrame {
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) return this.lastFrame
    this.lastVideoTime = video.currentTime
    const result = this.landmarker.detectForVideo(video, nowMs)
    const hand = result.landmarks[0]
    this.lastFrame = hand ? { tip: hand[INDEX_TIP], pose: classifyPose(hand) } : { tip: null, pose: 'none' }
    return this.lastFrame
  }

  close() {
    this.landmarker.close()
  }
}
