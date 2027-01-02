// Xây Khối AR — the camera and the phone's sense of place.
//
// The motion tracking is the 8th Wall XR Engine by Niantic Spatial: closed source, free, used unmodified from
// public/noprecache/xr8 under the licence next to it. It works in Safari on iPhone, which has no WebXR.
// This file is the only one that knows it; everything above sees `Frame`s in world space.

import { Anchoring, Bridge, ON_FLOOR, ON_TABLE, eyeFromQuaternion, eyeFromSheet, toWorld, type Anchor, type Eye, type Return, type Vec3 } from './anchor'
import { placeAt, PROBES, tweak, type Tweak } from './free'
import { Filming } from './pace'
import { loadRates, type Rates } from './rates'
import { Steady } from './steady'
import type { Snag, Tracked } from './tracker'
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
  /** `repeatFrame`: the camera has had nothing new since the last call. */
  onProcessGpu?: (a: { frameStartResult?: { repeatFrame?: boolean } }) => object | undefined
  onProcessCpu?: (a: { processGpuResult: { camerapixelarray?: PixelArray } }) => { id: number } | undefined
  onUpdate?: (a: { processCpuResult: CpuResult }) => void
  onRender?: () => void
  onException?: (e: unknown) => void
}
interface Xr8 {
  loadChunk(name: string): Promise<void>
  addCameraPipelineModules(modules: (PipelineModule | object)[]): void
  clearCameraPipelineModules(): void
  run(options: { canvas: HTMLCanvasElement; allowedDevices: unknown; /** False: whoever started it calls the three below, in this order. */ ownRunLoop: boolean }): void
  runPreRender(timestamp: number): void
  runRender(): void
  runPostRender(): void
  stop(): void
  GlTextureRenderer: {
    pipelineModule(): object
    setTextureProvider(f: (a: { processCpuResult: CpuResult; frameStartResult: { cameraTexture: WebGLTexture } }) => WebGLTexture): void
  }
  CameraPixelArray: { pipelineModule(o: { luminance: boolean; maxDimension: number }): PipelineModule }
  XrController: {
    pipelineModule(): object
    /** Shares of the screen from its upper left corner. */
    hitTest(x: number, y: number, types: readonly 'FEATURE_POINT'[]): readonly { position: { x: number; y: number; z: number } }[]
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

/** Has the browser put the engine by while the player is still reading the page. Not on a slow or a counted line. */
export function fetchAhead(): () => void {
  const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (window.XR8 || line?.saveData || /2g|3g/.test(line?.effectiveType ?? '')) return () => undefined
  const stop = new AbortController()
  const timer = setTimeout(async () => {
    for (const file of [SCRIPT, SCRIPT.replace('xr.js', 'xr-slam.js')]) {
      // To the end, or it is not kept.
      await fetch(file, { signal: stop.signal, priority: 'low' } as RequestInit).then((r) => r.arrayBuffer()).catch(() => undefined)
    }
  }, 1500)
  return () => { clearTimeout(timer); stop.abort() }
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

/** `cut`: the camera was fine, but is no longer: a phone call, another app that wants it. */
export type Trouble = 'load' | 'camera' | 'motion' | 'engine' | 'cut'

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
  /** While scanning: the corners of the page as parts of the screen, and what is wrong if it cannot be read. */
  page: [number, number][] | null
  snag: Snag | null
  /** Playing already, but the size of the room is still a guess: it takes a little moving about. */
  rough: boolean
  /** Playing without the sheet: still choosing where (`ground`: here is good), or done. */
  free: 'no' | 'aim' | 'ground' | 'placed'
  dtMs: number
  /** A photo or a film is being made of it: it has to be drawn even if nothing has changed. */
  kept?: boolean
}

export interface Stats { fps: number; /** New camera positions a second. */ poses: number; /** The slowest 5% of frames take at least this many ms. */ worst: number; /** What the camera films at, and the most it can do. */ camera: number; cameraMax: number; /** Filming at 60 was tried and this phone could not keep up. */ tired: boolean; /** Metres between the sheet and where it is drawn. */ miss: number; readMs: number; markers: number; focal: number; tilt: number; scale: number; returns: Return[]; lostSeconds: number; leaps: number; video: string }

export interface Session {
  stats(): Stats
  rescan(): void
  /** To play without the sheet: aim first, then `place` where the crosshair is. */
  aimFree(on: boolean): void
  place(): boolean
  tweak(t: Tweak): void
  /** False when the camera refuses. */
  setRates(rates: Rates): Promise<boolean>
  stop(): void
}

interface Options {
  canvas: HTMLCanvasElement
  where: 'sàn' | 'bàn'
  onFrame: (f: Frame) => void
  /** `detail` is the technical reason, for a screenshot sent back to the developer. */
  onTrouble: (t: Trouble, detail: string) => void
  onReturn: (r: Return) => void
  /** Let the player in as soon as the sheet has been seen for a moment; measure the rest while they play. */
  quick?: boolean
}

/** Longest side of the picture handed to the sheet reader. */
const READ_SIZE = 640
/**
 * Time between two readings, in ms. Fetching a picture from the graphics chip makes everything else wait, so it is done
 * sparingly: often while scanning and until everything fits, then only to see that it still does, or that the sheet is back.
 */
const READ_EVERY = { scan: 60, seen: 150, fits: 380, build: 400 }
/** Looking for the table takes some work as well. */
const PROBE_EVERY = 250
/** Drawn no further than this from the sheet (metres), it fits. */
const FITS = 0.004
/** The camera picture has no more detail than this many pixels per CSS pixel. */
const FEED_SHARPNESS = 1.2
/** Nothing new from the camera for this long (ms, while the game is being looked at): there will be nothing more. */
const FROZEN = 4000
/** Pictures a second: what phones film at by themselves, and what is asked of them unless told otherwise. */
const CALM = 30
const FAST = 60
/** The learned zoom is trusted this far from what the engine believes. */
const ZOOM = [0.85, 1.18] as const

export const reason = (e: unknown): string => {
  if (e instanceof Error) return `${e.name}: ${e.message}`
  try {
    return typeof e === 'string' ? e : JSON.stringify(e).slice(0, 200)
  } catch {
    return String(e)
  }
}

export function startSession(xr: Xr8, { canvas, where, onFrame, onTrouble, onReturn, quick }: Options): Session {
  const anchoring = new Anchoring(where === 'bàn' ? ON_TABLE : ON_FLOOR, quick)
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
  /** Learned zoom over the engine's: the board is drawn through the same lens the sheet is read with. */
  let zoom = 1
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
  let rates = loadRates()
  const filming = new Filming()
  const info = { readMs: 0, markers: 0, focal: 0 }
  const returns: Return[] = []
  /** Without the sheet: looking for a place, and where it would be now. */
  let aiming = false
  let spot: Anchor | null = null
  let lastProbe = 0
  /** The page in the newest picture it was read in, see `Tracked`. */
  let page: Tracked['page'] | null = null
  let onScreen: Tracked['page'] | null = null
  let snag: Snag | null = null
  const probe = (raw: Eye, slam: Eye, k: ArrayLike<number>) => {
    const spots = PROBES.flatMap(([x, y]) => {
      const at = xr.XrController.hitTest(x, y, ['FEATURE_POINT'])[0]?.position
      // The engine speaks of its own world; ours has its leaps taken out.
      return at ? [[at.x - raw.p[0] + slam.p[0], at.y - raw.p[1] + slam.p[1], at.z - raw.p[2] + slam.p[2]] as Vec3] : []
    })
    const { R } = slam
    const a = [k[8] / k[0], k[9] / k[5], -1]
    const n = Math.hypot(...a)
    const way = [0, 1, 2].map((i) => (R[i * 3] * a[0] + R[i * 3 + 1] * a[1] + R[i * 3 + 2] * a[2]) / n) as Vec3
    return placeAt(slam, way, spots, where)
  }

  anchoring.onReturn = (r) => {
    returns.push(r)
    onReturn(r)
  }

  let answered = false
  worker.onerror = (e) => {
    // One picture it could not read is no harm; a reader that never came is.
    busy = false
    if (!answered) onTrouble('engine', e.message || 'sheet reader')
  }
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    busy = false
    answered = true
    const shot = waiting.get(data.id)
    waiting.delete(data.id)
    info.readMs += (data.ms - info.readMs) * 0.1
    snag = data.snag
    if (!data.found || !shot) return
    const settled = !focal || Math.abs(data.found.focal / focal - 1) < 0.004
    focal = data.found.focal
    info.focal = focal
    info.markers = data.found.markers
    lastSeen = performance.now()
    page = data.found.page
    anchoring.focal = focal
    const sheet = eyeFromSheet(data.found.pose)
    // The engine begins with the phone 2 over its ground (see fitCanvas), whatever that is in metres: the sheet tells.
    if (quick && !anchoring.current && !anchoring.known && sheet.p[1] > 0.05) anchoring.guess = shot.slam.p[1] / sheet.p[1]
    anchoring.add({ sheet, slam: shot.slam, at: shot.at, corners: data.found.corners }, settled)
  }

  const most = () => Math.round(track?.getCapabilities?.().frameRate?.max ?? 0)
  /** Asks the camera for as many pictures a second as the player wants, or the phone has shown to be able to handle. */
  const film = async (): Promise<boolean> => {
    if (!track) return false
    const want = rates.camera === 'auto' ? (filming.tired || most() < 50 ? CALM : Math.min(FAST, most())) : rates.camera
    const { width, height, frameRate } = track.getSettings()
    if (Math.abs((frameRate ?? 0) - want) < 2) return true
    try {
      // Size repeated, or the browser is free to pick another one.
      await track.applyConstraints({ width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: want } })
      // Some cameras see less of the room at 60 pictures a second.
      if (!stopped) worker.postMessage('relearn' satisfies Job)
      return true
    } catch {
      return false
    }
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
    if (aiming || anchoring.pinned) return undefined
    const every = !anchoring.current ? READ_EVERY.scan : now - lastSeen < 1000 ? (anchoring.miss < FITS && anchoring.settled ? READ_EVERY.fits : READ_EVERY.seen) : READ_EVERY.build
    if (busy || stopped || now - lastRead < every) return undefined
    lastRead = now
    shown = true
    collect?.(a)
    return undefined
  }

