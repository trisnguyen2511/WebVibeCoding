// One-line coaching for the Đỡ Hoàn Hảo rule: shown when you raise a shield, only until you
// have pulled off a few perfect blocks (or seen the tip a handful of times). Pure + storable.

export const SHIELD_HINT_KEY = 'doodle-duel-shield-hint-v1'

export const SHIELD_HINT = {
  /** Stop showing it after this many perfect blocks… */
  learnedAfterPerfects: 2,
  /** …or after this many times shown. */
  maxShows: 5,
  text: '🛡️ Mẹo: giơ khiên ngay trước khi đòn tới (≤ 0,8s) để Đỡ Hoàn Hảo — không mất lượt, đòn bật lại ×1,5',
} as const

export interface ShieldHintState {
  shows: number
  perfects: number
}

export function parseShieldHint(raw: string | null): ShieldHintState {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<ShieldHintState>) : {}
    const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
    return { shows: n(v.shows), perfects: n(v.perfects) }
  } catch {
    return { shows: 0, perfects: 0 }
  }
}

export function shouldShowShieldHint(s: ShieldHintState): boolean {
  return s.perfects < SHIELD_HINT.learnedAfterPerfects && s.shows < SHIELD_HINT.maxShows
}

export const noteShieldHintShown = (s: ShieldHintState): ShieldHintState => ({ ...s, shows: s.shows + 1 })
export const notePerfectBlock = (s: ShieldHintState): ShieldHintState => ({ ...s, perfects: s.perfects + 1 })
