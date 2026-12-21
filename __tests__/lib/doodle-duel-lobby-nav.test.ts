import {
  COLLAPSIBLE_IDS,
  DEFAULT_OPEN,
  LOBBY_SECTIONS,
  activeSection,
  collapsibleFor,
  edgeFades,
  isReturningPlayer,
  parseOpenState,
  playChipLabel,
  playKind,
  winRateLabel,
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
    // Bosses and quests sit folded below the main choices: jumping there opens them.
    expect(collapsibleFor('bosses')).toBe('bosses')
    expect(collapsibleFor('quests')).toBe('daily')
  })

  it('keeps only the main choices open: everything below starts folded, and old saves still load', () => {
    for (const id of ['audio', 'event', 'daily', 'bosses', 'modes', 'howto'] as const) {
      expect(COLLAPSIBLE_IDS).toContain(id)
      expect(DEFAULT_OPEN[id]).toBe(false)
    }
    // A save from before these parts existed: its lists keep their state, the new ones start folded.
    const old = parseOpenState(JSON.stringify({ gloves: true, arenas: false, codex: true }))
    expect(old.gloves).toBe(true)
    expect(old.codex).toBe(true)
    expect(old.modes).toBe(false)
    expect(parseOpenState(JSON.stringify({ modes: true })).modes).toBe(true)
  })
})

describe('doodle-duel lobby first screen & start bar', () => {
  it('treats tutorial graduates and anyone with a match as returning players', () => {
    expect(isReturningPlayer(0, false)).toBe(false)
    expect(isReturningPlayer(0, true)).toBe(true)
    expect(isReturningPlayer(3, false)).toBe(true)
  })

  it('formats the win rate, clamped and with a dash before the first match', () => {
    expect(winRateLabel(0, 0)).toBe('—')
    expect(winRateLabel(31, 52)).toBe('60%')
    expect(winRateLabel(5, 5)).toBe('100%')
    expect(winRateLabel(9, 5)).toBe('100%')
    expect(winRateLabel(-1, 5)).toBe('0%')
    expect(winRateLabel(1, Number.NaN)).toBe('—')
  })

  it('fades only the edges that still hide chips', () => {
    expect(edgeFades(0, 300, 300)).toEqual({ left: false, right: false })
    expect(edgeFades(0, 700, 390)).toEqual({ left: false, right: true })
    expect(edgeFades(150, 700, 390)).toEqual({ left: true, right: true })
    expect(edgeFades(310, 700, 390)).toEqual({ left: true, right: false })
    expect(edgeFades(307, 700, 390)).toEqual({ left: true, right: false })
  })

  it('names what the start button will launch with the same precedence as the button', () => {
    const none = { online: false, boss: false, daily: false, drill: false as const, rush: false, tower: false }
    expect(playKind(none)).toBe('duel')
    expect(playKind({ ...none, tower: true })).toBe('tower')
    expect(playKind({ ...none, tower: true, rush: true })).toBe('rush')
    expect(playKind({ ...none, rush: true, drill: 'aim' })).toBe('drill-aim')
    expect(playKind({ ...none, drill: 'shield', daily: true })).toBe('daily')
    expect(playKind({ ...none, daily: true, boss: true })).toBe('boss')
    expect(playKind({ ...none, online: true, boss: true, tower: true })).toBe('online')
    expect(playKind({ ...none, online: true, daily: true })).toBe('daily')
  })

  it('labels the play chip with the bot for a normal duel', () => {
    expect(playChipLabel('duel', { avatar: '🤖', label: 'Thường' })).toBe('🤖 Thường')
    expect(playChipLabel('tower', { avatar: '🤖', label: 'Thường' })).toBe('🗼 Leo tháp')
    expect(playChipLabel('online', { avatar: '🤖', label: 'Thường' })).toBe('👥 Bạn bè')
  })
})

describe('doodle-duel jump bar at the bottom of the page', () => {
  it('lights the lowest on-screen section once the page cannot scroll further', () => {
    const boxes = [
      { id: 'settings' as const, top: -900, bottom: -300 },
      { id: 'codex' as const, top: -200, bottom: 60 },
      { id: 'achievements' as const, top: 420, bottom: 640 },
    ]
    expect(activeSection(boxes, 140)).toBe('codex')
    expect(activeSection(boxes, 140, { viewportH: 844 })).toBe('achievements')
    // Nothing on screen: fall back to the reading-line rule.
    expect(activeSection([{ id: 'codex', top: -500, bottom: -10 }], 140, { viewportH: 844 })).toBe('codex')
  })
})
