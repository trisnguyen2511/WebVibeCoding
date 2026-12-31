'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chip, FIELD, FOCUS, PRIMARY } from '@/components/tool-ui'
import { fitBytes, formatBytes, type Turn } from '@/lib/image-process'
import { MM, buildPdf, openPageSource, pageLayout, pdfFileName, pdfOverhead, pdfSize, squeezePages, type Paper, type PdfOptions } from '@/lib/image-pdf'
import { saveFile } from '@/lib/save-file'

const PAPERS: { value: Paper; label: string }[] = [
  { value: 'a4-portrait', label: 'A4 dọc' },
  { value: 'a4-landscape', label: 'A4 ngang' },
  { value: 'auto', label: 'A4 theo từng ảnh' },
  { value: 'fit', label: 'Vừa khít ảnh' },
]
/** Millimetres of white on each side. */
const MARGINS: { value: number; label: string }[] = [{ value: 0, label: 'Không' }, { value: 10, label: 'Hẹp' }, { value: 20, label: 'Vừa' }]
/** Longest side in pixels. 2000 px across an A4 sheet is about 170 dpi: sharp on paper, light to send. */
const SIDES: { value: number; label: string }[] = [{ value: 1200, label: 'Nhẹ' }, { value: 2000, label: 'Chuẩn' }, { value: 3000, label: 'Nét' }]
const LIMITS = [0, 1, 2, 5]
const MB = 1024 * 1024
/** "Dưới 2 MB" on a form may mean 2 000 000 bytes or 2 097 152. Aiming a little under passes both. */
const AIM = 0.95
const MAX_PAGES = 50

interface PageItem { id: number; file: File; turn: Turn }
/** A page drawn and encoded. `base` is the picture before any size limit; `bytes` is what goes in the file. */
interface Ready { key: string; base: Uint8Array<ArrayBuffer>; baseW: number; baseH: number; bytes: Uint8Array<ArrayBuffer>; w: number; h: number }

const ICON = `h-10 w-10 shrink-0 rounded-lg text-sm text-fg/70 transition-colors hover:bg-overlay/[0.06] hover:text-fg disabled:opacity-30 ${FOCUS}`
const WARN = 'text-amber-400 [[data-theme=light]_&]:text-amber-700'

