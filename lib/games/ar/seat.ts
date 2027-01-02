// AR games — getting into a room: who I am, which room this tab is in per game, and opening the line for Xây Nhà.
import { localSignal, makeRoomCode, normalizeRoomCode, openHub, openLink, supabaseSignal, type SignalChannel } from '../p2p'
import { GuestSite, HostSite, type Msg } from './room'
import { MAX_PEOPLE, tidyName } from './site'
import type { Saved } from './world'
import { isRoad, type Road } from '../room-net'
import { roomSocket, supabaseConnect, tabsConnect, type RoomSocket } from '../room-socket'

const ME = 'wv-ar-toi'
const seatKey = (game: string) => `wv-ar-phong-${game}`

/** Without Supabase (tests, local development) only tabs of the same browser find each other. */
export const online = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export interface Seat { code: string; host: boolean; id: string }

const read = (store: () => Storage, key: string): Record<string, unknown> => {
  try {
    const raw: unknown = JSON.parse(store().getItem(key) ?? 'null')
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
const write = (store: () => Storage, key: string, value: object | null) => {
  try {
    if (value) store().setItem(key, JSON.stringify(value))
    else store().removeItem(key)
  } catch {
    /* private mode: asked again next time */
  }
}

export const loadName = () => tidyName(read(() => localStorage, ME).name)
export const saveName = (name: string) => write(() => localStorage, ME, { name })

/** A reload, or iPhone throwing the page away, lands back in the same room as the same person. */
export function loadSeat(game: string): Seat | null {
  const { code, host, id } = read(() => sessionStorage, seatKey(game))
  return typeof code === 'string' && normalizeRoomCode(code) === code && typeof id === 'string' ? { code, host: host === true, id } : null
}
export const saveSeat = (game: string, seat: Seat | null) => write(() => sessionStorage, seatKey(game), seat)

export const newSeat = (code: string | null): Seat => ({ code: code ?? makeRoomCode(), host: !code, id: Math.random().toString(36).slice(2, 12) })

const ROAD = 'wv-ar-duong-noi'
/** How the rooms of this phone are connected. */
export function loadRoad(): Road {
  const { road } = read(() => localStorage, ROAD)
  return isRoad(road) ? road : 'tu'
}
export const saveRoad = (road: Road) => write(() => localStorage, ROAD, { road })

/** `room`: the game and the code. */
export const socketOf = (room: string): RoomSocket => roomSocket(online ? supabaseConnect(`ar-${room}`, process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '') : tabsConnect(`ar-${room}`))

const signal = (code: string): SignalChannel => (online ? supabaseSignal(`ar-${code}`) : localSignal(`ar-${code}`))

export function enter(seat: Seat, name: string, saved: Saved): HostSite | GuestSite {
  const me = { id: seat.id, code: seat.code, name }
  // A few spare places for phones coming back before the host has noticed that they left.
  return seat.host ? new HostSite(saved, me, openHub<Msg>(signal(seat.code), { maxPeers: MAX_PEOPLE * 2 })) : new GuestSite(saved.size, me, () => openLink<Msg>('guest', signal(seat.code)))
}
