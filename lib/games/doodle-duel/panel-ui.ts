// Small pure helpers behind the lobby panels (quests, achievements, bosses).
// No React here — the components in components/games/doodle-duel/ render them.

/** Progress as 0..1, safe for a zero/negative target and overshoot. */
export function fraction(cur: number, target: number): number {
  if (!(target > 0)) return 1
  if (!Number.isFinite(cur) || cur <= 0) return 0
  return Math.min(1, cur / target)
}

/** Whole-percent width for a progress bar fill (0-100). */
export function percent(cur: number, target: number): number {
  return Math.round(fraction(cur, target) * 100)
}

export type ItemState = 'done' | 'progress' | 'locked'

/** Quest / achievement row state: finished, started, or not started yet. */
export function itemState(done: boolean, cur: number): ItemState {
  if (done) return 'done'
  return cur > 0 ? 'progress' : 'locked'
}

/**
 * Achievement descriptions end with "→ mở Găng …" when they unlock a glove.
 * Split that off so the reward can be shown as its own chip.
 */
export function splitReward(desc: string): { text: string; reward: string | null } {
  const i = desc.lastIndexOf('→')
  if (i < 0) return { text: desc, reward: null }
  const reward = desc.slice(i + 1).trim()
  const text = desc.slice(0, i).trim()
  if (!reward || !text) return { text: desc, reward: null }
  return { text, reward: reward.charAt(0).toUpperCase() + reward.slice(1) }
}

export type PhaseState = 'cleared' | 'reached' | 'locked'

export interface PhaseRecord {
  tries: number
  wins: number
  /** Furthest phase reached (0-based). */
  bestPhase: number
}

/**
 * Boss phase pips: phases you broke through are "cleared", the one you fell in is
 * "reached", the rest are "locked". A win clears all of them.
 */
export function bossPhaseStates(rec: PhaseRecord | undefined, count: number): PhaseState[] {
  return Array.from({ length: count }, (_, i): PhaseState => {
    if (!rec || rec.tries <= 0) return 'locked'
    if (rec.wins > 0) return 'cleared'
    const best = Math.min(Math.max(0, rec.bestPhase), count - 1)
    if (i < best) return 'cleared'
    return i === best ? 'reached' : 'locked'
  })
}

/** One-line reading of the phase pips, e.g. "Tới giai đoạn 2/3". */
export function bossProgressLabel(rec: PhaseRecord | undefined, count: number): string {
  if (!rec || rec.tries <= 0) return 'Chưa đấu'
  if (rec.wins > 0) return `Đã phá cả ${count} giai đoạn`
  return `Tới giai đoạn ${Math.min(rec.bestPhase, count - 1) + 1}/${count}`
}
