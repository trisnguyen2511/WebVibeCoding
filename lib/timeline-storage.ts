import type { Project, Task, TimeEntry, ExportData } from './timeline-types'

export function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

/** Today as YYYY-MM-DD on the user's clock (toISOString would give yesterday until 7am in Vietnam). */
export function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const PROJECTS_KEY = 'timeline:projects'
const TASKS_KEY = 'timeline:tasks'

function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value))
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Storage (or an imported file) can hold anything. Rows that cannot be a project are dropped and the
 * parts every screen reads without checking (sprints, sprint settings, dates) are filled in, so one bad
 * row cannot crash the project list.
 */
export function sanitizeProjects(raw: unknown): Project[] {
  if (!Array.isArray(raw)) return []
  const out: Project[] = []
  for (const row of raw as unknown[]) {
    if (!isRecord(row) || typeof row.id !== 'string' || row.id === '' || typeof row.name !== 'string') continue
    const p = row as unknown as Project
    const cfg = isRecord(row.sprintConfig) ? (row.sprintConfig as unknown as Project['sprintConfig']) : undefined
    const createdAt = typeof row.createdAt === 'string' ? row.createdAt : new Date(0).toISOString()
    out.push({
      ...p,
      sprints: Array.isArray(row.sprints) ? p.sprints.filter(s => isRecord(s) && typeof s.id === 'string' && typeof s.startDate === 'string' && typeof s.endDate === 'string') : [],
      sprintConfig: {
        ...cfg,
        defaultStartDayOfWeek: typeof cfg?.defaultStartDayOfWeek === 'number' ? cfg.defaultStartDayOfWeek : 1,
        defaultWeeksPerSprint: typeof cfg?.defaultWeeksPerSprint === 'number' ? cfg.defaultWeeksPerSprint : 2,
      },
      createdAt,
      updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : createdAt,
    })
  }
  return out
}

/** Same idea for tasks: keep rows that belong to a project, and give them the lists/numbers the views assume. */
export function sanitizeTasks(raw: unknown): Task[] {
  if (!Array.isArray(raw)) return []
  const out: Task[] = []
  for (const row of raw as unknown[]) {
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.projectId !== 'string') continue
    const t = row as unknown as Task
    out.push({
      ...t,
      title: typeof row.title === 'string' ? row.title : '',
      timeEntries: Array.isArray(row.timeEntries) ? t.timeEntries.filter(e => isRecord(e) && typeof e.id === 'string') : [],
      order: typeof row.order === 'number' && Number.isFinite(row.order) ? row.order : 0,
    })
  }
  return out
}

export function getProjects(): Project[] {
  return sanitizeProjects(read<unknown>(PROJECTS_KEY, []))
}

export function getProject(id: string): Project | undefined {
  return getProjects().find(p => p.id === id)
}

export function saveProject(project: Project): void {
  const all = getProjects()
  const idx = all.findIndex(p => p.id === project.id)
  if (idx >= 0) all[idx] = project
  else all.push(project)
  write(PROJECTS_KEY, all)
}

export function deleteProject(id: string): void {
  write(PROJECTS_KEY, getProjects().filter(p => p.id !== id))
  write(TASKS_KEY, getAllTasks().filter(t => t.projectId !== id))
  localStorage.removeItem(`timeline:synced:${id}`)
}

function getAllTasks(): Task[] {
  return sanitizeTasks(read<unknown>(TASKS_KEY, []))
}

function dedupeJiraTasks(list: Task[]): Task[] {
  // Semantic dedup: two tasks are the same Jira issue if they share jiraKey OR jiraId
  const byKey = new Map<string, Task>()
  const byId  = new Map<string, Task>()
  for (const t of list) {
    if (!t.jiraKey && !t.jiraId) continue
    const prev = (t.jiraKey ? byKey.get(t.jiraKey) : undefined) ?? (t.jiraId ? byId.get(t.jiraId) : undefined)
    const better = !prev || (t.timeEntries?.length ?? 0) > (prev.timeEntries?.length ?? 0) ? t : prev
    if (t.jiraKey) byKey.set(t.jiraKey, better)
    if (t.jiraId)  byId.set(t.jiraId,  better)
  }
  // Collect unique winners preserving first-occurrence order
  const emitted = new Set<string>()
  const result: Task[] = []
  for (const t of list) {
    if (!t.jiraKey && !t.jiraId) { result.push(t); continue }
    const winner = (t.jiraKey ? byKey.get(t.jiraKey) : undefined) ?? (t.jiraId ? byId.get(t.jiraId) : undefined)
    if (!winner || emitted.has(winner.id)) continue
    emitted.add(winner.id)
    result.push(winner)
  }
  return result
}

