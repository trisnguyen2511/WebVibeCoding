// Opening the rear camera for hand tracking, optionally on the 0.5× ultra-wide
// lens (a wider view keeps your hand in frame as it moves around).
//
// Browsers have no "use the 0.5× lens" switch, so we try, in order:
//   1. a camera the player picked by hand (cameraId),
//   2. a camera whose label says it is the ultra-wide one (iOS Safari: "Back Ultra Wide Camera"),
//   3. the zoom control, when it can go below 1× (some Android phones),
// and otherwise fall back to the normal lens with a note.
//
// The first time, a short "why we need the camera" sheet comes before the
// browser's prompt; when opening fails, the reason is kept so the duel screen
// can explain it (in Vietnamese) and carry on with touch.

import { CameraFailureKind, classifyCameraError } from '@/lib/games/doodle-duel/onboarding'
import { CAMERA_CAPTURE } from '@/lib/games/doodle-duel/camera-frame'
import { CamInfo, cameraIndex, isFrontLabel, looksUnnamed, isUltraLabel as isUltraName, pickUltraWide, ultraCandidates } from '@/lib/games/doodle-duel/lens-pick'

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
  /** The ultra-wide lens: named so by the browser, or found by looking at the cameras. */
  ultra: boolean
  /** Probably the main 1× lens. */
  main: boolean
}

interface ZoomRange {
  zoom?: { min: number; max: number; step?: number }
}
interface ZoomConstraintSet extends MediaTrackConstraintSet {
  zoom?: number
}


// Sensor-shaped (4:3) at 30 fps: a 16:9 or 60 fps mode is a crop of the sensor
// and throws away the edges of the view, where your hand goes (worst on 0.5×).
const VIDEO_BASE: MediaTrackConstraints = {
  width: { ideal: CAMERA_CAPTURE.width },
  height: { ideal: CAMERA_CAPTURE.height },
  frameRate: { ideal: CAMERA_CAPTURE.frameRate, max: CAMERA_CAPTURE.maxFrameRate },
}

export const isUltraLabel = isUltraName

function isMirrored(stream: MediaStream): boolean {
  const facing = stream.getVideoTracks()[0]?.getSettings().facingMode
  return facing === 'user' || (!facing && !window.matchMedia('(pointer: coarse)').matches)
}

const stop = (s: MediaStream) => s.getTracks().forEach((t) => t.stop())

interface ZoomSettings {
  zoom?: number
}

/**
 * Zoom all the way out when the camera allows it. Some phones open the wide
 * lens already zoomed in (a "virtual" camera that starts at the main lens's
 * view); for the 0.5× choice we want the widest view it has.
 */
async function zoomOutFully(stream: MediaStream): Promise<boolean> {
  const track = stream.getVideoTracks()[0]
  const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & ZoomRange
  if (!track || !caps.zoom) return false
  const now = (track.getSettings() as MediaTrackSettings & ZoomSettings).zoom
  if (now !== undefined && now <= caps.zoom.min) return false
  try {
    const adv: ZoomConstraintSet = { zoom: caps.zoom.min }
    await track.applyConstraints({ advanced: [adv] })
    return true
  } catch {
    return false
  }
}

const ULTRA_GUESS_KEY = 'doodle-duel-ultra-guess-v1'

/** The rear camera we found (or the player picked) as the ultra-wide, on phones that don't name it. */
export function getUltraGuess(): string | null {
  try {
    return window.localStorage.getItem(ULTRA_GUESS_KEY)
  } catch {
    return null
  }
}
export function rememberUltra(deviceId: string | null) {
  try {
    if (deviceId) window.localStorage.setItem(ULTRA_GUESS_KEY, deviceId)
    else window.localStorage.removeItem(ULTRA_GUESS_KEY)
  } catch {
    /* storage off */
  }
}

