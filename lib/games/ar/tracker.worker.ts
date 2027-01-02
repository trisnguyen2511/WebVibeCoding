// Reading the sheet takes a good part of a frame: done here, so the picture on screen never waits for it.
import { snagOf, Tracker, type Snag, type Tracked } from './tracker'

/** A picture to read; or: the camera may have another zoom from now on. */
export type Job = { id: number; grey: Uint8Array; w: number; h: number; focal: number | null } | 'relearn'
export interface Answer { id: number; found: Tracked | null; snag: Snag | null; ms: number }

let tracker: Tracker | null = null
const scope = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage(a: Answer): void }

scope.onmessage = ({ data }) => {
  if (data === 'relearn') return tracker?.relearn()
  tracker ??= new Tracker(data.focal)
  const start = performance.now()
  const found = tracker.track(data.grey, data.w, data.h)
  scope.postMessage({ id: data.id, found, snag: snagOf(data.grey, tracker.seen, !!found), ms: performance.now() - start })
}
