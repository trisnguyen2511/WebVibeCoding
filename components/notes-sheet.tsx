'use client'
import { useMemo, useState } from 'react'
import { FIELD, FOCUS, SECONDARY, Sheet } from '@/components/tool-ui'
import { noteTitle, searchNotes, type Note } from '@/lib/notes'

const when = (at: number) => new Date(at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** All notes: open, search, delete, import files. */
export function NotesSheet({ notes, current, onOpen, onDelete, onImport, onClose }: {
  notes: Note[]
  current: string
  onOpen: (note: Note) => void
  onDelete: (id: string) => void
  onImport: (files: File[]) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [asking, setAsking] = useState<string | null>(null)
  const found = useMemo(() => searchNotes(notes, query), [notes, query])

  return (
    <Sheet title="Ghi chú" onClose={onClose}>
      {notes.length > 4 && <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm trong ghi chú" aria-label="Tìm trong ghi chú" className={`mb-3 ${FIELD}`} />}
      {notes.length === 0 && <p className="mb-4 text-sm text-fg/70">Chưa lưu ghi chú nào. Viết vài chữ là ghi chú hiện ở đây.</p>}
      {notes.length > 0 && found.length === 0 && <p className="mb-4 text-sm text-fg/70">Không ghi chú nào có “{query.trim()}”.</p>}
      <ul className="-mx-2 mb-4 space-y-0.5">
        {found.map((n) => {
          const title = noteTitle(n.text)
          return (
            <li key={n.id} className={`flex items-center gap-1 rounded-xl ${n.id === current ? 'bg-accent/10' : ''}`}>
              <button type="button" onClick={() => onOpen(n)} aria-current={n.id === current || undefined} className={`min-w-0 flex-1 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-overlay/[0.05] ${FOCUS}`}>
                <span className="block truncate text-sm font-medium text-fg">{title}</span>
                <span className="mt-0.5 block font-mono text-xs text-fg/60">{when(n.at)}</span>
              </button>
              {asking === n.id ? (
                <button type="button" autoFocus onBlur={() => setAsking(null)} onClick={() => { setAsking(null); onDelete(n.id) }} className={`min-h-[44px] shrink-0 rounded-lg bg-red-500/15 px-3 text-xs font-medium text-red-400 [[data-theme=light]_&]:text-red-700 ${FOCUS}`}>Xoá hẳn</button>
              ) : (
                <button type="button" onClick={() => setAsking(n.id)} aria-label={`Xoá ${title}`} className={`h-11 w-11 shrink-0 rounded-lg text-sm text-fg/60 hover:text-fg ${FOCUS}`}>✕</button>
              )}
            </li>
          )
        })}
      </ul>
      <label className={`flex cursor-pointer items-center justify-center focus-within:ring-2 focus-within:ring-accent/70 ${SECONDARY}`}>
        Mở file .md hoặc .txt
        <input type="file" multiple accept=".md,.markdown,.txt,text/markdown,text/plain" className="sr-only" onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; if (files.length) onImport(files) }} />
      </label>
    </Sheet>
  )
}
