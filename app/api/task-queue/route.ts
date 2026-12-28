import { NextRequest, NextResponse } from 'next/server'
import { toSearchKey } from './search-key'

// Supabase setup (run once in SQL editor):
// create table if not exists task_queue_snapshots (
//   id        text primary key,
//   data      jsonb not null,
//   synced_at timestamptz default now()
// );
// alter table task_queue_snapshots enable row level security;
// create policy "allow anon rw" on task_queue_snapshots for all to anon using (true) with check (true);

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

function isPlaceholderName(name: unknown, id: string): boolean {
  if (typeof name !== 'string') return true
  const n = name.trim()
  return n === '' || n === `Cụm ${id}`
}

async function readStoredName(id: string): Promise<string | null> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/task_queue_snapshots?id=eq.${encodeURIComponent(id)}&select=data`,
    { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, cache: 'no-store' },
  )
  if (!res.ok) return null
  const rows = await res.json() as { data: { name?: unknown } | null }[]
  const stored = rows[0]?.data?.name
  return typeof stored === 'string' && !isPlaceholderName(stored, id) ? stored : null
}

export async function POST(req: NextRequest) {
  const body = await req.json() as { id?: string; data?: Record<string, unknown> }
  const { id, data } = body
  if (!id || !data || typeof data !== 'object') {
    return NextResponse.json({ error: 'Missing id or data' }, { status: 400 })
  }

  // Never let an empty / auto-generated name overwrite a real stored name
  let name = typeof data.name === 'string' ? data.name.trim() : ''
  if (isPlaceholderName(name, id)) {
    name = (await readStoredName(id)) ?? `Cụm ${id}`
  }

  const syncedAt = new Date().toISOString()
  const res = await fetch(`${SUPABASE_URL}/rest/v1/task_queue_snapshots`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ id, data: { ...data, name, nameSearch: toSearchKey(name) }, synced_at: syncedAt }),
  })

  if (!res.ok) return NextResponse.json({ error: await res.text() }, { status: res.status })
  return NextResponse.json({ ok: true, name, synced_at: syncedAt })
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/task_queue_snapshots?id=eq.${encodeURIComponent(id)}&select=data,synced_at`,
    { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, cache: 'no-store' },
  )
  if (!res.ok) return NextResponse.json({ error: await res.text() }, { status: res.status })
  const rows = await res.json() as { data: unknown; synced_at: string }[]
  if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(rows[0])
}

// Rename only: merges the new name into the stored snapshot, tasks untouched.
export async function PATCH(req: NextRequest) {
  const body = await req.json() as { id?: unknown; name?: unknown }
  const id   = typeof body.id === 'string' ? body.id : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!id || !name) return NextResponse.json({ error: 'Missing id or name' }, { status: 400 })
  if (name.length > 80) return NextResponse.json({ error: 'Name too long' }, { status: 400 })

  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
  const getRes = await fetch(
    `${SUPABASE_URL}/rest/v1/task_queue_snapshots?id=eq.${encodeURIComponent(id)}&select=data`,
    { headers, cache: 'no-store' },
  )
  if (!getRes.ok) return NextResponse.json({ error: await getRes.text() }, { status: getRes.status })
  const rows = await getRes.json() as { data: Record<string, unknown> | null }[]
  if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const patchRes = await fetch(
    `${SUPABASE_URL}/rest/v1/task_queue_snapshots?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ data: { ...(rows[0].data ?? {}), name, nameSearch: toSearchKey(name) } }),
    },
  )
  if (!patchRes.ok) return NextResponse.json({ error: await patchRes.text() }, { status: patchRes.status })
  return NextResponse.json({ ok: true, name })
}