export function PdfMaker({ active }: { active: boolean }) {
  const [pages, setPages] = useState<PageItem[]>([])
  const [ready, setReady] = useState<Record<number, Ready>>({})
  const [urls, setUrls] = useState<Record<number, string>>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [paper, setPaper] = useState<Paper>('a4-portrait')
  const [marginMm, setMarginMm] = useState(10)
  const [maxSide, setMaxSide] = useState(2000)
  const [quality, setQuality] = useState(80)
  const [limitMb, setLimitMb] = useState(0)
  const [name, setName] = useState('tai-lieu.pdf')
  const [progress, setProgress] = useState('')
  const [note, setNote] = useState('')
  const [made, setMade] = useState('')
  const [dragging, setDragging] = useState(false)
  const nextId = useRef(1)
  const fileRef = useRef<HTMLInputElement>(null)
  const pagesRef = useRef(pages)
  useEffect(() => { pagesRef.current = pages }, [pages])
  const cache = useRef(new Map<number, Ready>())
  const failed = useRef(new Map<number, string>())
  const shown = useRef(new Map<number, { bytes: Uint8Array; url: string }>())

  const addFiles = useCallback((files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'))
    const room = MAX_PAGES - pagesRef.current.length
    setNote(images.length < files.length ? 'Bỏ qua file không phải ảnh' : images.length > room ? `Tối đa ${MAX_PAGES} trang mỗi file` : '')
    setMade('')
    if (images.length) setPages((prev) => [...prev, ...images.slice(0, room).map((file) => ({ id: nextId.current++, file, turn: 0 as Turn }))])
  }, [])

  // Screenshots and scans go straight from the clipboard, while this tab is the one on screen.
  useEffect(() => {
    if (!active) return
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length) { e.preventDefault(); addFiles(files) }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [active, addFiles])

  // Draw every page again when pictures, turns or picture settings change. The order does not matter here,
  // so moving a page up or down costs nothing. One picture at a time: phones run out of memory otherwise.
  const signature = pages.map((p) => `${p.id}:${p.turn}`).sort().join(',')
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      const list = pagesRef.current
      if (list.length === 0) return
      const q = quality / 100
      const keyOf = (p: PageItem) => `${p.turn}|${quality}|${maxSide}`
      try {
        // 1. Each picture through a canvas to JPEG, at the quality asked.
        for (let n = 0; n < list.length; n++) {
          const p = list[n]
          const key = keyOf(p)
          if (cache.current.get(p.id)?.key === key || failed.current.get(p.id) === key) continue
          setProgress(`Đang chuẩn bị trang ${n + 1}/${list.length}…`)
          try {
            const source = await openPageSource(p.file, p.turn, maxSide)
            try {
              const base = new Uint8Array(await (await source.encode(1, q)).arrayBuffer())
              cache.current.set(p.id, { key, base, baseW: source.w, baseH: source.h, bytes: base, w: source.w, h: source.h })
              failed.current.delete(p.id)
            } finally {
              source.close()
            }
          } catch (e) {
            cache.current.delete(p.id)
            failed.current.set(p.id, key)
            const message = e instanceof Error ? e.message : 'Không xử lý được ảnh'
            setErrors((prev) => ({ ...prev, [p.id]: message }))
          }
          if (cancelled) return
        }
        // 2. A size limit for the whole file. Approach: every page starts again from its JPEG at the quality
        // asked; if together they are too heavy, squeezePages works out a cap for the heavy pages (light ones
        // are left alone, unused bytes pass to the next page) and fitBytes brings each heavy page under the
        // cap, lowering quality first and only then the dimensions.
        const good = list.filter((p) => cache.current.get(p.id)?.key === keyOf(p))
        for (const p of good) {
          const entry = cache.current.get(p.id)
          if (entry) cache.current.set(p.id, { ...entry, bytes: entry.base, w: entry.baseW, h: entry.baseH })
        }
        if (limitMb > 0 && good.length > 0) {
          const sizes = good.map((p) => cache.current.get(p.id)?.base.length ?? 0)
          await squeezePages(sizes, limitMb * MB * AIM - pdfOverhead(good.length), async (i, maxBytes) => {
            const p = good[i]
            const entry = cache.current.get(p.id)
            if (cancelled || !entry) throw new Error('cancelled')
            setProgress(`Đang nén trang ${i + 1}/${good.length}…`)
            const source = await openPageSource(p.file, p.turn, maxSide)
            try {
              const first = new Blob([entry.base], { type: 'image/jpeg' })
              const out = await fitBytes((scale, quality1) => (scale === 1 && quality1 === q ? Promise.resolve(first) : source.encode(scale, quality1)), maxBytes, q, true)
              const bytes = new Uint8Array(await out.blob.arrayBuffer())
              cache.current.set(p.id, { ...entry, bytes, w: Math.max(1, Math.round(source.w * out.scale)), h: Math.max(1, Math.round(source.h * out.scale)) })
              return bytes.length
            } finally {
              source.close()
            }
          })
        }
        if (cancelled) return
        // What is shown is the very JPEG that goes into the file.
        const nextUrls: Record<number, string> = {}
        const nextReady: Record<number, Ready> = {}
        for (const p of good) {
          const entry = cache.current.get(p.id)
          if (!entry) continue
          nextReady[p.id] = entry
          const old = shown.current.get(p.id)
          if (old && old.bytes === entry.bytes) { nextUrls[p.id] = old.url; continue }
          if (old) URL.revokeObjectURL(old.url)
          const url = URL.createObjectURL(new Blob([entry.bytes], { type: 'image/jpeg' }))
          shown.current.set(p.id, { bytes: entry.bytes, url })
          nextUrls[p.id] = url
        }
        setReady(nextReady)
        setUrls(nextUrls)
        setProgress('')
      } catch {
        if (!cancelled) setProgress('')
      }
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [signature, quality, maxSide, limitMb])

  useEffect(() => {
    const live = shown.current
    return () => live.forEach((s) => URL.revokeObjectURL(s.url))
  }, [])

  // "Đã tạo …" speaks of the file as it was made: it goes as soon as a setting would make a different one.
  useEffect(() => { setMade('') }, [paper, marginMm, quality, maxSide, limitMb])

  const change = (next: (prev: PageItem[]) => PageItem[]) => { setMade(''); setPages(next) }
  const remove = (id: number) => {
    const old = shown.current.get(id)
    if (old) URL.revokeObjectURL(old.url)
    shown.current.delete(id)
    cache.current.delete(id)
    failed.current.delete(id)
    change((prev) => prev.filter((p) => p.id !== id))
  }
  const move = (index: number, by: -1 | 1) => change((prev) => {
    const to = index + by
    if (to < 0 || to >= prev.length) return prev
    const next = prev.slice()
    ;[next[index], next[to]] = [next[to], next[index]]
    return next
  })
  const turn = (id: number) => change((prev) => prev.map((p) => (p.id === id ? { ...p, turn: ((p.turn + 90) % 360) as Turn } : p)))

  const options: PdfOptions = useMemo(() => ({ paper, margin: marginMm * MM }), [paper, marginMm])
  // A page counts once it is drawn with the settings on screen.
  const current = pages.filter((p) => ready[p.id]?.key === `${p.turn}|${quality}|${maxSide}`)
  const working = progress !== '' || pages.some((p) => !current.includes(p) && !errors[p.id])
  const pdfPages = useMemo(() => current.map((p) => ({ jpeg: ready[p.id].bytes, width: ready[p.id].w, height: ready[p.id].h })), [current, ready])
  const size = useMemo(() => pdfSize(pdfPages, options), [pdfPages, options])
  const over = limitMb > 0 && size > limitMb * MB
  const shrunk = current.some((p) => ready[p.id].bytes !== ready[p.id].base)

  const create = async () => {
    if (pdfPages.length === 0) return
    try {
      const fileName = pdfFileName(name)
      const pdf = buildPdf(pdfPages, options)
      const saved = await saveFile(new File([pdf], fileName, { type: 'application/pdf' }))
      setName(fileName)
      setMade(saved ? `Đã tạo ${fileName}: ${pdfPages.length} trang, ${formatBytes(pdf.length)}` : '')
    } catch {
      setNote('Không tạo được file PDF, hãy thử bớt trang')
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
        className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-6 text-center transition-colors ${FOCUS} ${pages.length ? 'py-5' : 'py-14'} ${dragging ? 'border-accent bg-accent/10' : 'border-border bg-surface hover:border-accent/50'}`}
      >
        <span className="text-sm font-medium text-fg">{pages.length ? 'Thêm trang' : 'Chọn ảnh, kéo thả hoặc dán (Ctrl V)'}</span>
        <span className="text-xs text-fg/60">Mỗi ảnh là một trang: hai mặt CCCD, đơn đã ký, hoá đơn… Ghép ngay trên máy bạn, không tải lên đâu cả.</span>
      </button>
      {note && <p role="status" className="text-xs text-fg/70">{note}</p>}

      {pages.length > 0 && (
        <>
          <ol aria-label="Các trang" className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
            {pages.map((p, index) => {
              const r = current.includes(p) ? ready[p.id] : undefined
              const l = r && pageLayout(r.w, r.h, options)
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                  <span className="w-5 shrink-0 text-center font-mono text-xs text-fg/60">{index + 1}</span>
                  {/* The sheet as it will come out: paper, margins and the picture on it. */}
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center">
                    {r && l && urls[p.id] ? (
                      <span className={`relative block overflow-hidden border border-border bg-white shadow-sm ${l.pageW > l.pageH ? 'w-full' : 'h-full'}`} style={{ aspectRatio: `${l.pageW} / ${l.pageH}` }}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- local blob, nothing to optimize */}
                        <img src={urls[p.id]} alt="" className="absolute" style={{ left: `${(l.x / l.pageW) * 100}%`, bottom: `${(l.y / l.pageH) * 100}%`, width: `${(l.w / l.pageW) * 100}%`, height: `${(l.h / l.pageH) * 100}%` }} />
                      </span>
                    ) : <span className={`h-full w-12 rounded bg-background ${errors[p.id] ? '' : 'motion-safe:animate-pulse'}`} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{p.file.name || `Ảnh dán ${p.id}`}</p>
                    {errors[p.id] && !r ? <p className="mt-0.5 text-xs text-red-500">{errors[p.id]}, trang này bị bỏ qua</p> : r ? (
                      <p className="mt-0.5 font-mono text-xs leading-relaxed text-fg/60">
                        {r.w}×{r.h} · {formatBytes(r.bytes.length)}
                        {r.bytes !== r.base && <span className="font-sans"> · đã nén thêm</span>}
                      </p>
                    ) : <p className="mt-0.5 text-xs text-fg/60">Đang chuẩn bị…</p>}
                  </div>
                  <div className="flex w-full justify-end gap-1 sm:w-auto">
                    <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Đưa trang ${index + 1} lên trước`} className={ICON}>↑</button>
                    <button type="button" onClick={() => move(index, 1)} disabled={index === pages.length - 1} aria-label={`Đưa trang ${index + 1} ra sau`} className={ICON}>↓</button>
                    <button type="button" onClick={() => turn(p.id)} aria-label={`Xoay trang ${index + 1} 90 độ`} className={`${ICON} w-auto px-2.5 text-xs`}>↻ Xoay 90°</button>
                    <button type="button" onClick={() => remove(p.id)} aria-label={`Bỏ trang ${index + 1}`} className={ICON}>✕</button>
                  </div>
                </li>
              )
            })}
          </ol>

          <section aria-label="Tuỳ chọn PDF" className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <fieldset>
              <legend className="mb-2 text-xs text-fg/70">Khổ giấy</legend>
              <div className="flex flex-wrap gap-2">
                {PAPERS.map((o) => <Chip key={o.value} on={paper === o.value} onClick={() => setPaper(o.value)}>{o.label}</Chip>)}
              </div>
              <p className="mt-2 text-xs text-fg/60">
                {paper === 'auto' ? 'Ảnh ngang nằm trên trang ngang, ảnh dọc trên trang dọc.' : paper === 'fit' ? 'Trang có đúng hình dạng của ảnh, không viền trắng.' : 'Ảnh được đặt giữa trang, giữ nguyên tỉ lệ.'}
              </p>
            </fieldset>
            <fieldset disabled={paper === 'fit'} className="disabled:opacity-40">
              <legend className="mb-2 text-xs text-fg/70">Lề</legend>
              <div className="flex flex-wrap gap-2">
                {MARGINS.map((o) => <Chip key={o.value} on={paper !== 'fit' && marginMm === o.value} onClick={() => setMarginMm(o.value)}>{o.label}{o.value > 0 && <span className="font-mono text-xs"> {o.value} mm</span>}</Chip>)}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-xs text-fg/70">Độ nét ảnh, tính theo cạnh dài</legend>
              <div className="flex flex-wrap gap-2">
                {SIDES.map((o) => <Chip key={o.value} on={maxSide === o.value} onClick={() => setMaxSide(o.value)}>{o.label} <span className="font-mono text-xs">{o.value} px</span></Chip>)}
              </div>
              <p className="mt-2 text-xs text-fg/60">Ảnh chụp bằng điện thoại lớn hơn mức này được thu nhỏ lại, để mỗi trang không nặng vài MB.</p>
            </fieldset>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label htmlFor="pdf-quality" className="text-fg/70">Chất lượng ảnh</label>
                <span className="font-mono text-accent-soft">{quality}%</span>
              </div>
              <input id="pdf-quality" type="range" min={10} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="h-8 w-full accent-accent" />
            </div>
            <fieldset>
              <legend className="mb-2 text-xs text-fg/70">Giới hạn dung lượng file</legend>
              <div className="flex flex-wrap items-center gap-2">
                {LIMITS.map((mb) => <Chip key={mb} on={limitMb === mb} onClick={() => setLimitMb(mb)}>{mb === 0 ? 'Không giới hạn' : <span className="font-mono">{mb} MB</span>}</Chip>)}
                <label className="flex items-center gap-2 text-xs text-fg/70">
                  <input
                    type="number" min={0.1} max={100} step={0.1} inputMode="decimal" placeholder="Tự nhập"
                    value={LIMITS.includes(limitMb) ? '' : limitMb}
                    onChange={(e) => setLimitMb(Math.min(100, Math.max(0, Math.round((Number(e.target.value) || 0) * 100) / 100)))}
                    aria-label="Giới hạn dung lượng file, tính bằng MB"
                    className="h-10 w-28 rounded-lg border border-border bg-background px-3 font-mono text-xs text-fg outline-none placeholder:text-fg/45 focus:border-accent"
                  />
                  MB
                </label>
              </div>
              {limitMb > 0 && <p className="mt-2 text-xs text-fg/60">Khi file nặng hơn mức này, từng ảnh được giảm chất lượng trước, vẫn nặng thì thu nhỏ dần cho đến khi vừa.</p>}
            </fieldset>
          </section>

          <section aria-label="Tạo PDF" className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <p role="status" className="text-sm text-fg/70">
              {working ? (progress || 'Đang chuẩn bị…') : pdfPages.length === 0 ? 'Không có ảnh nào dùng được' : (
                <><span className="font-mono text-fg">{pdfPages.length}</span> trang · file nặng <span className="font-mono text-fg">{formatBytes(size)}</span>{shrunk && !over && ', đã nén cho vừa giới hạn'}</>
              )}
            </p>
            {!working && over && (
              <p role="alert" className={`text-xs ${WARN}`}>
                Chưa xuống được dưới <span className="font-mono">{limitMb} MB</span>: file vẫn nặng <span className="font-mono">{formatBytes(size)}</span>. Hãy bớt trang, chọn độ nét thấp hơn hoặc nới giới hạn.
              </p>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <label className="block min-w-0 flex-1 basis-48">
                <span className="mb-1.5 block text-xs text-fg/70">Tên file</span>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setName(pdfFileName(name))} maxLength={130} spellCheck={false} autoComplete="off" className={`${FIELD} font-mono`} />
              </label>
              <button type="button" onClick={create} disabled={working || pdfPages.length === 0} className={`${PRIMARY} w-full sm:w-auto`}>Tạo PDF</button>
            </div>
            {made && <p role="status" className="text-sm text-green-400 [[data-theme=light]_&]:text-green-700">{made}</p>}
            <p className="text-xs text-fg/60">Ảnh trong PDF không còn thông tin vị trí chụp hay máy chụp, vùng trong suốt thành nền trắng. Không có gì được tải lên hay lưu lại.</p>
          </section>
        </>
      )}
    </>
  )
}
