// Lobby glove picker: pure helpers (no React / DOM) — unlock progress text,
// collection order, colour swatches and "mới mở" tracking.

import { ACHIEVEMENT_BY_ID, Profile, achievementProgress } from './achievements'
import { GLOVES, GloveId, GloveSpec, isGloveId } from './gloves'

/** localStorage key: glove ids the player has already looked at in the picker. */
export const GLOVES_SEEN_KEY = 'doodle-duel-gloves-seen-v1'

/** Legendary = unlocked by an achievement (everything else is free from the start). */
export const isLegendary = (g: GloveSpec): boolean => !!g.unlock

export function isGloveUnlocked(g: GloveSpec, profile: Pick<Profile, 'unlocked'>): boolean {
  return !g.unlock || profile.unlocked.includes(g.unlock)
}

export interface UnlockInfo {
  achievementEmoji: string
  achievementName: string
  /** What to do, e.g. "Hạ Chị Hằng" (the achievement text without "→ mở Găng …"). */
  how: string
  cur: number
  target: number
  /** 0..1 */
  ratio: number
  /** "7/20" for counted goals, null for one-shot goals (target 1). */
  progressText: string | null
}

/** How to unlock a locked glove, with progress. Null when the glove is already yours. */
export function unlockInfo(g: GloveSpec, profile: Profile): UnlockInfo | null {
  if (isGloveUnlocked(g, profile) || !g.unlock) return null
  const a = ACHIEVEMENT_BY_ID[g.unlock]
  if (!a) {
    return { achievementEmoji: '🏆', achievementName: 'Thành tựu bí mật', how: 'Hoàn thành một thành tựu bí mật', cur: 0, target: 1, ratio: 0, progressText: null }
  }
  const { cur, target } = achievementProgress(profile, a)
  const how = a.desc.split('→')[0].trim()
  const safeTarget = Math.max(1, target)
  const c = Math.max(0, Math.min(cur, safeTarget))
  return {
    achievementEmoji: a.emoji,
    achievementName: a.name,
    how,
    cur: c,
    target: safeTarget,
    ratio: c / safeTarget,
    progressText: safeTarget > 1 ? `${c}/${safeTarget}` : null,
  }
}

/** Collection order: yours first (catalogue order), then locked ones closest to unlocking. */
export function sortGloves(gloves: readonly GloveSpec[], profile: Profile): GloveSpec[] {
  const index = new Map(gloves.map((g, i) => [g.id, i]))
  const ratio = (g: GloveSpec) => unlockInfo(g, profile)?.ratio ?? 0
  return [...gloves].sort((a, b) => {
    const ua = isGloveUnlocked(a, profile)
    const ub = isGloveUnlocked(b, profile)
    if (ua !== ub) return ua ? -1 : 1
    if (!ua) {
      const d = ratio(b) - ratio(a)
      if (d !== 0) return d
    }
    return (index.get(a.id) ?? 0) - (index.get(b.id) ?? 0)
  })
}

export function unlockCount(profile: Profile, gloves: readonly GloveSpec[] = GLOVES): { open: number; total: number } {
  return { open: gloves.filter((g) => isGloveUnlocked(g, profile)).length, total: gloves.length }
}

/** The locked glove you're closest to (only if you've made some progress). */
export function nearestLocked(profile: Profile, gloves: readonly GloveSpec[] = GLOVES): { glove: GloveSpec; info: UnlockInfo } | null {
  let best: { glove: GloveSpec; info: UnlockInfo } | null = null
  for (const g of gloves) {
    const info = unlockInfo(g, profile)
    if (!info || info.ratio <= 0 || info.ratio >= 1) continue
    if (!best || info.ratio > best.info.ratio) best = { glove: g, info }
  }
  return best
}

export interface SwatchPart {
  label: string
  color: string
}

/** The glove's real colours (from the same data the 3D hand uses), deduplicated. */
export function gloveSwatch(g: GloveSpec): SwatchPart[] {
  const parts: SwatchPart[] = [
    { label: 'Thân', color: g.base.color },
    { label: 'Đầu ngón', color: (g.tips ?? g.base).color },
  ]
  if (g.knuckles) parts.push({ label: 'Khớp', color: g.knuckles.color })
  if (g.cuff) parts.push({ label: 'Cổ tay', color: g.cuff.color })
  const seen = new Set<string>()
  return parts.filter((p) => {
    const key = p.color.toUpperCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Three-band swatch for a tile: tips · base · cuff (cuff falls back to base). */
export function swatchGradient(g: GloveSpec): string {
  const tips = (g.tips ?? g.base).color
  const base = g.base.color
  const cuff = (g.cuff ?? g.knuckles ?? g.base).color
  return `linear-gradient(135deg, ${tips} 0 34%, ${base} 34% 67%, ${cuff} 67% 100%)`
}

// ── "Mới mở" tracking ──

/** Seen ids, or null when the key was never written (first run of this feature). */
export function parseSeen(raw: string | null): GloveId[] | null {
  if (raw === null) return null
  try {
    const v: unknown = JSON.parse(raw)
    if (!Array.isArray(v)) return []
    return Array.from(new Set(v.filter(isGloveId)))
  } catch {
    return []
  }
}

/**
 * First run: everything you already own counts as seen (we can't know what is new),
 * so only gloves unlocked from now on get the "mới mở" badge.
 */
export function seedSeen(seen: GloveId[] | null, profile: Profile, gloves: readonly GloveSpec[] = GLOVES): GloveId[] {
  if (seen) return seen
  return gloves.filter((g) => isLegendary(g) && isGloveUnlocked(g, profile)).map((g) => g.id)
}

/** Legendary gloves you own but haven't looked at yet. */
export function newGloveIds(seen: readonly GloveId[] | null, profile: Profile, gloves: readonly GloveSpec[] = GLOVES): GloveId[] {
  if (!seen) return []
  return gloves.filter((g) => isLegendary(g) && isGloveUnlocked(g, profile) && !seen.includes(g.id)).map((g) => g.id)
}

export function markSeen(seen: readonly GloveId[], id: GloveId): GloveId[] {
  return seen.includes(id) ? [...seen] : [...seen, id]
}
