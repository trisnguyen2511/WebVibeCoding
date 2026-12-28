// Server side of a room: token → member, read, apply, write (again if someone else was faster).
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'crypto'
import { applyCommand, createRoom, joinRoom, touch } from './engine'
import { AVATARS } from './mc'
import { getStore, type RoomStore } from './store'
import type { Command, GameError, RoomState, RoomView } from './types'
import { viewFor } from './view'

const MAX_TRIES = 12
const HEARTBEAT_MS = 8_000

export type Result<T> = ({ ok: true } & T) | { ok: false; error: GameError }

const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const problem = (code: string, message: string, status: number): { ok: false; error: GameError } => ({ ok: false, error: { code, message, status } })
const rng = () => randomInt(0, 2 ** 31) / 2 ** 31
const avatarOr = (raw: string) => (AVATARS.includes(raw) ? raw : AVATARS[randomInt(0, AVATARS.length)])

function memberOf(state: RoomState, token: string | null): string | null {
  if (!token || token.length > 128) return null
  const mine = Buffer.from(hash(token))
  for (const m of Object.values(state.members)) {
    const theirs = Buffer.from(m.tokenHash)
    if (!m.left && theirs.length === mine.length && timingSafeEqual(theirs, mine)) return m.id
  }
  return null
}

async function change<T>(store: RoomStore, code: string, mutate: (s: RoomState) => { state: RoomState; extra: T } | GameError): Promise<Result<{ state: RoomState; extra: T }>> {
  for (let i = 0; i < MAX_TRIES; i++) {
    const row = await store.get(code)
    if (!row) return problem('room_not_found', 'Không tìm thấy phòng này. Kiểm tra lại mã nha.', 404)
    const out = mutate(row.state)
    if ('message' in out) return { ok: false, error: out }
    if (out.state === row.state || (await store.replace(row.rev, out.state))) return { ok: true, ...out }
    await new Promise((r) => setTimeout(r, randomInt(5, 30 + i * 20)))
  }
  return problem('busy', 'Phòng đang bận, bấm lại giúp mình nha', 409)
}

export interface Seat {
  code: string
  token: string
  memberId: string
}

export async function openRoom(name: string, avatar: string, store: RoomStore = getStore(), now = Date.now()): Promise<Result<Seat>> {
  const token = randomBytes(24).toString('base64url')
  if (randomInt(0, 10) === 0) await store.sweep().catch(() => {})
  for (let i = 0; i < 10; i++) {
    const code = String(randomInt(1000, 10000))
    const memberId = randomUUID().slice(0, 8)
    const made = createRoom({ id: randomUUID(), code, memberId, name, avatar: avatarOr(avatar), tokenHash: hash(token), now })
    if (!made.ok) return made
    if (await store.create(made.state)) return { ok: true, code, token, memberId }
  }
  return problem('no_code', 'Không tạo được mã phòng, thử lại nha', 500)
}

export async function enterRoom(code: string, name: string, avatar: string, store: RoomStore = getStore(), now = Date.now()): Promise<Result<Seat>> {
  const token = randomBytes(24).toString('base64url')
  const memberId = randomUUID().slice(0, 8)
  const face = avatarOr(avatar)
  const out = await change(store, code, (s) => {
    const joined = joinRoom(s, { memberId, name, avatar: face, tokenHash: hash(token), now })
    return joined.ok ? { state: joined.state, extra: joined.memberId ?? memberId } : joined.error
  })
  return out.ok ? { ok: true, code, token, memberId: out.extra } : out
}

const goneError: GameError = { code: 'gone', message: 'Bạn không còn trong phòng này', status: 403 }

/** The room as this token may see it. No token = the audience screen. */
export async function readRoom(code: string, token: string | null, store: RoomStore = getStore(), now = Date.now()): Promise<Result<{ view: RoomView; tag: string }>> {
  const out = await change(store, code, (s) => {
    const id = memberOf(s, token)
    if (token && !id) return goneError
    return { state: touch(s, id, now, HEARTBEAT_MS), extra: id }
  })
  if (!out.ok) return out
  const view = viewFor(out.state, out.extra, now)
  // Identical content → identical tag, so a phone that is up to date gets an empty answer.
  const tag = createHash('sha1').update(JSON.stringify({ ...view, phaseMs: 0 })).digest('base64url')
  return { ok: true, view, tag }
}

export async function runCommand(code: string, token: string | null, cmd: Command, store: RoomStore = getStore(), now = Date.now()): Promise<Result<{ view: RoomView | null }>> {
  const out = await change(store, code, (s) => {
    const id = memberOf(s, token)
    if (!id) return goneError
    const done = applyCommand(touch(s, id, now, 0), id, cmd, { now, rng })
    return done.ok ? { state: done.state, extra: id } : done.error
  })
  if (!out.ok) return out
  return { ok: true, view: cmd.type === 'LEAVE' ? null : viewFor(out.state, out.extra, now) }
}
