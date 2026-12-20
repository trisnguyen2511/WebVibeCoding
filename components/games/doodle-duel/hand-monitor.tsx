'use client'
// "Where is my hand?" — a small square in a corner of the duel screen (camera
// play): the camera picture shrunk into a square, a dashed box for the part that
// spans the screen, a cross at the middle and a dot for your palm. Dot in the
// middle = hand centred; hand drifting left = dot drifting left.
// Drawn on a tiny canvas from a ref at 60 fps (no React re-renders); the
// screen-reader label updates at ~4 Hz only when it changes.

import { MutableRefObject, useEffect, useRef, useState } from 'react'
import { HAND_MONITOR, MONITOR_COLOR, MonitorSample, monitorLabel, monitorView } from '@/lib/games/doodle-duel/hand-monitor'

interface HandMonitorProps {
  sample: MutableRefObject<MonitorSample | null>
}

export function HandMonitor({ sample }: HandMonitorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [label, setLabel] = useState('Không thấy tay trong camera')

  useEffect(() => {
    let raf = 0
    let lastLabel = 0
    let shown = ''
    const S = HAND_MONITOR.sizePx
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const canvas = canvasRef.current
      if (!canvas) return
      const now = performance.now()
      const v = monitorView(sample.current, now)
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const px = Math.round(S * dpr)
      if (canvas.width !== px) {
        canvas.width = px
        canvas.height = px
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, S, S)
      const pad = 5
      const inner = S - pad * 2
      // Camera picture.
      const fw = v.frame.w * inner
      const fh = v.frame.h * inner
      const fx = pad + (inner - fw) / 2
      const fy = pad + (inner - fh) / 2
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.fillRect(fx, fy, fw, fh)
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 1
      ctx.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1)
      // Part of the picture that spans the screen.
      const sw = v.span.w * inner
      const sh = v.span.h * inner
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = 'rgba(167,139,250,0.7)'
      ctx.strokeRect(pad + (inner - sw) / 2 + 0.5, pad + (inner - sh) / 2 + 0.5, sw - 1, sh - 1)
      ctx.setLineDash([])
      // Middle cross.
      const c = S / 2
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'
      ctx.beginPath()
      ctx.moveTo(c - 5, c)
      ctx.lineTo(c + 5, c)
      ctx.moveTo(c, c - 5)
      ctx.lineTo(c, c + 5)
      ctx.stroke()
      // Palm dot (or "?" when the hand is lost).
      if (v.dot) {
        const x = pad + v.dot.x * inner
        const y = pad + v.dot.y * inner
        ctx.fillStyle = 'rgba(0,0,0,0.6)'
        ctx.beginPath()
        ctx.arc(x, y, 5.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = MONITOR_COLOR[v.zone]
        ctx.beginPath()
        ctx.arc(x, y, 4, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.55)'
        ctx.font = '600 14px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('?', c, c + 1)
      }
      canvas.style.borderColor = v.zone === 'edge' ? 'rgba(248,113,113,0.8)' : v.zone === 'far' ? 'rgba(251,191,36,0.6)' : 'rgba(255,255,255,0.15)'
      if (now - lastLabel > 250) {
        lastLabel = now
        const l = monitorLabel(v)
        if (l !== shown) {
          shown = l
          setLabel(l)
        }
      }
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [sample])

  return (
    <div role="img" aria-label={label} title={label} className="pointer-events-none shrink-0" data-hand-monitor>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="block rounded-xl border bg-black/60 backdrop-blur-md transition-colors"
        style={{ width: HAND_MONITOR.sizePx, height: HAND_MONITOR.sizePx }}
      />
    </div>
  )
}
