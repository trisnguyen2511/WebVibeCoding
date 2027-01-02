import { notesAt, shakes, STEPS, tuneOf } from '@/lib/games/real-action/music'
import type { Show } from '@/lib/games/real-action/show'

const at = (more: object) => tuneOf({ phase: 'play', game: 'den-do', since: 0, light: { light: 'xanh', at: 0 }, ...more } as unknown as Show, 10000)

describe('the tune', () => {
  it('stops on a red light and comes back on green', () => {
    expect(at({})).not.toBeNull()
    expect(at({ light: { light: 'vang', at: 0 } })).not.toBeNull()
    expect(at({ light: { light: 'do', at: 0 } })).toBeNull()
  })
  it('leaves the rope and the pots alone, and lets the fanfare finish', () => {
    expect(at({ game: 'keo-co' })).toBeNull()
    expect(at({ game: 'dap-nieu' })).toBeNull()
    expect(at({ phase: 'board', since: 9000 })).toBeNull()
    expect(at({ phase: 'board', since: 2000 })).not.toBeNull()
  })
  it('goes round without an end, stays quiet and in the range of a small speaker', () => {
    for (let i = 0; i < STEPS; i++) {
      const notes = notesAt(i, 3)
      expect(notesAt(i + STEPS, 3)).toEqual(notes)
      expect(notes.reduce((a, n) => a + n.loud, 0)).toBeLessThan(0.3)
      for (const n of notes) { expect(n.freq).toBeGreaterThan(80); expect(n.freq).toBeLessThan(1000) }
      expect(notesAt(i, 1).length).toBeLessThanOrEqual(notes.length)
    }
    expect(shakes(1, 3)).toBe(true)
    expect(shakes(1, 2)).toBe(false)
  })
})
