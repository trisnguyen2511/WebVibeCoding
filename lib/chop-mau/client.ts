// Chộp Màu — what this phone remembers.
// Name and sound: for good (localStorage). Its id and the room it is in: for this tab (sessionStorage), so a reload
// keeps the seat, and two tabs on one computer are two players — handy for trying the game alone.

import { cleanName, isCode, makeId, parseRoom, type RoomState } from './core'

const KEY = 'wv-chop-mau'

export interface Seat {
  code: string
  host: boolean
  /** This phone sits in the room as a spare phone, not as a player. */
  extra?: boolean
}

export interface Profile {
  name: string
  sound: boolean
}

interface Tab {
  id: string
  seat: Seat | null
  /** The host's own room, so a reload does not throw everyone out. */
  room: RoomState | null
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function json(store: Storage, key: string): unknown {
  try {
    return JSON.parse(store.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function put(store: Storage, key: string, value: object) {
  try {
    store.setItem(key, JSON.stringify(value))
  } catch {
    /* private mode, storage full: the game still runs, it just forgets */
  }
}

export function loadProfile(): Profile {
  const raw = json(localStorage, KEY)
  if (!isObj(raw)) return { name: '', sound: true }
  return { name: typeof raw.name === 'string' && raw.name.trim() ? cleanName(raw.name) : '', sound: raw.sound !== false }
}

export const saveProfile = (patch: Partial<Profile>) => put(localStorage, KEY, { ...loadProfile(), ...patch })

/** Reading also settles this tab's id the first time. */
export function loadTab(): Tab {
  const raw = json(sessionStorage, KEY)
  if (isObj(raw) && typeof raw.id === 'string' && /^[a-z0-9]{6,16}$/.test(raw.id)) {
    const seat = isObj(raw.seat) && typeof raw.seat.code === 'string' && isCode(raw.seat.code) ? { code: raw.seat.code, host: raw.seat.host === true, extra: raw.seat.host !== true && raw.seat.extra === true } : null
    return { id: raw.id, seat, room: seat?.host ? parseRoom(raw.room) : null }
  }
  const fresh: Tab = { id: makeId(), seat: null, room: null }
  put(sessionStorage, KEY, fresh)
  return fresh
}

export function saveSeat(seat: Seat | null) {
  const tab = loadTab()
  // A saved room belongs to its code: another room starts clean.
  put(sessionStorage, KEY, { ...tab, seat, room: seat?.host && tab.seat?.code === seat.code ? tab.room : null })
}
export const saveRoom = (room: RoomState) => put(sessionStorage, KEY, { ...loadTab(), room })
