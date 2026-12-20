import { SHIELD_HINT, noteShieldHintShown, notePerfectBlock, parseShieldHint, shouldShowShieldHint } from '@/lib/games/doodle-duel/shield-hint'

describe('doodle-duel perfect-block tip', () => {
  it('shows for a new player, stops after enough perfect blocks or shows', () => {
    let s = parseShieldHint(null)
    expect(shouldShowShieldHint(s)).toBe(true)
    for (let i = 0; i < SHIELD_HINT.learnedAfterPerfects; i++) s = notePerfectBlock(s)
    expect(shouldShowShieldHint(s)).toBe(false)
    let t = parseShieldHint(null)
    for (let i = 0; i < SHIELD_HINT.maxShows; i++) t = noteShieldHintShown(t)
    expect(shouldShowShieldHint(t)).toBe(false)
  })
  it('survives bad saved data', () => {
    expect(parseShieldHint('{oops')).toEqual({ shows: 0, perfects: 0 })
    expect(parseShieldHint('{"shows":-3,"perfects":"x"}')).toEqual({ shows: 0, perfects: 0 })
    expect(parseShieldHint('{"shows":2.7,"perfects":1}')).toEqual({ shows: 2, perfects: 1 })
  })
})
