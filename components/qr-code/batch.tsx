'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { StylePanel, pngBlob, useCanvasSize, withLabel } from '@/components/qr-code/style'
import { Chip, FIELD, PRIMARY, QUIET, SECONDARY } from '@/components/tool-ui'
import { MAX_BATCH, batchLines, byteLength, colorOf, fileSlug, fitLevel, type QrStyle } from '@/lib/qr-code'
import { saveFile } from '@/lib/save-file'

// Only while printing: the sheet of codes is the page, everything else is put away. Paper is white whatever the theme.
const PRINT_CSS = `
.qr-print-root { display: none; }
@media print {
  html.qr-print-page, html.qr-print-page body { background: #fff !important; }
  html.qr-print-page body > :not(.qr-print-root) { display: none !important; }
  html.qr-print-page .qr-print-root { display: grid; gap: 8mm 6mm; color: #000; background: #fff; }
  .qr-print-root figure { margin: 0; text-align: center; break-inside: avoid; }
  .qr-print-root svg { display: block; width: 100%; height: auto; }
  .qr-print-root figcaption { margin-top: 2mm; font: 600 10pt/1.3 Inter, system-ui, sans-serif; overflow-wrap: anywhere; }
}`

const EXAMPLE = 'https://quan.vn/ban/1\nhttps://quan.vn/ban/2\nhttps://quan.vn/ban/3'

