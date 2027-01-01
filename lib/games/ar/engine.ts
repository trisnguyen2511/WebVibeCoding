// Xây Khối AR — the camera and the phone's sense of place.
//
// The motion tracking is the 8th Wall XR Engine by Niantic Spatial: closed source, free, used unmodified from
// public/noprecache/xr8 under the licence next to it. It works in Safari on iPhone, which has no WebXR.
// This file is the only one that knows it; everything above sees `Frame`s in world space.

import { Anchoring, Bridge, eyeFromQuaternion, eyeFromSheet, toWorld, type Eye, type Return } from './anchor'
import type { Answer, Job } from './tracker.worker'

// ── The part of the engine used here ──────────────────────────

interface Reality {
  position: { x: number; y: number; z: number }
  rotation: { x: number; y: number; z: number; w: number }
  /** 4×4 projection matrix, column by column. */
  intrinsics: ArrayLike<number>
  trackingStatus: string
}
interface PixelArray { rows: number; cols: number; rowBytes: number; pixels: Uint8Array | null }
/** In the first frames `reality` is there, but empty. */
interface CpuResult { reality?: Partial<Reality>; sheet?: { id: number } }
interface PipelineModule {
  name: string
  onStart?: (a: { videoWidth: number; videoHeight: number }) => void
  onVideoSizeChange?: (a: { videoWidth: number; videoHeight: number }) => void
  onCameraStatusChange?: (a: { status: string }) => void
  onProcessCpu?: (a: { processGpuResult: { camerapixelarray?: PixelArray } }) => { id: number } | undefined
  onUpdate?: (a: { processCpuResult: CpuResult }) => void
  onRender?: () => void
  onException?: (e: unknown) => void
}
interface Xr8 {
  loadChunk(name: string): Promise<void>
  addCameraPipelineModules(modules: (PipelineModule | object)[]): void
  clearCameraPipelineModules(): void
  run(options: { canvas: HTMLCanvasElement; allowedDevices: unknown }): void
  stop(): void
  GlTextureRenderer: { pipelineModule(): object }
  CameraPixelArray: { pipelineModule(o: { luminance: boolean; maxDimension: number }): object }
  XrController: {
    pipelineModule(): object
    configure(o: { disableWorldTracking: boolean; scale: 'responsive' | 'absolute' }): void
    updateCameraProjectionMatrix(o: {
      cam: { pixelRectWidth: number; pixelRectHeight: number; nearClipPlane: number; farClipPlane: number }
      origin: { x: number; y: number; z: number }
      facing: { x: number; y: number; z: number; w: number }
    }): void
  }
  XrConfig: { device(): { ANY: unknown } }
}
declare global {
  interface Window { XR8?: Xr8 }
}

const SCRIPT = '/noprecache/xr8/xr.js'
let loading: Promise<Xr8> | null = null

/** Fetches the engine once per visit (about 6.5 MB, kept by the browser afterwards). */
export function loadEngine(): Promise<Xr8> {
  loading ??= new Promise<Xr8>((resolve, reject) => {
    const ready = () => {
      const xr = window.XR8
      if (xr) xr.loadChunk('slam').then(() => resolve(xr), reject)
    }
    if (window.XR8) return ready()
    window.addEventListener('xrloaded', ready, { once: true })
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onerror = () => { script.remove(); reject(new Error('load')) }
    document.head.append(script)
  })
  // A failed download must not be remembered: the next tap tries again.
  loading.catch(() => { loading = null })
  return loading
}

type AskMotion = { requestPermission?: () => Promise<string> }

/** iPhones only answer this from inside a tap, so call it first thing in the click handler. */
export async function askMotion(): Promise<boolean> {
  if (typeof DeviceMotionEvent === 'undefined') return false
  const asks = [DeviceMotionEvent as unknown as AskMotion, typeof DeviceOrientationEvent === 'undefined' ? {} : (DeviceOrientationEvent as unknown as AskMotion)]
  const answers = await Promise.all(asks.map((a) => (a.requestPermission ? a.requestPermission().catch(() => 'denied') : 'granted')))
  return answers.every((a) => a === 'granted')
}

