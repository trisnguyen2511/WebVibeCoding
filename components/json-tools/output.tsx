'use client'
import { memo, useMemo, useState, type ReactNode } from 'react'
import { FOCUS, QUIET } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { byteSize, formatBytes } from '@/lib/json-format'
import { saveFile } from '@/lib/save-file'

/** Drawn at once; the rest comes on "Hiện thêm". Copy and download always take everything. */
const PAGE_LINES = 1500
const PAGE_CHARS = 120_000
/** Without it Excel reads a UTF-8 CSV as Latin-1 and Vietnamese text comes out garbled. */
const BOM = '\ufeff'

export const TOKEN_TONE = {
  key: 'text-violet-300 [[data-theme=light]_&]:text-violet-700',
  string: 'text-green-300 [[data-theme=light]_&]:text-emerald-700',
  number: 'text-blue-300 [[data-theme=light]_&]:text-blue-700',
  boolean: 'text-yellow-300 [[data-theme=light]_&]:text-amber-700',
  null: 'text-red-300 [[data-theme=light]_&]:text-red-700',
}

export const OK_TEXT = 'text-green-400 [[data-theme=light]_&]:text-green-700'
export const BAD_TEXT = 'text-red-400 [[data-theme=light]_&]:text-red-700'
export const WARN_TEXT = 'text-amber-400 [[data-theme=light]_&]:text-amber-700'

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g

function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  TOKEN.lastIndex = 0
  for (let m = TOKEN.exec(text); m; m = TOKEN.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const token = m[0]
    if (m[1]) {
      out.push(<span key={m.index} className={m[2] ? TOKEN_TONE.key : TOKEN_TONE.string}>{m[1]}</span>)
      if (m[2]) out.push(m[2])
    } else {
      out.push(<span key={m.index} className={token === 'null' ? TOKEN_TONE.null : token === 'true' || token === 'false' ? TOKEN_TONE.boolean : TOKEN_TONE.number}>{token}</span>)
    }
    last = m.index + token.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const Chunk = memo(function Chunk({ text, json }: { text: string; json: boolean }) {
  return <>{json ? highlight(text) : text}</>
})

/** Where each page ends: after PAGE_LINES lines, or PAGE_CHARS characters when the lines are very long. */
function pageEnds(text: string, pages: number): number[] {
  const ends: number[] = []
  let at = 0
  while (ends.length < pages && at < text.length) {
    const cap = Math.min(text.length, at + PAGE_CHARS)
    let i = at
    for (let lines = 0; lines < PAGE_LINES; lines++) {
      const nl = text.indexOf('\n', i)
      if (nl === -1 || nl >= cap) { i = cap; break }
      i = nl + 1
    }
    ends.push(i)
    at = i
  }
  return ends
}

interface OutputProps {
  text: string
  /** Shown before the size: "3 kết quả", "120 dòng × 4 cột". */
  note?: string
  /** Name of the downloaded file. */
  file: string
  mime?: string
  json?: boolean
  wrap?: boolean
}

/** A result to read, copy or download. Long results are drawn a page at a time. */
export function Output({ text, note, file, mime = 'application/json', json = false, wrap = false }: OutputProps) {
  const { copied, copy } = useCopyToClipboard()
  const [view, setView] = useState({ text, pages: 1 })
  // A new result starts from its first page again.
  const pages = view.text === text ? view.pages : 1
  const ends = useMemo(() => pageEnds(text, pages), [text, pages])
  const shown = ends[ends.length - 1] ?? 0
  const meta = useMemo(() => {
    let lines = text ? 1 : 0
    for (let i = text.indexOf('\n'); i !== -1 && i < text.length - 1; i = text.indexOf('\n', i + 1)) lines++
    return `${lines.toLocaleString('vi-VN')} dòng · ${formatBytes(byteSize(text))}`
  }, [text])

  return (
    <section aria-label="Kết quả" className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex min-h-[48px] items-center justify-between gap-2 border-b border-border pl-4 pr-1.5">
        <p className="min-w-0 truncate text-xs text-fg/70">{note ? `${note} · ` : ''}<span className="font-mono">{meta}</span></p>
        <div className="flex shrink-0 items-center">
          <button type="button" onClick={() => copy(text)} className={QUIET}>{copied ? 'Đã copy' : 'Copy'}</button>
          <button type="button" onClick={() => void saveFile(new File([mime === 'text/csv' ? BOM + text : text], file, { type: mime }))} className={QUIET}>Tải về</button>
        </div>
      </div>
      <pre tabIndex={0} className={`max-h-[70vh] overflow-auto p-4 font-mono text-xs leading-5 text-fg/90 sm:text-[13px] ${FOCUS} ${wrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : ''}`}>
        {ends.map((end, i) => <Chunk key={i} text={text.slice(ends[i - 1] ?? 0, end)} json={json} />)}
      </pre>
      {shown < text.length && (
        <button type="button" onClick={() => setView({ text, pages: pages + 1 })} className={`min-h-[44px] w-full border-t border-border text-sm text-accent-soft hover:text-fg ${FOCUS}`}>
          Hiện thêm <span className="text-xs text-fg/60">(còn {formatBytes(byteSize(text.slice(shown)))})</span>
        </button>
      )}
    </section>
  )
}

/** A quiet box for "nothing to show yet" and "this can't be done, here is why". */
export function Notice({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warn' }) {
  return (
    <div className={`rounded-2xl border px-4 py-5 text-sm leading-relaxed ${tone === 'warn' ? 'border-amber-500/40 bg-amber-500/10 text-amber-400 [[data-theme=light]_&]:text-amber-700' : 'border-dashed border-border text-fg/60'}`}>
      {children}
    </div>
  )
}
