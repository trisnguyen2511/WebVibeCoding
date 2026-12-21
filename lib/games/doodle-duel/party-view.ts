// Party match HUD helpers (pure, no DOM): the opponents strip, where each
// player's name tag (and live-ink card) sits on screen or on its edge, fitting
// a remote drawing into its card, and the results table.

import { Fighter, GameState, enemyOf, getFighter, isAlive, placements } from './engine'
import { InkPoint } from './ink'
import { NET_ME } from './netcode'
import { bearingOf } from './party'

export interface StripEntry {
  id: string
  name: string
  avatar: string
  /** 0..1 */
  hpShare: number
  alive: boolean
  /** Finishing place once knocked out (null while standing). */
  place: number | null
  /** Teams mode: on my team (can't be attacked). */
  friend: boolean
  /** The one I'm attacking. */
  selected: boolean
  /** Where they stand from me (degrees, + = left), for the arrows. */
  bearingDeg: number
}

/** Everyone but me, in seat order round the circle (the view keeps it: me first, then clockwise). */
export function partyStrip(view: GameState, places: Readonly<Record<string, number>> = {}): StripEntry[] {
  const me = getFighter(view, NET_ME)
  if (!me) return []
  const sel = isAlive(me) ? enemyOf(view, me)?.id ?? null : null
  return view.fighters
    .filter((f) => f.id !== NET_ME)
    .map((f: Fighter) => ({
      id: f.id,
      name: f.name,
      avatar: f.avatar,
      hpShare: f.maxHp > 0 ? Math.max(0, Math.min(1, f.hp / f.maxHp)) : 0,
      alive: isAlive(f),
      place: isAlive(f) ? null : places[f.id] ?? null,
      friend: f.team === me.team,
      selected: f.id === sel,
      bearingDeg: Math.round(((bearingOf(view, f.id) ?? 0) * 180) / Math.PI),
    }))
}

/** A cheap key that changes when the strip should re-render. */
export function stripKey(list: readonly StripEntry[]): string {
  return list.map((e) => `${e.id}:${Math.round(e.hpShare * 20)}:${e.alive ? 1 : 0}:${e.selected ? 1 : 0}:${e.place ?? ''}`).join('|')
}

export type TagEdge = 'left' | 'right' | null

export interface TagPlace {
  x: number
  y: number
  /** Off screen (or behind): pinned to this side edge with an arrow. */
  edge: TagEdge
}

/**
 * Where a player's tag goes: over their head when on screen, else pinned to the
 * side they are on (left / right edge, at mid height), so you know which way to turn.
 * `bearing` (rad, + = left of where I look) decides the side when they're behind me.
 */
export function tagPlacement(p: { x: number; y: number; behind: boolean }, w: number, h: number, bearing: number, margin = 44): TagPlace {
  const inside = !p.behind && p.x >= margin && p.x <= w - margin && p.y >= margin && p.y <= h - margin
  if (inside) return { x: p.x, y: p.y, edge: null }
  const left = p.behind ? bearing > 0 : p.x < w / 2
  // Below the top strip / hint chips, above the cards.
  const y = p.behind ? h * 0.42 : Math.max(h * 0.34, Math.min(h * 0.62, p.y))
  return { x: left ? margin : w - margin, y, edge: left ? 'left' : 'right' }
}

/**
 * Fit drawings (0..1 card space) into a `size`×`size` card with `pad` px of margin,
 * keeping the aspect: the receiver sees the shape big whatever part of the sender's
 * screen it was drawn on. Returns the point mapper (identity-ish for an empty card).
 */
export function inkFit(lines: readonly { points: readonly InkPoint[] }[], size: number, pad: number): (p: InkPoint) => [number, number] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const l of lines)
    for (const [x, y] of l.points) {
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  if (!Number.isFinite(minX)) return ([x, y]) => [x * size, y * size]
  // Don't blow a tiny dot up to the whole card: at least 0.12 of the sender's screen.
  const span = Math.max(maxX - minX, maxY - minY, 0.12)
  const k = (size - 2 * pad) / span
  const ox = pad + (size - 2 * pad - (maxX - minX) * k) / 2
  const oy = pad + (size - 2 * pad - (maxY - minY) * k) / 2
  return ([x, y]) => [ox + (x - minX) * k, oy + (y - minY) * k]
}

export interface ResultRow {
  place: number
  id: string
  name: string
  avatar: string
  team: number
  you: boolean
  /** Teams mode: on my team. */
  friend: boolean
}

/** The results table, best first (see engine placements). */
export function partyResults(view: GameState): ResultRow[] {
  const me = getFighter(view, NET_ME)
  return placements(view).map((p) => {
    const f = getFighter(view, p.fighterId)
    return {
      place: p.place,
      id: p.fighterId,
      name: f?.name ?? '?',
      avatar: f?.avatar ?? '🧙',
      team: p.team,
      you: p.fighterId === NET_ME,
      friend: !!me && p.team === me.team,
    }
  })
}

/** Headline of a party result. */
export function partyHeadline(mode: 'ffa' | 'teams', winnerTeam: number | null, myTeam: number, myPlace: number | null): { title: string; sub: string } {
  if (winnerTeam === null) return { title: 'Hoà!', sub: 'Không ai trụ lại được.' }
  if (mode === 'teams') return winnerTeam === myTeam ? { title: 'Đội bạn thắng! 🏆', sub: 'Cả đội trụ lại tới cuối.' } : { title: 'Đội bạn thua rồi', sub: 'Ván sau phục thù nhé!' }
  if (myPlace === 1) return { title: 'Bạn thắng! 🏆', sub: 'Người trụ lại cuối cùng.' }
  return { title: myPlace ? `Bạn về hạng ${myPlace}` : 'Kết thúc', sub: 'Ván sau trụ lâu hơn nhé!' }
}

/** "#2" style place label. */
export const placeLabel = (place: number): string => `#${place}`
