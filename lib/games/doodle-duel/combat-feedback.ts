// In-match combat feedback: draw-quality tiers, combo decay, heal / blocked
// number styles and a readable outline for floating labels. Pure — no React or DOM.

import { DUEL_CONFIG as C } from './config'
import type { DamageStyle } from './feel'

// ── Draw quality tiers ───────────────────────────────────────

export type DrawTier = 'perfect' | 'good' | 'ok' | 'bad'

export interface DrawGrade {
  tier: DrawTier
  /** Vietnamese word — the tier never relies on colour alone. */
  label: string
  icon: string
  /** In-game FX colour for the word / percentage. */
  color: string
}

/** Below "perfect": at least this clean reads as "Tốt". */
export const GOOD_DRAW = 0.6
/** At least this clean reads as "Tạm"; anything lower is "Hỏng". */
export const OK_DRAW = 0.35

const GRADES: Record<DrawTier, Omit<DrawGrade, 'tier'>> = {
  perfect: { label: 'Hoàn hảo', icon: '✨', color: '#FDE047' },
  good: { label: 'Tốt', icon: '👍', color: '#4ADE80' },
  ok: { label: 'Tạm', icon: '👌', color: '#FDBA74' },
  bad: { label: 'Hỏng', icon: '✖', color: '#F87171' },
}

/** How clean a drawing (0..1) was, as a tier with a word, an icon and a colour. */
export function drawGrade(quality: number): DrawGrade {
  const q = Number.isFinite(quality) ? quality : 0
  const tier: DrawTier = q >= C.perfect.quality ? 'perfect' : q >= GOOD_DRAW ? 'good' : q >= OK_DRAW ? 'ok' : 'bad'
  return { tier, ...GRADES[tier] }
}

// ── Combo decay ──────────────────────────────────────────────

/** Share (1 → 0) of the combo window still left before the combo fades. 0 without a combo. */
export function comboTimeLeft(combo: number, comboUntil: number, now: number, windowMs: number = C.combo.windowMs): number {
  if (combo < 2 || windowMs <= 0) return 0
  return Math.min(1, Math.max(0, (comboUntil - now) / windowMs))
}

/** Combo badge font size: grows with the streak, capped so it never covers the arena. */
export function comboSize(combo: number): number {
  return 22 + Math.min(C.combo.maxStacks + 1, Math.max(0, combo - 1)) * 4
}

/** The damage bonus the current combo gives, as "+20%" ("" with no bonus). */
export function comboBonusLabel(combo: number): string {
  const pct = Math.round(C.combo.stepBonus * Math.min(Math.max(0, combo), C.combo.maxStacks) * 100)
  return pct > 0 ? `+${pct}%` : ''
}

// ── Other floating numbers ───────────────────────────────────

/** A heal: green with a "+", sized like a hit of the same amount. */
export function healStyle(amount: number): DamageStyle {
  const a = Math.max(0, Math.round(amount))
  return { text: `+${a}`, color: '#4ADE80', size: Math.round(Math.min(44, 24 + a * 1.2)), crit: false }
}

/** A blocked hit: the shield and a zero, so "no damage" is readable at a glance. */
export function blockedStyle(): DamageStyle {
  return { text: '🛡 0', color: '#C4B5FD', size: 30, crit: false }
}

/**
 * A dark outline (8 tight shadows) + soft drop shadow so a label of any colour
 * stays readable over bright or dark arenas. Crits add a glow in their colour.
 */
export function floaterShadow(color: string, crit: boolean): string {
  const o = 'rgba(0,0,0,0.9)'
  const ring = ['-2px -2px', '2px -2px', '-2px 2px', '2px 2px', '0 -2px', '0 2px', '-2px 0', '2px 0'].map((d) => `${d} 0 ${o}`)
  return [...ring, '0 4px 10px rgba(0,0,0,0.7)', ...(crit ? [`0 0 18px ${color}`] : [])].join(', ')
}
