// The little "where is my hand?" square in a corner of the duel screen
// (camera play). It shows the camera picture shrunk into a square with a dot
// for your palm: dot in the middle = hand in the middle of the camera; hand
// drifting left = dot drifting left, so you can recentre before it leaves.
//
// Pure maths — the component only draws what this returns.

import { Size, palmTravelScale } from './camera-frame'

export const HAND_MONITOR = {
  /** Side of the square on screen, CSS px. */
  sizePx: 56,
  /** Palm within this fraction of the screen-spanning box (from its middle) counts as centred. */
  centre: 0.35,
  /** Palm this close to the edge of the picture: about to leave the camera. */
  edge: 0.07,
  /** No fresh palm for this long → the dot goes away ("?"). */
  staleMs: 450,
} as const

/**
 * centre = right in the middle · ok = fine · far = past the screen edge (the
 * drawn hand is held at the edge) · edge = about to leave the camera · lost.
 */
export type MonitorZone = 'centre' | 'ok' | 'far' | 'edge' | 'lost'

export interface MonitorSample {
  /** Palm centre, normalised to the camera picture. */
  palm: { x: number; y: number }
  /** performance.now() when it was seen. */
  at: number
  video: Size
  screen: Size
  mirrored: boolean
  /** Hand-sensitivity gain (as used to move the drawn hand). */
  gain: number
}

export interface MonitorView {
  zone: MonitorZone
  /** The camera picture inside the square, as fractions of the square (centred). */
  frame: { w: number; h: number }
  /** The part of the picture that spans the game screen, fractions of the square. */
  span: { w: number; h: number }
  /** Dot position, fractions of the square (null when lost). */
  dot: { x: number; y: number } | null
}

export function monitorView(sample: MonitorSample | null, now: number): MonitorView {
  const video = sample?.video ?? { w: 3, h: 4 }
  const long = Math.max(1, video.w, video.h)
  const frame = { w: video.w / long, h: video.h / long }
  if (!sample) return { zone: 'lost', frame, span: frame, dot: null }

  const t = palmTravelScale(sample.video, sample.screen)
  const g = Math.max(0.1, sample.gain)
  // Half-size of the screen-spanning box, as fractions of the picture.
  const hx = Math.min(0.5, sample.screen.w / (Math.max(1, sample.video.w) * t.x * g) / 2)
  const hy = Math.min(0.5, sample.screen.h / (Math.max(1, sample.video.h) * t.y * g) / 2)
  const span = { w: frame.w * hx * 2, h: frame.h * hy * 2 }

  if (now - sample.at > HAND_MONITOR.staleMs) return { zone: 'lost', frame, span, dot: null }

  const { x, y } = sample.palm
  const sx = sample.mirrored ? 1 - x : x
  const dot = { x: 0.5 + (sx - 0.5) * frame.w, y: 0.5 + (y - 0.5) * frame.h }

  const e = HAND_MONITOR.edge
  let zone: MonitorZone
  if (x < e || x > 1 - e || y < e || y > 1 - e) zone = 'edge'
  else {
    const d = Math.max(Math.abs(x - 0.5) / hx, Math.abs(y - 0.5) / hy)
    zone = d > 1 ? 'far' : d <= HAND_MONITOR.centre ? 'centre' : 'ok'
  }
  return { zone, frame, span, dot }
}

/** Short Vietnamese hint for screen readers / the tooltip. */
export function monitorLabel(v: MonitorView): string {
  if (v.zone === 'lost' || !v.dot) return 'Không thấy tay trong camera'
  const dx = v.dot.x - 0.5
  const dy = v.dot.y - 0.5
  const side = Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08 ? 'ở giữa' : `lệch ${Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'trái' : 'phải') : dy < 0 ? 'lên trên' : 'xuống dưới'}`
  if (v.zone === 'edge') return `Tay sắp ra khỏi camera (${side})`
  if (v.zone === 'far') return `Tay ${side}, đưa về giữa`
  return `Tay ${side}`
}

/** Dot colours (in-game FX colours, not UI chrome). */
export const MONITOR_COLOR: Record<MonitorZone, string> = {
  centre: '#4ADE80',
  ok: '#FAFAFA',
  far: '#FBBF24',
  edge: '#F87171',
  lost: '#52525B',
}
