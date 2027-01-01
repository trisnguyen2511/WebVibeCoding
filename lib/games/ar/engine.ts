// Xây Khối AR — the camera and the phone's sense of place.
//
// The motion tracking is the 8th Wall XR Engine by Niantic Spatial: closed source, free, used unmodified from
// public/noprecache/xr8 under the licence next to it. It works in Safari on iPhone, which has no WebXR.
// This file is the only one that knows it; everything above sees `Frame`s in world space.

import { Anchoring, Bridge, eyeFromQuaternion, eyeFromSheet, toWorld, type Eye, type Return } from './anchor'
import { Steady } from './steady'
import type { Answer, Job } from './tracker.worker'

// ── The part of the engine used here ──────────────────────────

interface Reality {
  position: { x: number; y: number; z: number }
  rotation: { x: number; y: number; z: number; w: number }
  /** 4×4 projection matrix, column by column. */
  intrinsics: ArrayLike<number>
  trackingStatus: string
  realityTexture: WebGLTexture
}
interface PixelArray { rows: number; cols: number; rowBytes: number; pixels: Uint8Array | null }
/** In the first frames `reality` is there, but empty. */
interface CpuResult { reality?: Partial<Reality>; sheet?: { id: number } }
interface PipelineModule {
  name: string
  onAttach?: () => void
  onStart?: (a: { videoWidth: number; videoHeight: number }) => void
  onVideoSizeChange?: (a: { videoWidth: number; videoHeight: number }) => void
  onCameraStatusChange?: (a: { status: string; stream?: MediaStream }) => void
  onProcessGpu?: (a: object) => object | undefined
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
  GlTextureRenderer: {
    pipelineModule(): object
    setTextureProvider(f: (a: { processCpuResult: CpuResult; frameStartResult: { cameraTexture: WebGLTexture } }) => WebGLTexture): void
  }
  CameraPixelArray: { pipelineModule(o: { luminance: boolean; maxDimension: number }): PipelineModule }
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

export interface Stats { fps: number; /** New camera positions a second. */ poses: number; /** The slowest 5% of frames take at least this many ms. */ worst: number; /** What the camera films at, and whether it can do 60. */ camera: number; canFast: boolean; readMs: number; markers: number; focal: number; tilt: number; scale: number; returns: Return[]; lostSeconds: number; leaps: number; video: string }

export interface Session {
  stats(): Stats
  rescan(): void
  /** Films at 60 pictures a second instead of 30. False when the phone refuses. */
  setFast(on: boolean): Promise<boolean>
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
/**
 * Time between two readings, in ms. Fetching a picture from the graphics chip makes everything else wait, so it is done
 * sparingly: often while scanning or with the sheet in view, now and then to notice it coming back.
 */
const READ_EVERY = { scan: 60, seen: 150, build: 400 }
/** The camera picture has no more detail than this many pixels per CSS pixel. */
const FEED_SHARPNESS = 1.2
/** Pictures a second: what phones film at by themselves, and what most can do when asked. */
const CALM = 30
const FAST = 60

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
  let poses = 0
  let lastPose: Eye | null = null
  const steadied = new Steady()
  /** Where the camera is drawn from: worked out once per new position, together with the picture it belongs to. */
  let eye: Eye | null = null
  let feedPicture: WebGLTexture | null = null
  let newAt = performance.now()
  const recent: number[] = []
  let track: MediaStreamTrack | null = null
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
    const ratio = Math.min(FEED_SHARPNESS, window.devicePixelRatio || 1)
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

  // The reader hands over the picture it was shown the time before: show it one, then collect it on the next frame.
  const reader = xr.CameraPixelArray.pipelineModule({ luminance: true, maxDimension: READ_SIZE })
  const collect = reader.onProcessGpu
  let shown = false
  reader.onProcessGpu = (a) => {
    const now = performance.now()
    if (shown) {
      shown = false
      return collect?.(a)
    }
    const every = !anchoring.current ? READ_EVERY.scan : now - lastSeen < 1000 ? READ_EVERY.seen : READ_EVERY.build
    if (busy || stopped || now - lastRead < every) return undefined
    lastRead = now
    shown = true
    collect?.(a)
    return undefined
  }

