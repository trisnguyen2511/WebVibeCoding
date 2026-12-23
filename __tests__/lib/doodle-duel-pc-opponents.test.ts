// Who is drawn as what in the PlayCanvas renderer: every opponent look has its
// own model, party seats are the wizard in fixed seat colours, debug overrides
// and the boss aura strength per phase.

import { partyId } from '@/lib/games/doodle-duel/party'
import { ALL_LOOKS, LOOK_SPEC, MODEL_IDS, SEAT_PALETTE, auraLevel, castFor, lookFromQuery, materialKey, seatRecolor, shade } from '@/components/games/doodle-duel/pc/opponents/cast'

describe('doodle-duel opponent cast (look → model)', () => {
  it('lists all 14 looks once, each with a known model', () => {
    expect(ALL_LOOKS).toHaveLength(14)
    expect(new Set(ALL_LOOKS).size).toBe(14)
    for (const look of ALL_LOOKS) expect(MODEL_IDS).toContain(LOOK_SPEC[look].model)
  })

  it('gives every look its own model (rival is the wizard)', () => {
    const models = ALL_LOOKS.map((l) => LOOK_SPEC[l].model)
    expect(new Set(models).size).toBe(ALL_LOOKS.length)
    expect(LOOK_SPEC.rival.model).toBe('orin')
    expect(LOOK_SPEC.dummy.model).toBe('dummy')
    expect(new Set(MODEL_IDS).size).toBe(MODEL_IDS.length)
    expect([...models].sort()).toEqual([...MODEL_IDS].sort())
  })

  it('marks exactly the Đấu Trùm bosses as bosses, drawn bigger', () => {
    const bosses = ALL_LOOKS.filter((l) => LOOK_SPEC[l].boss).sort()
    expect(bosses).toEqual(['alchemist', 'chihang', 'dragon', 'landlady', 'proctor', 'snowqueen', 'taoquan'])
    for (const l of ALL_LOOKS) {
      const s = LOOK_SPEC[l]
      expect(s.scale).toBeGreaterThan(0.9)
      expect(s.scale).toBeLessThan(1.3)
      if (s.boss) expect(s.scale).toBeGreaterThan(LOOK_SPEC.rival.scale)
      expect(Math.max(...s.aura)).toBeGreaterThan(1)
    }
  })

  it('casts the match look outside the party circle', () => {
    expect(castFor(false, 'bot', 'robot')).toEqual({ look: 'robot', model: 'robot', seat: null })
    expect(castFor(false, 'bot', 'boss').model).toBe('ogre')
    expect(castFor(false, 'bot', 'skull').model).toBe('lich')
  })

  it('casts every party seat as the wizard with its seat number', () => {
    for (let seat = 0; seat < 6; seat++) {
      const c = castFor(true, partyId(seat), 'robot')
      expect(c).toEqual({ look: 'rival', model: 'orin', seat })
    }
    expect(castFor(true, 'not-a-seat', 'robot').seat).toBe(0)
  })

  it('shares one material for all non-wizard looks and one per seat for the wizard', () => {
    expect(materialKey(castFor(false, 'bot', 'sloth'))).toBe('opp')
    expect(materialKey(castFor(false, 'bot', 'chihang'))).toBe('opp')
    expect(materialKey(castFor(false, 'bot', 'rival'))).toBe('orin:0')
    expect(materialKey(castFor(true, partyId(3), 'sloth'))).toBe('orin:3')
  })
})

describe('doodle-duel party seat colours', () => {
  it('keeps seat 0 as the approved default wizard', () => {
    expect(seatRecolor(0)).toEqual({})
    expect(seatRecolor(SEAT_PALETTE.length)).toEqual({})
  })

  it('gives every other seat a distinct robe and only valid hex colours', () => {
    const robes = new Set<string>()
    for (let s = 1; s < SEAT_PALETTE.length; s++) {
      const r = seatRecolor(s)
      expect(Object.keys(r).sort()).toEqual(['felt', 'feltDark', 'gold', 'goldDark', 'mantle', 'robe', 'robeDeep', 'robeLight'])
      for (const v of Object.values(r)) expect(v).toMatch(/^#[0-9a-f]{6}$/)
      robes.add(r.robe)
    }
    expect(robes.size).toBe(SEAT_PALETTE.length - 1)
    expect(robes.has(SEAT_PALETTE[0].robe)).toBe(false)
  })

  it('wraps negative and large seat numbers', () => {
    expect(seatRecolor(-1)).toEqual(seatRecolor(SEAT_PALETTE.length - 1))
    expect(seatRecolor(SEAT_PALETTE.length + 2)).toEqual(seatRecolor(2))
  })

  it('shades colours by a factor, clamped to the byte range', () => {
    expect(shade('#808080', 0.5)).toBe('#404040')
    expect(shade('#808080', 3)).toBe('#ffffff')
    expect(shade('#123456', 1)).toBe('#123456')
  })
})

describe('doodle-duel opponent debug query + boss aura', () => {
  it('reads a valid look override from the query string only', () => {
    expect(lookFromQuery('?gfx=pc&pclook=dragon')).toBe('dragon')
    expect(lookFromQuery('?pclook=nope')).toBeNull()
    expect(lookFromQuery('')).toBeNull()
    expect(lookFromQuery('?pcsheet=snowman', 'pcsheet')).toBe('snowman')
    expect(lookFromQuery('?pcsheet=snowman')).toBeNull()
  })

  it('makes the boss aura grow with each phase', () => {
    expect(auraLevel(0)).toBeGreaterThan(0)
    expect(auraLevel(1)).toBeGreaterThan(auraLevel(0))
    expect(auraLevel(2)).toBeGreaterThan(auraLevel(1))
    expect(auraLevel(5)).toBe(auraLevel(2))
  })
})
