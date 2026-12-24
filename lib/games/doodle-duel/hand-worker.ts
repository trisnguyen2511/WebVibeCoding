// Web Worker: runs MediaPipe's HandLandmarker off the main thread, so the 3D
// view keeps its frame rate while the hand AI works. Started by
// hand-tracker.ts; frames arrive as ImageBitmaps, landmarks go back.
//
// Messages in:  { t: 'init', delegates? } · { t: 'frame', bitmap, ts }
// Messages out: { t: 'ready', delegate } · { t: 'error', message } · { t: 'result', landmarks | null, ts }

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { nextTimestamp } from './hand-feed'
import { HAND_MODEL_URL, HAND_OPTIONS, HAND_WASM_SOURCES, HandDelegate, HandWorkerIn, HandWorkerOut } from './hand-worker-protocol'

interface WorkerScope {
  onmessage: ((e: MessageEvent<HandWorkerIn>) => void) | null
  postMessage(msg: HandWorkerOut): void
}
const scope = self as unknown as WorkerScope

let landmarker: HandLandmarker | null = null
let lastTs = -1

async function init(delegates: HandDelegate[]): Promise<HandDelegate> {
  let lastError: unknown = null
  for (const base of HAND_WASM_SOURCES) {
    try {
      const fileset = await FilesetResolver.forVisionTasks(base)
      for (const delegate of delegates) {
        try {
          landmarker = await HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate }, ...HAND_OPTIONS })
          return delegate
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

scope.onmessage = (e) => {
  const msg = e.data
  if (msg.t === 'init') {
    init(msg.delegates?.length ? msg.delegates : ['GPU', 'CPU']).then(
      (delegate) => scope.postMessage({ t: 'ready', delegate }),
      (err: unknown) => scope.postMessage({ t: 'error', message: err instanceof Error ? err.message : String(err) })
    )
    return
  }
  if (msg.t === 'frame') {
    const { bitmap } = msg
    if (!landmarker) {
      bitmap.close()
      scope.postMessage({ t: 'result', landmarks: null, ts: msg.ts })
      return
    }
    try {
      lastTs = nextTimestamp(lastTs, msg.ts)
      const hand = landmarker.detectForVideo(bitmap, lastTs).landmarks[0]
      scope.postMessage({ t: 'result', landmarks: hand ? hand.map((l) => ({ x: l.x, y: l.y, z: l.z })) : null, ts: msg.ts })
    } catch {
      scope.postMessage({ t: 'result', landmarks: null, ts: msg.ts })
    } finally {
      bitmap.close()
    }
  }
}
