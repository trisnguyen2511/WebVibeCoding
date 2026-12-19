// Opening the rear camera for hand tracking, optionally on the 0.5× ultra-wide
// lens (a wider view keeps your hand in frame as it moves around).
//
// Browsers have no "use the 0.5× lens" switch, so we try, in order:
//   1. a camera the player picked by hand (cameraId),
//   2. a camera whose label says it is the ultra-wide one (iOS Safari: "Back Ultra Wide Camera"),
//   3. the zoom control, when it can go below 1× (some Android phones),
// and otherwise fall back to the normal lens with a note.

export type LensChoice = 'normal' | 'ultra'

export interface OpenedCamera {
  stream: MediaStream
  mirrored: boolean
  /** Lens actually in use. */
  lens: LensChoice
  /** Shown to the player when the ultra-wide lens could not be opened. */
  note: string | null
}

export interface CameraOption {
  deviceId: string
  label: string
  ultra: boolean
}

interface ZoomRange {
  zoom?: { min: number; max: number; step?: number }
}
interface ZoomConstraintSet extends MediaTrackConstraintSet {
  zoom?: number
}

const ULTRA_RE = /ultra[\s-]?wide|ultrawide|siêu rộng|0[.,]5\s?x/i
const FRONT_RE = /front|trước|user|facetime|selfie/i

const VIDEO_BASE: MediaTrackConstraints = {
  width: { ideal: 960 },
  height: { ideal: 540 },
  frameRate: { ideal: 60, max: 60 },
}

export const isUltraLabel = (label: string) => ULTRA_RE.test(label)

function isMirrored(stream: MediaStream): boolean {
  const facing = stream.getVideoTracks()[0]?.getSettings().facingMode
  return facing === 'user' || (!facing && !window.matchMedia('(pointer: coarse)').matches)
}

const stop = (s: MediaStream) => s.getTracks().forEach((t) => t.stop())

/** Rear-facing cameras with their labels (labels need camera permission first). */
export async function listBackCameras(): Promise<CameraOption[]> {
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices
    .filter((d) => d.kind === 'videoinput' && !FRONT_RE.test(d.label))
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}`, ultra: isUltraLabel(d.label) }))
}

/** Ask for camera permission once so device labels become readable, then list cameras. */
export async function probeCameras(): Promise<CameraOption[]> {
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
  try {
    return await listBackCameras()
  } finally {
    stop(s)
  }
}

export async function openHandCamera(opts: { lens: LensChoice; cameraId: string | null }): Promise<OpenedCamera> {
  if (opts.cameraId) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, deviceId: { exact: opts.cameraId } }, audio: false })
      const label = stream.getVideoTracks()[0]?.label ?? ''
      return { stream, mirrored: isMirrored(stream), lens: isUltraLabel(label) || opts.lens === 'ultra' ? 'ultra' : 'normal', note: null }
    } catch {
      // The saved camera is gone (new phone, browser reset) — fall through to the default.
    }
  }
  let stream = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, facingMode: { ideal: 'environment' } }, audio: false })
  if (opts.lens !== 'ultra') return { stream, mirrored: isMirrored(stream), lens: 'normal', note: null }

  // 2. A camera labelled as the ultra-wide one.
  const current = stream.getVideoTracks()[0]
  if (current && isUltraLabel(current.label)) return { stream, mirrored: isMirrored(stream), lens: 'ultra', note: null }
  try {
    const ultra = (await listBackCameras()).find((c) => c.ultra)
    if (ultra) {
      const wide = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, deviceId: { exact: ultra.deviceId } }, audio: false })
      stop(stream)
      stream = wide
      return { stream, mirrored: isMirrored(stream), lens: 'ultra', note: null }
    }
  } catch {
    /* keep the normal camera */
  }

  // 3. Zoom below 1×.
  const track = stream.getVideoTracks()[0]
  const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & ZoomRange
  if (track && caps.zoom && caps.zoom.min < 1) {
    try {
      const adv: ZoomConstraintSet = { zoom: caps.zoom.min }
      await track.applyConstraints({ advanced: [adv] })
      return { stream, mirrored: isMirrored(stream), lens: 'ultra', note: null }
    } catch {
      /* not supported after all */
    }
  }
  return {
    stream,
    mirrored: isMirrored(stream),
    lens: 'normal',
    note: '📷 Trình duyệt không cho mở ống 0.5x — đang dùng ống thường. Thử “Chọn camera” ở sảnh.',
  }
}
