// Shared cluster-meta helpers for the Task Queue tool (picker + cluster page).
// Single source of truth for how a cluster's display name is resolved/stored,
// so every entry point (create, join by ID, open by link, sync, pull) agrees.

export interface ClusterMeta {
  id: string
  name: string
  createdAt: number
  lastAccessed: number
  /** Time of the DB version this device's tasks come from; a different one there means someone else synced. */
  baseStamp?: number
}

export const LS_CLUSTERS = 'wv-task-queue-clusters'

export function tasksKey(id: string): string {
  return `wv-task-queue-${id}`
}

export function placeholderName(id: string): string {
  return `Cụm ${id}`
}

/** True when the name carries no real information (empty or auto-generated). */
export function isPlaceholderName(name: string | null | undefined, id: string): boolean {
  const n = (name ?? '').trim()
  return n === '' || n === placeholderName(id)
}

/**
 * Accepts a raw ID or a pasted link (".../tools/task-queue/<id>?x#y")
 * and returns the bare cluster ID.
 */
export function normalizeClusterId(input: string): string {
  let s = input.trim()
  const m = s.match(/\/tools\/task-queue\/([^/?#\s]+)/i)
  if (m) s = m[1]
  try { s = decodeURIComponent(s) } catch { /* keep as is */ }
  return s.trim().toLowerCase()
}

export function loadClusters(): ClusterMeta[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LS_CLUSTERS) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isClusterMeta) : []
  } catch { return [] }
}

/** Storage can hold anything — a row without a usable id/name/time would crash the picker. */
function isClusterMeta(value: unknown): value is ClusterMeta {
  if (typeof value !== 'object' || value === null) return false
  const c = value as { id?: unknown; name?: unknown; createdAt?: unknown; lastAccessed?: unknown }
  return typeof c.id === 'string' && c.id !== '' && typeof c.name === 'string'
    && typeof c.createdAt === 'number' && typeof c.lastAccessed === 'number'
}

export function saveClusters(list: ClusterMeta[]): void {
  localStorage.setItem(LS_CLUSTERS, JSON.stringify(list))
}

/**
 * Create or update a cluster's meta entry (deduplicated by id).
 * A real name always wins over a placeholder; a placeholder never
 * overwrites a real name already stored.
 */
export function upsertClusterMeta(id: string, name?: string | null): ClusterMeta {
  const now  = Date.now()
  const list = loadClusters()
  const existing = list.find(c => c.id === id)
  const incomingReal = !isPlaceholderName(name, id)

  let meta: ClusterMeta
  if (existing) {
    meta = {
      ...existing,
      name: incomingReal
        ? (name as string).trim()
        : (isPlaceholderName(existing.name, id) ? placeholderName(id) : existing.name),
      lastAccessed: now,
    }
  } else {
    meta = {
      id,
      name: incomingReal ? (name as string).trim() : placeholderName(id),
      createdAt: now,
      lastAccessed: now,
    }
  }

  saveClusters([meta, ...list.filter(c => c.id !== id)])
  return meta
}

export function setBaseStamp(id: string, baseStamp: number): void {
  saveClusters(loadClusters().map(c => (c.id === id ? { ...c, baseStamp } : c)))
}

export interface CloudRow<T> {
  data?: { tasks?: T[]; name?: string }
  synced_at?: string
}

/** Fetch a snapshot. Returns null on 404, throws on network/server error. */
export async function fetchCloudRow<T>(id: string): Promise<CloudRow<T> | null> {
  const res = await fetch(`/api/task-queue?id=${encodeURIComponent(id)}`, { cache: 'no-store' })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return await res.json() as CloudRow<T>
}