export function getTasks(projectId: string): Task[] {
  const all = getAllTasks()
  const filtered = all.filter(t => t.projectId === projectId).sort((a, b) => a.order - b.order)
  const deduped = dedupeJiraTasks(filtered)
  if (deduped.length < filtered.length) {
    // Auto-heal storage: remove duplicate Jira tasks
    const keptIds = new Set(deduped.map(t => t.id))
    write(TASKS_KEY, all.filter(t => t.projectId !== projectId || keptIds.has(t.id)))
  }
  return deduped
}

export function getTask(id: string): Task | undefined {
  return getAllTasks().find(t => t.id === id)
}

export function saveTask(task: Task): void {
  const all = getAllTasks()
  const idx = all.findIndex(t => t.id === task.id)
  if (idx >= 0) all[idx] = task
  else all.push(task)
  write(TASKS_KEY, all)
}

export function deleteTask(id: string): void {
  write(TASKS_KEY, getAllTasks().filter(t => t.id !== id))
}

export function upsertTimeEntry(taskId: string, entry: TimeEntry): void {
  const all = getAllTasks()
  const task = all.find(t => t.id === taskId)
  if (!task) return
  const idx = task.timeEntries.findIndex(e => e.id === entry.id)
  if (idx >= 0) task.timeEntries[idx] = entry
  else task.timeEntries.push(entry)
  task.updatedAt = new Date().toISOString()
  write(TASKS_KEY, all)
}

export function deleteTimeEntry(taskId: string, entryId: string): void {
  const all = getAllTasks()
  const task = all.find(t => t.id === taskId)
  if (!task) return
  task.timeEntries = task.timeEntries.filter(e => e.id !== entryId)
  task.updatedAt = new Date().toISOString()
  write(TASKS_KEY, all)
}

export const PROXY_PORT_KEY  = 'timeline:proxy:port'
export const PROXY_TOKEN_KEY = 'timeline:proxy:token'

export function exportData(projectId?: string, opts?: { includeSensitive?: boolean; includeProxyToken?: boolean }): ExportData {
  const rawProjects = projectId ? getProjects().filter(p => p.id === projectId) : getProjects()
  const projects: Project[] = rawProjects.map(p => {
    if (opts?.includeSensitive || !p.jiraConfig) return p
    return { ...p, jiraConfig: { ...p.jiraConfig, token: '' } }
  })
  const projectIds = new Set(projects.map(p => p.id))
  const tasks = getAllTasks().filter(t => projectIds.has(t.projectId))
  const collapsedParents: Record<string, string[]> = {}
  Array.from(projectIds).forEach(id => {
    try {
      const raw = localStorage.getItem(`timeline:collapsed:${id}`)
      if (raw) collapsedParents[id] = JSON.parse(raw) as string[]
    } catch { /* noop */ }
  })
  const result: ExportData = { version: '1.0', exportedAt: new Date().toISOString(), projects, tasks, collapsedParents }
  if (opts?.includeProxyToken) {
    const port  = localStorage.getItem(PROXY_PORT_KEY)  || '8765'
    const token = localStorage.getItem(PROXY_TOKEN_KEY) || ''
    if (token) result.proxyConfig = { port, token }
  }
  return result
}

export function importData(data: ExportData): void {
  // Check both before writing either, so a wrong file changes nothing
  if (!Array.isArray(data?.projects) || !Array.isArray(data.tasks)) throw new Error('not a timeline export')
  const existing = getProjects()
  for (const p of sanitizeProjects(data.projects)) {
    const idx = existing.findIndex(e => e.id === p.id)
    if (idx >= 0) existing[idx] = p
    else existing.push(p)
  }
  write(PROJECTS_KEY, existing)

  const existingTasks = getAllTasks()
  for (const t of sanitizeTasks(data.tasks)) {
    const idx = existingTasks.findIndex(e => e.id === t.id)
    if (idx >= 0) existingTasks[idx] = t
    else existingTasks.push(t)
  }
  write(TASKS_KEY, existingTasks)

  if (data.collapsedParents) {
    for (const [id, keys] of Object.entries(data.collapsedParents)) {
      try { localStorage.setItem(`timeline:collapsed:${id}`, JSON.stringify(keys)) } catch { /* noop */ }
    }
  }
  if (data.proxyConfig?.token) {
    try {
      localStorage.setItem(PROXY_PORT_KEY,  data.proxyConfig.port  || '8765')
      localStorage.setItem(PROXY_TOKEN_KEY, data.proxyConfig.token)
    } catch { /* noop */ }
  }
}
