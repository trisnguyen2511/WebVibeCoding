// Fullscreen API with the old webkit names (Safari on iPad / older desktop Safari).
// iPhone Safari has neither, so the ⏸ menu hides its button there.

interface FullscreenDoc {
  fullscreenEnabled?: boolean
  fullscreenElement?: Element | null
  exitFullscreen?: () => Promise<void>
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => void
}

interface FullscreenEl {
  requestFullscreen?: (opts?: FullscreenOptions) => Promise<void>
  webkitRequestFullscreen?: () => void
}

const doc = (): FullscreenDoc | null => (typeof document === 'undefined' ? null : (document as unknown as FullscreenDoc))

export function fullscreenSupported(el: HTMLElement | null): boolean {
  const d = doc()
  if (!d || !el) return false
  const e = el as unknown as FullscreenEl
  const enabled = d.fullscreenEnabled === true || d.webkitFullscreenEnabled === true
  return enabled && (typeof e.requestFullscreen === 'function' || typeof e.webkitRequestFullscreen === 'function')
}

export function fullscreenElement(): Element | null {
  const d = doc()
  return d ? (d.fullscreenElement ?? d.webkitFullscreenElement ?? null) : null
}

export async function enterFullscreen(el: HTMLElement): Promise<void> {
  const e = el as unknown as FullscreenEl
  try {
    if (typeof e.requestFullscreen === 'function') await e.requestFullscreen({ navigationUI: 'hide' })
    else e.webkitRequestFullscreen?.()
  } catch {
    /* refused (not from a tap, or blocked): stay windowed */
  }
}

export async function exitFullscreen(): Promise<void> {
  const d = doc()
  if (!d || !fullscreenElement()) return
  try {
    if (typeof d.exitFullscreen === 'function') await d.exitFullscreen()
    else d.webkitExitFullscreen?.()
  } catch {
    /* already out */
  }
}

/** Calls `cb` whenever fullscreen turns on or off; returns the unsubscribe. */
export function onFullscreenChange(cb: () => void): () => void {
  if (typeof document === 'undefined') return () => {}
  document.addEventListener('fullscreenchange', cb)
  document.addEventListener('webkitfullscreenchange', cb)
  return () => {
    document.removeEventListener('fullscreenchange', cb)
    document.removeEventListener('webkitfullscreenchange', cb)
  }
}