/** Rear-facing cameras with their labels (labels need camera permission first). */
export async function listBackCameras(): Promise<CameraOption[]> {
  const devices = await navigator.mediaDevices.enumerateDevices()
  const back = devices.filter((d) => d.kind === 'videoinput' && !isFrontLabel(d.label))
  const guess = getUltraGuess()
  const named = back.some((d) => isUltraLabel(d.label))
  const mainIdx = Math.max(
    0,
    back.findIndex((d) => cameraIndex(d.label) === 0 || /^back camera$/i.test(d.label.trim()))
  )
  return back.map((d, i) => ({
    deviceId: d.deviceId,
    label: d.label || `Camera ${i + 1}`,
    ultra: isUltraLabel(d.label) || (!named && d.deviceId === guess),
    main: i === mainIdx && !isUltraLabel(d.label),
  }))
}

interface FocusCaps {
  focusMode?: string[]
  focusDistance?: { min?: number; max?: number }
}

/** What a camera can do (resolution, focus), read from an open track. */
function camInfoFrom(track: MediaStreamTrack, deviceId: string, label: string, isDefault: boolean): CamInfo {
  const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & FocusCaps
  const w = caps.width?.max
  const h = caps.height?.max
  const modes = Array.isArray(caps.focusMode) ? caps.focusMode : null
  return {
    deviceId,
    label,
    isDefault,
    maxPixels: w && h ? w * h : null,
    focusMin: typeof caps.focusDistance?.min === 'number' && caps.focusDistance.min > 0 ? caps.focusDistance.min : null,
    fixedFocus: !!modes && !modes.includes('continuous') && !modes.includes('single-shot'),
  }
}

/**
 * Android names its cameras "camera2 N, facing back", so the ultra-wide isn't
 * labelled. Open each other rear camera for a moment, read what it can do and
 * pick the likely ultra-wide (see lens-pick.ts). Call with no camera open —
 * many phones can't run two at once.
 */
async function guessUltra(back: CameraOption[], defaultId: string | undefined): Promise<string | null> {
  const infos: CamInfo[] = back.map((c) => ({ deviceId: c.deviceId, label: c.label, isDefault: c.deviceId === defaultId, maxPixels: null, focusMin: null, fixedFocus: false }))
  for (const c of ultraCandidates(infos)) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: c.deviceId } }, audio: false })
      const t = s.getVideoTracks()[0]
      const i = infos.findIndex((x) => x.deviceId === c.deviceId)
      if (t && i >= 0) infos[i] = camInfoFrom(t, c.deviceId, c.label, false)
      stop(s)
    } catch {
      /* can't open this one — leave it unrated */
    }
  }
  return pickUltraWide(infos)?.deviceId ?? null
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

const PRIMED_KEY = 'doodle-duel-camera-primed-v1'
let lastFailure: CameraFailureKind | null = null

/** Why the last openHandCamera() failed (null after a success). */
export const peekCameraFailure = (): CameraFailureKind | null => lastFailure
export const clearCameraFailure = () => {
  lastFailure = null
}

/** Show the explainer only when the browser is about to ask (or we can't tell and never asked). */
async function needsPrimer(): Promise<boolean> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return false
  try {
    const status = await navigator.permissions.query({ name: 'camera' as PermissionName })
    return status.state === 'prompt'
  } catch {
    try {
      return window.localStorage.getItem(PRIMED_KEY) !== '1'
    } catch {
      return true
    }
  }
}

function errorName(e: unknown): string {
  if (e && typeof e === 'object' && 'name' in e && typeof e.name === 'string') return e.name
  return 'Error'
}

export async function openHandCamera(opts: { lens: LensChoice; cameraId: string | null }): Promise<OpenedCamera> {
  try {
    if (await needsPrimer()) {
      const { askCameraPrimer } = await import('./camera-primer')
      if (!(await askCameraPrimer())) throw new DOMException('Người chơi chọn cảm ứng', 'Declined')
    }
    const cam = await openHandCameraRaw(opts)
    lastFailure = null
    try {
      window.localStorage.setItem(PRIMED_KEY, '1')
    } catch {
      /* storage off */
    }
    return cam
  } catch (e) {
    lastFailure = classifyCameraError(errorName(e), { secure: window.isSecureContext, hasMediaDevices: !!navigator.mediaDevices?.getUserMedia })
    throw e
  }
}

