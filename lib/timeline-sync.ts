import type { Task } from './timeline-types'

/** When this device last pulled from or synced to the cloud, per project. */
const syncedKey = (projectId: string) => `timeline:synced:${projectId}`
export const lastSyncOf = (projectId: string) => { try { return localStorage.getItem(syncedKey(projectId)) } catch { return null } }
export const markSynced = (projectId: string) => { try { localStorage.setItem(syncedKey(projectId), new Date().toISOString()) } catch { /* only used for a warning */ } }

/** Cloud tasks a Sync would lose: edited more recently there, or added there since this device last synced. */
export function lostBySync(local: Task[], cloud: Task[], lastSync: string | null): Task[] {
  const mine = new Map(local.map((t) => [t.id, t]))
  return cloud.filter((c) => c.updatedAt > (mine.get(c.id)?.updatedAt ?? lastSync ?? ''))
}

/** Tasks here a Pull would set back to an older version. */
export function lostByPull(local: Task[], cloud: Task[]): Task[] {
  const theirs = new Map(cloud.map((t) => [t.id, t]))
  return local.filter((t) => t.updatedAt > (theirs.get(t.id)?.updatedAt ?? t.updatedAt))
}

export function namesOf(tasks: Task[]): string {
  const shown = tasks.slice(0, 3).map((t) => `• ${t.jiraKey ? `${t.jiraKey} ` : ''}${t.title}`)
  if (tasks.length > 3) shown.push(`• and ${tasks.length - 3} more`)
  return shown.join('\n')
}
