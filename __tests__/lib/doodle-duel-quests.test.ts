import { MatchSummary, emptyProfile, recordMatch } from '@/lib/games/doodle-duel/achievements'
import { GLOVES } from '@/lib/games/doodle-duel/gloves'
import {
  HISTORY_MAX,
  QUESTS,
  QuestState,
  applyQuestMatch,
  emptyQuests,
  historyStats,
  isQuestDone,
  nextDay,
  parseQuests,
  questText,
  questsForDay,
} from '@/lib/games/doodle-duel/quests'

function match(over: Partial<MatchSummary> = {}): MatchSummary {
  return {
    mode: 'normal', won: true, durationMs: 80000, hpLeft: 50, maxHp: 100, casts: 10, perfects: 1, bestCombo: 1,
    reflects: 0, blocks: 0, damageDealt: 100, weapons: ['dart', 'dart', 'fireball'], eats: 0, ...over,
  }
}

/** A day whose quests include `id` (searching forward from 2026-01-01). */
function dayWith(id: string): string {
  let d = '2026-01-01'
  for (let i = 0; i < 2000; i++) {
    if (questsForDay(d).some((q) => q.id === id)) return d
    d = nextDay(d)
  }
  throw new Error(`no day for ${id}`)
}

describe('doodle-duel daily quests', () => {
  it('Tết quests count the Tết arena, summons and lì xì — never practice', () => {
    const q = (id: string) => QUESTS.find((x) => x.id === id)!
    expect(q('tet-play').measure(match({ arena: 'tet', won: false }))).toBe(1)
    expect(q('tet-play').measure(match({ arena: 'school' }))).toBe(0)
    expect(q('tet-win').measure(match({ arena: 'tet' }))).toBe(1)
    expect(q('tet-win').measure(match({ arena: 'tet', won: false }))).toBe(0)
    expect(q('summon-2').measure(match({ weapons: ['paper-dragon', 'lucky-cat', 'cat-fortune', 'dart'] }))).toBe(3)
    expect(q('lixi-2').measure(match({ weapons: ['li-xi', 'li-xi', 'dart'] }))).toBe(2)
    expect(q('lixi-2').measure(match({ mode: 'practice', weapons: ['li-xi'] }))).toBe(0)
    for (const id of ['tet-play', 'summon-2', 'lixi-2', 'tet-win']) expect(dayWith(id)).toMatch(/^\d{4}-/)
  })

  it('Trung Thu quests count the Đêm Rằm arena and lanterns', () => {
    const q = (id: string) => QUESTS.find((x) => x.id === id)!
    expect(q('ram-play').measure(match({ arena: 'trung-thu', won: false }))).toBe(1)
    expect(q('ram-play').measure(match({ arena: 'trung-thu', mode: 'practice' }))).toBe(0)
    expect(q('lantern-3').measure(match({ weapons: ['den-ong-sao', 'ruoc-den', 'fireworks'] }))).toBe(2)
    expect(q('summon-2').measure(match({ weapons: ['tho-ngoc'] }))).toBe(1)
    for (const id of ['ram-play', 'lantern-3']) expect(dayWith(id)).toMatch(/^\d{4}-/)
  })

  it('Giáng Sinh quests count the Đêm Noel arena and the Noel pack', () => {
    const q = (id: string) => QUESTS.find((x) => x.id === id)!
    expect(q('noel-play').measure(match({ arena: 'noel', won: false }))).toBe(1)
    expect(q('noel-play').measure(match({ arena: 'noel', mode: 'practice' }))).toBe(0)
    expect(q('noel-3').measure(match({ weapons: ['keo-gay', 'ong-gia-noel', 'keo-gay', 'dart'] }))).toBe(3)
    expect(q('summon-2').measure(match({ weapons: ['ong-gia-noel'] }))).toBe(1)
    for (const id of ['noel-play', 'noel-3']) expect(dayWith(id)).toMatch(/^\d{4}-/)
  })

  it('the distraction quest counts what you cleared', () => {
    const q = QUESTS.find((x) => x.id === 'clear-2')!
    expect(q.measure(match({ cleared: 2 }))).toBe(2)
    expect(q.measure(match({}))).toBe(0)
    expect(dayWith('clear-2')).toMatch(/^\d{4}-/)
  })

  it('each day has one quest of each tier, stable for that date', () => {
    for (let d = '2026-03-01', i = 0; i < 40; i++, d = nextDay(d)) {
      const q = questsForDay(d)
      expect(q.map((x) => x.tier)).toEqual([1, 2, 3])
      expect(questsForDay(d).map((x) => x.id)).toEqual(q.map((x) => x.id))
    }
  })

  it('every quest shows up on some day and has readable text', () => {
    for (const q of QUESTS) {
      expect(() => dayWith(q.id)).not.toThrow()
      expect(questText(q)).not.toContain('{n}')
    }
  })

  it('nextDay crosses months and years', () => {
    expect(nextDay('2026-01-31')).toBe('2026-02-01')
    expect(nextDay('2026-12-31')).toBe('2027-01-01')
    expect(nextDay('2028-02-28')).toBe('2028-02-29')
  })

  it('progress counts up, completes once and caps at the target', () => {
    const day = dayWith('perfect-4')
    let s = emptyQuests(day)
    let r = applyQuestMatch(s, day, match({ perfects: 3 }))
    s = r.state
    expect(s.progress['perfect-4']).toBe(3)
    r = applyQuestMatch(s, day, match({ perfects: 5 }))
    expect(r.completed.map((q) => q.id)).toContain('perfect-4')
    expect(r.state.progress['perfect-4']).toBe(4)
    const again = applyQuestMatch(r.state, day, match({ perfects: 5 }))
    expect(again.completed.map((q) => q.id)).not.toContain('perfect-4')
    expect(again.state.progress['perfect-4']).toBe(4)
  })

  it('practice does not count towards wins', () => {
    const day = dayWith('win-1')
    const r = applyQuestMatch(emptyQuests(day), day, match({ mode: 'practice', won: true }))
    expect(r.state.progress['win-1'] ?? 0).toBe(0)
  })

  it('a new day clears progress; the streak survives only after a full day', () => {
    const day = '2026-05-10'
    const full: QuestState = { ...emptyQuests(day), progress: Object.fromEntries(questsForDay(day).map((q) => [q.id, q.target])), streak: 2, lastFullDay: day }
    const next = parseQuests(JSON.stringify(full), nextDay(day))
    expect(next.progress).toEqual({})
    expect(next.streak).toBe(2)
    const skipped = parseQuests(JSON.stringify(full), nextDay(nextDay(day)))
    expect(skipped.streak).toBe(0)
  })

  it('finishing all three quests extends the streak', () => {
    const day = '2026-05-11'
    const qs = questsForDay(day)
    const s: QuestState = {
      ...emptyQuests(day),
      streak: 3,
      lastFullDay: '2026-05-10',
      progress: { [qs[0].id]: qs[0].target, [qs[1].id]: qs[1].target, [qs[2].id]: qs[2].target - 1 },
    }
    const almost = { ...s, progress: { ...s.progress, [qs[2].id]: qs[2].target } }
    expect(qs.every((q) => isQuestDone(almost, q))).toBe(true)
    // One last match that ticks every kind of quest finishes the third one.
    const r = applyQuestMatch({ ...almost, progress: { ...almost.progress, [qs[2].id]: qs[2].target - 1 } }, day, match({
      won: true, mode: 'nightmare', durationMs: 30000, hpLeft: 100, perfects: 9, blocks: 9, eats: 9, reflects: 9, damageDealt: 999,
      bestCombo: 5, fusions: 5, weapons: ['a', 'b', 'c', 'd', 'e', 'f'],
    }))
    expect(r.allDone).toBe(true)
    expect(r.state.streak).toBe(4)
    expect(r.state.lastFullDay).toBe(day)
  })

  it('history keeps the newest matches first, capped', () => {
    const day = '2026-05-12'
    let s = emptyQuests(day)
    for (let i = 0; i < HISTORY_MAX + 5; i++) s = applyQuestMatch(s, day, match({ damageDealt: i, won: i % 2 === 0 })).state
    expect(s.history).toHaveLength(HISTORY_MAX)
    expect(s.history[0].damage).toBe(HISTORY_MAX + 4)
    expect(s.history[0].top[0]).toBe('dart')
    const st = historyStats(s.history)
    expect(st.played).toBe(HISTORY_MAX)
    expect(st.wins).toBe(HISTORY_MAX / 2)
  })

  it('bad storage falls back to an empty state', () => {
    expect(parseQuests('{nope', '2026-01-01')).toEqual(emptyQuests('2026-01-01'))
    expect(parseQuests(JSON.stringify({ v: 9 }), '2026-01-01')).toEqual(emptyQuests('2026-01-01'))
  })

  it('quests feed the profile: 15 done unlocks the ink glove', () => {
    const r = recordMatch(emptyProfile(), match({ questsDone: 15, fusions: 1 }))
    const ids = r.unlocked.map((a) => a.id)
    expect(ids).toContain('quests-15')
    expect(ids).toContain('fuse-1')
    expect(GLOVES.find((g) => g.id === 'ink')?.unlock).toBe('quests-15')
    expect(r.profile.fusions).toBe(1)
  })
})
