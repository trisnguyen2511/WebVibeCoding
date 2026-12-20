'use client'
// "📤 Khoe kết quả": draws the 1080×1350 result card on an offscreen canvas, then hands it to
// the share sheet (Zalo / Messenger…) or, where files can't be shared, shows a preview to save.

import { KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Measure,
  SHARE_CARD_H,
  SHARE_CARD_W,
  SHARE_GAME_TITLE,
  ShareCardData,
  ShareStat,
  fitBlock,
  fitLine,
  outcomeEmoji,
  outcomeLine,
  outcomeWord,
  shareFileName,
  shareMessage,
} from '@/lib/games/doodle-duel/share-card'

const C = {
  bg: '#08080E',
  surface: '#0F0F1A',
  border: '#1A1A2E',
  accent: '#7C3AED',
  soft: '#A78BFA',
  text: '#FAFAFA',
  muted: '#52525B',
}
const TEXT_2 = 'rgba(250,250,250,0.62)'
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"'
const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080E]'

interface Fonts {
  display: string
  body: string
  mono: string
}

/** The next/font families the page already loaded (CSS variables on <body>), with system fallbacks. */
function pageFonts(): Fonts {
  const cs = getComputedStyle(document.body)
  const v = (name: string) => cs.getPropertyValue(name).trim()
  const stack = (fam: string, fallback: string) => [fam, fallback, EMOJI].filter(Boolean).join(', ')
  return {
    display: stack(v('--font-space-grotesk'), 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'),
    body: stack(v('--font-inter'), 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'),
    mono: stack(v('--font-jetbrains-mono'), 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'),
  }
}

async function waitForFonts(f: Fonts): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const loads = [
    document.fonts.load(`700 100px ${f.display}`, 'THẮNG Doodle'),
    document.fonts.load(`600 40px ${f.body}`, 'Đã hạ'),
    document.fonts.load(`700 60px ${f.mono}`, '0123:x'),
  ]
  const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 2000))
  await Promise.race([Promise.allSettled(loads).then(() => document.fonts.ready).then(() => undefined), timeout])
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + k, y)
  ctx.arcTo(x + w, y, x + w, y + h, k)
  ctx.arcTo(x + w, y + h, x, y + h, k)
  ctx.arcTo(x, y + h, x, y, k)
  ctx.arcTo(x, y, x + w, y, k)
  ctx.closePath()
}