// ── Session ───────────────────────────────────────────────────

export type Trouble = 'load' | 'camera' | 'motion' | 'engine'

export interface Frame {
  /** The camera in world space, or null until the sheet has been scanned. */
  eye: Eye | null
  /** Projection: x and y scale, x and y offset of the picture's centre. */
  lens: { x: number; y: number; cx: number; cy: number }
  /** False while the engine has lost its footing (blank wall, sky, darkness, a hand over the lens). */
  steady: boolean
  /** The sheet was read a moment ago. */
  sheetSeen: boolean
  /** 0..1, the first scan. */
  scan: number
  dtMs: number
}

export interface Stats { fps: number; readMs: number; markers: number; focal: number; tilt: number; scale: number; returns: Return[]; lostSeconds: number; leaps: number; video: string }

export interface Session {
  stats(): Stats
  rescan(): void
  stop(): void
}

interface Options {
  canvas: HTMLCanvasElement
  onFrame: (f: Frame) => void
  /** `detail` is the technical reason, for a screenshot sent back to the developer. */
  onTrouble: (t: Trouble, detail: string) => void
  onReturn: (r: Return) => void
}

/** Longest side of the picture handed to the sheet reader. */
const READ_SIZE = 640
/** While scanning, read as fast as the worker can; afterwards now and then is enough to notice the sheet. */
const READ_EVERY = { scan: 0, build: 180 }

export const reason = (e: unknown): string => {
  if (e instanceof Error) return `${e.name}: ${e.message}`
  try {
    return typeof e === 'string' ? e : JSON.stringify(e).slice(0, 200)
  } catch {
    return String(e)
  }
}

