// Debug-only (presentation): `?ddw=<mode>:<weaponId>[:<u>]` forces a weapon on
// screen so its model can be checked without playing to it.
//   hold:<id>    your hand holds it (opponents unchanged)
//   fly:<id>     a looping shot of it flies from you to the opponent (u = where along the path, 0…1)
//   summon:<id>  one of its creatures hovers beside you
// Never touches game state: the renderer draws the forced item on top of it.

import { WEAPON_BY_ID } from './weapons'

export type DebugWeaponMode = 'hold' | 'fly' | 'summon'

export interface DebugWeapon {
  mode: DebugWeaponMode
  id: string
  /** Fly: where along the path the loop ends (0 = at your hand, 1 = at the opponent). */
  u: number
}

const MODES: DebugWeaponMode[] = ['hold', 'fly', 'summon']

export function parseDebugWeapon(search: string): DebugWeapon | null {
  const q = search.startsWith('?') ? search.slice(1) : search
  let raw: string | null = null
  for (const part of q.split('&')) {
    const [k, v] = part.split('=')
    if (k === 'ddw' && v) raw = decodeURIComponent(v)
  }
  if (!raw) return null
  const [mode, id, u] = raw.split(':')
  if (!MODES.includes(mode as DebugWeaponMode) || !id || !WEAPON_BY_ID[id]) return null
  const n = u === undefined ? 0.5 : Number(u)
  return { mode: mode as DebugWeaponMode, id, u: Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5 }
}

/** The forced weapon from the page URL (client only; null on the server or without the param). */
export function debugWeaponFromUrl(): DebugWeapon | null {
  if (typeof window === 'undefined') return null
  return parseDebugWeapon(window.location.search)
}
