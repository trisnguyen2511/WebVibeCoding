// Which visual each fighter status gets on the 3D model, and how strongly it
// shows at a given moment. Pure data + maths so the scene stays dumb and the
// rules are testable: a status is visible exactly while it runs
// (expiresAt > now) and shrinks over its last moments so a player can read
// "this is about to wear off" without a timer.

import type { StatusId } from './weapons'

export type StatusFxKind = 'stars' | 'frost' | 'drips' | 'fumes' | 'flames' | 'speed-lines' | 'plus' | 'web'

/** One visual per status. A Record so a new StatusId fails to compile until it gets one. */
export const STATUS_FX: Record<StatusId, StatusFxKind> = {
  stun: 'stars',
  chill: 'frost',
  soaked: 'drips',
  stink: 'fumes',
  spicy: 'flames',
  haste: 'speed-lines',
  regen: 'plus',
  webbed: 'web',
}

/** Every status that has a visual, in draw order. */
export const STATUS_FX_ORDER: readonly StatusId[] = ['stun', 'webbed', 'chill', 'soaked', 'stink', 'spicy', 'haste', 'regen']

/** The visual shrinks during the last this-many ms of a status. */
export const STATUS_FX_FADE_MS = 600
/** Size it shrinks to right before it ends (still clearly visible). */
export const STATUS_FX_MIN_SCALE = 0.35

/**
 * 0 when the status is not running, 1 while it runs, easing down to
 * STATUS_FX_MIN_SCALE over its final STATUS_FX_FADE_MS.
 */
export function statusFxStrength(expiresAt: number | undefined, now: number): number {
  if (expiresAt === undefined || !(expiresAt > now)) return 0
  const left = expiresAt - now
  if (left >= STATUS_FX_FADE_MS) return 1
  return STATUS_FX_MIN_SCALE + (1 - STATUS_FX_MIN_SCALE) * (left / STATUS_FX_FADE_MS)
}

/** Statuses that currently show a visual (for tests / HUD; allocates, keep it out of useFrame). */
export function activeStatusFx(status: Partial<Record<StatusId, number>>, now: number): StatusFxKind[] {
  return STATUS_FX_ORDER.filter((id) => statusFxStrength(status[id], now) > 0).map((id) => STATUS_FX[id])
}
