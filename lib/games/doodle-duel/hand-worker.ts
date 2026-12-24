// Web Worker: runs MediaPipe's HandLandmarker off the main thread, so the 3D
// view keeps its frame rate while the hand AI works. Started by
// hand-tracker.ts; frames arrive as scaled-down ImageBitmaps, landmarks go back.
// Unless told which delegate to use, it starts on the GPU, times it against
// the CPU on the first frames and keeps the faster (delegate-trial.ts).
//
// Messages in:  { t: 'init', delegates? } · { t: 'frame', frame, ts }
// Messages out: { t: 'ready', delegate } · { t: 'error', message } · { t: 'result', landmarks | null, ts, delegate }

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { DelegateTrial, createTrial, trialCpuFailed, trialRecord } from './delegate-trial'
import { nextTimestamp } from './hand-feed'
import { HAND_MODEL_URL, HAND_OPTIONS, HAND_WASM_SOURCES, HandDelegate, HandWorkerIn, HandWorkerOut } from './hand-worker-protocol'

interface WorkerScope {
  onmessage: ((e: MessageEvent<HandWorkerIn>) => void) | null
  postMessage(msg: HandWorkerOut): void
}
const scope = self as unknown as WorkerScope

let landmarker: HandLandmarker | null = null
let delegate: HandDelegate = 'GPU'
let lastTs = -1
/** Kept to start the second delegate for the trial. */
let fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null
/** GPU vs CPU timing on the first frames (null: one delegate only, nothing to compare). */
let trial: DelegateTrial | null = null
let other: HandLandmarker | null = null
let otherLoading = false

const make = (d: HandDelegate) => {
  if (!fileset) throw new Error('not initialised')
  return HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: d }, ...HAND_OPTIONS })
}

async function init(delegates: HandDelegate[]): Promise<HandDelegate> {
  let lastError: unknown = null
  for (const base of HAND_WASM_SOURCES) {
    try {
      fileset = await FilesetResolver.forVisionTasks(base)
      for (const d of delegates) {
        try {
          landmarker = await make(d)
          delegate = d
          // Both allowed and the GPU started: time it against the CPU on the first frames.
          trial = d === 'GPU' && delegates.includes('CPU') ? createTrial() : null
          return d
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

/** After timing a reading: start the CPU, switch to it, or settle on the winner. */
function afterReading(ms: number) {
  if (!trial) return
  const next = trialRecord(trial, delegate, ms)
  if (next === 'try-cpu' && !otherLoading) {
    otherLoading = true
    make('CPU').then(
      (cpu) => {
        // GPU stays as the spare until the CPU has been timed.
        other = landmarker
        landmarker = cpu
        delegate = 'CPU'
      },
      () => {
        if (trial) trialCpuFailed(trial)
        trial = null
      }
    )
  } else if (next === 'decided' && trial.winner) {
    if (trial.winner === 'GPU' && other) {
      landmarker?.close()
      landmarker = other
      delegate = 'GPU'
    } else other?.close()
    other = null
    trial = null
  }
}

scope.onmessage = (e) => {
  const msg = e.data
  if (msg.t === 'init') {
    init(msg.delegates?.length ? msg.delegates : ['GPU', 'CPU']).then(
      (d) => scope.postMessage({ t: 'ready', delegate: d }),
      (err: unknown) => scope.postMessage({ t: 'error', message: err instanceof Error ? err.message : String(err) })
    )
    return
  }
  if (msg.t === 'frame') {
    const frame = msg.frame
    if (!landmarker) {
      frame.close()
      scope.postMessage({ t: 'result', landmarks: null, ts: msg.ts, delegate, failed: true })
      return
    }
    try {
      lastTs = nextTimestamp(lastTs, msg.ts)
      const t0 = performance.now()
      const hand = landmarker.detectForVideo(frame, lastTs).landmarks[0]
      const used = delegate
      afterReading(performance.now() - t0)
      scope.postMessage({ t: 'result', landmarks: hand ? hand.map((l) => ({ x: l.x, y: l.y, z: l.z })) : null, ts: msg.ts, delegate: used })
    } catch {
      scope.postMessage({ t: 'result', landmarks: null, ts: msg.ts, delegate, failed: true })
    } finally {
      frame.close()
    }
  }
}
