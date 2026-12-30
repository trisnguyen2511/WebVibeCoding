'use client'
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { FOCUS, PRIMARY, Panel, QUIET } from '@/components/tool-ui'
import { errorSpot, formatBytes, type JsonStats, type ParseResult } from '@/lib/json-format'
import { fixLabel, type Fix, type Repair } from '@/lib/json-repair'
import { BigTextarea, type BigTextareaHandle } from './big-textarea'

const MAX_FILE = 10 * 1024 * 1024

export const SAMPLE = '{"requestId":"DTMM_20240501_000123","code":"00","message":"Thành công","data":{"orderId":1234567890123456789,"amount":150000,"currency":"VND","createdAt":1714557600,"paid":true,"customer":{"name":"Nguyễn Văn A","phone":"0901234567"},"items":[{"sku":"AT-01","name":"Áo thun","qty":2,"price":50000},{"sku":"QJ-02","name":"Quần jean","qty":1,"price":50000,"note":null}],"extraData":"{\\"channel\\":\\"QR\\",\\"terminal\\":{\\"id\\":\\"T001\\"}}"}}'

export const OK_TEXT = 'text-green-400 [[data-theme=light]_&]:text-green-700'
export const BAD_TEXT = 'text-red-400 [[data-theme=light]_&]:text-red-700'
export const WARN_TEXT = 'text-amber-400 [[data-theme=light]_&]:text-amber-700'

interface SourceProps {
  text: string
  /** Name of the file the text came from, if any. */
  name: string
  onChange: (text: string, name?: string) => void
  /** What was read from the text; null while there is none. Lags behind typing on big documents. */
  parsed: ParseResult | null
  /** The text `parsed` belongs to. */
  parsedText: string
  bytes: number
  stats: JsonStats | null
  repair: Repair | null
  /** Strings that hold JSON, and whether they are shown opened. */
  embedded: number
  expand: boolean
  onExpand: (on: boolean) => void
  /** On a phone the box stays short, to leave the screen to the result below it. */
  compact: boolean
}

/** True while the text is being edited in place; false once it has been replaced by something else (select all, paste). */
const sameDocument = (before: string, after: string) => after !== '' && (after.slice(0, 16) === before.slice(0, 16) || after.slice(-16) === before.slice(-16))

function ErrorBox({ source, message, offset, onJump }: { source: string; message: string; offset: number; onJump: () => void }) {
  const spot = useMemo(() => errorSpot(source, offset), [source, offset])
  const gutter = String(spot.line).length
  const lead = spot.cutStart ? '…' : ''
  return (
    <div>
      <p className={`text-sm font-medium leading-snug ${BAD_TEXT}`}>
        <span className="font-mono">Dòng {spot.line.toLocaleString('vi-VN')}, cột {spot.column.toLocaleString('vi-VN')}</span>: {message}
      </p>
      <pre className="mt-2 overflow-x-auto rounded-lg bg-background/60 px-3 py-2 font-mono text-xs leading-5 text-fg/85">
        {spot.before !== null && <div className="text-fg/55">{String(spot.line - 1).padStart(gutter)} │ {spot.before}</div>}
        <div><span className="text-fg/55">{spot.line} │ </span>{lead}{spot.text}{spot.cutEnd ? '…' : ''}</div>
        <div aria-hidden className={BAD_TEXT}>{' '.repeat(gutter + 3 + lead.length + spot.caret)}▲</div>
      </pre>
      <button type="button" onClick={onJump} className={`-ml-3 mt-1 ${QUIET}`}>Tới chỗ lỗi trong ô nhập</button>
    </div>
  )
}

