// MediaPipe's HandLandmarker (loaded lazily, client-only). The WASM runtime
// comes from MediaPipe's versioned CDN and the model from Google's model
// storage, so nothing big is shipped in our own bundle.
//
// Preferred: the AI runs in a Web Worker (hand-worker.ts), so the 3D view never
// stalls while the hand is being read. To add as little delay as possible, each
// camera frame goes to the worker the moment it is decoded
// (requestVideoFrameCallback), scaled down, and the next one goes the moment an
// answer comes back; hand-feed.ts keeps one frame in flight so a busy AI skips
// frames instead of queueing them. The worker picks GPU or CPU, whichever reads
// faster on this phone (delegate-trial.ts). If the worker can't start (old browser), the same
// AI runs on the page as before ("main"), capped at the same rate.
//
// `detect()` is called every game frame and returns the latest reading; it
// returns the SAME object until a new reading arrives (callers use that to
// tell fresh frames apart).

import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { HandFeed, createHandFeed, feedBroken, feedSize, frameDone, handMode, nextTimestamp, takeFrame } from './hand-feed'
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
  /** Average time (ms) from handing a frame to the AI until its answer is back. */
  readonly latencyMs: number
  /** What the AI runs on ('?' until known). */
  readonly delegate: 'GPU' | 'CPU' | '?'
  /** Latest reading for this video (sends the current frame along when it's due). */
  detect(video: HTMLVideoElement, nowMs: number): HandFrame
  close(): void
}

/** Waits this long (ms) for the worker to load the AI before falling back to the page. */
const WORKER_INIT_MS = 20_000

class WorkerHandTracker implements HandTracker {
  readonly mode = 'worker' as const
  readings = 0
  latencyMs = 0
  delegate: 'GPU' | 'CPU' | '?' = '?'
  private readonly feed: HandFeed = createHandFeed()
  private lastFrame: HandFrame = NO_HAND
  private vw = 0
  private vh = 0
  private closed = false
  /** The camera video being read, and its newest frame's time (from requestVideoFrameCallback). */
  private video: HTMLVideoElement | null = null
  private newest = -1
  private rvfc = 0