  const cut = (detail: string) => { if (!stopped) onTrouble('cut', detail) }
  /** When the camera last had something new. Time the page spent in the background does not count. */
  let fresh = performance.now()
  let asked = fresh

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
      const now = stream?.getVideoTracks()[0]
      if (!now || now === track) return
      track = now
      now.addEventListener('ended', () => cut('track ended'), { once: true })
      void film()
    },
    onException: (e) => {
      const permission = e && typeof e === 'object' && 'permission' in e ? String(e.permission) : ''
      onTrouble(/motion|orientation/.test(permission) ? 'motion' : /camera|video/.test(permission) ? 'camera' : 'engine', reason(e))
    },
    onProcessGpu: ({ frameStartResult }) => {
      const now = performance.now()
      // The engine goes on with the last picture of a camera that is gone, so the camera itself is asked as well.
      const silent = track && (track.readyState === 'ended' || track.muted)
      if (now - asked > 1500 || !(silent || frameStartResult?.repeatFrame)) fresh = now
      asked = now
      if (now - fresh > FROZEN) cut(`no picture for ${FROZEN / 1000} s`)
      return undefined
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
      if (rates.camera === 'auto' && rates.game !== 30 && filming.add(dtMs, !anchoring.current)) void film()
      const steady = trackingStatus === 'NORMAL'
      if (!steady && anchoring.current) lost += dtMs / 1000
      const raw = eyeFromQuaternion(position, rotation)
      const slam = bridge.pass(raw, now, steady, anchoring.current?.scale ?? null)
      const anchor = anchoring.glide(dtMs)
      if (!lastPose || slam.p.some((v, i) => v !== lastPose?.p[i]) || slam.R.some((v, i) => v !== lastPose?.R[i])) {
        poses += (1000 / Math.max(1, now - newAt) - poses) * 0.05
        eye = anchor && steadied.pass(toWorld(anchor, slam), Math.min(250, now - newAt))
        newAt = now
        lastPose = slam
      }
      if (aiming && now - lastProbe > PROBE_EVERY) {
        lastProbe = now
        spot = steady ? probe(raw, slam, k) : null
      }
      const own = result.sheet
      if (own && steady && waiting.has(own.id)) waiting.set(own.id, { slam, at: now })
      // The engine knows many phones' cameras: a better first guess than one number for all.
      if (video.w && canvas.width) {
        const cover = Math.max(canvas.width / video.w, canvas.height / video.h)
        const guess = (k[0] * canvas.width) / 2 / cover / Math.max(video.w, video.h)
        if (!focal && guess > 0.55 && guess < 1.5) focal = guess
        if (page) {
          const long = Math.max(video.w, video.h) * cover
          onScreen = page.map(([u, v]): [number, number] => [0.5 + (u * long) / canvas.width, 0.5 + (v * long) / canvas.height])
          page = null
        }
        // Little by little: the board must not be seen to zoom.
        if (focal) zoom += (Math.min(ZOOM[1], Math.max(ZOOM[0], focal / guess)) - zoom) * (1 - Math.exp(-dtMs / 400))
      }
      frame = {
        eye,
        lens: { x: k[0] * zoom, y: k[5] * zoom, cx: k[8], cy: k[9] },
        steady,
        sheetSeen: now - lastSeen < 600,
        scan: anchoring.progress,
        page: anchoring.current || now - lastSeen > 600 ? null : onScreen,
        snag: anchoring.current ? null : snag,
        rough: !!quick && !!anchoring.current && !anchoring.sure && !anchoring.pinned,
        free: anchoring.pinned ? 'placed' : !aiming ? 'no' : spot ? 'ground' : 'aim',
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
  xr.run({ canvas, allowedDevices: xr.XrConfig.device().ANY, ownRunLoop: false })

  // The beat of the whole game: camera picture, place and blocks always belong together, so they are held back together.
  let due = 0
  let beat = requestAnimationFrame(function turn(now) {
    if (stopped) return
    beat = requestAnimationFrame(turn)
    if (rates.game !== 'max') {
      const every = 1000 / rates.game
      // Screens are not exact either: two ms early is on time.
      if (now < due - 2) return
      due = Math.max(due + every, now)
    }
    xr.runPreRender(now)
    xr.runRender()
    xr.runPostRender()
  })

  return {
    setRates: (next) => {
      // Asked for by hand: worth another try.
      if (next.camera === 'auto' && rates.camera !== 'auto') filming.forgive()
      rates = next
      return film()
    },
    stats: () => ({
      fps,
      poses,
      worst: [...recent].sort((a, b) => a - b)[Math.floor(recent.length * 0.95)] ?? 0,
      camera: Math.round(track?.getSettings().frameRate ?? 0),
      cameraMax: most(),
      tired: filming.tired,
      miss: anchoring.miss,
      ...info, tilt: anchoring.tilt, scale: anchoring.current?.scale ?? 0, returns: [...returns], lostSeconds: lost, leaps: bridge.leaps, video: `${video.w}x${video.h}`,
    }),
    rescan: () => {
      // Without the sheet, this is choosing another place.
      aiming = anchoring.pinned
      spot = null
      anchoring.reset()
      steadied.reset()
      eye = null
    },
    aimFree: (on) => {
      aiming = on
      spot = null
    },
    place: () => {
      if (!spot) return false
      anchoring.pin(spot)
      aiming = false
      spot = null
      return true
    },
    tweak: (t) => { if (anchoring.pinned && anchoring.goal) anchoring.pin(tweak(anchoring.goal, t)) },
    stop: () => {
      if (stopped) return
      stopped = true
      cancelAnimationFrame(beat)
      resize.disconnect()
      worker.terminate()
      xr.stop()
      xr.clearCameraPipelineModules()
    },
  }
}
