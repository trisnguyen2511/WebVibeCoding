// 💬 Hướng dẫn: the queue behind the magic-smoke hint (top right of the battle
// screen). One hint at a time, each long enough to read; the same hint isn't
// repeated for a while; a "sticky" hint (e.g. "hand lost") stays up while its
// cause lasts and comes back after any passing hint. Pure.

export const HINTS = {
  /** Shortest time a hint stays up (ms)… */
  minMs: 2800,
  /** …plus this much per character… */
  perCharMs: 42,
  /** …but never longer than this (ms). */
  maxMs: 6500,
  /** The same hint (same key) isn't shown again within this long (ms). */
  repeatMs: 9000,
  /** At most this many hints wait; older ones are dropped (they're stale by then). */
  queueMax: 2,
  /** Ticks further apart than this (ms) mean the page froze (loading, tab hidden): that time doesn't count. */
  stallMs: 600,
} as const

export interface HintItem {
  id: number
  text: string
  key: string
}

export interface HintQueue {
  current: HintItem | null
  until: number
  pending: HintItem[]
  /** key → when it was last shown / how many times this match. */
  lastAt: Record<string, number>
  shown: Record<string, number>
  sticky: HintItem | null
  nextId: number
  /** Last tick (ms), to notice a frozen page. */
  tickAt: number
}

export function createHintQueue(): HintQueue {
  return { current: null, until: 0, pending: [], lastAt: {}, shown: {}, sticky: null, nextId: 1, tickAt: -Infinity }
}

/** How long a hint stays up (ms). */
export function hintDuration(text: string): number {
  return Math.min(HINTS.maxMs, HINTS.minMs + Array.from(text).length * HINTS.perCharMs)
}

/**
 * Queue a hint. `key` groups repeats (defaults to the text); `limit` caps how often that key may show this match.
 * Returns false when it was skipped (shown too recently / too often, or already waiting).
 */
export function hintPush(q: HintQueue, text: string, now: number, key: string = text, limit = Infinity): boolean {
  if (!text) return false
  if ((q.shown[key] ?? 0) >= limit) return false
  const last = q.lastAt[key]
  if (last !== undefined && now - last < HINTS.repeatMs) return false
  if (q.current?.key === key && q.current.text === text) return false
  const item: HintItem = { id: q.nextId++, text, key }
  q.pending = [...q.pending.filter((p) => p.key !== key), item].slice(-HINTS.queueMax)
  return true
}

/** Show (or clear, with null) a hint that stays while its cause lasts. */
export function hintSticky(q: HintQueue, text: string | null): void {
  if (!text) q.sticky = null
  else if (q.sticky?.text !== text) q.sticky = { id: q.nextId++, text, key: `sticky:${text}` }
}

/** Advance the queue to `now`; returns what should be on screen (null = nothing). */
export function hintTick(q: HintQueue, now: number): HintItem | null {
  // A frozen page (shaders compiling at match start, tab in the background) never showed the hint: add that time back.
  const gap = now - q.tickAt
  if (q.current && gap > HINTS.stallMs && Number.isFinite(gap)) q.until += gap - HINTS.stallMs
  q.tickAt = now
  if (q.current && now >= q.until) q.current = null
  if (!q.current && q.pending.length) {
    const next = q.pending[0]
    q.pending = q.pending.slice(1)
    q.current = next
    q.until = now + hintDuration(next.text)
    q.lastAt[next.key] = now
    q.shown[next.key] = (q.shown[next.key] ?? 0) + 1
  }
  return q.current ?? q.sticky
}

/** Hints turned off: drop everything on screen and waiting. */
export function hintClear(q: HintQueue): void {
  q.current = null
  q.pending = []
  q.sticky = null
}
