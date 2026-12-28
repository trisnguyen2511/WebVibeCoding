// Where rooms live: one JSONB row per room in `meme_party_rooms` (migration 0020), guarded by `rev` so that
// two people pressing at the same moment can never overwrite each other. In memory for tests and local work.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { RoomState } from './types'

export interface StoredRoom {
  state: RoomState
  rev: number
}

export interface RoomStore {
  create(state: RoomState): Promise<boolean>
  get(code: string): Promise<StoredRoom | null>
  /** Writes only if nobody else wrote since `rev`. */
  replace(rev: number, next: RoomState): Promise<boolean>
  /** Deletes rooms nobody has touched for a week. */
  sweep(): Promise<void>
}

export class MemoryStore implements RoomStore {
  private rooms = new Map<string, { json: string; rev: number }>()

  async create(state: RoomState) {
    if (this.rooms.has(state.code)) return false
    this.rooms.set(state.code, { json: JSON.stringify(state), rev: 1 })
    return true
  }
  async get(code: string) {
    const row = this.rooms.get(code)
    return row ? { state: JSON.parse(row.json) as RoomState, rev: row.rev } : null
  }
  async replace(rev: number, next: RoomState) {
    const row = this.rooms.get(next.code)
    if (!row || row.rev !== rev) return false
    this.rooms.set(next.code, { json: JSON.stringify(next), rev: rev + 1 })
    return true
  }
  async sweep() {}
}

const TABLE = 'meme_party_rooms'
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const UNIQUE_VIOLATION = '23505'

class SupabaseStore implements RoomStore {
  constructor(private db: SupabaseClient) {}

  async create(state: RoomState) {
    const { error } = await this.db.from(TABLE).insert({ id: state.id, code: state.code, state, rev: 1 })
    if (!error) return true
    if (error.code === UNIQUE_VIOLATION) return false
    throw new Error(error.message)
  }
  async get(code: string) {
    const { data, error } = await this.db.from(TABLE).select('state, rev').eq('code', code).maybeSingle()
    if (error) throw new Error(error.message)
    const row = data as StoredRoom | null
    // Rooms of the previous Meme Party share the table but not the rules.
    return row && row.state.v === 2 ? row : null
  }
  async replace(rev: number, next: RoomState) {
    const { data, error } = await this.db.from(TABLE)
      .update({ state: next, rev: rev + 1, updated_at: new Date().toISOString() })
      .eq('code', next.code).eq('rev', rev).select('code')
    if (error) throw new Error(error.message)
    return data.length === 1
  }
  async sweep() {
    await this.db.from(TABLE).delete().lt('updated_at', new Date(Date.now() - WEEK_MS).toISOString())
  }
}

const shared = globalThis as unknown as { __memePartyStore?: RoomStore }

export function getStore(): RoomStore {
  if (shared.__memePartyStore) return shared.__memePartyStore
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (process.env.MEME_PARTY_STORE === 'memory' || (process.env.NODE_ENV !== 'production' && (!url || !key))) {
    return (shared.__memePartyStore = new MemoryStore())
  }
  if (!url || !key) throw new Error('Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY')
  // Next.js caches fetches by default; a cached room would break the rev check.
  return (shared.__memePartyStore = new SupabaseStore(createClient(url, key, {
    auth: { persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })))
}