function spacing(ctx: CanvasRenderingContext2D, px: number) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`
}

/** Draws the card and returns it as a PNG. */
export async function renderShareCard(d: ShareCardData): Promise<Blob> {
  const fonts = pageFonts()
  await waitForFonts(fonts)
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_CARD_W
  canvas.height = SHARE_CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no-canvas')
  const W = SHARE_CARD_W
  const H = SHARE_CARD_H
  const PAD = 72
  const IN = W - PAD * 2
  const measureWith = (weight: number, fam: string): Measure => (t, size) => {
    ctx.font = font(weight, size, fam)
    return ctx.measureText(t).width
  }
  const win = d.outcome === 'win'

  // ── background: ink-dark with a violet glow behind the result ──
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W / 2, 330, 40, W / 2, 330, 760)
  glow.addColorStop(0, `rgba(124,58,237,${win ? 0.5 : d.outcome === 'draw' ? 0.32 : 0.2})`)
  glow.addColorStop(1, 'rgba(124,58,237,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  const glow2 = ctx.createRadialGradient(W, H, 20, W, H, 620)
  glow2.addColorStop(0, 'rgba(167,139,250,0.16)')
  glow2.addColorStop(1, 'rgba(167,139,250,0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, W, H)

  // Doodled spell strokes in the corners — the game is about drawing.
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgba(167,139,250,0.22)'
  ctx.lineWidth = 7
  ctx.beginPath()
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const a = t * Math.PI * 4.2
    const r = 16 + t * 70
    const x = 150 + Math.cos(a) * r
    const y = 300 + Math.sin(a) * r
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  }
  ctx.stroke()
  ctx.beginPath()
  // A five-point star, drawn in one stroke.
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5
    const x = 930 + Math.cos(a) * 70
    const y = 290 + Math.sin(a) * 70
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  }
  ctx.stroke()
  ctx.restore()

  // Frame.
  rr(ctx, 24, 24, W - 48, H - 48, 48)
  ctx.lineWidth = 3
  ctx.strokeStyle = win ? 'rgba(167,139,250,0.45)' : C.border
  ctx.stroke()

  ctx.textBaseline = 'alphabetic'

  // ── header: title + date ──
  ctx.textAlign = 'left'
  ctx.fillStyle = C.soft
  ctx.font = font(700, 38, fonts.display)
  spacing(ctx, 5)
  ctx.fillText(SHARE_GAME_TITLE.toUpperCase(), PAD, 112)
  spacing(ctx, 0)
  ctx.textAlign = 'right'
  ctx.fillStyle = TEXT_2
  ctx.font = font(500, 32, fonts.mono)
  ctx.fillText(d.date, W - PAD, 112)

  // Size the variable parts first, then spread whatever height is left between the sections
  // (no rank row / a one-line name → more air), so the card never looks top-heavy.
  const bR = 76
  const word = fitLine(outcomeWord(d.outcome), IN, 200, 120, measureWith(700, fonts.display))
  ctx.font = font(700, word.size, fonts.display)
  spacing(ctx, 8)
  // Tallest glyph: Ắ / Ò carry marks above the caps.
  const asc = ctx.measureText(word.text).actualBoundingBoxAscent || word.size * 0.74
  spacing(ctx, 0)
  const who = fitBlock(outcomeLine(d.outcome, d.oppAvatar, d.oppName), IN - 40, 54, 38, 2, measureWith(600, fonts.body))
  const lh = who.size * 1.22
  const chipH = 74
  const cols = 3
  const gap = 18
  const cardH = 150
  const rows = Math.ceil(d.stats.length / cols)
  const rh = 90
  const top = 146
  const bottom = H - 150
  const content =
    bR * 2 + 20 + asc + 30 + who.lines.length * lh + 40 + chipH + 28 + rows * (cardH + gap) - gap + (d.rank ? 24 + rh : 0)
  const g = Math.max(0, Math.min(40, (bottom - top - content) / 5))
  let y = top + g * 0.5

  // ── badge ──
  const bY = y + bR
  ctx.beginPath()
  ctx.arc(W / 2, bY, bR, 0, Math.PI * 2)
  ctx.fillStyle = win ? 'rgba(124,58,237,0.32)' : 'rgba(250,250,250,0.06)'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = win ? 'rgba(167,139,250,0.7)' : 'rgba(250,250,250,0.14)'
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = font(400, 88, EMOJI)
  ctx.fillStyle = C.text
  ctx.fillText(outcomeEmoji(d.outcome), W / 2, bY + 6)
  ctx.textBaseline = 'alphabetic'
  y = bY + bR

  // ── the big word ──
  ctx.save()
  ctx.font = font(700, word.size, fonts.display)
  spacing(ctx, 8)
  const wordBase = y + 20 + g + asc
  if (d.outcome === 'lose') ctx.fillStyle = 'rgba(250,250,250,0.92)'
  else {
    const grad = ctx.createLinearGradient(0, wordBase - asc, 0, wordBase)
    grad.addColorStop(0, C.text)
    grad.addColorStop(1, C.soft)
    ctx.fillStyle = grad
    ctx.shadowColor = 'rgba(124,58,237,0.85)'
    ctx.shadowBlur = win ? 60 : 30
  }
  ctx.fillText(word.text, W / 2, wordBase)
  ctx.restore()
  y = wordBase

  // ── who ──
  ctx.font = font(600, who.size, fonts.body)
  ctx.fillStyle = 'rgba(250,250,250,0.88)'
  y += 30
  for (const l of who.lines) {
    y += lh
    ctx.fillText(l, W / 2, y)
  }

  // ── arena + glove chips ──
  y += 40 + g
  const chipGap = 20
  const chipW = (IN - chipGap) / 2
  const chips = [`${d.arenaEmoji} ${d.arena}`, `${d.gloveEmoji} ${d.glove}`]
  chips.forEach((txt, i) => {
    const x = PAD + i * (chipW + chipGap)
    rr(ctx, x, y, chipW, chipH, chipH / 2)
    ctx.fillStyle = C.surface
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = C.border
    ctx.stroke()
    const f = fitLine(txt, chipW - 56, 32, 22, measureWith(500, fonts.body))
    ctx.font = font(500, f.size, fonts.body)
    ctx.fillStyle = C.text
    ctx.textBaseline = 'middle'
    ctx.fillText(f.text, x + chipW / 2, y + chipH / 2 + 1)
    ctx.textBaseline = 'alphabetic'
  })
  y += chipH

  // ── stats grid (3 × 2) ──
  y += 28 + g
  const cardW = (IN - gap * (cols - 1)) / cols
  d.stats.forEach((s, i) => {
    const cx = PAD + (i % cols) * (cardW + gap)
    const cy = y + Math.floor(i / cols) * (cardH + gap)
    drawStat(ctx, s, cx, cy, cardW, cardH, fonts, measureWith)
  })
  y += rows * (cardH + gap) - gap

  // ── rank ──
  if (d.rank) {
    y += 24 + g
    rr(ctx, PAD, y, IN, rh, 28)
    ctx.fillStyle = 'rgba(124,58,237,0.16)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(167,139,250,0.45)'
    ctx.stroke()
    const mid = y + rh / 2
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = font(400, 50, EMOJI)
    ctx.fillStyle = C.text
    ctx.fillText(d.rank.emoji, PAD + 28, mid + 3)
    // Right side first, so the label can take whatever is left.
    ctx.textAlign = 'right'
    ctx.font = font(500, 28, fonts.mono)
    ctx.fillStyle = TEXT_2
    const ptsTxt = `${d.rank.points} điểm`
    ctx.fillText(ptsTxt, W - PAD - 28, mid + 2)
    const ptsW = ctx.measureText(ptsTxt).width
    ctx.font = font(700, 46, fonts.mono)
    ctx.fillStyle = d.rank.delta.startsWith('−') ? C.text : C.soft
    ctx.fillText(d.rank.delta, W - PAD - 28 - ptsW - 22, mid + 2)
    const deltaW = ctx.measureText(d.rank.delta).width
    const labelX = PAD + 100
    const labelMax = W - PAD - 28 - ptsW - 22 - deltaW - 28 - labelX
    const label = d.rank.promoted ? `Lên hạng ${d.rank.tierName}!` : `Hạng ${d.rank.tierName}`
    const lf = fitLine(label, labelMax, 38, 24, measureWith(700, fonts.display))
    ctx.textAlign = 'left'
    ctx.font = font(700, lf.size, fonts.display)
    ctx.fillStyle = d.rank.promoted ? C.soft : C.text
    ctx.fillText(lf.text, labelX, mid + 2)
    ctx.textBaseline = 'alphabetic'
    y += rh
  }

  // ── footer: the invite + link ──
  ctx.textAlign = 'center'
  const tag = fitLine('✍️ Vẽ phép bằng tay — dám đấu với mình không?', IN, 30, 22, measureWith(500, fonts.body))
  ctx.font = font(500, tag.size, fonts.body)
  ctx.fillStyle = TEXT_2
  ctx.fillText(tag.text, W / 2, H - 98)
  const url = fitLine(d.urlLabel, IN, 30, 18, measureWith(600, fonts.mono))
  ctx.font = font(600, url.size, fonts.mono)
  ctx.fillStyle = C.soft
  ctx.fillText(url.text, W / 2, H - 56)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no-blob'))), 'image/png')
  })
}

function drawStat(
  ctx: CanvasRenderingContext2D,
  s: ShareStat,
  x: number,
  y: number,
  w: number,
  h: number,
  fonts: Fonts,
  measureWith: (weight: number, fam: string) => Measure,
) {
  rr(ctx, x, y, w, h, 28)
  ctx.fillStyle = C.surface
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = C.border
  ctx.stroke()
  const px = 26
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  // Label row: emoji + name.
  ctx.font = font(400, 26, EMOJI)
  ctx.fillStyle = C.text
  ctx.fillText(s.emoji, x + px, y + 44)
  const lab = fitLine(s.label, w - px * 2 - 40, 24, 18, measureWith(600, fonts.body))
  ctx.font = font(600, lab.size, fonts.body)
  ctx.fillStyle = TEXT_2
  ctx.fillText(lab.text, x + px + 40, y + 43)
  // Value.
  const innerW = w - px * 2
  if (s.noteBelow) {
    ctx.font = font(400, 50, EMOJI)
    ctx.fillStyle = C.text
    ctx.fillText(s.value, x + px, y + 102)
    if (s.note) {
      const n = fitLine(s.note, innerW - 66, 24, 16, measureWith(600, fonts.body))
      ctx.font = font(600, n.size, fonts.body)
      ctx.fillStyle = C.text
      ctx.textBaseline = 'middle'
      ctx.fillText(n.text, x + px + 66, y + 86)
      ctx.textBaseline = 'alphabetic'
    }
    return
  }
  const noteW = s.note ? measureWith(500, fonts.mono)(` ${s.note}`, 26) : 0
  const v = fitLine(s.value, innerW - noteW, 62, 34, measureWith(700, fonts.mono))
  ctx.font = font(700, v.size, fonts.mono)
  ctx.fillStyle = C.text
  ctx.fillText(v.text, x + px, y + 120)
  if (s.note) {
    const vw = ctx.measureText(v.text).width
    ctx.font = font(500, 26, fonts.mono)
    ctx.fillStyle = TEXT_2
    ctx.fillText(` ${s.note}`, x + px + vw, y + 120)
  }
}

function font(weight: number, size: number, fam: string) {
  return `${weight} ${size}px ${fam}`
}

// ── button + preview sheet ──────────────────────────────────

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError'
}

interface Preview {
  src: string
  blob: Blob
  name: string
  data: ShareCardData
}

export function ShareResultButton({ getData, className = '' }: { getData: () => ShareCardData | null; className?: string }) {
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const toastTimer = useRef<number | null>(null)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const say = useCallback((text: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), text })
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])
  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
  }, [])
  // Free the image when the sheet goes away.
  useEffect(() => {
    if (!preview) return
    const src = preview.src
    return () => URL.revokeObjectURL(src)
  }, [preview])

  const share = async () => {
    if (busy) return
    const data = getData()
    if (!data) return
    setBusy(true)
    try {
      const blob = await renderShareCard(data)
      const name = shareFileName(new Date())
      const file = new File([blob], name, { type: 'image/png' })
      if (typeof navigator.canShare === 'function' && typeof navigator.share === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: SHARE_GAME_TITLE, text: shareMessage(data) })
          return
        } catch (e) {
          if (isAbort(e)) return
          say('Không mở được khung chia sẻ — tải ảnh về nhé')
        }
      }
      setPreview({ src: URL.createObjectURL(blob), blob, name, data })
    } catch {
      say('⚠️ Không tạo được ảnh — thử lại nhé')
    } finally {
      setBusy(false)
    }
  }

  const close = useCallback(() => {
    setPreview(null)
    window.setTimeout(() => btnRef.current?.focus({ preventScroll: true }), 0)
  }, [])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={share}
        disabled={busy}
        aria-busy={busy}
        aria-haspopup="dialog"
        className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-accent-soft/40 bg-accent/10 px-3 text-sm font-semibold text-accent-soft active:scale-[0.98] disabled:opacity-70 ${FOCUS_RING} ${className}`}
      >
        {busy ? (
          <>
            <span aria-hidden className="inline-block h-4 w-4 rounded-full border-2 border-accent-soft/40 border-t-accent-soft motion-safe:animate-spin" />
            Đang tạo ảnh…
          </>
        ) : (
          <>
            <span aria-hidden>📤</span> Khoe kết quả
          </>
        )}
      </button>
      {mounted && preview && createPortal(<ShareSheet preview={preview} onClose={close} say={say} />, document.body)}
      {mounted &&
        createPortal(
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex justify-center px-4" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
            <div role="status" aria-live="polite" className="max-w-sm">
              {toast && (
                <p key={toast.id} className="rounded-full border border-border bg-[#0F0F1A]/95 px-4 py-2 text-center text-sm font-semibold text-white shadow-lg motion-safe:animate-msg-in">
                  {toast.text}
                </p>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

function ShareSheet({ preview, onClose, say }: { preview: Preview; onClose: () => void; say: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const firstRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    firstRef.current?.focus({ preventScroll: true })
  }, [])
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !ref.current) return
    // Keep Tab inside the sheet.
    const els = Array.from(ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'))
    if (!els.length) return
    const first = els[0]
    const last = els[els.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
  const download = () => {
    const a = document.createElement('a')
    a.href = preview.src
    a.download = preview.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    say('✅ Đã tải ảnh — gửi lên Zalo / Messenger nhé!')
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preview.data.url)
      say('🔗 Đã chép liên kết')
    } catch {
      say('Không chép được — giữ để chép: ' + preview.data.urlLabel)
    }
  }
  const word = outcomeWord(preview.data.outcome)
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center"
      style={{ padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))' }}
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={onKey}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dd-share-title"
        className="flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-3xl border border-border bg-[#0F0F1A] text-left text-white shadow-[0_0_60px_rgba(124,58,237,0.35)] motion-safe:animate-panel-in"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border py-1 pl-5 pr-1.5">
          <h2 id="dd-share-title" className="font-display text-base font-bold">📤 Khoe kết quả</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className={`grid h-11 w-11 place-items-center rounded-full text-lg text-white/80 hover:bg-white/5 ${FOCUS_RING}`}>
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: URL, nothing for next/image to optimise */}
          <img
            src={preview.src}
            alt={`Thẻ kết quả Doodle Duel 3D: ${word} — ${preview.data.oppName}, ${preview.data.arena}`}
            width={SHARE_CARD_W}
            height={SHARE_CARD_H}
            className="mx-auto block h-auto max-h-[52vh] w-auto max-w-full rounded-2xl border border-border"
          />
          <p className="mt-2 text-center text-xs text-white/70">Tải ảnh rồi gửi lên Zalo, Messenger hay story nhé!</p>
        </div>
        <div className="grid grid-cols-2 gap-2 px-5 pb-4 pt-3">
          <button
            ref={firstRef}
            type="button"
            onClick={download}
            className={`min-h-11 rounded-xl bg-accent px-3 text-sm font-bold shadow-[0_0_24px_rgba(124,58,237,0.5)] active:scale-[0.98] ${FOCUS_RING}`}
          >
            ⬇️ Tải ảnh
          </button>
          <button
            type="button"
            onClick={copy}
            className={`min-h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-semibold text-white/90 active:scale-[0.98] ${FOCUS_RING}`}
          >
            🔗 Chép liên kết
          </button>
        </div>
      </div>
    </div>
  )
}
