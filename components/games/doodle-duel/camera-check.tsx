'use client'
// "📷 Kiểm tra camera" — a full-screen sheet in the lobby where a camera player
// can see what the hand tracker sees before a match: the live preview with the
// tracked hand skeleton, how far the hand is, whether the room is bright enough,
// and a ☝️ / ✊ / ✌️ checklist ticked by the game's real gesture classifier.
// Lens / sensitivity / left hand save straight to the lobby settings.
// Loaded lazily by the lobby (next/dynamic, client-only); the hand-tracking AI
// is imported only once this sheet opens. "Xong" / ✕ / Escape stop every camera track.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { HandTracker } from '@/lib/games/doodle-duel/hand-tracker'
import { AirPen, PoseOrNone } from '@/lib/games/doodle-duel/air-pen'
import { HAND_BONES } from '@/lib/games/doodle-duel/hand-model'
import { fitVideo, pictureCoverage, videoPointInBox } from '@/lib/games/doodle-duel/camera-frame'
import { INDEX_TIP } from '@/lib/games/doodle-duel/hand-pose'
import { CameraFailureKind, cameraFailureInfo, handTrackState } from '@/lib/games/doodle-duel/onboarding'
import { QuickSensitivity, SENSITIVITY_OPTIONS } from '@/lib/games/doodle-duel/quick-settings'
import {
  CHECK_GESTURES,
  ChecklistState,
  GOOD_DEPTH,
  checklistComplete,
  checklistProgress,
  distanceHint,
  emptyChecklist,
  frameBrightness,
  handStatusText,
  lightingHint,
  readinessText,
  updateChecklist,
} from '@/lib/games/doodle-duel/camera-check'
import { CameraOption, LensChoice, listBackCameras, openHandCamera, peekCameraFailure, rememberUltra } from './camera'
import { cameraDisplayName } from '@/lib/games/doodle-duel/lens-pick'
import { Sheet } from './sheet'
import { BTN_PRIMARY, FOCUS, TAP } from './ui'

export interface CameraCheckSettings {
  lens: LensChoice
  cameraId: string | null
  sensitivity: QuickSensitivity
  leftHanded: boolean
}

export interface CameraCheckProps extends CameraCheckSettings {
  /** Save a change to the lobby settings ('doodle-duel-settings-v2'). */
  onChange: (patch: Partial<CameraCheckSettings>) => void
  /** Switch the lobby to touch controls (camera unavailable) and close. */
  onTouch: () => void
  onClose: () => void
}

type CamState =
  | { kind: 'opening' }
  | { kind: 'live'; mirrored: boolean; lens: LensChoice; note: string | null }
  | { kind: 'failed'; reason: CameraFailureKind }

interface Hud {
  t: number
  seen: boolean
  palm: number
  pose: PoseOrNone
  check: ChecklistState
  luma: number | null
}

const HUD_MS = 100
const LIGHT_MS = 500
/** Palm-size smoothing so the distance bar doesn't jitter. */
const PALM_EASE = 0.25

const EMPTY_HUD: Hud = { t: 0, seen: false, palm: 0, pose: 'none', check: emptyChecklist(), luma: null }

const POSE_LABEL: Partial<Record<PoseOrNone, string>> = {
  point: '☝️ chỉ',
  grab: '✊ nắm',
  peace: '✌️ chữ V',
  open: '✋ xoè',
  pinch: '🤏 nhón',
}

function stopStream(s: MediaStream | null) {
  s?.getTracks().forEach((t) => t.stop())
}

