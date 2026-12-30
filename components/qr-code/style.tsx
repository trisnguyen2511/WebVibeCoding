'use client'
import { useEffect, useState } from 'react'
import { Chip, FOCUS } from '@/components/tool-ui'
import { contrast } from '@/lib/color-utils'
import { DEFAULT_STYLE, LEVEL_NOTE, MIN_QR_CONTRAST, QR_COLORS, QR_LEVELS, QR_SIZES, colorOf, sanitizeStyle, type QrColor, type QrLevel, type QrStyle } from '@/lib/qr-code'

const LS_KEY = 'wv-qr-style'
/** Checked again here, so a pair edited into the list without enough contrast never reaches a person. */
const COLORS = QR_COLORS.filter((c) => contrast(c.fg, c.bg) >= MIN_QR_CONTRAST)
const LEVEL_NAME: Record<QrLevel | 'auto', string> = { auto: 'Tự động', L: 'L', M: 'M', Q: 'Q', H: 'H' }

/** Colour, size, error correction and edge — remembered on this device. */
export function useQrStyle(): [QrStyle, (s: QrStyle) => void] {
  const [style, setStyle] = useState(DEFAULT_STYLE)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try { setStyle(sanitizeStyle(JSON.parse(localStorage.getItem(LS_KEY) ?? 'null'))) } catch { /* nothing saved, or storage blocked */ }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try { localStorage.setItem(LS_KEY, JSON.stringify(style)) } catch { /* storage full or blocked */ }
  }, [ready, style])

  return [style, setStyle]
}

/** A canvas this many pixels wide, whatever the screen's pixel ratio: the QR component multiplies its size by it. */
export function useCanvasSize(px: number): number {
  const [ratio, setRatio] = useState(1)
  useEffect(() => { setRatio(window.devicePixelRatio || 1) }, [])
  return px / ratio
}

const fits = (ctx: CanvasRenderingContext2D, text: string, width: number) => ctx.measureText(text).width <= width

/** The code with a line of text under it, as one picture. Without a label the code's own canvas is returned. */
export function withLabel(code: HTMLCanvasElement, color: QrColor, label: string): HTMLCanvasElement {
  const text = label.trim()
  const size = code.width
  const out = document.createElement('canvas')
  const ctx = text ? out.getContext('2d') : null
  if (!ctx) return code
  const pad = Math.round(size * 0.05)
  let font = Math.round(size * 0.06)
  const set = () => { ctx.font = `600 ${font}px Inter, system-ui, sans-serif` }
  set()
  // Shrink a long label a little, then cut it.
  while (font > size * 0.04 && !fits(ctx, text, size - 2 * pad)) { font -= 1; set() }
  let shown = text
  for (const chars = Array.from(text); !fits(ctx, shown, size - 2 * pad) && chars.length > 1;) { chars.pop(); shown = `${chars.join('').trimEnd()}…` }

  out.width = size
  out.height = size + Math.round(font * 1.35) + pad
  ctx.fillStyle = color.bg
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(code, 0, 0)
  set() // resizing the canvas reset the font
  ctx.fillStyle = color.fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(shown, size / 2, size + Math.round(font * 0.675))
  return out
}

export const pngBlob = (canvas: HTMLCanvasElement) => new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))

const GROUP = 'mb-1.5 block text-xs text-fg/70'

export function StylePanel({ style, onChange, level }: { style: QrStyle; onChange: (s: QrStyle) => void; level?: QrLevel | null }) {
  const size = QR_SIZES.find((s) => s.px === style.size) ?? QR_SIZES[1]
  const lowered = style.level !== 'auto' && level && level !== style.level
  return (
    <div className="space-y-4">
      <div>
        <span className={GROUP}>Màu mã</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Màu mã">
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={colorOf(style).id === c.id}
              aria-label={c.name}
              title={c.name}
              onClick={() => onChange({ ...style, color: c.id })}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 transition-colors ${FOCUS} ${colorOf(style).id === c.id ? 'border-accent' : 'border-border hover:border-accent/50'}`}
              style={{ backgroundColor: c.bg }}
            >
              {/* A corner of a code in this pair's colours */}
              <span aria-hidden className="block h-5 w-5 rounded-[3px] border-[5px]" style={{ borderColor: c.fg, backgroundColor: c.bg }} />
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-fg/60">{colorOf(style).name} — chỉ có các cặp ô đậm trên nền sáng, để máy nào cũng quét được.</p>
      </div>

      <div>
        <span className={GROUP}>Kích thước ảnh PNG</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Kích thước ảnh PNG">
          {QR_SIZES.map((s) => <Chip key={s.px} on={style.size === s.px} onClick={() => onChange({ ...style, size: s.px })}>{s.name}</Chip>)}
        </div>
        <p className="mt-1.5 text-xs text-fg/60">{size.note}. In khổ lớn hơn nữa thì lưu SVG.</p>
      </div>

      <div>
        <span className={GROUP}>Mức sửa lỗi</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Mức sửa lỗi">
          {(['auto', ...QR_LEVELS] as const).map((l) => <Chip key={l} on={style.level === l} onClick={() => onChange({ ...style, level: l })}>{LEVEL_NAME[l]}</Chip>)}
        </div>
        <p className="mt-1.5 text-xs text-fg/60">
          {LEVEL_NOTE[style.level]}
          {lowered && <span className="text-amber-400 [[data-theme=light]_&]:text-amber-700"> Nội dung này dài quá mức {style.level}, đang dùng mức {level}.</span>}
        </p>
      </div>

      <label className="flex min-h-[44px] items-center gap-3 text-sm text-fg/80">
        <input type="checkbox" checked={style.margin} onChange={(e) => onChange({ ...style, margin: e.target.checked })} className="h-5 w-5 shrink-0 accent-accent" />
        <span>
          Viền trống quanh mã
          <span className="block text-xs text-fg/60">{style.margin ? 'Nên để: máy quét cần khoảng trống quanh mã.' : 'Đã tắt — chỉ dùng khi bạn tự đặt mã lên nền sáng, rộng rãi.'}</span>
        </span>
      </label>
    </div>
  )
}