async function openHandCameraRaw(opts: { lens: LensChoice; cameraId: string | null }): Promise<OpenedCamera> {
  if (opts.cameraId) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, deviceId: { exact: opts.cameraId } }, audio: false })
      const label = stream.getVideoTracks()[0]?.label ?? ''
      const ultra = isUltraLabel(label) || opts.lens === 'ultra'
      if (ultra) await zoomOutFully(stream)
      return { stream, mirrored: isMirrored(stream), lens: ultra ? 'ultra' : 'normal', note: null }
    } catch {
      // The saved camera is gone (new phone, browser reset) — fall through to the default.
    }
  }
  let stream = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, facingMode: { ideal: 'environment' } }, audio: false })
  if (opts.lens !== 'ultra') return { stream, mirrored: isMirrored(stream), lens: 'normal', note: null }

  // 2. A camera labelled as the ultra-wide one.
  const current = stream.getVideoTracks()[0]
  if (current && isUltraLabel(current.label)) {
    await zoomOutFully(stream)
    return { stream, mirrored: isMirrored(stream), lens: 'ultra', note: null }
  }
  let back: CameraOption[] = []
  try {
    back = await listBackCameras()
    const named = back.find((c) => isUltraLabel(c.label))
    if (named) {
      const wide = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, deviceId: { exact: named.deviceId } }, audio: false })
      stop(stream)
      stream = wide
      await zoomOutFully(stream)
      return { stream, mirrored: isMirrored(stream), lens: 'ultra', note: null }
    }
  } catch {
    /* keep the normal camera */
  }

  // 3. Zoom below 1× on the main camera (the browser switches lens itself).
  const track = stream.getVideoTracks()[0]
  const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & ZoomRange
  if (track && caps.zoom && caps.zoom.min < 1 && (await zoomOutFully(stream))) {
    return { stream, mirrored: isMirrored(stream), lens: 'ultra', note: null }
  }

  // 4. Unnamed extra rear cameras (Android: "camera2 2, facing back") — find the ultra-wide among them.
  const defaultId = track?.getSettings().deviceId
  const others = back.filter((c) => c.deviceId !== defaultId && (c.ultra || looksUnnamed(c.label)))
  if (others.length > 0) {
    let pick = others.find((c) => c.ultra)?.deviceId ?? null
    stop(stream)
    try {
      if (!pick) {
        pick = await guessUltra(back, defaultId)
        if (pick) rememberUltra(pick)
      }
      if (pick) {
        const wide = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, deviceId: { exact: pick } }, audio: false })
        await zoomOutFully(wide)
        return { stream: wide, mirrored: isMirrored(wide), lens: 'ultra', note: null }
      }
    } catch {
      /* fall back to the main camera below */
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: { ...VIDEO_BASE, facingMode: { ideal: 'environment' } }, audio: false })
  }
  return {
    stream,
    mirrored: isMirrored(stream),
    lens: 'normal',
    note:
      others.length > 0
        ? '📷 Không mở được ống góc rộng — đang dùng ống thường. Thử chọn từng ống trong “📷 Kiểm tra camera”.'
        : '📷 Trình duyệt trên máy này chỉ cho dùng ống chính (không thấy ống 0.5–0.6x) — đang dùng ống thường, khung hình đã lấy rộng nhất.',
  }
}

// Warm the duel screen and its 3D scene while the player is still in the lobby,
// so tapping VÀO TRẬN doesn't sit on a blank screen while they download.
// (The lobby imports this module; the hand-tracking AI stays lazy.)
if (typeof window !== 'undefined') {
  const warm = () => {
    void import('./battle').catch(() => {})
    void import('./scene/duel-scene').catch(() => {})
  }
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
  window.setTimeout(() => (idle ? idle(warm, { timeout: 2000 }) : warm()), 600)
}
