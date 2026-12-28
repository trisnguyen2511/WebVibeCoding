import { applyBackup, backupText, collectBackup, readBackup } from '@/lib/backup'

const project = { id: 'p1', name: 'A', sprints: [], sprintConfig: {}, jiraConfig: { host: 'h', email: 'e', token: 'SECRET' } }
const task = { id: 't1', projectId: 'p1', title: 'x', timeEntries: [] }
const set = (k: string, v: unknown) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))

beforeEach(() => {
  localStorage.clear()
  set('wv-lunar-reminders', [{ id: 'r' }])
  set('wv-markdown-content', '# Chào "bạn"')
  set('timeline:projects', [project])
  set('timeline:tasks', [task])
})

it('goes out and back unchanged, tokens staying on the machine', () => {
  const before = { ...localStorage }
  const text = backupText(collectBackup(localStorage))
  expect(text).not.toContain('SECRET')
  set('wv-markdown-content', 'khác')
  set('timeline:projects', [{ ...project, name: 'B' }])
  expect(applyBackup(localStorage, readBackup(text)!)).toBe(true)
  expect({ ...localStorage }).toEqual(before)
})

it('never includes chat, API keys or proxy tokens', () => {
  for (const k of ['wv-chat-session', 'wv-chat-cache-1', 'timeline:proxy:token', 'agnes-ai-api-key']) set(k, 'SECRET')
  expect(backupText(collectBackup(localStorage))).not.toContain('SECRET')
})

it('leaves other tools and unknown keys alone', () => {
  const file = JSON.stringify({ app: 'webvibecoding', version: 1, date: 'x', data: { 'wv-markdown-content': 'mới', 'wv-chat-session': 'evil', 'timeline:tasks': [{ id: 1 }], 'wv-split-bill': [] } })
  const b = readBackup(file)!
  expect([b.labels, b.date]).toEqual([['Markdown'], ''])
  applyBackup(localStorage, b)
  expect(localStorage.getItem('wv-chat-session')).toBeNull()
  expect(JSON.parse(localStorage.getItem('timeline:tasks')!)).toEqual([task])
})

it('refuses files that are not a backup', () => {
  for (const t of ['', 'x', 'null', '[]', '{}', '{"app":"webvibecoding","version":1,"data":{}}', '{"app":"webvibecoding","version":2,"data":{"wv-markdown-content":"a"}}']) expect(readBackup(t)).toBeNull()
})

it('puts everything back when storage is full', () => {
  const before = { ...localStorage }
  const b = readBackup(backupText({ ...collectBackup(localStorage), data: { 'wv-lunar-reminders': [], 'wv-markdown-content': 'z' } }))!
  const real = Storage.prototype.setItem
  let calls = 0
  const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
    if (++calls === 2) throw new DOMException('full', 'QuotaExceededError')
    real.call(this, k, v)
  })
  expect(applyBackup(localStorage, b)).toBe(false)
  spy.mockRestore()
  expect({ ...localStorage }).toEqual(before)
})
