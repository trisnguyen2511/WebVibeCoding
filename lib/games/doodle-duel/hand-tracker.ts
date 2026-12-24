// MediaPipe's HandLandmarker (loaded lazily, client-only). The WASM runtime
// comes from MediaPipe's versioned CDN and the model from Google's model
// storage, so nothing big is shipped in our own bundle.
//
// Preferred: the AI runs in a Web Worker (hand-worker.ts). The game loop only
// hands it a scaled-down copy of each new camera frame and picks up the latest
// answer, so the 3D view never stalls while the hand is being read (hand-feed.ts
// decides which frames go). If the worker can't start (old browser), the same
// AI runs on the page as before ("main"), capped at the same rate.
//
// `detect()` is called every game frame and returns the latest reading; it
// returns the SAME object until a new reading arrives (callers use that to
// tell fresh frames apart).

import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { HandFeed, createHandFeed, feedSize, frameDone, nextTimestamp, takeFrame } from './hand-feed'
import { classifyPose, HandPose, INDEX_TIP, Landmark, palmCenter, palmSize } from './hand-pose'
import { HAND_MODEL_URL, HAND_OPTIONS, HAND_WASM_SOURCES, HandDelegate, HandWorkerIn, HandWorkerOut } from './hand-worker-protocol'
import { portraitMetric } from './orientation'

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

/** Turn MediaPipe's landmarks into a HandFrame (pose and palm size in portrait units). */
export function handFrameFrom(hand: Landmark[] | null | undefined, videoW: number, videoH: number): HandFrame {
  if (!hand || !hand.length) return NO_HAND
  // A sideways phone (rotated camera frames) reads the hand the same.
  const metric = portraitMetric(hand, videoW, videoH)
  return {
    tip: hand[INDEX_TIP],
    pose: classifyPose(metric),
    landmarks: hand.map((l) => ({ x: l.x, y: l.y, z: l.z })),
    palm: palmCenter(hand),
    palmSize: palmSize(metric),
  }
}

export interface HandTracker {
  /** Where the AI runs: its own worker thread, or on the page. */
  readonly mode: 'worker' | 'main'
  /** Readings finished so far (the FPS panel turns it into readings a second). */
  readonly readings: number
  /** Latest reading for this video (sends the current frame along when it's due). */
  detect(video: HTMLVideoElement, nowMs: number): HandFrame
  close(): void
}

/** Waits this long (ms) for the worker to load the AI before falling back to the page. */
const WORKER_INIT_MS = 20_000

class WorkerHandTracker implements HandTracker {
  readonly mode = 'worker' as const
  readings = 0
  private readonly feed: HandFeed = createHandFeed()
  private lastFrame: HandFrame = NO_HAND
  private vw = 0
  private vh = 0
  private closed = false

  private constructor(private readonly worker: Worker) {
    worker.onmessage = (e: MessageEvent<HandWorkerOut>) => {
      const msg = e.data
      if (msg.t !== 'result') return
      frameDone(this.feed)
      this.readings++
      this.lastFrame = handFrameFrom(msg.landmarks, this.vw, this.vh)
    }
  }

  static async create(delegates?: HandDelegate[]): Promise<WorkerHandTracker> {
    if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('no worker')
    const worker = new Worker(new URL('./hand-worker.ts', import.meta.url))
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('hand worker timed out')), WORKER_INIT_MS)
        worker.onerror = (e) => {
          clearTimeout(timer)
          reject(new Error(e.message || 'hand worker failed'))
        }
        worker.onmessage = (e: MessageEvent<HandWorkerOut>) => {
          if (e.data.t === 'ready') {
            clearTimeout(timer)
            resolve()
          } else if (e.data.t === 'error') {
            clearTimeout(timer)
            reject(new Error(e.data.message))
          }
        }
        const init: HandWorkerIn = { t: 'init', delegates }
        worker.postMessage(init)
      })
    } catch (e) {
      worker.terminate()
      throw e
    }
    worker.onerror = null
    return new WorkerHandTracker(worker)
  }

  detect(video: HTMLVideoElement, nowMs: number): HandFrame {
    if (this.closed || video.readyState < 2 || !video.videoWidth) return this.lastFrame
    if (!takeFrame(this.feed, nowMs, video.currentTime)) return this.lastFrame
    this.vw = video.videoWidth
    this.vh = video.videoHeight
    const size = feedSize(this.vw, this.vh)
    createImageBitmap(video, { resizeWidth: size.w, resizeHeight: size.h, resizeQuality: 'low' }).then(
      (bitmap) => {
        if (this.closed) {
          bitmap.close()
          return
        }
        const msg: HandWorkerIn = { t: 'frame', bitmap, ts: nowMs }
        this.worker.postMessage(msg, [bitmap])
      },
      () => frameDone(this.feed)
    )
    return this.lastFrame
  }

  close() {
    this.closed = true
    this.worker.terminate()
  }
}

class MainThreadHandTracker implements HandTracker {
  readonly mode = 'main' as const
  readings = 0
  private readonly feed: HandFeed = createHandFeed()
  private lastFrame: HandFrame = NO_HAND
  private lastTs = -1

  private constructor(private readonly landmarker: HandLandmarker) {}

  static async create(): Promise<MainThreadHandTracker> {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    let lastError: unknown = null
    for (const base of HAND_WASM_SOURCES) {
      try {
        const fileset = await FilesetResolver.forVisionTasks(base)
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            return new MainThreadHandTracker(await HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate }, ...HAND_OPTIONS }))
          } catch (e) {
            lastError = e
          }
        }
      } catch (e) {
        lastError = e
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Hand tracker failed to load')
  }

  detect(video: HTMLVideoElement, nowMs: number): HandFrame {
    if (video.readyState < 2 || !takeFrame(this.feed, nowMs, video.currentTime)) return this.lastFrame
    try {
      this.lastTs = nextTimestamp(this.lastTs, nowMs)
      const hand = this.landmarker.detectForVideo(video, this.lastTs).landmarks[0]
      this.lastFrame = handFrameFrom(hand, video.videoWidth, video.videoHeight)
      this.readings++
    } finally {
      frameDone(this.feed)
    }
    return this.lastFrame
  }

  close() {
    this.landmarker.close()
  }
}

/**
 * Worker first (smooth 3D view), the page as fallback. For comparing on a phone (with the 📊 FPS panel):
 * `?hand=main` in the address runs it on the page as before; `?hand=cpu` keeps the worker off the GPU.
 */
async function createHandTracker(): Promise<HandTracker> {
  const q = typeof location !== 'undefined' ? location.search : ''
  if (/[?&]hand=main\b/.test(q)) return MainThreadHandTracker.create()
  try {
    return await WorkerHandTracker.create(/[?&]hand=cpu\b/.test(q) ? ['CPU'] : undefined)
  } catch {
    return MainThreadHandTracker.create()
  }
}

export const HandTracker = { create: createHandTracker }
