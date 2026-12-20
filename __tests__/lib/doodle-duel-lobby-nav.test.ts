import {
  COLLAPSIBLE_IDS,
  DEFAULT_OPEN,
  LOBBY_SECTIONS,
  activeSection,
  collapsibleFor,
  parseOpenState,
  sectionAnchor,
} from '@/lib/games/doodle-duel/lobby-nav'

describe('doodle-duel lobby navigation', () => {
  it('has one chip per section with unique ids and anchors', () => {
    expect(LOBBY_SECTIONS.map((s) => s.label)).toEqual(['Chơi ngay', 'Nhiệm vụ', 'Trùm', 'Găng', 'Sân', 'Kho đồ', 'Thành tựu', 'Cài đặt'])
    expect(new Set(LOBBY_SECTIONS.map((s) => s.id)).size).toBe(LOBBY_SECTIONS.length)
    expect(new Set(LOBBY_SECTIONS.map((s) => s.anchor)).size).toBe(LOBBY_SECTIONS.length)
    for (const s of LOBBY_SECTIONS) expect(sectionAnchor(s.id)).toBe(s.anchor)
  })

  it('highlights the section under the reading line', () => {
    const boxes = [
      { id: 'quests' as const, top: -400, bottom: -100 },
      { id: 'play' as const, top: -100, bottom: 900 },
      { id: 'gloves' as const, top: 900, bottom: 1400 },
    ]
    expect(activeSection(boxes, 120)).toBe('play')
  })

  it('prefers a nested section over its parent', () => {
    const boxes = [
      { id: 'play' as const, top: -500, bottom: 900 },
      { id: 'bosses' as const, top: 50, bottom: 400 },
    ]
    expect(activeSection(boxes, 120)).toBe('bosses')
    // Scrolled past the bosses block but still inside "Chơi ngay".
    expect(activeSection([{ id: 'play', top: -900, bottom: 500 }, { id: 'bosses', top: -600, bottom: -100 }], 120)).toBe('play')
  })

  it('falls back to the last section already passed, or nothing at the top', () => {
    const gap = [
      { id: 'codex' as const, top: -300, bottom: 50 },
      { id: 'achievements' as const, top: 400, bottom: 900 },
    ]
    expect(activeSection(gap, 120)).toBe('codex')
    expect(activeSection([{ id: 'play', top: 500, bottom: 900 }], 120)).toBeNull()
    expect(activeSection([], 120)).toBeNull()
  })

  it('does not depend on the order the boxes are listed in', () => {
    const a = [
      { id: 'settings' as const, top: -50, bottom: 600 },
      { id: 'quests' as const, top: -900, bottom: -400 },
    ]
    expect(activeSection(a, 120)).toBe('settings')
    expect(activeSection([...a].reverse(), 120)).toBe('settings')
  })

  it('starts every long list closed', () => {
    for (const id of COLLAPSIBLE_IDS) expect(DEFAULT_OPEN[id]).toBe(false)
    expect(parseOpenState(null)).toEqual(DEFAULT_OPEN)
  })

  it('remembers what the player opened and ignores junk', () => {
    expect(parseOpenState(JSON.stringify({ codex: true, arenas: false }))).toEqual({ ...DEFAULT_OPEN, codex: true })
    expect(parseOpenState(JSON.stringify({ codex: 'yes', gloves: 1, bogus: true }))).toEqual(DEFAULT_OPEN)
    expect(parseOpenState('{not json')).toEqual(DEFAULT_OPEN)
    expect(parseOpenState('[true,true]')).toEqual(DEFAULT_OPEN)
    expect(parseOpenState('null')).toEqual(DEFAULT_OPEN)
  })

  it('jumping to a list opens it', () => {
    expect(collapsibleFor('codex')).toBe('codex')
    expect(collapsibleFor('gloves')).toBe('gloves')
    expect(collapsibleFor('achievements')).toBe('achievements')
    expect(collapsibleFor('play')).toBeNull()
    expect(collapsibleFor('settings')).toBeNull()
  })
})