  private constructor(private readonly worker: Worker) {
    worker.onmessage = (e: MessageEvent<HandWorkerOut>) => {
      const msg = e.data
      if (msg.t !== 'result') return
      frameDone(this.feed, !msg.failed)
      this.readings++
      this.delegate = msg.delegate
      const lat = performance.now() - msg.ts
      this.latencyMs = this.latencyMs ? this.latencyMs + (lat - this.latencyMs) * 0.2 : lat
      this.lastFrame = handFrameFrom(msg.landmarks, this.vw, this.vh)
      // The AI is free again: hand it the newest camera frame right away instead of waiting for the next game frame.
      this.send(performance.now())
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

  /** Follow a video: with requestVideoFrameCallback, each camera frame goes out the moment it's decoded. */
  private attach(video: HTMLVideoElement) {
    if (this.video === video) return
    if (this.video && this.rvfc && 'cancelVideoFrameCallback' in this.video) this.video.cancelVideoFrameCallback(this.rvfc)
    this.video = video
    this.newest = -1
    this.rvfc = 0
    if (!('requestVideoFrameCallback' in video)) return
    const onFrame = (now: number, meta: VideoFrameCallbackMetadata) => {
      if (this.closed || this.video !== video) return
      this.newest = meta.mediaTime
      this.send(now)
      this.rvfc = video.requestVideoFrameCallback(onFrame)
    }
    this.rvfc = video.requestVideoFrameCallback(onFrame)
  }

  /** Send the newest camera frame if the AI is free and hasn't seen it. */
  private send(now: number) {
    const video = this.video
    if (this.closed || !video || video.readyState < 2 || !video.videoWidth) return
    // Frame clock: the decoded frame's time when the browser reports it, the playback time otherwise.
    const key = this.rvfc ? this.newest : video.currentTime
    if (key < 0 || !takeFrame(this.feed, now, key)) return
    this.vw = video.videoWidth
    this.vh = video.videoHeight
    const ts = performance.now()
    // A scaled-down copy: much quicker for the AI than the full camera frame.
    const size = feedSize(this.vw, this.vh)
    createImageBitmap(video, { resizeWidth: size.w, resizeHeight: size.h, resizeQuality: 'low' }).then(
      (frame) => {
        if (this.closed) {
          frame.close()
          return
        }
        const msg: HandWorkerIn = { t: 'frame', frame, ts }
        this.worker.postMessage(msg, [frame])
      },
      // This browser can't make the frame (e.g. no scaled video bitmaps): counts towards falling back.
      () => frameDone(this.feed, false)
    )
  }

  /** Frames keep failing: the worker can't read this camera in this browser. */
  get broken(): boolean {
    return feedBroken(this.feed)
  }

  detect(video: HTMLVideoElement, nowMs: number): HandFrame {
    if (this.closed) return this.lastFrame
    this.attach(video)
    // Without requestVideoFrameCallback, poll from the game loop.
    if (!this.rvfc) this.send(nowMs)
    return this.lastFrame
  }

  close() {
    this.closed = true
    if (this.video && this.rvfc && 'cancelVideoFrameCallback' in this.video) this.video.cancelVideoFrameCallback(this.rvfc)
    this.video = null
    this.worker.terminate()
  }
}

class MainThreadHandTracker implements HandTracker {
  readonly mode = 'main' as const
  readings = 0
  latencyMs = 0
  delegate: 'GPU' | 'CPU' | '?' = '?'
  private readonly feed: HandFeed = createHandFeed()
  private lastFrame: HandFrame = NO_HAND
  private lastTs = -1

  private constructor(
    private readonly landmarker: HandLandmarker,
    d: HandDelegate
  ) {
    this.delegate = d
  }

  static async create(): Promise<MainThreadHandTracker> {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    let lastError: unknown = null
    for (const base of HAND_WASM_SOURCES) {
      try {
        const fileset = await FilesetResolver.forVisionTasks(base)
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            return new MainThreadHandTracker(await HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate }, ...HAND_OPTIONS }), delegate)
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
      const t0 = performance.now()
      const hand = this.landmarker.detectForVideo(video, this.lastTs).landmarks[0]
      const lat = performance.now() - t0
      this.latencyMs = this.latencyMs ? this.latencyMs + (lat - this.latencyMs) * 0.2 : lat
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

/** The worker, swapped for the page tracker the moment its frames keep failing (instead of never seeing a hand). */
class FallbackHandTracker implements HandTracker {
  private inner: HandTracker
  private switching = false
  private closed = false

  constructor(private readonly worker: WorkerHandTracker) {
    this.inner = worker
  }

  get mode() {
    return this.inner.mode
  }
  get readings() {
    return this.inner.readings
  }
  get latencyMs() {
    return this.inner.latencyMs
  }
  get delegate() {
    return this.inner.delegate
  }

  detect(video: HTMLVideoElement, nowMs: number): HandFrame {
    if (this.inner === this.worker && !this.switching && this.worker.broken) {
      this.switching = true
      MainThreadHandTracker.create().then(
        (page) => {
          if (this.closed) {
            page.close()
            return
          }
          this.worker.close()
          this.inner = page
        },
        // The page can't load it either: stay as we are (no retry loop).
        () => {}
      )
    }
    return this.inner.detect(video, nowMs)
  }

  close() {
    this.closed = true
    this.inner.close()
    if (this.inner !== this.worker) this.worker.close()
  }
}

/**
 * Worker first (smooth 3D view) where it works, the page on iPhone / iPad / Safari and as the fallback
 * (lib/.../hand-feed.ts handMode). Test flags: `?hand=main`, `?hand=worker`, `?hand=cpu`.
 */
async function createHandTracker(): Promise<HandTracker> {
  const nav = typeof navigator !== 'undefined' ? navigator : null
  const mode = handMode(nav?.userAgent ?? '', nav?.maxTouchPoints ?? 0, typeof location !== 'undefined' ? location.search : '')
  if (mode === 'main') return MainThreadHandTracker.create()
  try {
    return new FallbackHandTracker(await WorkerHandTracker.create(mode === 'worker-cpu' ? ['CPU'] : undefined))
  } catch {
    return MainThreadHandTracker.create()
  }
}

export const HandTracker = { create: createHandTracker }
