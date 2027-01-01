// Reading the sheet takes a good part of a frame: done here, so the picture on screen never waits for it.
import { Tracker, type Tracked } from './tracker'

export interface Job { id: number; grey: Uint8Array; w: number; h: number; focal: number | null }
export interface Answer { id: number; found: Tracked | null; ms: number }

let tracker: Tracker | null = null
const scope = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage(a: Answer): void }

scope.onmessage = ({ data }) => {
  tracker ??= new Tracker(data.focal)
  const start = performance.now()
  const found = tracker.track(data.grey, data.w, data.h)
  scope.postMessage({ id: data.id, found, ms: performance.now() - start })
}