export function startSession(xr: Xr8, { canvas, onFrame, onTrouble, onReturn }: Options): Session {
  const anchoring = new Anchoring()
  const bridge = new Bridge()
  const worker = new Worker(new URL('./tracker.worker.ts', import.meta.url))
  /** Camera of the SLAM world for the pictures now being read, by picture number. */
  const waiting = new Map<number, { slam: Eye; at: number } | null>()
  let picture = 0
  let busy = false
  let lastRead = 0
  let lastSeen = -Infinity
  let lastFrame = performance.now()
  let focal: number | null = null
  let video = { w: 0, h: 0 }
  let stopped = false
  let frame: Frame | null = null
  let fps = 30
  let lost = 0
  const info = { readMs: 0, markers: 0, focal: 0 }
  const returns: Return[] = []

  anchoring.onReturn = (r) => {
    returns.push(r)
    onReturn(r)
  }

  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    busy = false
    const shot = waiting.get(data.id)
    waiting.delete(data.id)
    info.readMs += (data.ms - info.readMs) * 0.1
    if (!data.found || !shot) return
    const settled = !focal || Math.abs(data.found.focal / focal - 1) < 0.004
    focal = data.found.focal
    info.focal = focal
    info.markers = data.found.markers
    lastSeen = performance.now()
    anchoring.add({ sheet: eyeFromSheet(data.found.pose), slam: shot.slam, at: shot.at }, settled)
  }

  const fitCanvas = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(canvas.clientWidth * ratio)
    const h = Math.round(canvas.clientHeight * ratio)
    if (!w || !h) return
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    xr.XrController.updateCameraProjectionMatrix({
      cam: { pixelRectWidth: w, pixelRectHeight: h, nearClipPlane: 0.05, farClipPlane: 1000 },
      // Where the engine's own world starts is of no interest (the sheet decides), but it insists on being told.
      origin: { x: 0, y: 2, z: 0 },
      facing: { x: 0, y: 0, z: 0, w: 1 },
    })
  }
  const resize = new ResizeObserver(fitCanvas)
  const setVideo = (a: { videoWidth: number; videoHeight: number }) => {
    video = { w: a.videoWidth, h: a.videoHeight }
    fitCanvas()
  }

  const mine: PipelineModule = {
    // Also the name its onProcessCpu answer is filed under.
    name: 'sheet',
    onStart: setVideo,
    onVideoSizeChange: setVideo,
    onCameraStatusChange: ({ status }) => { if (status === 'failed') onTrouble('camera', status) },
    onException: (e) => {
      const permission = e && typeof e === 'object' && 'permission' in e ? String(e.permission) : ''
      onTrouble(/motion|orientation/.test(permission) ? 'motion' : /camera|video/.test(permission) ? 'camera' : 'engine', reason(e))
    },
    onProcessCpu: ({ processGpuResult: { camerapixelarray: shot } }) => {
      const now = performance.now()
      if (!shot?.pixels || busy || stopped || now - lastRead < (anchoring.current ? READ_EVERY.build : READ_EVERY.scan)) return undefined
      lastRead = now
      busy = true
      const { rows: h, cols: w, rowBytes, pixels } = shot
      const grey = new Uint8Array(w * h)
      for (let y = 0; y < h; y++) grey.set(pixels.subarray(y * rowBytes, y * rowBytes + w), y * w)
      const id = ++picture
      waiting.set(id, null)
      worker.postMessage({ id, grey, w, h, focal } satisfies Job, [grey.buffer])
      // Handed on to onUpdate together with the engine's answer for this very picture.
      return { id }
    },
    onUpdate: ({ processCpuResult: result }) => {
      const { position, rotation, intrinsics: k, trackingStatus } = result.reality ?? {}
      if (!position || !rotation || !k || !Number.isFinite(k[0]) || stopped) return
      const now = performance.now()
      const dtMs = Math.min(250, now - lastFrame)
      lastFrame = now
      fps += (1000 / Math.max(1, dtMs) - fps) * 0.05
      const steady = trackingStatus === 'NORMAL'
      if (!steady && anchoring.current) lost += dtMs / 1000
      const slam = bridge.pass(eyeFromQuaternion(position, rotation), now, steady, anchoring.current?.scale ?? null)
      const own = result.sheet
      if (own && steady && waiting.has(own.id)) waiting.set(own.id, { slam, at: now })
      const anchor = anchoring.glide(dtMs)
      // The engine knows many phones' cameras: a better first guess than one number for all.
      if (!focal && video.w && canvas.width) {
        const cover = Math.max(canvas.width / video.w, canvas.height / video.h)
        const guess = (k[0] * canvas.width) / 2 / cover / Math.max(video.w, video.h)
        if (guess > 0.55 && guess < 1.5) focal = guess
      }
      frame = {
        eye: anchor && toWorld(anchor, slam),
        lens: { x: k[0], y: k[5], cx: k[8], cy: k[9] },
        steady,
        sheetSeen: now - lastSeen < 600,
        scan: anchoring.progress,
        dtMs,
      }
    },
    onRender: () => {
      if (frame && !stopped) onFrame(frame)
    },
  }

  resize.observe(canvas)
  xr.XrController.configure({ disableWorldTracking: false, scale: 'responsive' })
  xr.addCameraPipelineModules([
    xr.GlTextureRenderer.pipelineModule(),
    xr.CameraPixelArray.pipelineModule({ luminance: true, maxDimension: READ_SIZE }),
    xr.XrController.pipelineModule(),
    mine,
  ])
  fitCanvas()
  xr.run({ canvas, allowedDevices: xr.XrConfig.device().ANY })

  return {
    stats: () => ({ fps, ...info, tilt: anchoring.tilt, scale: anchoring.current?.scale ?? 0, returns: [...returns], lostSeconds: lost, leaps: bridge.leaps, video: `${video.w}x${video.h}` }),
    rescan: () => anchoring.reset(),
    stop: () => {
      if (stopped) return
      stopped = true
      resize.disconnect()
      worker.terminate()
      xr.stop()
      xr.clearCameraPipelineModules()
    },
  }
}
