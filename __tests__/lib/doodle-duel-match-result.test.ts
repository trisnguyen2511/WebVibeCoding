import { matchOutcome, resultHeadline } from '@/lib/games/doodle-duel/match-result'
import { TUNED_CUES, UI_CUES } from '@/lib/games/doodle-duel/weapon-fx'

describe('doodle-duel match result', () => {
  it('a null winner is a draw, never a loss', () => {
    expect(matchOutcome(null, 0)).toBe('draw')
    expect(matchOutcome(0, 0)).toBe('win')
    expect(matchOutcome(1, 0)).toBe('lose')
    expect(matchOutcome(1, 1)).toBe('win')
  })

  it('the draw headline says HÒA with its own icon, not THUA', () => {
    const ctx = { oppName: 'Bot', online: false, practice: false }
    const d = resultHeadline('draw', ctx)
    expect(d.title).toBe('HÒA!')
    expect(d.icon).toBe('🤝')
    expect(d.line).toContain('Bot')
    expect(d.title).not.toContain('THUA')
    expect(resultHeadline('lose', ctx).title).toContain('THUA')
    expect(resultHeadline('win', ctx).title).toContain('CHIẾN THẮNG')
    expect(new Set((['win', 'lose', 'draw'] as const).map((o) => resultHeadline(o, ctx).icon)).size).toBe(3)
  })

  it('practice win line only offline; online lines mention a rematch', () => {
    expect(resultHeadline('win', { oppName: 'X', online: false, practice: true }).line).toContain('Bù nhìn')
    expect(resultHeadline('win', { oppName: 'X', online: true, practice: true }).line).toContain('X')
    expect(resultHeadline('draw', { oppName: 'X', online: true, practice: false }).line).toContain('đấu lại')
  })

  it('a draw has its own tuned sound cue', () => {
    expect(UI_CUES.draw.length).toBeGreaterThan(0)
    expect(TUNED_CUES).toContain('draw')
    expect(UI_CUES.draw).not.toBe(UI_CUES.lose)
  })
})
