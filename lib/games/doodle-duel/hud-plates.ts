// Đồ hoạ Mới: the magic-smoke hint and your floor HP bar are drawn INSIDE the
// 3D scene (pc/hud/hud-plates-layer.ts), on flat plates hung in front of the
// camera just beyond your hand — so the glove and whatever it holds always
// pass in front of them, like the four stones. This is the pure part: where a
// plate goes for a screen rect, how hint text wraps, and the HP damage trail.

import { HAND_NEAR_M } from './interaction'

export const HUD_PLATES = {
  /** View distance (m) of the plates: past the nearest the hand ever is from the eye (HAND_NEAR_M). */
  dist: HAND_NEAR_M + 0.2,
  /** The hint's text plate sits this much nearer than its smoke, so it always draws on top. */
  textLead: 0.01,
  /** Hint box: right inset (CSS px), widest text line, padding around the text, line height, font size. */
  hintRight: 10,
  hintMaxTextW: 214,
  hintPadX: 24,
  hintPadY: 16,
  lineH: 18,
  font: 12.5,
  /** The smoke reaches this far past the text box (share of the box, each side). */
  smokeOverX: 0.2,
  smokeOverY: 0.32,
  /** Smoke texture redraws per second while a hint shows. */
  smokeHz: 20,
  /** Hint billows in / drifts off over this long (ms). */
  inMs: 700,
  outMs: 650,
  /** HP damage trail: the lost chunk lingers, then drains (ms). */
  trailHoldMs: 300,
  trailDrainMs: 700,
} as const

export interface ScreenRect {
  x: number
  y: number
  w: number
  h: number
}

/** A CSS-px rect on a `width`×`height` view → plate centre and size in camera space at `dist` m (x right, y up, the plate at z = −dist). */
export function rectToView(r: ScreenRect, width: number, height: number, fovV: number, dist: number, out: ScreenRect = { x: 0, y: 0, w: 0, h: 0 }): ScreenRect {
  const tanV = Math.tan((fovV * Math.PI) / 360)
  const hM = 2 * tanV * dist
  const pxM = hM / Math.max(1, height)
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  out.x = (cx - width / 2) * pxM
  out.y = (height / 2 - cy) * pxM
  out.w = r.w * pxM
  out.h = r.h * pxM
  return out
}

/** Greedy word wrap: lines no wider than `maxW` (by `measure`); a single over-long word gets its own line. */
export function wrapText(text: string, maxW: number, measure: (s: string) => number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (line && measure(next) > maxW) {
      lines.push(line)
      line = w
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** Size (CSS px) of the hint's text box for these wrapped lines. */
export function hintBox(lines: string[], measure: (s: string) => number): { w: number; h: number } {
  const textW = Math.min(HUD_PLATES.hintMaxTextW, Math.max(0, ...lines.map(measure)))
  return { w: Math.ceil(textW + HUD_PLATES.hintPadX * 2), h: Math.ceil(lines.length * HUD_PLATES.lineH + HUD_PLATES.hintPadY * 2) }
}

export interface HpTrail {
  /** HP last seen. */
  hp: number
  /** Where the trail started draining from, and when the hit landed (ms). */
  from: number
  at: number
  /** The trail's value now (≥ hp). */
  trail: number
}

export function createHpTrail(hp: number): HpTrail {
  return { hp, from: hp, at: -Infinity, trail: hp }
}

/** Advance the white "lost chunk" behind the HP fill: holds after a hit, then drains to the HP. Heals jump. */
export function trailStep(t: HpTrail, hp: number, now: number): number {
  if (hp >= t.trail) {
    t.from = hp
    t.at = -Infinity
  } else if (hp < t.hp) {
    t.from = t.trail
    t.at = now
  }
  t.hp = hp
  const k = Math.max(0, Math.min(1, (now - t.at - HUD_PLATES.trailHoldMs) / HUD_PLATES.trailDrainMs))
  t.trail = Number.isFinite(t.at) ? t.from + (hp - t.from) * k : hp
  return t.trail
}
