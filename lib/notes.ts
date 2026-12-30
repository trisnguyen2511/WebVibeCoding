/** Notes of the Markdown editor, kept in this browser. */
export interface Note { id: string; text: string; at: number }

export const NOTES_KEY = 'wv-markdown-notes'
/** Where the single document lived before there were several. Also written by restoring an old backup. */
export const OLD_KEY = 'wv-markdown-content'

function isNote(x: unknown): x is Note {
  if (typeof x !== 'object' || x === null) return false
  const n = x as Record<string, unknown>
  return typeof n.id === 'string' && typeof n.text === 'string' && typeof n.at === 'number'
}

/** Newest first. */
export function readNotes(store: Storage): Note[] {
  try {
    const list: unknown = JSON.parse(store.getItem(NOTES_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter(isNote).sort((a, b) => b.at - a.at) : []
  } catch {
    return []
  }
}

const write = (store: Storage, notes: Note[]) => store.setItem(NOTES_KEY, JSON.stringify(notes))

export const newNote = (text = '', at = Date.now()): Note => ({ id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, text, at })

/**
 * Writes one note and leaves the others as they are in storage, so two open tabs don't undo each other's work.
 * A note without text is removed. Throws when the storage is full.
 */
export function saveNote(store: Storage, note: Note): Note[] {
  const rest = readNotes(store).filter((n) => n.id !== note.id)
  const next = note.text.trim() ? [note, ...rest].sort((a, b) => b.at - a.at) : rest
  write(store, next)
  return next
}

export function deleteNote(store: Storage, id: string): Note[] {
  const next = readNotes(store).filter((n) => n.id !== id)
  write(store, next)
  return next
}

/** Turns the document of earlier versions into a note. It is only removed once the note is safely written. */
export function adoptOldDocument(store: Storage, sample: string | string[]): Note[] {
  const old = store.getItem(OLD_KEY)
  let notes = readNotes(store)
  if (old === null) return notes
  // The sample text has been reworded over time; none of its versions is something the person wrote.
  const samples = typeof sample === 'string' ? [sample] : sample
  if (old.trim() && !samples.includes(old) && !notes.some((n) => n.text === old)) notes = saveNote(store, newNote(old))
  store.removeItem(OLD_KEY)
  return notes
}

export const UNTITLED = 'Chưa có tiêu đề'
const HAS_WORD = new RegExp('[\\p{L}\\p{N}]', 'u')

/** First line with text, without its Markdown marks. */
export function noteTitle(text: string): string {
  for (const line of text.split('\n')) {
    const clean = line.replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+)/, '').replace(/[*_`~]/g, '').trim()
    if (HAS_WORD.test(clean)) return clean.slice(0, 80)
  }
  return UNTITLED
}

export function noteFileName(text: string): string {
  const name = noteTitle(text).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
  return `${name || 'note'}.md`
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()

/** Notes with every word of the query somewhere in them; accents and letter case don't matter. */
export function searchNotes(notes: Note[], query: string): Note[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return words.length === 0 ? notes : notes.filter((n) => { const t = plain(n.text); return words.every((w) => t.includes(w)) })
}
