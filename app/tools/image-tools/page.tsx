'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Switch } from '@/components/tool-ui'
import { PdfMaker } from '@/components/image-tools/pdf-maker'
import { formatBytes, processImage, uniqueNames, type FormatChoice, type ProcessedImage, type Turn } from '@/lib/image-process'

const FORMATS: { value: FormatChoice; label: string }[] = [
  { value: 'keep', label: 'Giữ nguyên' },
  { value: 'image/jpeg', label: 'JPEG' },
  { value: 'image/webp', label: 'WebP' },
  { value: 'image/png', label: 'PNG' },
]
const SIZES = [0, 2560, 1920, 1280, 800]
/** Width ÷ height, cut from the middle of the picture. */
const RATIOS: { value: number; label: string }[] = [
  { value: 0, label: 'Gốc' }, { value: 1, label: '1:1' }, { value: 4 / 5, label: '4:5' }, { value: 3 / 4, label: '3:4' },
  { value: 4 / 3, label: '4:3' }, { value: 16 / 9, label: '16:9' }, { value: 9 / 16, label: '9:16' },
]
/** Heaviest file allowed, in KB: the limits upload forms usually set. */
const WEIGHTS = [0, 100, 200, 500, 1024, 2048]
const MAX_FILES = 50

interface Item {
  id: number
  file: File
  result?: ProcessedImage & { url: string }
  error?: string
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70'
const pill = (on: boolean) =>
  `min-h-[40px] rounded-lg border px-3.5 text-xs font-medium transition-colors ${FOCUS} ${on ? 'border-accent bg-accent/15 text-accent-soft' : 'border-border bg-background text-fg/70 hover:text-fg'}`

function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}

type Mode = 'edit' | 'pdf'
const MODES = [['edit', 'Xử lý ảnh'], ['pdf', 'Ghép thành PDF']] as const

export default function ImageToolsPage() {
  const [mode, setMode] = useState<Mode>('edit')
  // The PDF side is only built once someone opens it; after that both keep their pictures while you switch.
  const [pdfOpened, setPdfOpened] = useState(false)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('mode') === 'pdf') { setMode('pdf'); setPdfOpened(true) }
  }, [])
  return (
    <ToolShell name="Image Tools" icon="🖼️" description="Nén, đổi cỡ, cắt, xoay, đổi định dạng ảnh và ghép ảnh thành PDF ngay trên máy">
      <div className="mx-auto max-w-2xl space-y-4">
        <Switch label="Chế độ" value={mode} options={MODES} onChange={(m) => { setMode(m); if (m === 'pdf') setPdfOpened(true) }} />
        <div hidden={mode !== 'edit'} className="space-y-4"><Editor active={mode === 'edit'} /></div>
        {pdfOpened && <div hidden={mode !== 'pdf'} className="space-y-4"><PdfMaker active={mode === 'pdf'} /></div>}
      </div>
    </ToolShell>
  )
}

