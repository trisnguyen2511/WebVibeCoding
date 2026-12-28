'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NotesSheet } from '@/components/notes-sheet'
import { ToolShell } from '@/components/tool-shell'
import { FOCUS, SECONDARY } from '@/components/tool-ui'
import { renderMarkdown } from '@/lib/markdown'
import { NOTES_KEY, adoptOldDocument, deleteNote, newNote, noteFileName, noteTitle, readNotes, saveNote, type Note } from '@/lib/notes'
import { saveFile } from '@/lib/save-file'
import { ResizablePanel } from '@/components/resizable-panel'

const DEFAULT = `# Welcome to Markdown Editor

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

const TOOLBAR = [
  { label: 'B', title: 'Bold', wrap: ['**', '**'] },
  { label: 'I', title: 'Italic', wrap: ['_', '_'] },
  { label: 'H2', title: 'Heading (H2)', prefix: '## ' },
  { label: '`', title: 'Inline code', wrap: ['`', '`'] },
  { label: '```', title: 'Code block', wrap: ['```\n', '\n```'] },
  { label: '—', title: 'Horizontal rule', prefix: '\n---\n' },
  { label: '>', title: 'Blockquote', prefix: '> ' },
  { label: '[ ]', title: 'Task', prefix: '- [ ] ' },
]

const CURRENT_KEY = 'wv-markdown-current'
const BUTTON = `h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-fg/70 transition-colors hover:text-fg ${FOCUS}`

