// In-match "feel" helpers: damage-number styling, floater placement, toast
// throttling, low-HP danger and fizzle hints. Pure — no React, DOM or audio.

import type { FizzleReason } from './engine'
import type { Sound } from './weapon-fx'

// ── Damage numbers ───────────────────────────────────────────

/** A hit this big gets the "crit" treatment (bigger, punchier, "!"). */
export const CRIT_DAMAGE = 15

export interface DamageStyle {
  text: string
  color: string
  /** px font size. */
  size: number
  crit: boolean
}

/** How a damage number looks: bigger and hotter the harder the hit. `taken` = damage to me. */
export function damageStyle(damage: number, taken: boolean): DamageStyle {
  const d = Math.max(0, Math.round(damage))
  const crit = d >= CRIT_DAMAGE
  const size = Math.round(Math.min(crit ? 60 : 44, 26 + d * 1.4))
  if (taken) {
    return { text: crit ? `-${d}!` : `-${d}`, color: crit ? '#EF4444' : d >= 8 ? '#F87171' : '#FCA5A5', size, crit }
  }
  return { text: crit ? `-${d}!` : `-${d}`, color: crit ? '#FB923C' : d >= 8 ? '#FDE047' : '#FEF08A', size, crit }
}

// ── Floater placement ────────────────────────────────────────

export interface PlacedFloater {
  x: number
  y: number
  size: number
  born: number
}

/** How long a floater stays on screen (ms) — matches the CSS animation. */
export const FLOATER_MS = 1100

/**
 * Nudges a new floating label up until it no longer sits on top of a recent
 * one, so a volley of hits reads as a column instead of a smudge.
 */
export function placeFloater(recent: PlacedFloater[], x: number, y: number, size: number, now: number, minY = 80): number {
  const live = recent.filter((r) => now - r.born < FLOATER_MS * 0.6)
  let out = y
  for (let tries = 0; tries < 4; tries++) {
    const clash = live.find((r) => Math.abs(r.x - x) < Math.max(70, (r.size + size) * 1.4) && Math.abs(r.y - out) < (r.size + size) * 0.55)
    if (!clash) break
    out = clash.y - (clash.size + size) * 0.6
  }
  return Math.max(minY, out)
}

// ── Toast throttle ───────────────────────────────────────────

/** The same toast never shows again inside this window (ms). */
export const TOAST_REPEAT_MS = 1500

/**
 * True when a toast with this key may show now (and records it). Keys default
 * to the toast text, so an identical message cannot stack up.
 */
export function toastAllowed(last: Record<string, number>, key: string, now: number, windowMs = TOAST_REPEAT_MS): boolean {
  if (now - (last[key] ?? -Infinity) < windowMs) return false
  last[key] = now
  return true
}

// ── Low HP danger ────────────────────────────────────────────

/** Below this share of max HP the screen warns you. */
export const DANGER_HP = 0.25

/** 0 (safe) .. 1 (one hit from death). 0 when dead, too — nothing left to warn about. */
export function lowHpDanger(hp: number, maxHp: number): number {
  if (maxHp <= 0 || hp <= 0) return 0
  const r = hp / maxHp
  if (r >= DANGER_HP) return 0
  return Math.min(1, Math.max(0.05, 1 - r / DANGER_HP))
}

/** ms between heartbeats: a slow thump at the threshold, racing near death. */
export function heartbeatIntervalMs(danger: number): number {
  const d = Math.min(1, Math.max(0, danger))
  return Math.round(1100 - d * 500)
}

/** "lub-dub": two soft low sine thumps. */
export const HEARTBEAT: Sound = [
  { wave: 'sine', f: 70, to: 48, dur: 0.12, vol: 0.32 },
  { wave: 'sine', f: 62, to: 44, dur: 0.14, vol: 0.24, at: 0.17 },
]

// ── Fizzle hints ─────────────────────────────────────────────

export interface FizzleContext {
  /** Draw cooldown left (ms), for 'cooldown'. */
  cooldownMs?: number
  /** Time until the next card is drawable (ms), for 'not-ready'. */
  nextCardMs?: number
  /** "🔥 Quả cầu lửa" — the closest card when a drawing wasn't recognised. */
  closest?: string
}

const secs = (ms: number) => `${(Math.max(0, ms) / 1000).toFixed(1)}s`

/** A short Vietnamese line saying WHY a drawing did nothing and what to do. */
export function fizzleHint(reason: FizzleReason, ctx: FizzleContext = {}): string {
  switch (reason) {
    case 'stunned':
      return '💫 Đang choáng — chưa vẽ được, đợi sao tan nhé'
    case 'cooldown':
      return ctx.cooldownMs !== undefined
        ? `⏳ Hồi chiêu vẽ ${secs(ctx.cooldownMs)} — dùng món đang cầm đi!`
        : '⏳ Đang hồi chiêu vẽ — dùng món đang cầm đi!'
    case 'not-ready':
      return ctx.nextCardMs !== undefined
        ? `🃏 Lá bài còn đang quay — ${secs(ctx.nextCardMs)} nữa mới vẽ được`
        : '🃏 Lá bài còn đang quay — đợi lá bài sáng lên'
    case 'busy':
      return '✋ Tay đang bận — dùng xong món này đã'
    case 'not-fighting':
      return '⏸️ Trận chưa bắt đầu / đã kết thúc'
    case 'unrecognized':
    default:
      return ctx.closest
        ? `🤔 Chưa nhận ra — hơi giống ${ctx.closest}, vẽ to & rõ nét hơn`
        : '🤔 Không nhận ra — vẽ giống hình trên lá bài sáng nhé'
  }
}
