// Đồ hoạ Mới · 👀 Xem đối thủ vẽ: how another player's live drawing is laid out
// as a sigil in the air in front of them (pure numbers; the PlayCanvas layer is
// components/games/doodle-duel/pc/fx/ink-sigil-layer.ts).

import { DUEL_CONFIG } from './config'

const I = DUEL_CONFIG.ink

export interface InkSigilFrame {
  /** Edge of the drawer's screen square, in metres. */
  size: number
  /** Height of its middle above the floor. */
  centreY: number
  /** How far in front of the drawer (towards the viewer) it stands. */
  ahead: number
  /** Line widths, metres. */
  halo: number
  core: number
}

/** The sigil for a drawer `distance` metres away from you (the farther, the bigger, foot on the floor). */
export function inkSigilFrame(distance = 0): InkSigilFrame {
  const g = I.sigil
  const size = Math.max(g.size, g.perMetre * Math.max(0, distance))
  return {
    size,
    centreY: Math.max(g.centreY, size / 2 + 0.05),
    ahead: g.ahead,
    halo: g.halo * size,
    core: g.core * size,
  }
}

/** A stroke last updated at `at` fades out over DUEL_CONFIG.ink.fadeMs (1 → 0). */
export function inkStrokeAlpha(at: number, now: number): number {
  return Math.max(0, Math.min(1, 1 - (now - at) / I.fadeMs))
}

/**
 * Where a card-space point (0..1, x right, y down) lands on the sigil, as offsets
 * from its centre: right (metres, your right as you face the drawer) and up.
 * Not mirrored: you read it the way the drawer sees it.
 */
export function sigilOffset(x: number, y: number, frame: InkSigilFrame = inkSigilFrame()): { right: number; up: number } {
  return { right: (x - 0.5) * frame.size, up: (0.5 - y) * frame.size }
}