export default function MarkdownEditorPage() {
  const [note, setNote] = useState<Note>({ id: '', text: '', at: 0 })
  const [notes, setNotes] = useState<Note[]>([])
  const [listOpen, setListOpen] = useState(false)
  const [status, setStatus] = useState<'saved' | 'saving' | 'failed'>('saved')
  const [view, setView] = useState<'split' | 'write' | 'preview'>('split')
  // Split view renders a desktop and a phone editor (one hidden by CSS), so each needs its own ref.
  const wideRef = useRef<HTMLTextAreaElement>(null)
  const narrowRef = useRef<HTMLTextAreaElement>(null)
  /** The note as typed but not yet written. */
  const unsaved = useRef<Note | null>(null)
  const content = note.text
  const preview = useMemo(() => renderMarkdown(content), [content])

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
    setListOpen(false)
    if (!save()) return // leaving now would lose the text
    setNote(next)
    try { localStorage.setItem(CURRENT_KEY, next.id) } catch { /* storage full or blocked */ }
  }, [save])

  useEffect(() => {
    let list: Note[] = []
    let last: string | null = null
    try {
      list = adoptOldDocument(localStorage, DEFAULT)
      last = localStorage.getItem(CURRENT_KEY)
    } catch { /* storage full or blocked */ }
    setNotes(list)
    setNote(list.find((n) => n.id === last) ?? list[0] ?? newNote(DEFAULT))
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
    if (!save()) { setListOpen(false); return }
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
      setListOpen(false)
    }
  }

  function insertAt(wrap?: [string, string], prefix?: string) {
    const ta = [wideRef.current, narrowRef.current].find((el) => el && el.offsetParent !== null)
    if (!ta) return
    const { selectionStart: start, selectionEnd: end } = ta
    let at = start
    let until = end
    let text = ''
    let cursor = start
    if (wrap) {
      const [before, after] = wrap
      text = before + content.slice(start, end) + after
      cursor = end + before.length
    } else if (prefix) {
      // Headings, quotes and tasks only work at the start of a line.
      at = prefix.startsWith('\n') ? start : content.lastIndexOf('\n', start - 1) + 1
      until = at
      text = prefix
      cursor = start + prefix.length
    }
    ta.focus()
    ta.setSelectionRange(at, until)
    // Goes in like typing, so Ctrl+Z takes it back. Deprecated, but nothing else keeps the undo history.
    if (!document.execCommand('insertText', false, text)) edit(content.slice(0, at) + text + content.slice(until))
    requestAnimationFrame(() => ta.setSelectionRange(cursor, cursor))
  }

  const exportMd = () => void saveFile(new File([content], noteFileName(content), { type: 'text/markdown' }))

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  const editorEl = (
    <textarea
      ref={narrowRef}
      aria-label="Markdown"
      value={content}
      onChange={(e) => edit(e.target.value)}
      className="h-full w-full resize-none rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder:text-fg/50 focus:border-accent"
      style={{ minHeight: '60vh' }}
    />
  )

  const previewEl = (
    <div
      className="h-full overflow-y-auto rounded-xl border border-border bg-surface p-6 md-preview"
      style={{ minHeight: '60vh' }}
      dangerouslySetInnerHTML={{ __html: preview }}
    />
  )

  return (
    <ToolShell name="Markdown Editor" icon="📝" description="Write Markdown with live preview and auto-save" wide>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setListOpen(true)} className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 text-left transition-colors hover:border-accent/50 sm:max-w-md ${FOCUS}`}>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{noteTitle(content)}</span>
            <span className="shrink-0 text-xs text-fg/70">{notes.length > 1 ? `All ${notes.length} notes` : 'Notes'}</span>
          </button>
          <button type="button" onClick={() => { open(newNote()); if (view === 'preview') setView('write') }} disabled={!content.trim()} className={`shrink-0 disabled:opacity-40 ${SECONDARY}`}>New</button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {TOOLBAR.map((item) => (
            <button key={item.label} title={item.title} aria-label={item.title}
              onClick={() => insertAt(
                item.wrap as [string, string] | undefined,
                item.prefix
              )}
              className="rounded-lg border border-border bg-surface h-9 min-w-9 px-2.5 font-mono text-xs text-fg/70 hover:border-accent/40 hover:text-fg transition-colors">
              {item.label}
            </button>
          ))}
          <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
            <span role="status" className={`mr-auto self-center text-xs ${status === 'failed' ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-fg/70'}`}>
              {status === 'failed' ? 'Not saved: storage is full. Export this note.' : <><span className="font-mono">{wordCount}</span> words · {status === 'saving' ? 'saving' : 'saved'}</>}
            </span>
            {(['split', 'write', 'preview'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)}
                className={`rounded-lg border h-9 px-2.5 text-xs font-medium capitalize transition-colors ${view === v ? 'border-accent bg-accent/20 text-accent-soft' : 'border-border bg-surface text-fg/70 hover:text-fg'}`}>
                {v}
              </button>
            ))}
            <button type="button" onClick={exportMd} className={BUTTON}>
              Export
            </button>
          </div>
        </div>

        {/* Editor / Preview */}
        {view === 'split' ? (
          <>
            {/* Desktop: resizable side-by-side */}
            <div className="hidden sm:block" style={{ height: '68vh' }}>
              <ResizablePanel
                storageKey="markdown-editor"
                defaultSplit={50}
                left={
                  <textarea
                    ref={wideRef}
                    aria-label="Markdown"
                    value={content}
                    onChange={(e) => edit(e.target.value)}
                    className="h-full w-full resize-none rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder:text-fg/50 focus:border-accent"
                  />
                }
                right={
                  <div
                    className="h-full overflow-y-auto rounded-xl border border-border bg-surface p-6 md-preview"
                    dangerouslySetInnerHTML={{ __html: preview }}
                  />
                }
              />
            </div>
            {/* Mobile: stacked */}
            <div className="flex flex-col gap-4 sm:hidden">
              {editorEl}
              {previewEl}
            </div>
          </>
        ) : (
          <div>
            {view === 'write' && editorEl}
            {view === 'preview' && previewEl}
          </div>
        )}
      </div>
      {listOpen && <NotesSheet notes={notes} current={note.id} onOpen={open} onDelete={remove} onImport={importFiles} onClose={() => setListOpen(false)} />}
    </ToolShell>
  )
}
