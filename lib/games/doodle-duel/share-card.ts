// "Khoe kết quả": the data, text and layout maths behind the shareable result card.
// Pure — no React / DOM / canvas. The renderer passes in a `measure` function.

import { ARENA_BY_ID, ArenaId } from './arenas'
import { getGlove } from './gloves'
import { formatMatchClock } from './hud-format'
import { RankResult, rankProgress } from './rank'
import { getWeapon } from './weapons'

export const SHARE_CARD_W = 1080
export const SHARE_CARD_H = 1350
export const SHARE_GAME_TITLE = 'Doodle Duel 3D'
export const SHARE_GAME_PATH = '/tools/games/doodle-duel'

export type ShareOutcome = 'win' | 'lose' | 'draw'

export interface ShareStat {
  emoji: string
  label: string
  value: string
  /** Optional small caption: after the value ("/ 300"), or under it when `noteBelow` (the weapon's name). */
  note?: string
  noteBelow?: boolean
}

export interface ShareRankLine {
  emoji: string
  tierName: string
  /** "+24", "−8" or "±0". */
  delta: string
  points: number
  /** The match moved you up into this tier. */
  promoted: boolean
}

export interface ShareCardData {
  outcome: ShareOutcome
  oppName: string
  oppAvatar: string
  arena: string
  arenaEmoji: string
  glove: string
  gloveEmoji: string
  stats: ShareStat[]
  rank: ShareRankLine | null
  /** dd/mm/yyyy */
  date: string
  /** Full link to the game. */
  url: string
  /** The same link without the scheme, for printing on the card. */
  urlLabel: string
}

export interface ShareInput {
  /** The match outcome from your side. `winnerTeam === null` at the end means a draw. */
  outcome: ShareOutcome
  oppName: string
  oppAvatar: string
  arenaId: ArenaId
  gloveId: string
  durationMs: number
  hpLeft: number
  maxHp: number
  /** The opponent's HP at the end: a loss shows how close you came. */
  oppHpLeft: number
  oppMaxHp: number
  damageDealt: number
  bestCombo: number
  perfects: number
  /** Weapon ids you drew this match, in order (the match log). */
  weapons: string[]
  rank: RankResult | null
  date: Date
  /** `window.location.origin`. */
  origin: string
}

export function outcomeWord(o: ShareOutcome): string {
  return o === 'win' ? 'THẮNG' : o === 'lose' ? 'THUA' : 'HÒA'
}

export function outcomeEmoji(o: ShareOutcome): string {
  return o === 'win' ? '🏆' : o === 'lose' ? '💀' : '🤝'
}

/** The line under the big word: who you beat / lost to / drew with. */
export function outcomeLine(o: ShareOutcome, oppAvatar: string, oppName: string): string {
  const who = `${oppAvatar} ${oppName}`.trim()
  return o === 'win' ? `Đã hạ ${who}` : o === 'lose' ? `Thua ${who} — phục thù sau!` : `Hòa với ${who}`
}

/** The id drawn most often; ties go to the one that reached the top count first. Empty → null. */
export function mostUsedWeapon(weapons: readonly string[]): string | null {
  const counts = new Map<string, number>()
  let best: string | null = null
  let bestN = 0
  for (const id of weapons) {
    const n = (counts.get(id) ?? 0) + 1
    counts.set(id, n)
    if (n > bestN) {
      best = id
      bestN = n
    }
  }
  return best
}

