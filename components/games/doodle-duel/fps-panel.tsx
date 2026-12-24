'use client'
// 📊 Bảng FPS: a small panel under the top HUD while the ⏸ menu's switch is on.
// Shows the frame rate (colour = smooth / playable / laggy), the frame time,
// the low (slowest frame of the last half second), a 30 s sparkline and, when
// playing with the camera, the hand AI's readings a second and its thread.
// Its own requestAnimationFrame counts displayed frames, the same frames the
// 3D view draws; text and sparkline are written straight to the DOM twice a
// second (no React re-renders); the screen-reader label follows at that rate.

import { MutableRefObject, useEffect, useRef, useState } from 'react'
import { FPS_METER, FpsTone, createFpsMeter, fpsLabel, fpsTick, fpsTone } from '@/lib/games/doodle-duel/fps-meter'

const TONE_TEXT: Record<FpsTone, string> = { good: 'text-emerald-300', ok: 'text-amber-300', bad: 'text-red-300' }
const TONE_STROKE: Record<FpsTone, string> = { good: '#6ee7b7', ok: '#fcd34d', bad: '#fca5a5' }
const W = 64
const H = 18

/** The hand AI, for the "Tay" line: where it runs and how many readings it has finished. */
export interface FpsHandSource {
  readonly mode: 'worker' | 'main'
  readonly readings: number
  /** ms from frame to answer. */
  readonly latencyMs: number
  readonly delegate: 'GPU' | 'CPU' | '?'
}

interface FpsPanelProps {
  /** Which 3D renderer is drawing ("Mới" / "Cũ"). */
  renderer: string
  /** Camera play: the hand tracker (read twice a second), or null. */
  hand?: MutableRefObject<FpsHandSource | null> | null
}

export function FpsPanel({ renderer, hand = null }: FpsPanelProps) {
  const fpsRef = useRef<HTMLSpanElement>(null)
  const msRef = useRef<HTMLSpanElement>(null)
  const lowRef = useRef<HTMLSpanElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const handRef = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('Đang đo FPS…')

  useEffect(() => {
    const m = createFpsMeter()
    let raf = 0
    let tone: FpsTone | null = null
    let prevReadings = -1
    let prevAt = 0
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (!fpsTick(m, now)) return
      // Tay: readings a second of the hand AI, and whether it has its own thread.
      const h = hand?.current
      const hl = handRef.current
      if (hl) {
        if (h) {
          const hz = prevReadings >= 0 && now > prevAt ? ((h.readings - prevReadings) * 1000) / (now - prevAt) : 0
          hl.textContent = `Tay ${Math.round(hz)}/s · ${Math.round(h.latencyMs)}ms · ${h.mode === 'worker' ? 'riêng' : 'chung'} ${h.delegate}`
          prevReadings = h.readings
          prevAt = now
        } else hl.textContent = ''
      }
      const t = fpsTone(m.fps)
      const f = fpsRef.current
      if (f) {
        f.textContent = String(Math.round(m.fps))
        if (t !== tone) {
          f.className = `font-mono text-base font-bold tabular-nums leading-none ${TONE_TEXT[t]}`
          tone = t
        }
      }
      if (msRef.current) msRef.current.textContent = `${m.ms.toFixed(1)}ms`
      if (lowRef.current) lowRef.current.textContent = `↓${Math.round(m.low)}`
      const c = canvasRef.current
      const ctx = c?.getContext('2d')
      if (c && ctx) {
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        if (c.width !== Math.round(W * dpr)) {
          c.width = Math.round(W * dpr)
          c.height = Math.round(H * dpr)
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, W, H)
        // 30 FPS guide line
        const y = (v: number) => H - 1 - (Math.min(FPS_METER.scaleMax, v) / FPS_METER.scaleMax) * (H - 2)
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(0, Math.round(y(FPS_METER.ok)) + 0.5)
        ctx.lineTo(W, Math.round(y(FPS_METER.ok)) + 0.5)
        ctx.stroke()
        const hist = m.history
        const step = W / (FPS_METER.historyLen - 1)
        const x0 = W - (hist.length - 1) * step
        ctx.strokeStyle = TONE_STROKE[t]
        ctx.lineWidth = 1.5
        ctx.lineJoin = 'round'
        ctx.beginPath()
        for (let i = 0; i < hist.length; i++) {
          if (i === 0) ctx.moveTo(x0 + i * step, y(hist[i]))
          else ctx.lineTo(x0 + i * step, y(hist[i]))
        }
        ctx.stroke()
      }
      setLabel(fpsLabel(m))
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [hand])

  return (
    <div
      role="status"
      aria-label={label}
      title={label}
      data-fps-panel
      className="pointer-events-none flex shrink-0 flex-col gap-1 rounded-xl border border-white/15 bg-black/60 px-2 py-1.5 backdrop-blur-md"
    >
      <div className="flex items-baseline gap-1.5">
        <span ref={fpsRef} className="font-mono text-base font-bold tabular-nums leading-none text-white">
          --
        </span>
        <span className="font-mono text-[10px] leading-none text-white/60">FPS</span>
        <span className="ml-auto font-mono text-[10px] leading-none text-white/50">{renderer}</span>
      </div>
      <canvas ref={canvasRef} width={W} height={H} style={{ width: W, height: H }} className="block" aria-hidden />
      <div className="flex justify-between gap-2 font-mono text-[10px] tabular-nums leading-none text-white/70">
        <span ref={msRef}>--ms</span>
        <span ref={lowRef}>↓--</span>
      </div>
      {hand && <div ref={handRef} className="font-mono text-[10px] leading-none text-white/60" />}
    </div>
  )
}
