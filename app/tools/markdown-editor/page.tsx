'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { renderMarkdown } from '@/lib/markdown'
import { ResizablePanel } from '@/components/resizable-panel'

const LS_KEY = 'wv-markdown-content'
const DEFAULT = `# Welcome to Markdown Editor

Start writing here. Your notes are **auto-saved** in the browser.

## Features
- Live preview
- Auto-save to localStorage
- Export as .md file

\`\`\`js
console.log('Hello, world!')
\`\`\`

> Tip: Use the toolbar buttons to insert formatting.
`

const TOOLBAR = [
  { label: 'B', title: 'Bold', wrap: ['**', '**'] },
  { label: 'I', title: 'Italic', wrap: ['_', '_'] },
  { label: 'H2', title: 'Heading', prefix: '## ' },
  { label: '`', title: 'Inline code', wrap: ['`', '`'] },
  { label: '```', title: 'Code block', wrap: ['```\n', '\n```'] },
  { label: '—', title: 'Horizontal rule', prefix: '\n---\n' },
  { label: '>', title: 'Blockquote', prefix: '> ' },
  { label: '[ ]', title: 'Task', prefix: '- [ ] ' },
]

export default function MarkdownEditorPage() {
  const [content, setContent] = useState('')
  const [preview, setPreview] = useState('')
  const [view, setView] = useState<'split' | 'write' | 'preview'>('split')
  // Split view renders a desktop and a phone editor (one hidden by CSS), so each needs its own ref.
  const wideRef = useRef<HTMLTextAreaElement>(null)
  const narrowRef = useRef<HTMLTextAreaElement>(null)
  const contentRef = useRef('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Load from localStorage
  useEffect(() => {
    const saved = localStorage.getItem(LS_KEY)
    setContent(saved ?? DEFAULT)
  }, [])

  // Debounced save + live preview
  useEffect(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      localStorage.setItem(LS_KEY, content)
    }, 500)
    setPreview(renderMarkdown(content))
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current) }
  }, [content])

  // Closing the tab right after typing must not lose the last half second.
  useEffect(() => { contentRef.current = content }, [content])
  useEffect(() => {
    const flush = () => { if (saveTimer.current) localStorage.setItem(LS_KEY, contentRef.current) }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [])

  const insertAt = useCallback((wrap?: [string, string], prefix?: string) => {
    const ta = [wideRef.current, narrowRef.current].find((el) => el && el.offsetParent !== null)
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const selected = content.slice(start, end)

    let newContent = content
    let newCursor = start

    if (wrap) {
      const [before, after] = wrap
      newContent = content.slice(0, start) + before + selected + after + content.slice(end)
      newCursor = start + before.length + selected.length
    } else if (prefix) {
      // Headings, quotes and tasks only work at the start of a line.
      const line = content.lastIndexOf('\n', start - 1) + 1
      const at = prefix.startsWith('\n') ? start : line
      newContent = content.slice(0, at) + prefix + content.slice(at)
      newCursor = start + prefix.length
    }

    setContent(newContent)
    setTimeout(() => {
      ta.focus()
      ta.setSelectionRange(newCursor, newCursor)
    }, 0)
  }, [content])

  const exportMd = () => {
    const blob = new Blob([content], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'notes.md'; a.click()
    URL.revokeObjectURL(url)
  }

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  const editorEl = (
    <textarea
      ref={narrowRef}
      aria-label="Markdown"
      value={content}
      onChange={(e) => setContent(e.target.value)}
      className="h-full w-full resize-none rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder-muted focus:border-accent"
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
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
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
            <span className="mr-auto self-center text-xs text-fg/70">{wordCount} words · auto-saved</span>
            {(['split', 'write', 'preview'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)}
                className={`rounded-lg border h-9 px-2.5 text-xs font-medium capitalize transition-colors ${view === v ? 'border-accent bg-accent/20 text-accent-soft' : 'border-border bg-surface text-fg/70 hover:text-fg'}`}>
                {v}
              </button>
            ))}
            <button onClick={exportMd}
              className="rounded-lg border border-border bg-surface h-9 px-2.5 text-xs text-fg/70 hover:text-fg transition-colors">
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
                    onChange={(e) => setContent(e.target.value)}
                    className="h-full w-full resize-none rounded-xl border border-border bg-surface p-4 font-mono text-sm text-fg outline-none placeholder-muted focus:border-accent"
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
    </ToolShell>
  )
}