export function CameraCheck({ lens, cameraId, sensitivity, leftHanded, onChange, onTouch, onClose }: CameraCheckProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const trackerRef = useRef<HandTracker | null>(null)
  const mirroredRef = useRef(false)
  const lensRef = useRef<LensChoice>('normal')
  const [cam, setCam] = useState<CamState>({ kind: 'opening' })
  const [attempt, setAttempt] = useState(0)
  const [tracker, setTracker] = useState<'loading' | 'ready' | 'error'>('loading')
  const [trackerTry, setTrackerTry] = useState(0)
  const [ultraMissing, setUltraMissing] = useState(false)
  const [hud, setHud] = useState<Hud>(EMPTY_HUD)
  const [everGood, setEverGood] = useState(false)
  /** Rear cameras on this phone (readable once the camera is open), to try each lens. */
  const [backCams, setBackCams] = useState<CameraOption[] | null>(null)
  const [liveId, setLiveId] = useState<string | null>(null)
  /** The camera picture's real size (shown whole, never cropped). */
  const [vidSize, setVidSize] = useState<{ w: number; h: number } | null>(null)
  const readVidSize = useCallback(() => {
    const v = videoRef.current
    if (v && v.videoWidth > 0 && v.videoHeight > 0) setVidSize((o) => (o && o.w === v.videoWidth && o.h === v.videoHeight ? o : { w: v.videoWidth, h: v.videoHeight }))
  }, [])
  const checkRef = useRef<ChecklistState>(emptyChecklist())

  const release = useCallback(() => {
    stopStream(streamRef.current)
    streamRef.current = null
    const v = videoRef.current
    if (v) v.srcObject = null
  }, [])

  const close = useCallback(() => {
    release()
    onClose()
  }, [release, onClose])

  // ── Open (and re-open on a lens change) the same camera the duel uses ──
  useEffect(() => {
    let cancelled = false
    setCam({ kind: 'opening' })
    openHandCamera({ lens, cameraId })
      .then((c) => {
        if (cancelled) {
          stopStream(c.stream)
          return
        }
        streamRef.current = c.stream
        mirroredRef.current = c.mirrored
        lensRef.current = c.lens
        if (lens === 'ultra' && !cameraId) setUltraMissing(c.lens !== 'ultra')
        const v = videoRef.current
        if (v) {
          v.srcObject = c.stream
          void v.play().catch(() => {})
        }
        setCam({ kind: 'live', mirrored: c.mirrored, lens: c.lens, note: c.note })
        setLiveId(c.stream.getVideoTracks()[0]?.getSettings().deviceId ?? null)
        listBackCameras()
          .then((list) => {
            if (!cancelled) setBackCams(list)
          })
          .catch(() => {
            if (!cancelled) setBackCams([])
          })
      })
      .catch(() => {
        if (!cancelled) setCam({ kind: 'failed', reason: peekCameraFailure() ?? 'unknown' })
      })
    return () => {
      cancelled = true
      stopStream(streamRef.current)
      streamRef.current = null
    }
  }, [lens, cameraId, attempt])

  // ── Hand-tracking AI (lazy, client-only) ──
  useEffect(() => {
    let cancelled = false
    setTracker('loading')
    import('@/lib/games/doodle-duel/hand-tracker')
      .then(({ HandTracker }) => HandTracker.create())
      .then((t) => {
        if (cancelled) t.close()
        else {
          trackerRef.current = t
          setTracker('ready')
        }
      })
      .catch(() => {
        if (!cancelled) setTracker('error')
      })
    return () => {
      cancelled = true
      trackerRef.current?.close()
      trackerRef.current = null
    }
  }, [trackerTry])

  // Scroll lock, focus, Escape (deferring to the camera primer while it's up) and
  // the Tab trap all come from <Sheet>.
  const opening = cam.kind === 'opening'

  // Release the camera if the sheet goes away any other way.
  useEffect(() => release, [release])

  // ── Track + draw loop (canvas at 60fps, HUD at 10Hz) ──
  useEffect(() => {
    const pen = new AirPen()
    const light = document.createElement('canvas')
    light.width = 32
    light.height = 18
    const lightCtx = light.getContext('2d', { willReadFrequently: true })
    let raf = 0
    let seenAt: number | null = null
    let palm = 0
    let luma: number | null = null
    let lastHud = 0
    let lastLight = 0

    const loop = () => {
      raf = requestAnimationFrame(loop)
      const now = performance.now()
      const video = videoRef.current
      const canvas = canvasRef.current
      const t = trackerRef.current
      const live = !!video && !!streamRef.current && video.readyState >= 2
      let landmarks: { x: number; y: number }[] | null = null
      let rawPose: PoseOrNone = 'none'
      if (live && t) {
        try {
          const f = t.detect(video, now)
          landmarks = f.landmarks
          rawPose = f.pose
          if (f.landmarks) {
            seenAt = now
            palm = palm > 0 ? palm + (f.palmSize - palm) * PALM_EASE : f.palmSize
          }
        } catch {
          /* a dropped frame */
        }
      }
      const seen = handTrackState({ active: true, seenAt, now }) === 'tracking'
      if (!seen) palm = 0
      const pose = pen.update(now, rawPose, { hasInk: false, holding: false }).pose
      checkRef.current = updateChecklist(checkRef.current, pose, now)

      if (live && lightCtx && now - lastLight > LIGHT_MS) {
        lastLight = now
        try {
          lightCtx.drawImage(video, 0, 0, light.width, light.height)
          luma = frameBrightness(lightCtx.getImageData(0, 0, light.width, light.height).data)
        } catch {
          luma = null
        }
      }

      if (canvas && video) {
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        const w = canvas.clientWidth
        const h = canvas.clientHeight
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr)
          canvas.height = Math.round(h * dpr)
        }
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, w, h)
          const vid = { w: video.videoWidth || w, h: video.videoHeight || h }
          if (live) {
            // The whole picture is shown; the dashed box is the part that spans
            // the game screen (palm inside it = drawn hand on screen).
            const f = fitVideo(vid, { w, h }, 'contain')
            const cover = pictureCoverage(vid, { w: window.innerWidth || 390, h: window.innerHeight || 844 })
            const bw = f.w * cover.x
            const bh = f.h * cover.y
            ctx.setLineDash([8, 6])
            ctx.strokeStyle = landmarks ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.5)'
            ctx.lineWidth = 2
            ctx.strokeRect(f.ox + (f.w - bw) / 2, f.oy + (f.h - bh) / 2, bw, bh)
            ctx.setLineDash([])
          }
          if (landmarks) {
            const pts = landmarks.map((l) => videoPointInBox(l, vid, { w, h }, mirroredRef.current, 'contain'))
            ctx.lineCap = 'round'
            ctx.strokeStyle = 'rgba(94,234,212,0.95)'
            ctx.lineWidth = 3
            ctx.beginPath()
            for (const [a, b] of HAND_BONES) {
              ctx.moveTo(pts[a].x, pts[a].y)
              ctx.lineTo(pts[b].x, pts[b].y)
            }
            ctx.stroke()
            ctx.fillStyle = '#FFFFFF'
            for (const p of pts) {
              ctx.beginPath()
              ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2)
              ctx.fill()
            }
            const tip = pts[INDEX_TIP]
            ctx.fillStyle = pose === 'point' ? '#FDE047' : 'rgba(253,224,71,0.5)'
            ctx.beginPath()
            ctx.arc(tip.x, tip.y, pose === 'point' ? 8 : 5, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      if (now - lastHud > HUD_MS) {
        lastHud = now
        setHud({ t: now, seen, palm, pose, check: checkRef.current, luma })
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const dist = distanceHint(hud.seen ? hud.palm : 0, cam.kind === 'live' ? cam.lens : 'normal')
  useEffect(() => {
    if (dist.level === 'good') setEverGood(true)
  }, [dist.level])
  const lightHint = hud.luma === null ? null : lightingHint(hud.luma)
  const allDone = checklistComplete(hud.check)
  const failInfo = cam.kind === 'failed' ? cameraFailureInfo(cam.reason) : null
  const liveLens = cam.kind === 'live' ? cam.lens : null

  return (
    <Sheet
      variant="full"
      icon="📷"
      title="Kiểm tra camera"
      description="Xem camera có thấy tay bạn không trước khi vào trận"
      onClose={close}
      bodyClassName="flex flex-col gap-3"
      footer={
        <button type="button" onClick={close} className={`w-full ${BTN_PRIMARY} ${FOCUS} ${TAP}`}>
          Xong
        </button>
      }
    >
      {/* Preview */}
      {/* The whole camera picture (object-contain), so you see everything the hand AI sees. */}
      <div
        className="relative mx-auto max-h-[52dvh] min-h-[240px] w-full shrink-0 overflow-hidden rounded-2xl border border-border bg-black"
        style={{ aspectRatio: vidSize ? `${vidSize.w} / ${vidSize.h}` : '3 / 4' }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          aria-label="Hình camera trực tiếp"
          onLoadedMetadata={readVidSize}
          onResize={readVidSize}
          className="absolute inset-0 h-full w-full object-contain"
          style={{ transform: cam.kind === 'live' && cam.mirrored ? 'scaleX(-1)' : undefined }}
        />
        <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full" />

        {cam.kind === 'live' && (
          <div className="absolute left-2 right-2 top-2 flex flex-wrap items-start gap-1.5" aria-live="polite">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold ${hud.seen && tracker === 'ready' ? 'bg-accent text-white' : 'bg-black/65 text-white/90'}`}
            >
              {tracker === 'error' ? '⚠️ Không tải được AI nhận tay' : handStatusText(hud.seen, tracker === 'ready')}
            </span>
            {hud.seen && POSE_LABEL[hud.pose] && (
              <span className="rounded-full bg-black/65 px-2.5 py-1 text-xs text-white/90">{POSE_LABEL[hud.pose]}</span>
            )}
            {vidSize && (
              <span className="ml-auto rounded-full bg-black/65 px-2.5 py-1 font-mono text-[11px] text-white/80" title="Kích thước khung hình camera (hiện toàn bộ, không cắt)">
                {vidSize.w}×{vidSize.h}
                {cam.lens === 'ultra' ? ' · 0.5x' : ''}
              </span>
            )}
          </div>
        )}
        {cam.kind === 'live' && lightHint?.text && (
          <div className="absolute inset-x-2 bottom-2 rounded-xl bg-black/70 px-3 py-2 text-xs font-semibold text-white" role="status">
            {lightHint.text}
          </div>
        )}
        {cam.kind === 'live' && tracker === 'error' && (
          <button
            type="button"
            onClick={() => setTrackerTry((n) => n + 1)}
            className={`absolute bottom-2 right-2 min-h-11 rounded-xl bg-black/70 px-3 text-xs font-semibold text-white ${FOCUS} ${TAP}`}
            style={{ bottom: lightHint?.text ? 52 : 8 }}
          >
            ↻ Tải lại AI
          </button>
        )}

        {cam.kind === 'opening' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-white/80">
            <span className="h-6 w-6 rounded-full border-2 border-accent-soft/30 border-t-accent-soft motion-safe:animate-spin" aria-hidden />
            Đang mở camera…
          </div>
        )}

        {failInfo && (
          <div className="absolute inset-0 overflow-y-auto bg-surface p-4" role="alert" aria-labelledby="dd-camcheck-fail">
            <div className="flex items-center gap-3">
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-background text-xl" aria-hidden>
                📷
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-background text-xs">🚫</span>
              </span>
              <h3 id="dd-camcheck-fail" className="font-display text-sm font-bold">
                {failInfo.title}
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-fg/80">{failInfo.body}</p>
            <ol className="mt-2 space-y-1.5">
              {failInfo.steps.map((s, i) => (
                <li key={i} className="flex gap-2 text-xs leading-relaxed text-fg/80">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/30 font-mono text-[10px] font-bold text-accent-soft">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  release()
                  onTouch()
                }}
                className={`min-h-11 rounded-xl bg-accent text-sm font-bold text-white ${FOCUS} ${TAP}`}
              >
                Chơi bằng cảm ứng
              </button>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className={`min-h-11 rounded-xl border border-border bg-background text-sm font-semibold ${FOCUS} ${TAP}`}
              >
                ↻ Thử lại
              </button>
            </div>
          </div>
        )}
      </div>

      {cam.kind === 'live' && cam.note && <p className="text-[11px] leading-snug text-accent-soft">{cam.note}</p>}

      {/* Distance + gesture checklist (only once there is a camera to check) */}
      {cam.kind !== 'failed' && (
        <>
          <div className="rounded-xl border border-border bg-surface p-3" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-xs font-semibold">📏 Khoảng cách</span>
              <span className={`text-right text-xs ${dist.level === 'good' ? 'font-semibold text-accent-soft' : 'text-fg/70'}`}>{dist.text}</span>
            </div>
            <div className="relative mt-2 h-3 rounded-full bg-border" role="img" aria-label={`Thanh khoảng cách: ${dist.text}`}>
              <div
                className="absolute inset-y-0 rounded-full bg-accent/35"
                style={{ left: `${GOOD_DEPTH.min * 100}%`, width: `${(GOOD_DEPTH.max - GOOD_DEPTH.min) * 100}%` }}
              />
              {dist.level !== 'none' && (
                <div
                  className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent-soft shadow transition-[left] duration-150 motion-reduce:transition-none"
                  style={{ left: `${Math.max(2, Math.min(98, dist.depth * 100))}%` }}
                />
              )}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted">
              <span>Xa</span>
              <span>Vừa</span>
              <span>Gần</span>
            </div>
          </div>

          {/* Gesture checklist */}
          <div className="rounded-xl border border-border bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">✋ Thử cử chỉ</span>
              <button
                type="button"
                onClick={() => {
                  checkRef.current = emptyChecklist()
                  setEverGood(false)
                }}
                className={`min-h-9 rounded-lg px-2 text-[11px] text-accent-soft underline-offset-2 hover:underline ${FOCUS}`}
              >
                Làm lại
              </button>
            </div>
            <ul className="mt-2 grid grid-cols-3 gap-2">
              {CHECK_GESTURES.map((g) => {
                const done = hud.check.done.includes(g.pose)
                const p = checklistProgress(hud.check, g.pose, hud.t)
                return (
                  <li
                    key={g.pose}
                    className={`relative overflow-hidden rounded-xl border p-2 text-center ${done ? 'border-accent bg-accent/15' : 'border-border bg-background/60'}`}
                    aria-label={`${g.label} để ${g.action}: ${done ? 'đã xong' : 'chưa'}`}
                  >
                    {!done && p > 0 && <div className="absolute inset-x-0 bottom-0 h-1 bg-accent-soft" style={{ width: `${p * 100}%` }} aria-hidden />}
                    <div className="text-2xl" aria-hidden>
                      {g.emoji}
                    </div>
                    <div className="text-xs font-semibold">
                      {g.label} <span className="font-normal text-muted">({g.action})</span>
                    </div>
                    <div className={`mt-0.5 text-[11px] ${done ? 'font-bold text-accent-soft' : 'text-muted'}`}>{done ? '✓ Được' : 'Giữ một chút'}</div>
                  </li>
                )
              })}
            </ul>
            <p className={`mt-2 text-xs ${allDone && everGood ? 'font-semibold text-accent-soft' : 'text-fg/70'}`}>{readinessText(hud.check, everGood)}</p>
          </div>
        </>
      )}

      {/* Quick controls (saved to the lobby settings) */}
      <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
        <div role="group" aria-labelledby="dd-camcheck-lens">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span id="dd-camcheck-lens" className="text-xs font-semibold">
              📷 Ống kính
            </span>
            {cameraId && <span className="text-[10px] text-muted">Đang dùng camera đã chọn ở sảnh</span>}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'normal', title: '1x', desc: 'Ống thường' },
                {
                  id: 'ultra',
                  title: '0.5–0.6x',
                  desc: ultraMissing ? (backCams && backCams.length > 1 ? 'Chưa mở được — thử từng ống bên dưới' : 'Trình duyệt không cho dùng') : 'Góc rộng, thấy tay rộng hơn',
                },
              ] as const
            ).map((o) => {
              const on = lens === o.id && !cameraId
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={on}
                  disabled={opening}
                  onClick={() => onChange({ lens: o.id, cameraId: null })}
                  className={`min-h-11 rounded-lg border px-2 py-1.5 text-left transition disabled:opacity-60 ${FOCUS} ${on ? 'border-accent bg-accent/15' : 'border-border hover:border-accent/40'}`}
                >
                  <div className="font-mono text-xs font-semibold">
                    {o.title}
                    {liveLens === o.id && <span className="ml-1 font-sans text-[10px] font-normal text-accent-soft">• đang dùng</span>}
                  </div>
                  <div className="text-[10px] text-muted">{o.desc}</div>
                </button>
              )
            })}
          </div>
          {backCams && backCams.length > 1 && (
            <div className="mt-2">
              <div className="mb-1 text-[11px] text-muted">Thử từng ống của máy — chọn ống thấy rộng nhất trong khung trên:</div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn ống camera">
                {backCams.map((c, i) => {
                  const on = liveId === c.deviceId
                  return (
                    <button
                      key={c.deviceId}
                      type="button"
                      aria-pressed={on}
                      disabled={opening}
                      onClick={() => {
                        // A lens other than the main one, picked by the player, is their ultra-wide.
                        if (!c.main) rememberUltra(c.deviceId)
                        onChange({ cameraId: c.main ? null : c.deviceId, lens: c.main ? 'normal' : 'ultra' })
                      }}
                      className={`min-h-11 rounded-full border px-3 py-1 text-[11px] transition disabled:opacity-60 ${FOCUS} ${
                        on ? 'border-accent bg-accent/15 font-semibold' : 'border-border text-muted hover:border-accent/40'
                      }`}
                    >
                      {c.ultra ? '🔭 ' : '📷 '}
                      {cameraDisplayName(c.label, i, { ultra: c.ultra, main: c.main })}
                      {(c.ultra || c.main) && <span className="ml-1 font-mono text-[10px] opacity-70">{c.label.replace(/,.*$/, '')}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        <div role="group" aria-labelledby="dd-camcheck-sens">
          <div id="dd-camcheck-sens" className="mb-1.5 text-xs font-semibold">
            ✋ Độ nhạy tay
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {SENSITIVITY_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={sensitivity === o.id}
                onClick={() => onChange({ sensitivity: o.id })}
                className={`min-h-11 rounded-lg border text-xs font-semibold transition ${FOCUS} ${
                  sensitivity === o.id ? 'border-accent bg-accent/15 text-fg' : 'border-border text-muted hover:border-accent/40'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="mt-1 text-[10px] text-muted">Cao = cử động tay nhỏ cũng đi xa trên màn hình.</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={leftHanded}
          onClick={() => onChange({ leftHanded: !leftHanded })}
          className={`flex min-h-12 w-full items-center gap-3 rounded-lg border border-border px-3 py-2 text-left transition hover:border-accent/40 ${FOCUS}`}
        >
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold">🫲 Tay trái</div>
            <div className="text-[10px] text-muted">Bàn tay ảo là tay trái, nghỉ ở góc trái</div>
          </div>
          <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition ${leftHanded ? 'bg-accent' : 'bg-border'}`}>
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${leftHanded ? 'left-6' : 'left-1'}`} />
          </span>
        </button>
      </div>
    </Sheet>
  )
}
