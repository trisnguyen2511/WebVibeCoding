import { NOTES_KEY, OLD_KEY, adoptOldDocument, deleteNote, newNote, noteFileName, noteTitle, readNotes, saveNote, searchNotes } from '@/lib/notes'

beforeEach(() => localStorage.clear())
const texts = () => readNotes(localStorage).map((n) => n.text)

it('keeps the document of earlier versions as a note, once', () => {
  localStorage.setItem(OLD_KEY, '# Cũ')
  expect(adoptOldDocument(localStorage, 'sample').map((n) => n.text)).toEqual(['# Cũ'])
  expect(localStorage.getItem(OLD_KEY)).toBeNull()
  // An old backup restored later brings the same or another document back.
  localStorage.setItem(OLD_KEY, '# Cũ')
  expect(adoptOldDocument(localStorage, 'sample')).toHaveLength(1)
  localStorage.setItem(OLD_KEY, 'khác')
  expect(adoptOldDocument(localStorage, 'sample')).toHaveLength(2)
  for (const nothing of ['sample', '  \n']) {
    localStorage.setItem(OLD_KEY, nothing)
    expect(adoptOldDocument(localStorage, 'sample')).toHaveLength(2)
  }
  // The sample was reworded: neither the old wording nor the new one is the person's own note.
  for (const sample of ['old sample', 'mẫu mới']) {
    localStorage.setItem(OLD_KEY, sample)
    expect(adoptOldDocument(localStorage, ['mẫu mới', 'old sample'])).toHaveLength(2)
    expect(localStorage.getItem(OLD_KEY)).toBeNull()
  }
})

it('does not drop the old document when the note cannot be written', () => {
  localStorage.setItem(OLD_KEY, 'quan trọng')
  const full = { getItem: (k: string) => localStorage.getItem(k), setItem: () => { throw new Error('full') }, removeItem: (k: string) => localStorage.removeItem(k) } as unknown as Storage
  expect(() => adoptOldDocument(full, '')).toThrow()
  expect(localStorage.getItem(OLD_KEY)).toBe('quan trọng')
})

it('writes one note without touching what another tab saved', () => {
  const a = newNote('a', 1)
  const b = newNote('b', 2)
  saveNote(localStorage, a)
  saveNote(localStorage, b)
  saveNote(localStorage, { ...a, text: 'a2', at: 3 })
  expect(texts()).toEqual(['a2', 'b'])
  saveNote(localStorage, { ...b, text: '  ', at: 4 })
  expect(texts()).toEqual(['a2'])
  expect(deleteNote(localStorage, a.id)).toEqual([])
})

it('survives damaged storage', () => {
  for (const bad of ['x', '{}', 'null', '[1,null,{"id":"a"}]']) { localStorage.setItem(NOTES_KEY, bad); expect(readNotes(localStorage)).toEqual([]) }
})

it('names notes and files', () => {
  expect(['\n\n## Họp *tuần* này\nx', '- [ ] Mua `sữa`', '---\n> trích', '1. Một', '', '***', '日本'].map(noteTitle)).toEqual(['Họp tuần này', 'Mua sữa', 'trích', 'Một', 'Chưa có tiêu đề', 'Chưa có tiêu đề', '日本'])
  expect([noteFileName('# a/b: c?'), noteFileName(''), noteFileName(`# ${'x'.repeat(200)}`)]).toEqual(['a b c.md', 'Chưa có tiêu đề.md', `${'x'.repeat(60)}.md`])
})

it('searches without accents', () => {
  const notes = [newNote('Đi chợ mua sữa'), newNote('Họp dự án')]
  expect(['cho sua', 'ĐI', 'du an', 'zzz', ''].map((q) => searchNotes(notes, q).length)).toEqual([1, 1, 1, 0, 2])
})
