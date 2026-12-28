'use client'
import { useDeferredValue, useMemo, useState, type DragEvent } from 'react'
import { DiffView } from '@/components/diff-view'
import { Chip, QUIET } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { diffText, toLines, toPatch } from '@/lib/diff'

const MAX_FILE = 5 * 1024 * 1024

interface Side {
  text: string
  name: string
}

const EMPTY: Side = { text: '', name: '' }

function Editor({ label, side, onChange, onError }: { label: string; side: Side; onChange: (s: Side) => void; onError: (message: string) => void }) {
  const [over, setOver] = useState(false)

  async function open(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_FILE) return onError(`${file.name} lớn hơn 5 MB.`)
    const text = await file.text().catch(() => null)
    if (text === null || text.includes('\0')) return onError(`${file.name} không phải file văn bản.`)
    onError('')
    onChange({ text, name: file.name })
  }

  function drop(e: DragEvent) {
    setOver(false)
    if (!e.dataTransfer.files.length) return // dragged text: let the box take it
    e.preventDefault()
    void open(e.dataTransfer.files[0])
  }

  return (
    <div className="min-w-0">
      <div className="mb-1 flex min-h-[40px] items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-sm font-medium text-fg">{label}{side.name && <span className="font-mono text-xs font-normal text-fg/60"> · {side.name}</span>}</h2>
        <div className="flex shrink-0 items-center">
          {side.text && <button type="button" onClick={() => onChange(EMPTY)} aria-label={`Xoá ${label.toLowerCase()}`} className={QUIET}>Xoá</button>}
          <label className={`flex cursor-pointer items-center focus-within:ring-2 focus-within:ring-accent/70 ${QUIET}`}>
            Mở file
            <input type="file" className="sr-only" aria-label={`Mở file cho ${label.toLowerCase()}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void open(f) }} />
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
        className={`h-44 w-full resize-y rounded-xl border bg-surface p-3 font-mono text-xs leading-5 text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent md:h-64 ${over ? 'border-accent' : 'border-border'}`}
      />
    </div>
  )
}

export default function TextDiffPage() {
  const [a, setA] = useState(EMPTY)
  const [b, setB] = useState(EMPTY)
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [ignoreSpace, setIgnoreSpace] = useState(false)
  const [error, setError] = useState('')
  const { copied, copy } = useCopyToClipboard()

  // Typing stays smooth while a long comparison catches up.
  const textA = useDeferredValue(a.text)
  const textB = useDeferredValue(b.text)
  const rows = useMemo(
    () => (textA && textB ? diffText(toLines(textA), toLines(textB), { ignoreCase, ignoreSpace }) : null),
    [textA, textB, ignoreCase, ignoreSpace],
  )
  const added = rows?.filter((r) => r.type === 'add').length ?? 0
  const removed = rows?.filter((r) => r.type === 'del').length ?? 0

  return (
    <ToolShell name="So Sánh Văn Bản" icon="⇄" description="Tìm chỗ khác nhau giữa hai đoạn văn, code hoặc file" wide>
      <div className="grid gap-3 md:grid-cols-2">
        <Editor label="Bản cũ" side={a} onChange={setA} onError={setError} />
        <Editor label="Bản mới" side={b} onChange={setB} onError={setError} />
      </div>
      <p role="alert" className={`text-sm text-red-400 [[data-theme=light]_&]:text-red-700 ${error ? 'mt-2' : ''}`}>{error}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Chip on={ignoreCase} onClick={() => setIgnoreCase(!ignoreCase)}>Bỏ qua hoa thường</Chip>
        <Chip on={ignoreSpace} onClick={() => setIgnoreSpace(!ignoreSpace)}>Bỏ qua khoảng trắng</Chip>
        <button type="button" disabled={!a.text && !b.text} onClick={() => { setA(b); setB(a) }} className={`${QUIET} disabled:opacity-40`}>Đổi chỗ hai bản</button>
      </div>

      <section aria-label="Kết quả" className="mt-4 overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex min-h-[48px] items-center justify-between gap-3 border-b border-border px-4">
          <p role="status" className="text-sm text-fg/80">
            {!rows ? 'Nhập cả hai bản để so sánh.'
              : added + removed === 0 ? 'Hai bản giống nhau.'
              : <span className="font-mono"><span className="text-green-400 [[data-theme=light]_&]:text-green-700">+{added}</span> <span className="text-red-400 [[data-theme=light]_&]:text-red-700">−{removed}</span> <span className="font-sans text-fg/70">dòng</span></span>}
          </p>
          {rows && added + removed > 0 && (
            <button type="button" onClick={() => copy(toPatch(rows, a.name || 'ban-cu', b.name || 'ban-moi'))} className={QUIET}>{copied ? 'Đã copy' : 'Copy dạng patch'}</button>
          )}
        </div>
        {rows && added + removed > 0 && <DiffView rows={rows} />}
      </section>
    </ToolShell>
  )
}