/** One code per pasted line: a grid on screen, a ZIP of pictures, or one printed sheet. */
export function Batch({ style, onStyle }: { style: QrStyle; onStyle: (s: QrStyle) => void }) {
  const [text, setText] = useState('')
  const [captions, setCaptions] = useState(true)
  const [columns, setColumns] = useState(3)
  const [tuning, setTuning] = useState(false)
  const [note, setNote] = useState('')
  /** The picture being drawn for the ZIP: one big canvas at a time, so sixty codes never sit in memory at once. */
  const [job, setJob] = useState<{ at: number; lines: string[]; files: { name: string; blob: Blob }[] } | null>(null)
  const [printing, setPrinting] = useState(false)
  const big = useRef<HTMLCanvasElement>(null)
  const canvasSize = useCanvasSize(style.size)

  const lines = useMemo(() => batchLines(text), [text])
  const typed = useMemo(() => text.split('\n').filter((l) => l.trim()).length, [text])
  const color = colorOf(style)
  const margin = style.margin ? 3 : 0
  const levelOf = (line: string) => fitLevel(style.level, byteLength(line)) ?? 'L'

  // Draws the next picture, or packs them all once the last one is done.
  useEffect(() => {
    if (!job) return
    let live = true
    const step = async () => {
      if (job.at < job.lines.length) {
        const line = job.lines[job.at]
        const blob = big.current ? await pngBlob(withLabel(big.current, color, captions ? line : '')) : null
        if (!live) return
        if (!blob) { setJob(null); setNote('Không vẽ được ảnh. Thử chọn kích thước nhỏ hơn.'); return }
        const name = `${String(job.at + 1).padStart(2, '0')}-${fileSlug(line)}.png`
        setJob({ ...job, at: job.at + 1, files: [...job.files, { name, blob }] })
        return
      }
      try {
        const { default: JSZip } = await import('jszip')
        const zip = new JSZip()
        job.files.forEach((f) => zip.file(f.name, f.blob))
        const packed = await zip.generateAsync({ type: 'blob' })
        if (!live) return
        await saveFile(new File([packed], 'ma-qr.zip', { type: 'application/zip' }))
        setNote(`Đã lưu ${job.files.length} ảnh trong ma-qr.zip.`)
      } catch {
        if (live) setNote('Không tạo được file ZIP. Hãy thử lại.')
      }
      if (live) setJob(null)
    }
    void step()
    return () => { live = false }
    // The job carries everything a step needs; colour and captions do not change while it runs (the buttons are off).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job])

  useEffect(() => {
    const sheet = document.createElement('style')
    sheet.textContent = PRINT_CSS
    document.head.appendChild(sheet)
    return () => sheet.remove()
  }, [])

  // The sheet is rendered first, then the print dialog opens; it is taken away when the dialog closes.
  useEffect(() => {
    if (!printing) return
    const root = document.documentElement
    const done = () => { root.classList.remove('qr-print-page'); setPrinting(false) }
    root.classList.add('qr-print-page')
    window.addEventListener('afterprint', done)
    const timer = setTimeout(() => window.print(), 50)
    return () => { clearTimeout(timer); window.removeEventListener('afterprint', done); root.classList.remove('qr-print-page') }
  }, [printing])

  const busy = job !== null
  const figure = (line: string, i: number) => (
    <figure key={i} className="min-w-0">
      <div className="rounded-xl p-1" style={{ backgroundColor: color.bg }}>
        <QRCodeSVG value={line} level={levelOf(line)} marginSize={margin} bgColor={color.bg} fgColor={color.fg} className="block h-auto w-full" role="img" aria-label={`Mã QR ${i + 1}`} />
      </div>
      {captions && <figcaption className="mt-1.5 line-clamp-2 text-center font-mono text-xs text-fg/70 [overflow-wrap:anywhere]">{line}</figcaption>}
    </figure>
  )

  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
      <section className="order-2 min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5 md:order-1" aria-label="Các mã đã tạo">
        {lines.length === 0 ? (
          <p className="flex min-h-[180px] items-center justify-center text-center text-sm text-fg/60">Mỗi dòng bạn dán sẽ thành một mã ở đây.</p>
        ) : (
          <div data-testid="qr-batch-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3">{lines.map(figure)}</div>
        )}
      </section>

      <section className="order-1 min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5 md:sticky md:top-20 md:order-2">
        <label className="block">
          <span className="mb-1.5 flex items-baseline justify-between gap-2 text-xs text-fg/70">
            Mỗi dòng một mã
            <span className="font-mono text-fg/60">{lines.length}/{MAX_BATCH}</span>
          </span>
          <textarea value={text} onChange={(e) => { setText(e.target.value); setNote('') }} rows={7} placeholder={EXAMPLE} spellCheck={false} autoCapitalize="none" className={`${FIELD} resize-y py-3 font-mono`} />
        </label>
        <p className="mt-1.5 text-xs text-fg/60">
          {typed > lines.length
            ? `Dùng ${lines.length} trong ${typed} dòng: dòng trùng nhau chỉ lấy một, tối đa ${MAX_BATCH} mã.`
            : 'Link bàn ăn, mã vé, tên khách mời… Dòng trống và dòng trùng được bỏ qua.'}
          {!text && <button type="button" onClick={() => setText(EXAMPLE)} className={`${QUIET} -my-2 ml-1 text-accent-soft`}>Thử ví dụ</button>}
        </p>

        <label className="mt-2 flex min-h-[44px] items-center gap-3 text-sm text-fg/80">
          <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} disabled={busy} className="h-5 w-5 accent-accent" />
          Ghi nội dung dưới mỗi mã
        </label>

        <button
          type="button"
          disabled={lines.length === 0 || busy}
          onClick={() => { setNote(''); setJob({ at: 0, lines, files: [] }) }}
          className={`mt-2 w-full ${PRIMARY}`}
        >
          {busy ? `Đang vẽ ${Math.min(job.at + 1, job.lines.length)}/${job.lines.length}…` : lines.length > 0 ? `Lưu ${lines.length} ảnh PNG (ZIP)` : 'Lưu ảnh PNG (ZIP)'}
        </button>
        <button type="button" disabled={lines.length === 0 || busy} onClick={() => setPrinting(true)} className={`mt-2 w-full ${SECONDARY}`}>In tất cả trên một trang</button>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="whitespace-nowrap text-xs text-fg/70">Số cột khi in</span>
          <div className="flex shrink-0 gap-1.5" role="group" aria-label="Số cột khi in">
            {[2, 3, 4].map((n) => <Chip key={n} on={columns === n} onClick={() => setColumns(n)}>{n}</Chip>)}
          </div>
        </div>
        {note && <p role="status" className="mt-2 text-xs text-fg/70">{note}</p>}

        <div className="mt-3 border-t border-border pt-2">
          <button type="button" onClick={() => setTuning((v) => !v)} aria-expanded={tuning} className={`flex w-full items-center justify-between gap-2 ${QUIET} -mx-1 text-sm`}>
            <span className="shrink-0 whitespace-nowrap">🎨 Tuỳ chỉnh mã</span>
            <span className="min-w-0 truncate font-mono text-xs text-fg/60">{color.name} {tuning ? '▴' : '▾'}</span>
          </button>
          {tuning && <div className="mt-3"><StylePanel style={style} onChange={onStyle} /></div>}
        </div>
      </section>

      {/* Off screen: the full-size picture the ZIP is being filled with */}
      {job && job.at < job.lines.length && (
        <div hidden>
          <QRCodeCanvas key={job.at} ref={big} value={job.lines[job.at]} size={canvasSize} level={levelOf(job.lines[job.at])} marginSize={margin} bgColor={color.bg} fgColor={color.fg} />
        </div>
      )}

      {printing && createPortal(
        <div className="qr-print-root" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
          {lines.map((line, i) => (
            <figure key={i}>
              <QRCodeSVG value={line} level={levelOf(line)} marginSize={margin} bgColor={color.bg} fgColor={color.fg} />
              {captions && <figcaption>{line}</figcaption>}
            </figure>
          ))}
        </div>,
        document.body,
      )}
    </div>
  )
}
