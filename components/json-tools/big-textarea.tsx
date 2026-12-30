'use client'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ClipboardEvent, type TextareaHTMLAttributes } from 'react'
import { QUIET } from '@/components/tool-ui'

/**
 * Past this many characters a browser lays a textarea out so slowly (seconds per keystroke on a 1 MB
 * one-line document) that the page looks frozen. From here on the box holds a part of the text only.
 */
export const BIG_CHARS = 200_000
const WINDOW = 4000

export interface BigTextareaHandle {
  /** Puts the caret on the character at `offset` of the whole text and brings it into view. */
  jump: (offset: number) => void
}

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'onPaste'> {
  value: string
  onChange: (text: string) => void
}

/** Never starts or ends between the two halves of an emoji. */
function whole(text: string, at: number): number {
  const c = text.charCodeAt(at)
  return at > 0 && at < text.length && c >= 0xdc00 && c <= 0xdfff ? at - 1 : at
}

/** A window that starts at a line start when one is near. */
function windowAt(text: string, from: number): { start: number; end: number } {
  let start = Math.max(0, Math.min(from, text.length - WINDOW))
  const line = text.lastIndexOf('\n', start)
  if (line !== -1 && start - line <= 300) start = line + 1
  start = whole(text, start)
  return { start, end: whole(text, Math.min(text.length, start + WINDOW)) }
}

/**
 * A textarea that stays fast on huge text: a big document is edited through a window of a few
 * thousand characters, and what is typed there is put back into the whole text.
 */
export const BigTextarea = forwardRef<BigTextareaHandle, Props>(function BigTextarea({ value, onChange, ...rest }, ref) {
  const box = useRef<HTMLTextAreaElement>(null)
  /** The window, and the text it was made for: text that arrives from elsewhere starts at its top again. */
  const [stored, setStored] = useState({ start: 0, end: WINDOW, text: '' })
  const pending = useRef<number | null>(null)

  const big = value.length > BIG_CHARS
  const win = !big ? { start: 0, end: value.length } : stored.text === value ? stored : windowAt(value, 0)
  const shown = big ? value.slice(win.start, win.end) : value

  function select() {
    const el = box.current
    if (!el || pending.current === null) return
    const at = pending.current
    pending.current = null
    el.focus()
    el.setSelectionRange(at, Math.min(at + 1, el.value.length))
    // Chrome only scrolls the caret into view when focus arrives.
    el.blur()
    el.focus()
  }
  useEffect(select)

  useImperativeHandle(ref, () => ({
    jump(offset: number) {
      if (!big) { pending.current = offset; select(); return }
      const next = windowAt(value, offset - WINDOW / 3)
      pending.current = offset - next.start
      setStored({ ...next, text: value })
    },
  }))

  function edit(part: string) {
    if (!big) return onChange(part)
    const text = value.slice(0, win.start) + part + value.slice(win.end)
    setStored({ start: win.start, end: win.start + part.length, text })
    onChange(text)
  }

  function paste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const clip = e.clipboardData.getData('text')
    const el = e.currentTarget
    if (!clip) return
    // Replacing all that is in the box means replacing the document, also when the box shows a part of it.
    const all = el.selectionStart === 0 && el.selectionEnd === el.value.length
    const next = all ? clip : value.slice(0, win.start + el.selectionStart) + clip + value.slice(win.start + el.selectionEnd)
    // Small text goes the browser's own way, which keeps undo working.
    if (next.length <= BIG_CHARS || (big && !all && clip.length < WINDOW)) return
    e.preventDefault()
    if (!all) setStored({ ...windowAt(next, win.start + el.selectionStart), text: next })
    onChange(next)
  }

  const move = (from: number) => setStored({ ...windowAt(value, from), text: value })

  return (
    <>
      <textarea ref={box} value={shown} onChange={(e) => edit(e.target.value)} onPaste={paste} {...rest} />
      {big && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs text-fg/60">
          <p className="min-w-0 py-1 leading-relaxed">
            Tài liệu lớn: ô này chỉ hiện ký tự <span className="font-mono">{(win.start + 1).toLocaleString('vi-VN')}–{win.end.toLocaleString('vi-VN')}</span> trên <span className="font-mono">{value.length.toLocaleString('vi-VN')}</span>. Sửa ở đây vẫn tính cho cả tài liệu.
          </p>
          <div className="-mx-2 flex shrink-0">
            <button type="button" disabled={win.start === 0} onClick={() => move(win.start - WINDOW)} className={`${QUIET} disabled:opacity-40`}>Đoạn trước</button>
            <button type="button" disabled={win.end >= value.length} onClick={() => move(win.end)} className={`${QUIET} disabled:opacity-40`}>Đoạn sau</button>
          </div>
        </div>
      )}
    </>
  )
})
