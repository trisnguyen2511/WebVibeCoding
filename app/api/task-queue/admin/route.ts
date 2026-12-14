import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { toSearchKey, toLikePattern } from '../search-key'

// Admin listing of Task Queue clusters stored in the DB.
// Protected by a 6-digit PIN from TASK_QUEUE_ADMIN_PIN (server-only env var),
// falling back to "000000" when unset. Search + pagination run in the DB.

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const DEFAULT_PIN  = '000000'
const PAGE_SIZE    = 20

function adminPin(): string {
  const v = (process.env.TASK_QUEUE_ADMIN_PIN ?? '').trim()
  return /^\d{6}$/.test(v) ? v : DEFAULT_PIN
}

function pinMatches(input: string): boolean {
  const a = Buffer.from(input)
  const b = Buffer.from(adminPin())
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Clusters synced before `nameSearch` existed can only be matched with exact
 * accents. Fill it in (a batch per request; a no-op query once all are done).
 * The `nameSearch=is.null` guard means a concurrent Sync is never overwritten.
 */
async function backfillNameSearch(headers: Record<string, string>): Promise<void> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/task_queue_snapshots?select=id,data&data->>nameSearch=is.null&limit=200`,
    { headers, cache: 'no-store' },
  )
  if (!res.ok) return
  const rows = await res.json() as { id: string; data: Record<string, unknown> | null }[]
  await Promise.all(rows.map(r => {
    const name = typeof r.data?.name === 'string' ? r.data.name : ''
    return fetch(
      `${SUPABASE_URL}/rest/v1/task_queue_snapshots?id=eq.${encodeURIComponent(r.id)}&data->>nameSearch=is.null`,
      {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ data: { ...(r.data ?? {}), nameSearch: toSearchKey(name) } }),
      },
    ).catch(() => undefined)
  }))
}

interface StoredTask { state?: unknown }
interface Row { id: string; synced_at: string | null; name: unknown; tasks: unknown }

interface AdminCluster {
  id: string
  name: string
  syncedAt: string | null
  total: number
  pending: number
  partial: number
  done: number
}

export async function POST(req: NextRequest) {
  let body: { pin?: unknown; q?: unknown; page?: unknown }
  try { body = await req.json() as { pin?: unknown; q?: unknown; page?: unknown } }
  catch { return NextResponse.json({ result: null, error: 'Invalid body' }, { status: 400 }) }

  const pin = typeof body.pin === 'string' ? body.pin.trim() : ''
  if (!/^\d{6}$/.test(pin) || !pinMatches(pin)) {
    await new Promise(r => setTimeout(r, 800)) // slow down brute-force attempts
    return NextResponse.json({ result: null, error: 'Sai mã PIN' }, { status: 401 })
  }

  const q    = typeof body.q === 'string' ? body.q.slice(0, 80) : ''
  const page = typeof body.page === 'number' && Number.isInteger(body.page) && body.page > 0 ? body.page : 1
  const from = (page - 1) * PAGE_SIZE

  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
  await backfillNameSearch(headers).catch(() => undefined)

  const params = new URLSearchParams({
    select: 'id,synced_at,name:data->>name,tasks:data->tasks',
    order:  'synced_at.desc.nullslast,id.asc',
    limit:  String(PAGE_SIZE),
    offset: String(from),
  })
  const raw   = toLikePattern(q)                 // matches the name as typed (with accents)
  const plain = toLikePattern(toSearchKey(q))    // accent-free, matches nameSearch / id
  if (raw && plain) {
    params.set('or', `(data->>name.ilike.${raw},data->>nameSearch.ilike.${plain},id.ilike.${plain})`)
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/task_queue_snapshots?${params.toString()}`, {
    headers: { ...headers, Prefer: 'count=exact' },
    cache: 'no-store',
  })
  // 416 = page past the end → treat as empty page
  if (!res.ok && res.status !== 416) {
    return NextResponse.json({ result: null, error: await res.text() }, { status: res.status })
  }

  // Content-Range: "0-19/123" or "*/0"
  const totalMatch = (res.headers.get('content-range') ?? '').match(/\/(\d+)$/)
  const rows = res.status === 416 ? [] : await res.json() as Row[]
  const total = totalMatch ? Number(totalMatch[1]) : from + rows.length

  const clusters: AdminCluster[] = rows.map(r => {
    const tasks = Array.isArray(r.tasks) ? (r.tasks as StoredTask[]) : []
    const name  = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : `Cụm ${r.id}`
    return {
      id: r.id,
      name,
      syncedAt: r.synced_at,
      total:   tasks.length,
      pending: tasks.filter(t => t.state === 'pending').length,
      partial: tasks.filter(t => t.state === 'partial').length,
      done:    tasks.filter(t => t.state === 'done').length,
    }
  })

  return NextResponse.json({
    result: { clusters, total, page, pageSize: PAGE_SIZE, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) },
    error: null,
  })
}