export function formatShareDate(d: Date): string {
  const p = (n: number) => n.toString().padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

export function shareFileName(d: Date): string {
  const p = (n: number) => n.toString().padStart(2, '0')
  return `doodle-duel-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`
}

/** "https://x.app" + path → full URL and a scheme-less label. A bad / empty origin gives the path alone. */
export function shareUrl(origin: string, path = SHARE_GAME_PATH): { url: string; label: string } {
  const base = origin.trim().replace(/\/+$/, '')
  if (!/^https?:\/\/[^/]+$/i.test(base)) return { url: path, label: path }
  const url = `${base}${path}`
  return { url, label: url.replace(/^https?:\/\//i, '').replace(/^www\./i, '') }
}

export function formatRankDelta(delta: number): string {
  const n = Math.round(delta)
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0'
}

const num = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0)

export function buildShareCard(i: ShareInput): ShareCardData {
  const arena = ARENA_BY_ID[i.arenaId]
  const glove = getGlove(i.gloveId)
  const topId = mostUsedWeapon(i.weapons)
  const top = topId ? getWeapon(topId) : null
  const lost = i.outcome === 'lose'
  const hpRaw = lost ? i.oppHpLeft : i.hpLeft
  const hp = Math.ceil(Math.max(0, Number.isFinite(hpRaw) ? hpRaw : 0))
  const stats: ShareStat[] = [
    { emoji: '⏱️', label: 'Thời gian', value: formatMatchClock(i.durationMs) },
    lost
      ? { emoji: '🩸', label: 'Địch còn', value: `${hp}`, note: `/ ${num(i.oppMaxHp)}` }
      : { emoji: '❤️', label: 'Máu còn', value: `${hp}`, note: `/ ${num(i.maxHp)}` },
    { emoji: '💥', label: 'Sát thương', value: `${num(i.damageDealt)}` },
    { emoji: '🔥', label: 'Combo cao nhất', value: `x${num(i.bestCombo)}` },
    { emoji: '✨', label: 'Nét hoàn hảo', value: `${num(i.perfects)}` },
    top ? { emoji: '🎒', label: 'Vũ khí ruột', value: top.emoji, note: top.name, noteBelow: true } : { emoji: '🎒', label: 'Vũ khí ruột', value: '—' },
  ]
  let rank: ShareRankLine | null = null
  if (i.rank) {
    const p = rankProgress(i.rank.state.points)
    rank = {
      emoji: p.tier.emoji,
      tierName: p.tier.name,
      delta: formatRankDelta(i.rank.delta),
      points: i.rank.state.points,
      promoted: !!i.rank.promoted,
    }
  }
  const link = shareUrl(i.origin)
  return {
    outcome: i.outcome,
    oppName: i.oppName.trim() || 'Đối thủ',
    oppAvatar: i.oppAvatar,
    arena: arena?.name ?? 'Đấu trường',
    arenaEmoji: arena?.emoji ?? '🏟️',
    glove: glove.name,
    gloveEmoji: glove.emoji,
    stats,
    rank,
    date: formatShareDate(i.date),
    url: link.url,
    urlLabel: link.label,
  }
}

/** Text that travels with the image on Zalo / Messenger. */
export function shareMessage(d: ShareCardData): string {
  const head =
    d.outcome === 'win'
      ? `Mình vừa THẮNG ${d.oppName} trong ${SHARE_GAME_TITLE}! 🏆`
      : d.outcome === 'lose'
        ? `Mình vừa thua sát nút ${d.oppName} trong ${SHARE_GAME_TITLE} 😤`
        : `Mình vừa hòa ${d.oppName} trong ${SHARE_GAME_TITLE} 🤝`
  return `${head} Vẽ phép bằng tay — vào đấu thử nhé: ${d.url}`
}

// ── text fitting ─────────────────────────────────────────────

/** Width of `text` drawn at font size `size` (px). */
export type Measure = (text: string, size: number) => number

const ELLIPSIS = '…'

/** Cut `text` (by code point, so emoji stay whole) and add "…" until it fits `maxW`. */
export function ellipsize(text: string, maxW: number, size: number, measure: Measure): string {
  if (measure(text, size) <= maxW) return text
  const chars = Array.from(text)
  let lo = 0
  let hi = chars.length
  // Largest prefix length whose "prefix…" still fits.
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (measure(chars.slice(0, mid).join('').trimEnd() + ELLIPSIS, size) <= maxW) lo = mid
    else hi = mid - 1
  }
  return lo > 0 ? chars.slice(0, lo).join('').trimEnd() + ELLIPSIS : ELLIPSIS
}

/** Biggest size in [min, max] (step 2px) at which `text` fits on one line; past `min` it is ellipsized. */
export function fitLine(text: string, maxW: number, max: number, min: number, measure: Measure): { text: string; size: number } {
  for (let s = max; s >= min; s -= 2) {
    if (measure(text, s) <= maxW) return { text, size: s }
  }
  return { text: ellipsize(text, maxW, min, measure), size: min }
}

/** Greedy word wrap into at most `maxLines` lines; the last line is ellipsized if text remains. Long words are cut. */
export function wrapLines(text: string, maxW: number, size: number, maxLines: number, measure: Measure): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const next = cur ? `${cur} ${w}` : w
    if (measure(next, size) <= maxW) {
      cur = next
      continue
    }
    if (cur) {
      lines.push(cur)
      cur = ''
    }
    if (lines.length >= maxLines) {
      // Out of lines: fold what is left into the last one and cut it.
      const rest = [lines.pop() ?? '', ...words.slice(i)].filter(Boolean).join(' ')
      lines.push(ellipsize(rest, maxW, size, measure))
      return lines
    }
    cur = measure(w, size) <= maxW ? w : ellipsize(w, maxW, size, measure)
  }
  if (cur) lines.push(cur)
  return lines
}

/** Shrink-then-wrap: one line at the largest size that fits, else up to `maxLines` lines at `min`. */
export function fitBlock(
  text: string,
  maxW: number,
  max: number,
  min: number,
  maxLines: number,
  measure: Measure,
): { lines: string[]; size: number } {
  for (let s = max; s >= min; s -= 2) {
    if (measure(text, s) <= maxW) return { lines: [text], size: s }
  }
  return { lines: wrapLines(text, maxW, min, maxLines, measure), size: min }
}
