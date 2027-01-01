import { localToday } from './timeline-storage'

/**
 * Backup of what the tools keep in this browser, as one JSON file.
 *
 * Keys are an allow-list on purpose: chat sessions, API keys and tokens must never end up in a file people send around.
 * Add a tool here only if its data holds no secrets.
 */
type Kind = 'text' | 'list' | 'object' | 'projects' | 'tasks'

interface BackupGroup {
  label: string
  keys: Record<string, Kind>
}

export const BACKUP_GROUPS: BackupGroup[] = [
  { label: 'Tool đã ghim', keys: { 'wv-pinned-tools': 'list', 'wv-tool-history': 'list' } },
  { label: 'Lịch Âm', keys: { 'wv-lunar-reminders': 'list', 'wv-lunar-leave': 'object' } },
  { label: 'Ghi Điểm', keys: { 'wv-score-board': 'object' } },
  { label: 'Bầu Cua', keys: { 'wv-bau-cua': 'object' } },
  { label: 'Lô Tô', keys: { 'wv-lo-to': 'object' } },
  { label: 'Bốc Lì Xì', keys: { 'wv-li-xi': 'object' } },
  { label: 'AR Xây Nhà', keys: { 'wv-ar-xay-nha': 'object', 'wv-ar-toi': 'object' } },
  { label: 'Chia Tiền', keys: { 'wv-split-bill': 'object' } },
  { label: 'Mã QR', keys: { 'wv-qr-account': 'object', 'wv-qr-style': 'object' } },
  { label: 'Timeline', keys: { 'timeline:projects': 'projects', 'timeline:tasks': 'tasks' } },
  { label: 'Pomodoro', keys: { 'wv-pomodoro-tasks': 'list', 'wv-pomodoro-state': 'object', 'wv-pomodoro-history': 'list', 'wv-pomodoro-sound': 'object' } },
  { label: 'Lucky Wheel', keys: { 'wv-lucky-wheel': 'object' } },
  { label: 'Màu gần đây', keys: { 'wv-recent-colors': 'list' } },
  { label: 'Bảng màu đã lưu', keys: { 'wv-color-palettes': 'list' } },
  { label: 'Múi giờ', keys: { 'wv-date-time-zones': 'list' } },
  { label: 'Markdown', keys: { 'wv-markdown-notes': 'list', 'wv-markdown-content': 'text' } },
  { label: 'JSON Tools', keys: { 'wv-json-options': 'object' } },
  { label: 'Dữ Liệu Mẫu', keys: { 'wv-fake-data': 'object' } },
]

const APP = 'webvibecoding'
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

function parse(raw: string | null): unknown {
  try { return raw === null ? undefined : JSON.parse(raw) } catch { return undefined }
}

/** Timeline pages read these fields without checking, so a damaged item must be caught here. */
function fits(kind: Kind, v: unknown): boolean {
  if (kind === 'text') return typeof v === 'string'
  if (kind === 'object') return isObj(v)
  if (!Array.isArray(v)) return false
  if (kind === 'projects') return v.every((p) => isObj(p) && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.sprints) && isObj(p.sprintConfig))
  if (kind === 'tasks') return v.every((t) => isObj(t) && typeof t.id === 'string' && typeof t.projectId === 'string' && typeof t.title === 'string' && Array.isArray(t.timeEntries))
  return true
}

const isEmpty = (v: unknown) => v === '' || (Array.isArray(v) && v.length === 0)

const tokenOf = (project: unknown): string => {
  const jira = isObj(project) ? project.jiraConfig : null
  return isObj(jira) && typeof jira.token === 'string' ? jira.token : ''
}

const withToken = (project: Obj, token: string): Obj =>
  isObj(project.jiraConfig) ? { ...project, jiraConfig: { ...project.jiraConfig, token } } : project

export interface Backup {
  date: string
  data: Record<string, unknown>
  /** Names of the tools in the file, for people to check before restoring. */
  labels: string[]
}

const labelsOf = (data: Record<string, unknown>) =>
  BACKUP_GROUPS.filter((g) => Object.keys(g.keys).some((k) => k in data)).map((g) => g.label)

export function collectBackup(store: Storage): Backup {
  const data: Record<string, unknown> = {}
  for (const group of BACKUP_GROUPS) {
    for (const [key, kind] of Object.entries(group.keys)) {
      const raw = store.getItem(key)
      const value = kind === 'text' ? raw : parse(raw)
      if (!fits(kind, value) || isEmpty(value)) continue
      data[key] = kind === 'projects' ? (value as Obj[]).map((p) => withToken(p, '')) : value
    }
  }
  return { date: localToday(), data, labels: labelsOf(data) }
}

export const backupText = (b: Backup) => JSON.stringify({ app: APP, version: 1, date: b.date, data: b.data }, null, 2)

/** Reads a backup file. Unknown keys and damaged parts are left out; null when nothing usable is in it. */
export function readBackup(text: string): Backup | null {
  const file = parse(text)
  if (!isObj(file) || file.app !== APP || file.version !== 1 || !isObj(file.data)) return null
  const data: Record<string, unknown> = {}
  for (const group of BACKUP_GROUPS) {
    for (const [key, kind] of Object.entries(group.keys)) {
      if (Object.prototype.hasOwnProperty.call(file.data, key) && fits(kind, file.data[key])) data[key] = file.data[key]
    }
  }
  const date = typeof file.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(file.date) ? file.date : ''
  return Object.keys(data).length ? { date, data, labels: labelsOf(data) } : null
}

/** Replaces the data of the tools in the backup and no others. If anything fails, everything is put back. */
export function applyBackup(store: Storage, backup: Backup): boolean {
  const before = Object.keys(backup.data).map((key) => [key, store.getItem(key)] as const)
  const current = parse(store.getItem('timeline:projects'))
  const tokens = new Map((Array.isArray(current) ? current : []).filter(isObj).map((p) => [p.id, tokenOf(p)]))
  try {
    for (const [key, value] of Object.entries(backup.data)) {
      // Tokens are not in the file, so keep the ones already on this machine.
      const next = key === 'timeline:projects' ? (value as Obj[]).map((p) => withToken(p, tokens.get(p.id) ?? '')) : value
      store.setItem(key, typeof next === 'string' ? next : JSON.stringify(next))
    }
    return true
  } catch {
    for (const [key] of before) store.removeItem(key)
    for (const [key, raw] of before) if (raw !== null) store.setItem(key, raw)
    return false
  }
}