  const mine: PipelineModule = {
    // Also the name its onProcessCpu answer is filed under.
    name: 'sheet',
    // The reader would have the screen show only the pictures it has read.
    onAttach: () => xr.GlTextureRenderer.setTextureProvider(({ processCpuResult: { reality }, frameStartResult }) => {
      // In between, the engine may have nothing: keep the last picture. The camera's newest one is ahead of the blocks,
      // and going back and forth between the two looks like stuttering.
      feedPicture = reality?.realityTexture ?? feedPicture
      return feedPicture ?? frameStartResult.cameraTexture
    }),
    onStart: setVideo,
    onVideoSizeChange: setVideo,
    onCameraStatusChange: ({ status, stream }) => {
      if (status === 'failed') onTrouble('camera', status)
      track = stream?.getVideoTracks()[0] ?? track
    },
    onException: (e) => {
      const permission = e && typeof e === 'object' && 'permission' in e ? String(e.permission) : ''
      onTrouble(/motion|orientation/.test(permission) ? 'motion' : /camera|video/.test(permission) ? 'camera' : 'engine', reason(e))
    },
    onProcessCpu: ({ processGpuResult: { camerapixelarray: shot } }) => {
      if (!shot?.pixels || busy || stopped) return undefined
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
      recent.push(dtMs)
      if (recent.length > 300) recent.shift()
      lastFrame = now
      fps += (1000 / Math.max(1, dtMs) - fps) * 0.05
      const steady = trackingStatus === 'NORMAL'
      if (!steady && anchoring.current) lost += dtMs / 1000
      const slam = bridge.pass(eyeFromQuaternion(position, rotation), now, steady, anchoring.current?.scale ?? null)
      const anchor = anchoring.glide(dtMs)
      if (!lastPose || slam.p.some((v, i) => v !== lastPose?.p[i]) || slam.R.some((v, i) => v !== lastPose?.R[i])) {
        poses += (1000 / Math.max(1, now - newAt) - poses) * 0.05
        eye = anchor && steadied.pass(toWorld(anchor, slam), Math.min(250, now - newAt))
        newAt = now
        lastPose = slam
      }
      const own = result.sheet
      if (own && steady && waiting.has(own.id)) waiting.set(own.id, { slam, at: now })
      // The engine knows many phones' cameras: a better first guess than one number for all.
      if (!focal && video.w && canvas.width) {
        const cover = Math.max(canvas.width / video.w, canvas.height / video.h)
        const guess = (k[0] * canvas.width) / 2 / cover / Math.max(video.w, video.h)
        if (guess > 0.55 && guess < 1.5) focal = guess
      }
      frame = {
        eye,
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
    reader,
    xr.XrController.pipelineModule(),
    mine,
  ])
  fitCanvas()
  xr.run({ canvas, allowedDevices: xr.XrConfig.device().ANY })

  return {
    setFast: async (on) => {
      if (!track) return false
      const { width, height } = track.getSettings()
      try {
        // Size repeated, or the browser is free to pick another one.
        await track.applyConstraints({ width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: on ? FAST : CALM } })
        return true
      } catch {
        return false
      }
    },
    stats: () => ({
      fps,
      poses,
      worst: [...recent].sort((a, b) => a - b)[Math.floor(recent.length * 0.95)] ?? 0,
      camera: Math.round(track?.getSettings().frameRate ?? 0),
      canFast: (track?.getCapabilities?.().frameRate?.max ?? 0) >= 50,
      ...info, tilt: anchoring.tilt, scale: anchoring.current?.scale ?? 0, returns: [...returns], lostSeconds: lost, leaps: bridge.leaps, video: `${video.w}x${video.h}`,
    }),
    rescan: () => {
      anchoring.reset()
      steadied.reset()
      eye = null
    },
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
