// Browser side: seat saved on this phone, and calls to the API.
import type { Command, RoomView } from './types'

export interface Seat {
  code: string
  token: string
  memberId: string
}

const SEAT = (code: string) => `wv-meme-seat-${code}`
const PROFILE = 'wv-meme-profile'
const LAST = 'wv-meme-last'

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // private mode: playing works, coming back after closing the tab does not
  }
}

export const loadSeat = (code: string) => read<Seat>(SEAT(code))
export function saveSeat(seat: Seat) {
  write(SEAT(seat.code), seat)
  write(LAST, seat.code)
}
export function dropSeat(code: string) {
  write(SEAT(code), null)
  if (read<string>(LAST) === code) write(LAST, null)
}
export const lastRoom = () => read<string>(LAST)

const PLAIN = 'wv-meme-plain'
/** Whether this phone plays its cards without the line under the picture. */
export const loadPlain = () => read<boolean>(PLAIN) === true
export const savePlain = (on: boolean) => write(PLAIN, on || null)

const SWIPED = 'wv-meme-swiped'
/** Whether this phone has gone through a hand before, so it needs no hint. */
export const hasSwiped = () => read<boolean>(SWIPED) === true
export const noteSwipe = () => write(SWIPED, true)

const WINS = 'wv-meme-wins'
interface Wins { cards: Record<string, number>; last: string }
/** Cards this phone has won rounds with, and how often. */
export const loadWins = (): Record<string, number> => read<Wins>(WINS)?.cards ?? {}
/** `key` names the round, so coming back to the same result does not count twice. */
export function noteWin(card: string, key: string) {
  const w = read<Wins>(WINS)
  if (w?.last === key) return
  write(WINS, { cards: { ...w?.cards, [card]: (w?.cards[card] ?? 0) + 1 }, last: key })
}

const CHARM = 'wv-meme-charm'
export interface Charm { points: number; matches: number; last: { key: string; gain: number }; seen?: string[] }
export const loadCharm = () => read<Charm>(CHARM)
/** Adds a finished match, once: `key` names it, so opening the final again shows the same gain. */
export function noteMatch(key: string, gain: number): Charm {
  const c = loadCharm()
  if (c && (c.last.key === key || c.seen?.includes(key))) return { ...c, last: { key, gain } }
  const next = { points: (c?.points ?? 0) + gain, matches: (c?.matches ?? 0) + 1, last: { key, gain }, seen: [...(c?.seen ?? []), key].slice(-30) }
  write(CHARM, next)
  return next
}

export interface Profile {
  name: string
  avatar: string
}
export const loadProfile = () => read<Profile>(PROFILE)
export const saveProfile = (p: Profile) => write(PROFILE, p)

export type Answer<T> = { ok: true; result: T } | { ok: false; error: string; code: string }

async function call<T>(path: string, token: string | null, body?: unknown): Promise<Answer<T>> {
  try {
    const res = await fetch(`/api/meme-party/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { 'x-meme-token': token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout?.(12_000),
    })
    const data = (await res.json()) as { result: T | null; error: string | null; code?: string }
    if (!res.ok || data.error || data.result === null) return { ok: false, error: data.error ?? 'Có lỗi, thử lại nha', code: data.code ?? 'error' }
    return { ok: true, result: data.result }
  } catch {
    return { ok: false, error: 'Mất mạng rồi, đang thử lại...', code: 'network' }
  }
}

export const createRoom = (p: Profile) => call<Seat>('rooms', null, p)
export const joinRoom = (code: string, p: Profile) => call<Seat>(`rooms/${code}/join`, null, p)
export const fetchRoom = (code: string, token: string | null, tag: string) => call<{ tag: string; view: RoomView | null }>(`rooms/${code}?tag=${tag}`, token)

/** Sent again only when the network failed. Every command names its round and phase, so a repeat does nothing. */
export async function sendCommand(code: string, token: string, command: Command): Promise<Answer<{ view: RoomView | null }>> {
  for (let i = 0; ; i++) {
    const res = await call<{ view: RoomView | null }>(`rooms/${code}/command`, token, command)
    if (res.ok || res.code !== 'network' || i === 2) return res
    await new Promise((r) => setTimeout(r, 500 * (i + 1)))
  }
}
