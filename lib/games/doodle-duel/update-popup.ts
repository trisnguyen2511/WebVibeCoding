// "Có gì mới từ lần trước" — the popup a returning player sees once after new
// releases ship. Pure helpers only (no React / DOM); the lobby board
// (components/games/doodle-duel/whats-new.tsx) and the popup share the same
// stored "seen" marker so they never disagree.
import type { ReleaseNote } from './changelog'

/** localStorage key of the lobby board's prefs ({ show, seen }). */
export const WHATS_NEW_KEY = 'doodle-duel-whats-new'
/** Most highlight rows the popup lists (newest first). */
export const UPDATE_POPUP_MAX = 6
/** Delay after the lobby mounts before the popup opens. */
export const UPDATE_POPUP_DELAY_MS = 600

export interface WhatsNewPrefs {
  /** Show the board at all. */
  show: boolean
  /** Newest release the player has already looked at. */
  seen: number
}

/** Stored board prefs, or null when nothing (valid) was ever saved. */
export function parseWhatsNewPrefs(raw: string | null): WhatsNewPrefs | null {
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as Partial<WhatsNewPrefs> | null
    if (!p || typeof p !== 'object' || typeof p.seen !== 'number' || !Number.isFinite(p.seen)) return null
    return { show: p.show !== false, seen: Math.floor(p.seen) }
  } catch {
    return null
  }
}

/** Prefs after the player has seen everything up to `latest` (never moves backwards). */
export function markSeen(prefs: WhatsNewPrefs | null, latest: number): WhatsNewPrefs {
  return { show: prefs?.show ?? true, seen: Math.max(prefs?.seen ?? 0, latest) }
}

/** A note's title without the emoji it often starts with (the row shows the emoji separately). */
export function noteTitle(n: Pick<ReleaseNote, 'title' | 'emoji'>): string {
  return n.title.startsWith(n.emoji) ? n.title.slice(n.emoji.length).trim() : n.title.trim()
}

export interface Highlight {
  version: number
  emoji: string
  /** One line: the note's title without its leading emoji. */
  title: string
  items: string[]
}

export interface UpdateSummary {
  /** Every release newer than lastSeen. */
  count: number
  /** The newest of them, at most `max`. */
  highlights: Highlight[]
  /** Releases not listed as a highlight (shown as "+N bản khác"). */
  more: number
}

/** What the popup lists for a player who last saw `lastSeen` (notes are newest first). */
export function updateSummary(notes: ReleaseNote[], lastSeen: number, max = UPDATE_POPUP_MAX): UpdateSummary {
  const fresh = notes.filter((n) => n.version > lastSeen).sort((a, b) => b.version - a.version)
  const cap = Math.max(0, Math.floor(max))
  const highlights = fresh.slice(0, cap).map((n) => ({ version: n.version, emoji: n.emoji, title: noteTitle(n), items: [...n.items] }))
  return { count: fresh.length, highlights, more: fresh.length - highlights.length }
}

/**
 * Show the popup only to someone who has played before (a brand-new player gets
 * the tutorial instead), whose board marker exists and is behind the latest release.
 */
export function shouldShowUpdatePopup({ lastSeen, latest, matches }: { lastSeen: number | null; latest: number; matches: number }): boolean {
  if (lastSeen === null) return false
  if (!(matches > 0)) return false
  return lastSeen < latest
}

/** "3 bản cập nhật". */
export function updateCountLabel(count: number): string {
  return `${Math.max(0, count)} bản cập nhật`
}
