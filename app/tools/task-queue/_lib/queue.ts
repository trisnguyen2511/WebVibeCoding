// Pure helpers for the task list of one cluster.

export type TaskState = 'pending' | 'partial' | 'done'

export interface Task {
  id: string
  name: string
  state: TaskState
  partialPercent: number
  timerMs: number
  timerRunning: boolean
  createdAt: number
  linkTitles?: Record<string, string>
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback)

/** Tasks from storage, the DB or a file. Timers come back stopped; null when it isn't a task list at all. */
export function readTasks(raw: unknown): Task[] | null {
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  return raw.flatMap((t: unknown): Task[] => {
    if (!isObj(t) || typeof t.id !== 'string' || typeof t.name !== 'string' || !t.name.trim() || seen.has(t.id)) return []
    seen.add(t.id)
    const titles = isObj(t.linkTitles) ? Object.entries(t.linkTitles).filter((e): e is [string, string] => typeof e[1] === 'string') : []
    return [{
      id: t.id,
      name: t.name,
      state: t.state === 'done' || t.state === 'partial' ? t.state : 'pending',
      partialPercent: Math.min(100, num(t.partialPercent, 50)),
      timerMs: num(t.timerMs, 0),
      timerRunning: false,
      createdAt: num(t.createdAt, 0),
      ...(titles.length ? { linkTitles: Object.fromEntries(titles) } : {}),
    }]
  })
}

/** Swaps a task with its neighbour in the queue, stepping over finished tasks stored in between. */
export function moveInQueue(tasks: Task[], id: string, dir: -1 | 1): Task[] {
  const from = tasks.findIndex((t) => t.id === id)
  if (from < 0) return tasks
  let to = from + dir
  while (tasks[to]?.state === 'done') to += dir
  if (!tasks[to]) return tasks
  const out = tasks.slice()
  out[from] = tasks[to]
  out[to] = tasks[from]
  return out
}

/** Puts removed tasks back where they were; whatever changed since stays. */
export function putBack(tasks: Task[], removed: { task: Task; index: number }[]): Task[] {
  const out = tasks.slice()
  for (const { task, index } of removed) {
    if (!out.some((t) => t.id === task.id)) out.splice(Math.min(index, out.length), 0, { ...task, timerRunning: false })
  }
  return out
}

const key = (tasks: Task[]) => JSON.stringify(tasks.map((t) => [t.id, t.name, t.state, t.state === 'partial' ? t.partialPercent : 0, Math.floor(t.timerMs / 1000)]))
export const sameTasks = (a: Task[], b: Task[]) => key(a) === key(b)

export const foldText = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
