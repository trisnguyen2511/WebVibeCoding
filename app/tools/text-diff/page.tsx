'use client'
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { DiffView } from '@/components/diff-view'
import { Chip, FOCUS, QUIET, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { changeRuns, diffStats, diffText, looksBinary, toLines, unifiedPatch, type DiffOptions } from '@/lib/diff'
import { saveFile } from '@/lib/save-file'

const MAX_FILE = 5 * 1024 * 1024
const GOOD = 'text-green-400 [[data-theme=light]_&]:text-green-700'
const BAD = 'text-red-400 [[data-theme=light]_&]:text-red-700'
const num = (n: number) => n.toLocaleString('vi-VN')
const LAST_BREAK = /\r?\n$|\r$/
const UNSAFE_IN_NAME = new RegExp('[^\\p{L}\\p{N}._-]+', 'gu')

interface Side {
  text: string
  name: string
}

const EMPTY: Side = { text: '', name: '' }

function countLines(text: string): number {
  if (!text) return 0
  let n = text.endsWith('\n') ? 0 : 1
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) n++
  return n
}

function Editor({ label, side, onChange, onError }: { label: string; side: Side; onChange: (s: Side) => void; onError: (message: string) => void }) {
  const [over, setOver] = useState(false)
  const lower = label.toLowerCase()

  async function open(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_FILE) return onError(`${file.name} lớn hơn 5 MB — hãy cắt bớt phần cần so.`)
    const text = await file.text().catch(() => null)
    if (text === null || looksBinary(text)) return onError(`${file.name} không phải file văn bản (ảnh, PDF, file nén… không so được).`)
    onError('')
    onChange({ text, name: file.name })
  }

  function drop(e: DragEvent) {
    setOver(false)
    if (!e.dataTransfer.files.length) return // dragged text: let the box take it
    e.preventDefault()
    void open(e.dataTransfer.files[0])
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText()
      if (!text) return onError('Clipboard đang trống.')
      onError('')
      onChange({ text, name: '' })
    } catch {
      onError('Trình duyệt không cho đọc clipboard — hãy chạm vào ô rồi dán bằng tay.')
    }
  }

  return (
    <div className="min-w-0">
      <div className="mb-1 flex min-h-[40px] items-center justify-between gap-1">
        <h2 className="min-w-0 truncate text-sm font-medium text-fg">{label}{side.name && <span className="font-mono text-xs font-normal text-fg/60"> · {side.name}</span>}</h2>
        <div className="flex shrink-0 items-center">
          {side.text && <button type="button" onClick={() => onChange(EMPTY)} aria-label={`Xoá ${lower}`} className={QUIET}>Xoá</button>}
          <button type="button" onClick={() => void paste()} aria-label={`Dán vào ${lower}`} className={QUIET}>Dán</button>
          <label className={`flex cursor-pointer items-center focus-within:ring-2 focus-within:ring-accent/70 ${QUIET}`}>
            Mở file
            <input type="file" className="sr-only" aria-label={`Mở file cho ${lower}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void open(f) }} />
          </label>
        </div>
      </div>
      <textarea
        value={side.text}
        onChange={(e) => onChange({ text: e.target.value, name: side.name })}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        aria-label={label}
        placeholder="Dán nội dung hoặc thả file vào đây"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={`block h-44 w-full resize-y rounded-xl border bg-surface p-3 font-mono text-xs leading-5 text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent md:h-64 ${over ? 'border-accent' : 'border-border'}`}
      />
      <p className="mt-1 h-4 text-right font-mono text-[11px] leading-4 text-fg/50">{side.text ? `${num(countLines(side.text))} dòng` : ''}</p>
    </div>
  )
}

const ARROW = `flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg/70 transition-colors hover:bg-overlay/[0.06] hover:text-fg disabled:opacity-40 ${FOCUS}`

function Arrow({ up = false }: { up?: boolean }) {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d={up ? 'M12 19V5M5 12l7-7 7 7' : 'M12 5v14M5 12l7 7 7-7'} />
    </svg>
  )
}

interface ResultProps {
  textA: string
  textB: string
  nameA: string
  nameB: string
  options: Required<DiffOptions>
}

/** Everything below the two boxes. Kept apart so a keystroke redraws the box being typed in, not thousands of lines. */
const Result = memo(function Result({ textA, textB, nameA, nameB, options }: ResultProps) {
  const { ignoreCase, ignoreSpace, ignoreBlank, sortLines } = options
  const rows = useMemo(() => {
    if (!textA || !textB) return null
    // When both texts end with a line break, the empty "line" after it is not a line to count or show.
    const cut = LAST_BREAK.test(textA) && LAST_BREAK.test(textB)
    const lines = (text: string) => toLines(cut ? text.replace(LAST_BREAK, '') : text)
    return diffText(lines(textA), lines(textB), { ignoreCase, ignoreSpace, ignoreBlank, sortLines })
  }, [textA, textB, ignoreCase, ignoreSpace, ignoreBlank, sortLines])
  const stats = useMemo(() => (rows ? diffStats(rows) : null), [rows])
  const total = useMemo(() => (rows ? changeRuns(rows).length : 0), [rows])

  const [onlyChanges, setOnlyChanges] = useState(true)
  const [split, setSplit] = useState(true)
  const [wide, setWide] = useState(false)
  const [note, setNote] = useState('')
  const [jump, setJump] = useState({ rows, index: -1, tick: 0 })
  const { copied, copy } = useCopyToClipboard()
  const bar = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)')
    const sync = () => {
      setWide(media.matches)
      // The result bar sticks right below the app's own header.
      setTop(document.querySelector('header')?.getBoundingClientRect().height ?? 0)
    }
    sync()
    media.addEventListener('change', sync)
    window.addEventListener('resize', sync)
    return () => { media.removeEventListener('change', sync); window.removeEventListener('resize', sync) }
  }, [])
  useEffect(() => setNote(''), [textA, textB])

  // A new comparison starts before its first change.
  const index = jump.rows === rows ? jump.index : -1
  const go = (step: 1 | -1) => {
    if (total === 0) return
    const next = index < 0 ? (step === 1 ? 0 : total - 1) : (index + step + total) % total
    setJump({ rows, index: next, tick: jump.tick + 1 })
  }

  const changed = stats ? stats.added + stats.removed : 0
  const ignoring = ignoreCase || ignoreSpace || ignoreBlank || sortLines
  // 99,96 must not read as "100%" while something still differs.
  const alike = stats ? (changed > 0 ? Math.min(stats.similarity, 99.9) : 100) : 0

  function patch(): string | null {
    const text = unifiedPatch(textA, textB, nameA || 'ban-cu', nameB || 'ban-moi')
    setNote(text ? '' : 'Hai bản chỉ khác kiểu xuống dòng nên không có gì để ghi vào patch.')
    return text || null
  }
  async function download() {
    const text = patch()
    if (!text) return
    const base = (nameB || nameA).replace(/\.[^.]*$/, '').replace(UNSAFE_IN_NAME, '-') || 'so-sanh'
    await saveFile(new File([text], `${base}.patch`, { type: 'text/x-diff' }))
  }

  return (
    <section aria-label="Kết quả" className="mt-4 rounded-2xl border border-border bg-surface">
      <div ref={bar} style={{ top }} className="sticky z-10 flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 rounded-t-2xl border-b border-border bg-surface px-3 py-1.5 sm:px-4">
        <p role="status" className="min-w-0 text-sm text-fg/80">
          {!rows || !stats ? 'Nhập cả hai bản để so sánh.'
            : changed === 0 ? (textA === textB ? 'Hai bản giống hệt nhau.' : 'Không còn chỗ nào khác sau khi bỏ qua theo lựa chọn ở trên.')
            : (
              <span className="font-mono text-xs sm:text-[13px]">
                <span className={GOOD}>+{num(stats.added)}</span> <span className={BAD}>−{num(stats.removed)}</span>
                <span className="text-fg/45"> · </span><span className="text-fg/70">{num(stats.same)} <span className="font-sans">giống</span></span>
                <span className="text-fg/45"> · </span><span className="text-fg">{alike.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</span>
              </span>
            )}
        </p>
        {total > 0 && (
          <div className="ml-auto flex shrink-0 items-center" role="group" aria-label="Đi tới chỗ khác">
            <button type="button" onClick={() => go(-1)} aria-label="Chỗ khác trước" title="Chỗ khác trước" className={ARROW}><Arrow up /></button>
            <span aria-live="polite" className="min-w-[3rem] text-center font-mono text-xs text-fg/70">
              {index < 0 ? <>{num(total)} <span className="font-sans">chỗ</span></> : `${num(index + 1)}/${num(total)}`}
            </span>
            <button type="button" onClick={() => go(1)} aria-label="Chỗ khác kế tiếp" title="Chỗ khác kế tiếp" className={ARROW}><Arrow /></button>
          </div>
        )}
      </div>

      {rows && changed > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-border px-3 py-2">
            <Chip on={onlyChanges} onClick={() => setOnlyChanges(!onlyChanges)}>Chỉ hiện chỗ khác</Chip>
            <div className="hidden w-52 md:block">
              <Switch label="Cách xếp" value={split ? 'split' : 'unified'} options={[['split', 'Cạnh nhau'], ['unified', 'Một cột']] as const} onChange={(v) => setSplit(v === 'split')} />
            </div>
            <div className="ml-auto flex items-center">
              <button type="button" onClick={() => { const text = patch(); if (text) void copy(text) }} className={QUIET}>{copied ? 'Đã copy' : 'Copy patch'}</button>
              <button type="button" onClick={() => void download()} className={QUIET}>Tải .patch</button>
            </div>
            {(note || ignoring) && (
              <p role={note ? 'alert' : undefined} className="w-full px-1 text-xs text-fg/60">{note || 'Patch luôn ghi đúng nguyên văn hai bản, không bỏ qua gì.'}</p>
            )}
          </div>
          <div className="overflow-hidden rounded-b-2xl">
            <DiffView
              rows={rows}
              layout={wide && split ? 'split' : 'unified'}
              showAll={!onlyChanges}
              goTo={index < 0 ? null : { index, tick: jump.tick }}
              scrollOffset={() => top + (bar.current?.offsetHeight ?? 0)}
            />
          </div>
        </>
      )}
    </section>
  )
})

export default function TextDiffPage() {
  const [a, setA] = useState(EMPTY)
  const [b, setB] = useState(EMPTY)
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [ignoreSpace, setIgnoreSpace] = useState(false)
  const [ignoreBlank, setIgnoreBlank] = useState(false)
  const [sortLines, setSortLines] = useState(false)
  const [error, setError] = useState('')

  // Typing stays smooth while a long comparison catches up.
  const textA = useDeferredValue(a.text)
  const textB = useDeferredValue(b.text)
  const options = useMemo(() => ({ ignoreCase, ignoreSpace, ignoreBlank, sortLines }), [ignoreCase, ignoreSpace, ignoreBlank, sortLines])

  return (
    <ToolShell name="So Sánh Văn Bản" icon="⇄" description="Tìm chỗ khác nhau giữa hai đoạn văn, code hoặc file" wide>
      <div className="grid gap-x-3 gap-y-1 md:grid-cols-2">
        <Editor label="Bản cũ" side={a} onChange={setA} onError={setError} />
        <Editor label="Bản mới" side={b} onChange={setB} onError={setError} />
      </div>
      <p role="alert" className={`text-sm ${BAD} ${error ? 'mt-1' : ''}`}>{error}</p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Chip on={ignoreCase} onClick={() => setIgnoreCase(!ignoreCase)}>Bỏ qua hoa thường</Chip>
        <Chip on={ignoreSpace} onClick={() => setIgnoreSpace(!ignoreSpace)}>Bỏ qua khoảng trắng</Chip>
        <Chip on={ignoreBlank} onClick={() => setIgnoreBlank(!ignoreBlank)}>Bỏ qua dòng trống</Chip>
        <Chip on={sortLines} onClick={() => setSortLines(!sortLines)}>Sắp xếp dòng trước khi so</Chip>
        <button type="button" disabled={!a.text && !b.text} onClick={() => { setA(b); setB(a) }} className={`${QUIET} disabled:opacity-40`}>Đổi chỗ hai bản</button>
      </div>

      <Result textA={textA} textB={textB} nameA={a.name} nameB={b.name} options={options} />

      <p className="mt-3 text-center text-xs text-fg/60">So sánh ngay trên máy bạn — không lưu lại, không gửi đi đâu.</p>
    </ToolShell>
  )
}
