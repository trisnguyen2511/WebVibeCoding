// Small, pure helpers for the in-match HUD and the result screen (no React / DOM).

import type { GamePhase } from './engine'

/** A match length as m:ss, to the nearest second like the HP chart (65_000 → "1:05"). Negative / NaN → "0:00". */
export function formatMatchClock(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.round(ms / 1000)) : 0
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

/** A cooldown in seconds with one decimal, never below 0.1s while still waiting. */
export function formatCooldown(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0.0s'
  return `${Math.max(0.1, Math.ceil(ms / 100) / 10).toFixed(1)}s`
}

export interface CardBlockInput {
  phase: GamePhase
  /** The card itself has been dealt and can be drawn. */
  ready: boolean
  stunned: boolean
  /** ms until you may draw again (0 / null = no cooldown). */
  cooldownLeft: number | null
}

export type CardBlock = 'countdown' | 'stun' | 'cooldown' | 'dealing' | 'over'

/** Why a card can't be drawn right now (null = it can). Most important reason first. */
export function cardBlock({ phase, ready, stunned, cooldownLeft }: CardBlockInput): CardBlock | null {
  if (phase === 'over') return 'over'
  if (phase === 'countdown') return 'countdown'
  if (stunned) return 'stun'
  if (cooldownLeft !== null && cooldownLeft > 0) return 'cooldown'
  if (!ready) return 'dealing'
  return null
}

/** Short Vietnamese label for a blocked card (screen readers + the card's caption). */
export function cardBlockLabel(block: CardBlock | null, cooldownLeft: number | null = null): string {
  switch (block) {
    case null:
      return 'Sẵn sàng — vẽ hình để dùng'
    case 'countdown':
      return 'Chờ hiệu lệnh bắt đầu'
    case 'stun':
      return 'Đang choáng — chưa vẽ được'
    case 'cooldown':
      return `Hồi chiêu vẽ ${formatCooldown(cooldownLeft ?? 0)}`
    case 'dealing':
      return 'Đang chia bài mới'
    case 'over':
      return 'Trận đã kết thúc'
  }
}

/** HP share 0..1 → how the bar should read. */
export function hpTone(hp: number, maxHp: number): 'ok' | 'warn' | 'low' {
  const share = maxHp > 0 ? hp / maxHp : 0
  if (share < 0.3) return 'low'
  if (share < 0.6) return 'warn'
  return 'ok'
}

export interface StatusFlags {
  stun: boolean
  stink: boolean
  haste: boolean
  soaked: boolean
  spicy: boolean
  chill: boolean
}

export interface StatusIcon {
  icon: string
  /** Vietnamese name, for screen readers and the tooltip (the icon is not the only cue). */
  label: string
}

const STATUS_ICONS: { key: keyof StatusFlags; icon: string; label: string }[] = [
  { key: 'stun', icon: '💫', label: 'Choáng' },
  { key: 'stink', icon: '🤢', label: 'Bốc mùi' },
  { key: 'soaked', icon: '💦', label: 'Ướt sũng' },
  { key: 'chill', icon: '🥶', label: 'Lạnh cóng' },
  { key: 'haste', icon: '⚡', label: 'Tay nhanh' },
  { key: 'spicy', icon: '🌶️', label: 'Cay xé' },
]

/** Active status effects next to a fighter's name: bad ones first, in a fixed order so icons don't shuffle. */
export function statusIcons(f: StatusFlags): StatusIcon[] {
  return STATUS_ICONS.filter((s) => f[s.key]).map(({ icon, label }) => ({ icon, label }))
}

/**
 * The thin meter under the held item: a shield's time left before it fades, a gun's shots or the
 * laser's beam time left. Items kept until used (thrown attacks, food, summons) get no meter: null.
 */
export function heldMeterFraction(
  weapon: { use: string; ammo?: number },
  held: { left: number | null; total: number; ammo: number }
): number | null {
  const clamp = (x: number) => Math.max(0, Math.min(1, x))
  if (held.left !== null) return clamp(held.left / Math.max(1, held.total))
  if ((weapon.use === 'gun' || weapon.use === 'beam') && weapon.ammo) return clamp(held.ammo / weapon.ammo)
  return null
}
