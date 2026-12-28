'use client'
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { FOCUS, SECONDARY } from '@/components/tool-ui'
import { mainColors, rgbToHex } from '@/lib/color-utils'

const MAX_SIDE = 1200

/** Pick colors from a photo or screenshot: tap or drag on it, or take one of its main colors. */
export function ImageColors({ onPick }: { onPick: (hex: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [main, setMain] = useState<string[]>([])
  const [spot, setSpot] = useState<{ x: number; y: number; hex: string } | null>(null)
  const [error, setError] = useState('')

  const open = useCallback(async (file: File | undefined) => {
    if (!file || !canvas.current) return
    try {
      const bitmap = await createImageBitmap(file)
      const el = canvas.current
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
      el.width = Math.max(1, Math.round(bitmap.width * scale))
      el.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = el.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('no canvas')
      ctx.drawImage(bitmap, 0, 0, el.width, el.height)
      bitmap.close()
      setMain(mainColors(ctx.getImageData(0, 0, el.width, el.height).data))
      setSpot(null)
      setError('')
    } catch {
      setError('This file is not an image the browser can open.')
    }
  }, [])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'))
      if (file) void open(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [open])

  function read(e: PointerEvent<HTMLCanvasElement>): string | null {
    const el = e.currentTarget
    const box = el.getBoundingClientRect()
    const fx = Math.min(0.9999, Math.max(0, (e.clientX - box.left) / box.width))
    const fy = Math.min(0.9999, Math.max(0, (e.clientY - box.top) / box.height))
    const d = el.getContext('2d')?.getImageData(Math.floor(fx * el.width), Math.floor(fy * el.height), 1, 1).data
    if (!d || d[3] === 0) return null
    const hex = rgbToHex(d[0], d[1], d[2])
    setSpot({ x: fx * 100, y: fy * 100, hex })
    return hex
  }

  return (
    <div>
      <label className={`flex w-full cursor-pointer items-center justify-center focus-within:ring-2 focus-within:ring-accent/70 ${SECONDARY}`}>
        {main.length ? 'Choose another image' : 'Pick from an image'}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void open(f) }} />
      </label>
      <p role="status" className={`mt-2 text-xs ${error ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-fg/60'}`}>
        {error || (main.length ? 'Tap or drag on the image to read a color.' : 'You can also paste a screenshot. Images stay on this device.')}
      </p>
      <div className={main.length ? 'mt-3' : 'hidden'}>
        <div className="relative mx-auto w-fit">
          <canvas
            ref={canvas}
            role="img"
            aria-label="Image to pick a color from"
            className="block max-h-[60vh] max-w-full cursor-crosshair touch-none rounded-xl border border-border"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); read(e) }}
            onPointerMove={(e) => { if (e.buttons) read(e) }}
            onPointerUp={(e) => { const hex = read(e); if (hex) onPick(hex) }}
          />
          {spot && (
            <span aria-hidden className="pointer-events-none absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" style={{ left: `${spot.x}%`, top: `${spot.y}%`, backgroundColor: spot.hex }} />
          )}
        </div>
        <div className="mt-3 grid grid-cols-6 gap-2" role="group" aria-label="Main colors of the image">
          {main.map((hex) => (
            <button key={hex} type="button" onClick={() => onPick(hex)} aria-label={`Use ${hex}`} title={hex} className={`h-11 rounded-lg border border-overlay/15 ${FOCUS}`} style={{ backgroundColor: hex }} />
          ))}
        </div>
      </div>
    </div>
  )
}
