'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ExportSheet } from '@/components/markdown-editor/export-sheet'
import { OutlineSheet } from '@/components/markdown-editor/outline-sheet'
import { Toolbar, type ToolbarAction } from '@/components/markdown-editor/toolbar'
import { NotesSheet } from '@/components/notes-sheet'
import { ResizablePanel } from '@/components/resizable-panel'
import { ToolShell } from '@/components/tool-shell'
import { FOCUS, SECONDARY, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { exportHtml, headings, renderMarkdown, renderStatic, textStats, toggleTask } from '@/lib/markdown'
import { continueList, indentLines, insertRule, insertTable, replacement, toggleCodeBlock, toggleInline, toggleLines, toggleLink, type Edit } from '@/lib/markdown-edit'
import { NOTES_KEY, adoptOldDocument, deleteNote, newNote, noteFileName, noteTitle, readNotes, saveNote, type Note } from '@/lib/notes'
import { saveFile } from '@/lib/save-file'

const SAMPLE = `# Ghi chú đầu tiên

Viết ở bên này, bản xem trước cập nhật ngay. Ghi chú **tự lưu** trong trình duyệt này.

## Thử vài thứ

- [x] Mở trình soạn Markdown
- [ ] Bôi đen vài chữ rồi bấm nút **B** trên thanh công cụ
- [ ] Bấm vào ô này trong bản xem trước để đánh dấu xong

| Phím | Tác dụng |
| --- | --- |
| Ctrl+B, Ctrl+I | Đậm, nghiêng |
| Ctrl+K | Chèn liên kết |
| Tab | Thụt một mục của danh sách |

\`\`\`js
console.log('Xin chào!')
\`\`\`

> Mẹo: bấm **Xuất** để tải file .md, .html hoặc in ra PDF.
`

/** The sample of earlier versions. Someone who never wrote anything still has it saved; it is not their note. */
const OLD_SAMPLE = `# Welcome to Markdown Editor

Start writing here. Your notes are **auto-saved** in this browser.

## Features
- Live preview
- As many notes as you like
- Export as .md file

\`\`\`js
console.log('Hello, world!')
\`\`\`

> Tip: Use the toolbar buttons to insert formatting.
`

const CURRENT_KEY = 'wv-markdown-current'
type View = 'split' | 'write' | 'preview'
const WIDE_VIEWS = [['split', 'Chia đôi'], ['write', 'Viết'], ['preview', 'Xem']] as const
const NARROW_VIEWS = [['write', 'Viết'], ['preview', 'Xem']] as const

const ACTIONS: Record<ToolbarAction, (text: string, start: number, end: number) => Edit> = {
  bold: (t, s, e) => toggleInline(t, s, e, 'bold'),
  italic: (t, s, e) => toggleInline(t, s, e, 'italic'),
  strike: (t, s, e) => toggleInline(t, s, e, 'strike'),
  // Code over several lines is a block; inside a line it is inline.
  code: (t, s, e) => (t.slice(s, e).includes('\n') ? toggleCodeBlock(t, s, e) : toggleInline(t, s, e, 'code')),
  codeblock: toggleCodeBlock,
  h1: (t, s, e) => toggleLines(t, s, e, 'h1'),
  h2: (t, s, e) => toggleLines(t, s, e, 'h2'),
  h3: (t, s, e) => toggleLines(t, s, e, 'h3'),
  bullet: (t, s, e) => toggleLines(t, s, e, 'bullet'),
  number: (t, s, e) => toggleLines(t, s, e, 'number'),
  task: (t, s, e) => toggleLines(t, s, e, 'task'),
  quote: (t, s, e) => toggleLines(t, s, e, 'quote'),
  link: toggleLink,
  table: insertTable,
  rule: insertRule,
}
const SHORTCUTS: Record<string, ToolbarAction> = { b: 'bold', i: 'italic', k: 'link' }

const EDITOR = 'h-full w-full resize-none rounded-xl border border-border bg-surface p-4 font-mono text-sm leading-relaxed text-fg outline-none placeholder:text-fg/50 focus:border-accent'
const PREVIEW = 'md-preview h-full overflow-y-auto rounded-xl border border-border bg-surface p-5 sm:p-6'

export default function MarkdownEditorPage() {
  const [note, setNote] = useState<Note>({ id: '', text: '', at: 0 })
  const [notes, setNotes] = useState<Note[]>([])
  const [sheet, setSheet] = useState<'notes' | 'outline' | 'export' | null>(null)
  const [status, setStatus] = useState<'saved' | 'saving' | 'failed'>('saved')
  const [view, setView] = useState<View>('split')
  /** Room for editor and preview side by side. */
  const [wide, setWide] = useState(false)
  const [mac, setMac] = useState(false)
  /** The heading the preview should scroll to once it is on screen. */
  const [target, setTarget] = useState<number | null>(null)
  /** The copy of the note that paper gets; made the first time printing is asked for. */
  const [printable, setPrintable] = useState(false)
  const [copiedHtml, setCopiedHtml] = useState(false)
  const { copied, copy } = useCopyToClipboard()
  const editor = useRef<HTMLTextAreaElement>(null)
  const previewBox = useRef<HTMLDivElement>(null)
  /** The note as typed but not yet written. */
  const unsaved = useRef<Note | null>(null)
  const content = note.text
  const preview = useMemo(() => renderMarkdown(content), [content])
  const stats = useMemo(() => textStats(content), [content])
  const title = noteTitle(content)
  /** A phone shows one of the two at a time. */
  const shown: View = !wide && view === 'split' ? 'write' : view

  /** False when there is something that could not be written. */
  const save = useCallback((): boolean => {
    if (!unsaved.current) return true
    try {
      setNotes(saveNote(localStorage, unsaved.current))
      unsaved.current = null
      setStatus('saved')
      return true
    } catch {
      setStatus('failed') // stays in `unsaved`, so the next keystroke tries again
      return false
    }
  }, [])

  const open = useCallback((next: Note) => {
    setSheet(null)
    if (!save()) return // leaving now would lose the text
    setNote(next)
    try { localStorage.setItem(CURRENT_KEY, next.id) } catch { /* storage full or blocked */ }
  }, [save])

  useEffect(() => {
    let list: Note[] = []
    let last: string | null = null
    try {
      list = adoptOldDocument(localStorage, [SAMPLE, OLD_SAMPLE])
      last = localStorage.getItem(CURRENT_KEY)
    } catch { /* storage full or blocked */ }
    setNotes(list)
    setNote(list.find((n) => n.id === last) ?? list[0] ?? newNote(SAMPLE))
    setMac(/Mac|iPhone|iPad/.test(navigator.platform))
    const media = window.matchMedia('(min-width: 640px)')
    const onSize = () => setWide(media.matches)
    onSize()
    media.addEventListener('change', onSize)
    return () => media.removeEventListener('change', onSize)
  }, [])

  function edit(text: string) {
    const next = { ...note, text, at: Date.now() }
    setNote(next)
    unsaved.current = next
    setStatus('saving')
  }

  useEffect(() => {
    if (!unsaved.current) return
    const timer = setTimeout(save, 500)
    return () => clearTimeout(timer)
  }, [content, save])

  useEffect(() => {
    // Closing the tab or leaving the page right after typing must not lose the last half second.
    window.addEventListener('pagehide', save)
    // Another tab changed the notes.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== NOTES_KEY) return
      const list = readNotes(localStorage)
      setNotes(list)
      if (!unsaved.current) setNote((n) => list.find((x) => x.id === n.id) ?? n)
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('pagehide', save)
      window.removeEventListener('storage', onStorage)
      save()
    }
  }, [save])

  // Printing shows the rendered note and nothing else (see .md-print-root in globals.css), named after the note.
  const titleRef = useRef(title)
  useEffect(() => { titleRef.current = title })
  useEffect(() => {
    let before = ''
    const onBefore = () => {
      flushSync(() => setPrintable(true))
      before = document.title
      document.title = titleRef.current
    }
    const onAfter = () => { if (before) document.title = before; before = '' }
    document.documentElement.classList.add('md-print-page')
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      document.documentElement.classList.remove('md-print-page')
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
      onAfter()
    }
  }, [])

  // Once the preview is on screen (a phone has to switch to it first), go to the heading that was picked.
  useEffect(() => {
    if (target === null || shown === 'write') return
    const timer = setTimeout(() => {
      const heading = previewBox.current?.querySelectorAll('h1, h2, h3, h4, h5, h6')[target]
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      heading?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
      setTarget(null)
    }, 80)
    return () => clearTimeout(timer)
  }, [target, shown])

  function remove(id: string) {
    if (unsaved.current?.id === id) unsaved.current = null
    try {
      const list = deleteNote(localStorage, id)
      setNotes(list)
      if (id === note.id) { setNote(list[0] ?? newNote()); setStatus('saved') }
    } catch {
      setStatus('failed')
    }
  }

  async function importFiles(files: File[]) {
    if (!save()) { setSheet(null); return }
    const texts = await Promise.all(files.map((f) => f.text()))
    const now = Date.now()
    const added = texts.map((text, i) => newNote(text.replace(/\r\n/g, '\n'), now + files.length - i)).filter((n) => n.text.trim())
    if (added.length === 0) return
    try {
      let list: Note[] = []
      for (const n of added) list = saveNote(localStorage, n)
      setNotes(list)
      open(added[0])
    } catch {
      setNotes(readNotes(localStorage))
      setStatus('failed')
      setSheet(null)
    }
  }

  /** Changes the text the way the toolbar or a key asks. False when there was nothing for it to do. */
  function change(make: (text: string, start: number, end: number) => Edit | null): boolean {
    const field = editor.current
    if (!field) return false
    const next = make(field.value, field.selectionStart, field.selectionEnd)
    if (!next) return false
    field.focus()
    if (next.text !== field.value) {
      const { from, to, insert } = replacement(field.value, next.text)
      field.setSelectionRange(from, to)
      // Goes in like typing, so Ctrl+Z takes it back. Deprecated, but nothing else keeps the undo history.
      const typed = insert === '' ? document.execCommand('delete') : document.execCommand('insertText', false, insert)
      // Where that is not possible the text is set outright (and the undo history is lost).
      if (!typed || field.value !== next.text) flushSync(() => edit(next.text))
    }
    field.setSelectionRange(next.start, next.end)
    return true
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // A Vietnamese (or any) input method is still putting a syllable together: its keys are not ours.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      const action = SHORTCUTS[e.key.toLowerCase()]
      // Stopped here as well: inside the editor Ctrl+K is a link, not the app's tool search.
      if (action) { e.preventDefault(); e.stopPropagation(); change(ACTIONS[action]) }
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Tab' && change((t, s, end) => indentLines(t, s, end, e.shiftKey ? -1 : 1))) e.preventDefault()
    else if (e.key === 'Enter' && !e.shiftKey && change(continueList)) e.preventDefault()
  }

  /** A checkbox in the preview was clicked: tick the same line of the source. */
  function onPreviewClick(e: React.MouseEvent<HTMLDivElement>) {
    const box = e.target
    if (!(box instanceof HTMLInputElement) || box.type !== 'checkbox') return
    const index = Array.from(e.currentTarget.querySelectorAll('input[type=checkbox]')).indexOf(box)
    const next = toggleTask(content, index)
    if (next === null) e.preventDefault() // can't tell which line it is: leave the box as it was
    else edit(next)
  }

  const fileName = noteFileName(content)
  const exportMd = () => { setSheet(null); void saveFile(new File([content], fileName, { type: 'text/markdown' })) }
  const exportPage = () => { setSheet(null); void saveFile(new File([exportHtml(content, title)], fileName.replace(/\.md$/, '.html'), { type: 'text/html' })) }

  async function copyHtml() {
    const html = renderStatic(content)
    try {
      // Both kinds: a mail or a document gets the formatted text, a code editor gets the HTML itself.
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([html], { type: 'text/plain' }) })])
      setCopiedHtml(true)
      setTimeout(() => setCopiedHtml(false), 1500)
    } catch {
      await copy(html)
    }
  }

  function print() {
    flushSync(() => { setSheet(null); setPrintable(true) })
    window.print()
  }

  function goTo(index: number) {
    setSheet(null)
    if (shown === 'write') setView('preview')
    setTarget(index)
  }

  const field = (
    <textarea
      ref={editor}
      aria-label="Nội dung Markdown"
      placeholder="Viết Markdown ở đây..."
      value={content}
      onChange={(e) => edit(e.target.value)}
      onKeyDown={onKeyDown}
      className={EDITOR}
    />
  )
  const rendered = <div ref={previewBox} aria-label="Bản xem trước" className={PREVIEW} onClick={onPreviewClick} dangerouslySetInnerHTML={{ __html: preview }} />

  return (
    <ToolShell name="Markdown Editor" icon="📝" description="Soạn Markdown, xem trước, xuất HTML và PDF" wide>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setSheet('notes')} className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 text-left transition-colors hover:border-accent/50 sm:max-w-md ${FOCUS}`}>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{title}</span>
            <span className="shrink-0 text-xs text-fg/70">{notes.length > 1 ? <>Tất cả <span className="font-mono">{notes.length}</span> ghi chú</> : 'Ghi chú'}</span>
          </button>
          <button type="button" onClick={() => { open(newNote()); if (view === 'preview') setView('write') }} disabled={!content.trim()} className={`shrink-0 ${SECONDARY}`}>Mới</button>
        </div>

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 sm:max-w-xs">
            {wide
              ? <Switch label="Cách xem" value={view} options={WIDE_VIEWS} onChange={setView} />
              : <Switch label="Cách xem" value={shown === 'preview' ? 'preview' : 'write'} options={NARROW_VIEWS} onChange={setView} />}
          </div>
          <div className="flex shrink-0 gap-2 sm:ml-auto">
            <button type="button" onClick={() => setSheet('outline')} className={SECONDARY}>Mục lục</button>
            <button type="button" onClick={() => setSheet('export')} disabled={!content.trim()} className={SECONDARY}>Xuất</button>
          </div>
        </div>

        {shown !== 'preview' && (
          <div className="sticky top-[57px] z-10 -mx-4 bg-background/95 px-4 py-1 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
            <Toolbar mac={mac} onAction={(action) => change(ACTIONS[action])} />
          </div>
        )}

        {shown === 'split'
          ? <div style={{ height: '68vh' }}><ResizablePanel storageKey="markdown-editor" defaultSplit={50} left={field} right={rendered} /></div>
          // Writing happens in a box of its own; reading on a phone scrolls with the page.
          : shown === 'write' || wide
            ? <div className="h-[60vh] min-h-[20rem] sm:h-[68vh]">{shown === 'write' ? field : rendered}</div>
            : <div className="grid min-h-[60vh]">{rendered}</div>}

        <p role="status" className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs ${status === 'failed' ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-fg/70'}`}>
          {status === 'failed' ? 'Chưa lưu được vì bộ nhớ trình duyệt đã đầy. Hãy xuất ghi chú này ra file.' : (
            <>
              <span>
                <span className="font-mono tabular-nums text-fg">{stats.words.toLocaleString('vi-VN')}</span> từ · <span className="font-mono tabular-nums text-fg">{stats.chars.toLocaleString('vi-VN')}</span> ký tự
                {stats.minutes > 0 && <> · khoảng <span className="font-mono tabular-nums text-fg">{stats.minutes}</span> phút đọc</>}
              </span>
              <span>{status === 'saving' ? 'đang lưu...' : 'đã lưu trên máy này'}</span>
            </>
          )}
        </p>
      </div>

      {sheet === 'notes' && <NotesSheet notes={notes} current={note.id} onOpen={open} onDelete={remove} onImport={importFiles} onClose={() => setSheet(null)} />}
      {sheet === 'outline' && <OutlineSheet headings={headings(content)} stats={stats} onGo={goTo} onClose={() => setSheet(null)} />}
      {sheet === 'export' && <ExportSheet fileName={fileName} copied={copiedHtml || copied} onMarkdown={exportMd} onHtml={exportPage} onCopy={() => void copyHtml()} onPrint={print} onClose={() => setSheet(null)} />}
      {printable && createPortal(<div className="md-print-root md-preview" dangerouslySetInnerHTML={{ __html: preview }} />, document.body)}
    </ToolShell>
  )
}
