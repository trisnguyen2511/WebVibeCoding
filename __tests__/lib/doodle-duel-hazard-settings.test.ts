import { MUTATORS } from '@/lib/games/doodle-duel/daily'
import { COUNTDOWN_MS, GameEvent, GameState, MatchRules, createGame, step } from '@/lib/games/doodle-duel/engine'
import { SEASON_EVENTS } from '@/lib/games/doodle-duel/events'
import {
  HAZARDS,
  HAZARD_GROUPS,
  HAZARD_IDS,
  HazardId,
  enabledHazards,
  isHazardId,
  modesRequiring,
  parseHazardsOff,
  resolveHazardPool,
  setHazardsMaster,
  toggleHazard,
} from '@/lib/games/doodle-duel/hazards'

function match(rules: Partial<MatchRules>, seed = 7): GameState {
  const s = createGame({ seed, hazardsEnabled: true, rules }, [
    { id: 'p', name: 'A', avatar: 'A', team: 0, isBot: false },
    { id: 'q', name: 'B', avatar: 'B', team: 1, isBot: false },
  ])
  step(s, COUNTDOWN_MS)
  return s
}

function startedHazards(s: GameState, ms: number): Set<HazardId> {
  const seen = new Set<HazardId>()
  for (let t = 0; t < ms; t += 50) {
    const ev: GameEvent[] = step(s, 50)
    for (const e of ev) if (e.type === 'hazard-start') seen.add(e.hazard)
  }
  return seen
}

describe('doodle-duel hazard catalogue for the settings sheet', () => {
  it('every hazard has a known group, a description and a counterplay', () => {
    const groups = HAZARD_GROUPS.map((g) => g.id)
    for (const id of HAZARD_IDS) {
      expect(groups).toContain(HAZARDS[id].group)
      expect(HAZARDS[id].desc.length).toBeGreaterThan(5)
      expect(HAZARDS[id].counter.length).toBeGreaterThan(5)
    }
  })

  it('every group has at least one hazard', () => {
    for (const g of HAZARD_GROUPS) expect(HAZARD_IDS.some((id) => HAZARDS[id].group === g.id)).toBe(true)
  })
})

describe('doodle-duel hazard settings parsing', () => {
  it('keeps only known ids, once, in catalogue order', () => {
    expect(parseHazardsOff(['fog', 'nope', 'rain', 'fog', 3])).toEqual(['rain', 'fog'])
  })

  it('treats a missing / bad saved value as nothing switched off (old saves)', () => {
    expect(parseHazardsOff(undefined)).toEqual([])
    expect(parseHazardsOff('rain')).toEqual([])
    expect(isHazardId('rain')).toBe(true)
    expect(isHazardId('snow')).toBe(false)
  })

  it('old saves: hazards:true = all on, hazards:false = all off', () => {
    expect(enabledHazards({ hazards: true, hazardsOff: parseHazardsOff(undefined) })).toEqual(HAZARD_IDS)
    expect(enabledHazards({ hazards: false, hazardsOff: parseHazardsOff(undefined) })).toEqual([])
  })
})

describe('doodle-duel hazard switches', () => {
  it('switching one off removes only that one', () => {
    const sw = toggleHazard({ hazards: true, hazardsOff: [] }, 'mom-call')
    expect(sw.hazardsOff).toEqual(['mom-call'])
    expect(enabledHazards(sw)).toHaveLength(HAZARD_IDS.length - 1)
    expect(toggleHazard(sw, 'mom-call').hazardsOff).toEqual([])
  })

  it('switching one on while the master is off turns on just that one', () => {
    const sw = toggleHazard({ hazards: false, hazardsOff: [] }, 'fog')
    expect(sw.hazards).toBe(true)
    expect(enabledHazards(sw)).toEqual(['fog'])
  })

  it('the master switch keeps the per-hazard choices', () => {
    expect(setHazardsMaster({ hazards: true, hazardsOff: ['rain'] }, false)).toEqual({ hazards: false, hazardsOff: ['rain'] })
    expect(setHazardsMaster({ hazards: false, hazardsOff: ['rain'] }, true)).toEqual({ hazards: true, hazardsOff: ['rain'] })
  })

  it('turning the master on with everything off brings them all back', () => {
    expect(setHazardsMaster({ hazards: false, hazardsOff: [...HAZARD_IDS] }, true)).toEqual({ hazards: true, hazardsOff: [] })
  })
})

describe('doodle-duel hazard pool', () => {
  it('ordinary match: every hazard that is still on', () => {
    expect(resolveHazardPool(null, [])).toEqual(HAZARD_IDS)
    expect(resolveHazardPool(null, ['rain', 'wind'])).toEqual(HAZARD_IDS.filter((id) => id !== 'rain' && id !== 'wind'))
    expect(resolveHazardPool(null, HAZARD_IDS)).toEqual([])
  })

  it("a mode's pool drops switched-off hazards but never ends up empty", () => {
    expect(resolveHazardPool(['rain', 'wind'], ['rain'])).toEqual(['wind'])
    expect(resolveHazardPool(['rain', 'wind'], ['rain', 'wind'])).toEqual(['rain', 'wind'])
    expect(resolveHazardPool(['lion-dance'], HAZARD_IDS)).toEqual(['lion-dance'])
  })

  it('lists the modes whose only hazard it is', () => {
    const modes = [
      ...SEASON_EVENTS.map((e) => ({ name: e.name, pool: e.rules.hazardPool })),
      ...MUTATORS.map((m) => ({ name: m.name, pool: m.rules?.hazardPool })),
    ]
    expect(modesRequiring('lion-dance', modes)).toContain('Tết Nguyên Đán')
    expect(modesRequiring('frost-glass', modes)).toContain('Mùa Giáng Sinh')
    expect(modesRequiring('night', modes)).toContain('Đêm Ma Cà Rồng')
    // Bão Về has rain + wind: neither is required on its own.
    expect(modesRequiring('rain', modes)).toEqual([])
  })
})

describe('doodle-duel engine with a filtered hazard pool', () => {
  it('only the one hazard left on ever starts', () => {
    const s = match({ hazardPool: resolveHazardPool(null, HAZARD_IDS.filter((id) => id !== 'fog')), hazardGap: 0.3 })
    const seen = startedHazards(s, 120_000)
    expect(Array.from(seen)).toEqual(['fog'])
  })

  it('an empty pool means no hazard at all (and no crash)', () => {
    const s = match({ hazardPool: [] })
    expect(startedHazards(s, 120_000).size).toBe(0)
    expect(s.hazard).toBeNull()
  })
})
