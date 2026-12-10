import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'

// Admin listing of every Task Queue cluster stored in the DB.
// Protected by a 6-digit PIN from TASK_QUEUE_ADMIN_PIN (server-only env var).
// Falls back to "000000" when the env var is not configured.

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const DEFAULT_PIN  = '000000'

function adminPin(): string {
  const v = (process.env.TASK_QUEUE_ADMIN_PIN ?? '').trim()
  return /^\d{6}$/.test(v) ? v : DEFAULT_PIN
}

function pinMatches(input: string): boolean {
  const a = Buffer.from(input)
  const b = Buffer.from(adminPin())
  return a.length === b.length && timingSafeEqual(a, b)
}

interface StoredTask { state?: unknown }
interface Row { id: string; synced_at: string | null; data: { name?: unknown; tasks?: unknown } | null }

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
  let body: { pin?: unknown }
  try { body = await req.json() as { pin?: unknown } }
  catch { return NextResponse.json({ error: 'Invalid body' }, { status: 400 }) }

  const pin = typeof body.pin === 'string' ? body.pin.trim() : ''
  if (!/^\d{6}$/.test(pin) || !pinMatches(pin)) {
    // Slow down brute-force attempts
    await new Promise(r => setTimeout(r, 800))
    return NextResponse.json({ error: 'Sai mã PIN' }, { status: 401 })
  }

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/task_queue_snapshots?select=id,synced_at,data&order=synced_at.desc.nullslast&limit=1000`,
    { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, cache: 'no-store' },
  )
  if (!res.ok) return NextResponse.json({ error: await res.text() }, { status: res.status })

  const rows = await res.json() as Row[]
  const clusters: AdminCluster[] = rows.map(r => {
    const tasks = Array.isArray(r.data?.tasks) ? (r.data!.tasks as StoredTask[]) : []
    const name  = typeof r.data?.name === 'string' && r.data.name.trim() ? r.data.name.trim() : `Cụm ${r.id}`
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

  return NextResponse.json({ result: clusters, error: null })
}