function Editor({ active }: { active: boolean }) {
  const [items, setItems] = useState<Item[]>([])
  const [format, setFormat] = useState<FormatChoice>('keep')
  const [quality, setQuality] = useState(80)
  const [maxSide, setMaxSide] = useState(0)
  const [ratio, setRatio] = useState(0)
  const [turn, setTurn] = useState<Turn>(0)
  const [maxKb, setMaxKb] = useState(0)
  const [strip, setStrip] = useState(false)
  const [busy, setBusy] = useState(false)
  const [zipping, setZipping] = useState(false)
  const [note, setNote] = useState('')
  const [dragging, setDragging] = useState(false)
  const nextId = useRef(1)
  const fileRef = useRef<HTMLInputElement>(null)
  const itemsRef = useRef(items)
  useEffect(() => { itemsRef.current = items }, [items])

  const addFiles = useCallback((files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'))
    const room = MAX_FILES - itemsRef.current.length
    setNote(images.length < files.length ? 'Bỏ qua file không phải ảnh' : images.length > room ? `Tối đa ${MAX_FILES} ảnh mỗi lần` : '')
    if (images.length) setItems((prev) => [...prev, ...images.slice(0, room).map((file) => ({ id: nextId.current++, file }))])
  }, [])

  // Screenshots go straight from the clipboard.
  useEffect(() => {
    if (!active) return
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length) { e.preventDefault(); addFiles(files) }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [active, addFiles])

  // (Re)process whenever the files or options change. One at a time: phones
  // run out of memory decoding several large photos at once.
  const ids = items.map((i) => i.id).join(',')
  const doneWith = useRef(new Map<number, string>())
  useEffect(() => {
    const options = `${format}|${quality}|${maxSide}|${ratio}|${turn}|${maxKb}|${strip}`
    let cancelled = false
    const timer = setTimeout(async () => {
      const todo = itemsRef.current.filter((i) => doneWith.current.get(i.id) !== options)
      if (todo.length === 0) return
      setBusy(true)
      for (const { id, file } of todo) {
        let patch: Partial<Item>
        try {
          const r = await processImage(file, { format, quality: quality / 100, maxSide, ratio, turn, maxBytes: maxKb * 1024, strip })
          if (cancelled) return
          patch = { result: { ...r, url: URL.createObjectURL(r.blob) }, error: undefined }
        } catch (e) {
          if (cancelled) return
          patch = { result: undefined, error: e instanceof Error ? e.message : 'Không xử lý được ảnh' }
        }
        const old = itemsRef.current.find((i) => i.id === id)?.result
        if (old) URL.revokeObjectURL(old.url)
        doneWith.current.set(id, options)
        setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
      }
      setBusy(false)
    }, 250)
    return () => { cancelled = true; clearTimeout(timer); setBusy(false) }
  }, [ids, format, quality, maxSide, ratio, turn, maxKb, strip])

  useEffect(() => () => itemsRef.current.forEach((i) => i.result && URL.revokeObjectURL(i.result.url)), [])

  const remove = (target: Item) => {
    if (target.result) URL.revokeObjectURL(target.result.url)
    setItems((prev) => prev.filter((i) => i.id !== target.id))
  }

  const ready = items.filter((i): i is Item & { result: NonNullable<Item['result']> } => !!i.result)
  const before = ready.reduce((s, i) => s + i.file.size, 0)
  const after = ready.reduce((s, i) => s + i.result.blob.size, 0)
  const lossless = format === 'image/png' || (format === 'keep' && items.length > 0 && items.every((i) => !/jpeg|webp/.test(i.file.type)))

  const downloadAll = async () => {
    if (ready.length === 1) { download(ready[0].result.url, ready[0].result.name); return }
    setZipping(true)
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const names = uniqueNames(ready.map((i) => i.result.name))
      ready.forEach((i, k) => zip.file(names[k], i.result.blob))
      const url = URL.createObjectURL(await zip.generateAsync({ type: 'blob' }))
      download(url, 'images.zip')
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setNote('Không tạo được file ZIP, hãy tải từng ảnh')
    } finally {
      setZipping(false)
    }
  }

  return (
    <>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)) }}
          className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-6 text-center transition-colors ${FOCUS} ${items.length ? 'py-5' : 'py-14'} ${dragging ? 'border-accent bg-accent/10' : 'border-border bg-surface hover:border-accent/50'}`}
        >
          <span className="text-sm font-medium text-fg">{items.length ? 'Thêm ảnh' : 'Chọn ảnh, kéo thả hoặc dán (Ctrl V)'}</span>
          <span className="text-xs text-fg/60">Nhiều ảnh cùng lúc. Xử lý ngay trên máy bạn, không tải lên đâu cả.</span>
        </button>
        {note && <p role="status" className="text-xs text-fg/70">{note}</p>}

        {items.length > 0 && (
          <>
            <section aria-label="Tuỳ chọn" className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
              <fieldset>
                <legend className="mb-2 text-xs text-fg/70">Định dạng</legend>
                <div className="flex flex-wrap gap-2">
                  {FORMATS.map((f) => <button key={f.value} type="button" aria-pressed={format === f.value} onClick={() => setFormat(f.value)} className={pill(format === f.value)}>{f.label}</button>)}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-xs text-fg/70">Cạnh dài tối đa</legend>
                <div className="flex flex-wrap items-center gap-2">
                  {SIZES.map((s) => <button key={s} type="button" aria-pressed={maxSide === s} onClick={() => setMaxSide(s)} className={`${pill(maxSide === s)} ${s ? 'font-mono' : ''}`}>{s || 'Gốc'}</button>)}
                  <label className="flex items-center gap-2 text-xs text-fg/70">
                    <input
                      type="number" min={1} max={16000} inputMode="numeric" placeholder="Tự nhập"
                      value={SIZES.includes(maxSide) ? '' : maxSide}
                      onChange={(e) => setMaxSide(Math.min(16000, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
                      aria-label="Cạnh dài tối đa, tính bằng px"
                      className="h-10 w-28 rounded-lg border border-border bg-background px-3 font-mono text-xs text-fg outline-none placeholder:text-fg/45 focus:border-accent"
                    />
                    px
                  </label>
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-xs text-fg/70">Cắt theo tỉ lệ, lấy phần giữa ảnh</legend>
                <div className="flex flex-wrap gap-2">
                  {RATIOS.map((r) => <button key={r.label} type="button" aria-pressed={ratio === r.value} onClick={() => setRatio(r.value)} className={`${pill(ratio === r.value)} ${r.value ? 'font-mono' : ''}`}>{r.label}</button>)}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-xs text-fg/70">Xoay</legend>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setTurn(((turn + 270) % 360) as Turn)} aria-label="Xoay trái 90 độ" className={pill(false)}>↺ Trái</button>
                  <button type="button" onClick={() => setTurn(((turn + 90) % 360) as Turn)} aria-label="Xoay phải 90 độ" className={pill(false)}>↻ Phải</button>
                  <span role="status" className="font-mono text-xs text-fg/70">{turn ? `đang xoay ${turn}°` : 'chưa xoay'}</span>
                  {turn !== 0 && <button type="button" onClick={() => setTurn(0)} className={`min-h-[40px] rounded-lg px-2 text-xs text-fg/70 hover:text-fg ${FOCUS}`}>Trả về</button>}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-xs text-fg/70">Dung lượng tối đa mỗi ảnh</legend>
                <div className="flex flex-wrap items-center gap-2">
                  {WEIGHTS.map((kb) => <button key={kb} type="button" aria-pressed={maxKb === kb} onClick={() => setMaxKb(kb)} className={`${pill(maxKb === kb)} ${kb ? 'font-mono' : ''}`}>{kb === 0 ? 'Không giới hạn' : kb < 1024 ? `${kb} KB` : `${kb / 1024} MB`}</button>)}
                  <label className="flex items-center gap-2 text-xs text-fg/70">
                    <input
                      type="number" min={10} max={51200} inputMode="numeric" placeholder="Tự nhập"
                      value={WEIGHTS.includes(maxKb) ? '' : maxKb}
                      onChange={(e) => setMaxKb(Math.min(51200, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
                      aria-label="Dung lượng tối đa, tính bằng KB"
                      className="h-10 w-28 rounded-lg border border-border bg-background px-3 font-mono text-xs text-fg outline-none placeholder:text-fg/45 focus:border-accent"
                    />
                    KB
                  </label>
                </div>
                {maxKb > 0 && <p className="mt-2 text-xs text-fg/60">Ảnh nặng hơn mức này sẽ được giảm chất lượng trước, vẫn nặng thì thu nhỏ dần. Ảnh PNG quá nặng được đổi sang JPEG.</p>}
              </fieldset>
              <div>
                <button type="button" aria-pressed={strip} onClick={() => setStrip(!strip)} className={pill(strip)}>{strip ? '✓ ' : ''}Xoá thông tin trong ảnh: vị trí chụp, máy chụp</button>
                <p className="mt-2 text-xs text-fg/60">{strip ? 'Mọi ảnh đều được lưu lại từ đầu, không còn dữ liệu EXIF.' : 'Ảnh đã tối ưu sẵn được giữ nguyên bản gốc, kể cả thông tin nơi chụp.'}</p>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="img-quality" className="text-fg/70">Chất lượng</label>
                  <span className="font-mono text-accent-soft">{lossless ? 'không nén mất dữ liệu' : `${quality}%`}</span>
                </div>
                <input id="img-quality" type="range" min={10} max={100} value={quality} disabled={lossless} onChange={(e) => setQuality(Number(e.target.value))} className="h-8 w-full accent-accent disabled:opacity-40" />
                {lossless && <p className="text-xs text-fg/60">PNG không có mức chất lượng. Chọn JPEG hoặc WebP để file nhẹ hơn nhiều.</p>}
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-sm text-fg/70">
                {busy || items.some((i) => !i.result && !i.error) ? 'Đang xử lý…' : ready.length === 0 ? 'Không có ảnh nào xử lý được' : (
                  <><span className="font-mono text-fg">{formatBytes(before)}</span> còn <span className="font-mono text-fg">{formatBytes(after)}</span>{after < before && <span className="font-mono text-accent-soft"> (−{Math.round((1 - after / before) * 100)}%)</span>}</>
                )}
              </p>
              <button type="button" onClick={downloadAll} disabled={busy || zipping || ready.length === 0} className={`min-h-[44px] rounded-xl bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent/85 disabled:opacity-40 ${FOCUS}`}>
                {zipping ? 'Đang gói…' : ready.length > 1 ? `Tải ${ready.length} ảnh (ZIP)` : 'Tải ảnh'}
              </button>
            </div>

            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 p-3">
                  {i.result ? (
                    <a href={i.result.url} target="_blank" rel="noopener noreferrer" aria-label={`Xem ${i.result.name}`} className={`shrink-0 rounded-lg ${FOCUS}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local blob, nothing to optimize */}
                      <img src={i.result.url} alt="" className="h-14 w-14 rounded-lg bg-background object-cover" />
                    </a>
                  ) : <span className={`h-14 w-14 shrink-0 rounded-lg bg-background ${i.error ? '' : 'motion-safe:animate-pulse'}`} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{i.result?.name ?? i.file.name}</p>
                    {i.error ? <p className="mt-0.5 text-xs text-red-500">{i.error}</p> : i.result && (
                      <p className="mt-0.5 font-mono text-xs leading-relaxed text-fg/60">
                        {i.result.w}×{i.result.h} · {formatBytes(i.result.blob.size)}
                        {i.result.overLimit && <span className="font-sans text-amber-400 [[data-theme=light]_&]:text-amber-700"> · chưa xuống được dưới mức đã chọn</span>}
                        {i.result.keptOriginal ? <span className="font-sans"> · đã tối ưu sẵn, giữ bản gốc</span> : i.result.blob.size < i.file.size && <span className="text-accent-soft"> −{Math.round((1 - i.result.blob.size / i.file.size) * 100)}%</span>}
                      </p>
                    )}
                  </div>
                  {i.result && items.length > 1 && <button type="button" onClick={() => download(i.result!.url, i.result!.name)} aria-label={`Tải ${i.result.name}`} className={`min-h-[40px] shrink-0 rounded-lg px-2.5 text-xs text-fg/70 hover:text-fg ${FOCUS}`}>Tải</button>}
                  <button type="button" onClick={() => remove(i)} aria-label={`Bỏ ${i.file.name}`} className={`h-10 w-10 shrink-0 rounded-lg text-xs text-fg/60 hover:text-fg ${FOCUS}`}>✕</button>
                </li>
              ))}
            </ul>
          </>
        )}
    </>
  )
}
