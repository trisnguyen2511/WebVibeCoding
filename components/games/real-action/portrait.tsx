'use client'
import { useEffect, useRef, useState } from 'react'
import { FACES, type Mood } from './look'
import { box, Crayon, INK } from './mochi/crayon'
import { dumpling } from './mochi/friends'

/** One of the Mochi, as a picture. */
export function Portrait({ who, mood = 'calm', size, wide }: { who: number; mood?: Mood; size: number; /** A CSS width, when it follows the screen. */ wide?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, size * 2, size * 2)
    const k = (size * 2) / 296
    ctx.setTransform(k, 0, 0, k, size, size * 2 - 14 * k)
    dumpling(new Crayon(ctx), who, { mood, look: 0, arms: mood === 'happy' ? [0.8, 0.8] : [0.05, 0.05], step: null })
  }, [who, mood, size])
  return <canvas ref={ref} width={size * 2} height={size * 2} style={wide ? { width: wide, height: wide } : { width: size, height: size }} role="img" aria-label={FACES[who].name} />
}

/** A soft rice cake with a face, to put words on: fills its parent. */
export function Bun({ who, glad = false }: { who: number; glad?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [room, setRoom] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const measure = () => { const el = ref.current?.parentElement; if (el) setRoom({ w: el.clientWidth, h: el.clientHeight }) }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d'), { w, h } = room
    if (!canvas || !ctx || !w || !h) return
    canvas.width = w * 2; canvas.height = h * 2
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    const pen = new Crayon(ctx), f = FACES[who]
    pen.shape(box(10, 10, w - 20, h - 20, Math.min(w, h) * 0.42), who === 5 ? '#FFFFFF' : f.main, 8, 4)
    const x = w / 2, y = h * 0.74
    for (const s of [-1, 1]) {
      if (glad) pen.line([[x + s * 42 - 11, y + 5], [x + s * 42, y - 9], [x + s * 42 + 11, y + 5]], 7, INK, 1)
      else { ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(x + s * 42, y, 8, 10, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x + s * 42 + 2.5, y - 4, 3, 0, 7); ctx.fill() }
      ctx.fillStyle = 'rgba(255,110,95,0.5)'; ctx.beginPath(); ctx.ellipse(x + s * 72, y + 12, 15, 9, 0, 0, 7); ctx.fill()
    }
    if (glad) pen.shape([[x - 13, y + 9], [x, y + 11], [x + 13, y + 9], [x + 9, y + 23], [x, y + 28], [x - 9, y + 23]], '#F2776B', 5, 1)
    else pen.line([[x - 12, y + 10], [x - 6, y + 17], [x, y + 13], [x + 6, y + 17], [x + 12, y + 10]], 6, INK, 1)
  }, [who, glad, room])
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute left-0 top-0 h-full w-full" />
}