/** The one document every tab works on: paste, drop or open it here; errors and the repair offer show below. */
export function SourcePanel({ text, name, onChange, parsed, parsedText, bytes, stats, repair, embedded, expand, onExpand, compact }: SourceProps) {
  const box = useRef<BigTextareaHandle>(null)
  const [over, setOver] = useState(false)
  const [note, setNote] = useState('')
  const [canPaste, setCanPaste] = useState(false)
  /** The last repair, so it can be taken back while its result is still in the box. */
  const [fixed, setFixed] = useState<{ before: string; after: string; fixes: Fix[] } | null>(null)

  useEffect(() => setCanPaste(typeof navigator.clipboard?.readText === 'function'), [])

  function set(next: string, file = '') {
    setNote('')
    onChange(next, file)
  }

  async function open(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_FILE) return setNote(`${file.name} lớn hơn 10 MB.`)
    const content = await file.text().catch(() => null)
    if (content === null || content.includes('\0')) return setNote(`${file.name} không phải file văn bản.`)
    set(content, file.name)
  }

  function drop(e: DragEvent) {
    setOver(false)
    if (!e.dataTransfer.files.length) return // dragged text: let the box take it
    e.preventDefault()
    void open(e.dataTransfer.files[0])
  }

  async function paste() {
    try {
      const clip = await navigator.clipboard.readText()
      if (clip) set(clip)
      else setNote('Clipboard đang trống.')
    } catch {
      setNote('Trình duyệt không cho đọc clipboard. Hãy chạm giữ vào ô bên dưới rồi chọn Dán.')
    }
  }

  function applyRepair() {
    if (!repair) return
    setFixed({ before: text, after: repair.text, fixes: repair.fixes })
    set(repair.text, name)
  }

  const stale = parsedText !== text
  const justFixed = fixed && fixed.after === text ? fixed : null

  return (
    <Panel
      title="JSON"
      aside={(
        <div className="-mr-2 flex items-center">
          {canPaste && <button type="button" onClick={() => void paste()} className={QUIET}>Dán</button>}
          <label className={`flex cursor-pointer items-center focus-within:ring-2 focus-within:ring-accent/70 ${QUIET}`}>
            Mở file
            <input type="file" className="sr-only" aria-label="Mở file JSON" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void open(f) }} />
          </label>
          {text && <button type="button" onClick={() => { setFixed(null); set('') }} aria-label="Xoá JSON đang nhập" className={QUIET}>Xoá</button>}
        </div>
      )}
    >
      <BigTextarea
        ref={box}
        value={text}
        onChange={(next) => set(next, sameDocument(text, next) ? name : '')}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        aria-label="JSON"
        aria-invalid={parsed ? !parsed.ok : undefined}
        placeholder={'Dán JSON hoặc thả file vào đây\n\n{"id": 1, "name": "…"}'}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        className={`block w-full resize-y rounded-xl border bg-background p-3 font-mono text-xs leading-5 text-fg outline-none transition-colors placeholder:text-fg/45 focus:border-accent lg:h-80 ${compact ? 'h-24' : 'h-44'} ${over ? 'border-accent' : parsed && !parsed.ok && !stale ? 'border-red-500/60' : 'border-border'}`}
      />

      <p role="alert" className={`text-sm ${BAD_TEXT} ${note ? 'mt-2' : ''}`}>{note}</p>

      <div className="mt-3 min-h-[20px]" aria-live="polite">
        {!text.trim() ? (
          <p className="text-xs text-fg/60">
            Chưa có JSON nào?{' '}
            <button type="button" onClick={() => set(SAMPLE)} className={`-my-2.5 min-h-[40px] rounded-lg px-1.5 font-medium text-accent-soft hover:text-fg ${FOCUS}`}>Thử với ví dụ</button>
          </p>
        ) : stale || !parsed ? (
          <p className="text-xs text-fg/60">Đang đọc <span className="font-mono">{formatBytes(bytes)}</span>…</p>
        ) : parsed.ok ? (
          <div className="space-y-2">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg/70">
              <span className={`font-medium ${OK_TEXT}`}>✓ JSON hợp lệ</span>
              {name && <span className="max-w-[12rem] truncate font-mono">{name}</span>}
              <span className="font-mono">{formatBytes(bytes)}</span>
              {stats && stats.keys > 0 && <span><span className="font-mono">{stats.keys.toLocaleString('vi-VN')}</span> khoá</span>}
              {stats && stats.depth > 0 && <span>sâu <span className="font-mono">{stats.depth.toLocaleString('vi-VN')}</span> tầng</span>}
            </p>
            {justFixed && (
              <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-3 py-2 text-xs text-fg/80">
                <p className={`font-medium ${OK_TEXT}`}>Đã sửa xong</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">{justFixed.fixes.map((f) => <li key={f.kind}>{fixLabel(f)}</li>)}</ul>
                <button type="button" onClick={() => { set(justFixed.before, name); setFixed(null) }} className={`-ml-3 ${QUIET}`}>Hoàn tác</button>
              </div>
            )}
            {stats && stats.bigNumbers > 0 && (
              <p className={`text-xs leading-relaxed ${WARN_TEXT}`}>
                Có <span className="font-mono">{stats.bigNumbers.toLocaleString('vi-VN')}</span> số nguyên lớn hơn 2^53: ở đây giữ nguyên từng chữ số, còn <span className="font-mono">JSON.parse</span> của JavaScript sẽ làm tròn.
              </p>
            )}
            {embedded > 0 && (
              <button
                type="button"
                aria-pressed={expand}
                onClick={() => onExpand(!expand)}
                className={`min-h-[40px] rounded-full border px-4 text-left text-xs transition-colors ${FOCUS} ${expand ? 'border-accent bg-accent/15 font-medium text-accent-soft' : 'border-border bg-background text-fg/70 hover:text-fg'}`}
              >
                Bung {embedded.toLocaleString('vi-VN')} JSON nằm trong chuỗi
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3">
            <ErrorBox source={parsedText} message={parsed.message} offset={parsed.offset} onJump={() => box.current?.jump(parsed.offset)} />
            <div className="mt-2 border-t border-red-500/20 pt-3">
              {repair ? (
                <>
                  <p className="text-xs text-fg/70">Tự sửa được:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-fg/85">{repair.fixes.map((f) => <li key={f.kind}>{fixLabel(f)}</li>)}</ul>
                  <button type="button" onClick={applyRepair} className={`mt-3 w-full sm:w-auto ${PRIMARY}`}>Sửa JSON lỗi</button>
                </>
              ) : (
                <p className="text-xs leading-relaxed text-fg/70">Lỗi này không tự sửa được một cách an toàn. Hãy sửa tay ở chỗ được đánh dấu.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </Panel>
  )
}
