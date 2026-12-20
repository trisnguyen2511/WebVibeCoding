import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, dealWeaponId, getFighter, step, throwHeld } from '@/lib/games/doodle-duel/engine'
import {
  MUTATORS,
  MUTATOR_BY_ID,
  dailyChallenge,
  dailySetup,
  dailyStreak,
  dateKey,
  parseDaily,
  recordDaily,
} from '@/lib/games/doodle-duel/daily'
import { HazardId } from '@/lib/games/doodle-duel/hazards'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'

const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}
function game(rules: Parameters<typeof createGame>[0]['rules'], hazards = false): GameState {
  const s = createGame({ seed: 9, hazardsEnabled: hazards, rules }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 500 },
  ])
  step(s, COUNTDOWN_MS)
  return s
}
function run(s: GameState, ms: number): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) out.push(...step(s, 16))
  return out
}

describe('doodle-duel match rules', () => {
  it('default rules change nothing', () => {
    const s = game(undefined)
    expect(s.rules).toEqual({ weaponWeights: null, hazardPool: null, gravity: 1, hazardGap: 1, giftGap: 1, fusionDeal: 1 })
  })

  it('weapon weights of 0 are never dealt, big weights dominate', () => {
    const s = game({ weaponWeights: { chicken: 40 } })
    const p = f(s, 'p')
    // A hand with a shield and no star-glyph card, so slot 0 is free to be a chicken.
    p.cards = ['fireball', 'dart', 'star-shield', 'claws'].map((weaponId) => ({ weaponId, readyAt: 0 }))
    let chickens = 0
    for (let i = 0; i < 200; i++) if (dealWeaponId(s, p, 0) === 'chicken') chickens++
    expect(chickens).toBeGreaterThan(100)
    const s2 = game({ weaponWeights: { fireball: 0, dart: 0 } })
    for (let i = 0; i < 300; i++) expect(['fireball', 'dart']).not.toContain(dealWeaponId(s2, f(s2, 'p'), i % 4))
  })

  it('a hazard pool limits which hazards happen', () => {
    const s = game({ hazardPool: ['rain', 'wind'], hazardGap: 0.4 }, true)
    const seen = new Set<HazardId>()
    for (const e of run(s, 240000)) if (e.type === 'hazard-start') seen.add(e.hazard)
    expect(seen.size).toBeGreaterThan(0)
    seen.forEach((h) => expect(['rain', 'wind']).toContain(h))
  })

  it('a shorter hazard gap means more hazards', () => {
    const count = (gap: number) => run(game({ hazardGap: gap }, true), 180000).filter((e) => e.type === 'hazard-start').length
    expect(count(0.4)).toBeGreaterThan(count(1))
  })

  it('low gravity: a throw aimed for that gravity still lands', () => {
    const s = game({ gravity: 0.35 })
    const p = f(s, 'p')
    p.cards[0] = { weaponId: 'fireball', readyAt: 0 }
    castSpell(s, 'p', 0, 0.6)
    const spec = getWeapon('fireball').projectile!
    throwHeld(s, 'p', aimVelocity(p.hand, f(s, 'b').body, spec.speed, spec.gravity * s.rules.gravity), 1)
    expect(s.projectiles[0].gravity).toBeCloseTo(spec.gravity * 0.35)
    expect(run(s, 3000).some((e) => e.type === 'hit' && e.targetId === 'b')).toBe(true)
  })
})

describe('doodle-duel daily challenge', () => {
  it('same date → same challenge; different dates differ somewhere', () => {
    expect(dailyChallenge('2026-12-20')).toEqual(dailyChallenge('2026-12-20'))
    const week = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((k) => dailyChallenge(k).mutators.join())
    expect(new Set(week).size).toBeGreaterThan(1)
  })

  it('two different mutators, never a clashing pair, never Kèo Dưới against Ác Mộng', () => {
    const d = new Date(2026, 0, 1)
    for (let i = 0; i < 400; i++) {
      const c = dailyChallenge(dateKey(d))
      expect(c.mutators).toHaveLength(2)
      expect(c.mutators[0]).not.toBe(c.mutators[1])
      expect(c.mutators.slice().sort().join()).not.toBe(['storm', 'vampires'].join())
      expect(c.mutators.slice().sort().join()).not.toBe(['heavy-hits', 'glass-cannon'].sort().join())
      if (c.difficulty === 'nightmare') expect(c.mutators).not.toContain('underdog')
      d.setDate(d.getDate() + 1)
    }
  })

  it('every mutator uses real weapon ids and turns up over a year', () => {
    const ids = new Set<string>()
    const d = new Date(2026, 0, 1)
    for (let i = 0; i < 365; i++) {
      dailyChallenge(dateKey(d)).mutators.forEach((m) => ids.add(m))
      d.setDate(d.getDate() + 1)
    }
    expect(ids.size).toBe(MUTATORS.length)
    for (const m of MUTATORS) for (const id of Object.keys(m.rules?.weaponWeights ?? {})) expect(() => getWeapon(id)).not.toThrow()
  })

  it('setup merges mutators: shared mods hit both, player-only mods only the player', () => {
    const set = dailySetup({ key: 'k', seed: 1, difficulty: 'hard', mutators: ['underdog', 'iron-wall'] })
    expect(set.playerMods.damage).toBeCloseTo(1.4 * 1.25)
    expect(set.botMods.damage).toBeCloseTo(1.25)
    expect(set.playerMods.shieldCharges).toBe(1)
    expect(set.botMods.shieldCharges).toBe(1)
    expect(set.playerHpMul).toBeCloseTo(0.7)
  })

  it('setup merges rules and turns hazards on when a mutator needs them', () => {
    const set = dailySetup({ key: 'k', seed: 1, difficulty: 'normal', mutators: ['storm', 'zoo'] })
    expect(set.hazards).toBe(true)
    expect(set.rules.hazardPool).toEqual(MUTATOR_BY_ID.storm.rules?.hazardPool)
    expect(set.rules.weaponWeights).toEqual({ 'paper-dragon': 3, hornets: 3 })
  })

  it('the nightmare day has a lighter bot', () => {
    expect(dailySetup({ key: 'k', seed: 1, difficulty: 'nightmare', mutators: ['moon', 'zoo'] }).botHpMul).toBeLessThan(1)
    expect(dailySetup({ key: 'k', seed: 1, difficulty: 'normal', mutators: ['moon', 'zoo'] }).botHpMul).toBe(1)
  })

  it('records keep tries, the first win and the fastest win', () => {
    let r = recordDaily({}, '2026-12-20', false, 30000)
    r = recordDaily(r, '2026-12-20', true, 50000)
    r = recordDaily(r, '2026-12-20', true, 41000)
    r = recordDaily(r, '2026-12-20', false, 10000)
    expect(r['2026-12-20']).toEqual({ tries: 4, won: true, bestMs: 41000 })
  })

  it('records keep only the last 60 days', () => {
    let r = {}
    const d = new Date(2026, 0, 1)
    for (let i = 0; i < 70; i++) {
      r = recordDaily(r, dateKey(d), true, 1000)
      d.setDate(d.getDate() + 1)
    }
    expect(Object.keys(r)).toHaveLength(60)
  })

  it('streak counts days in a row, today or up to yesterday', () => {
    const won = { tries: 1, won: true, bestMs: 1 }
    const recs = { '2026-12-17': won, '2026-12-18': won, '2026-12-19': won, '2026-12-15': won }
    expect(dailyStreak(recs, new Date(2026, 11, 20))).toBe(3)
    expect(dailyStreak({ ...recs, '2026-12-20': won }, new Date(2026, 11, 20))).toBe(4)
    expect(dailyStreak(recs, new Date(2026, 11, 22))).toBe(0)
    expect(dailyStreak({ '2026-12-20': { tries: 2, won: false, bestMs: null } }, new Date(2026, 11, 20))).toBe(0)
  })

  it('parseDaily survives junk', () => {
    expect(parseDaily(null)).toEqual({})
    expect(parseDaily('nope')).toEqual({})
    expect(parseDaily('[1,2]')).toEqual({})
  })

  it('date keys are local and zero-padded', () => {
    expect(dateKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('config sanity: hazard gaps exist', () => {
    expect(DUEL_CONFIG.hazards.gapMs[0]).toBeGreaterThan(0)
  })

  it('Mưa Quà: gifts turn on and come much more often', () => {
    const set = dailySetup({ key: 'k', seed: 1, difficulty: 'normal', mutators: ['gift-rain', 'moon'] })
    expect(set.gifts).toBe(true)
    const count = (giftGap: number) => {
      const s = createGame({ seed: 3, hazardsEnabled: false, gifts: true, rules: { giftGap } }, [
        { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
        { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
      ])
      return run(s, 120000).filter((e) => e.type === 'gift-spawn').length
    }
    expect(count(set.rules.giftGap ?? 1)).toBeGreaterThan(count(1) * 1.8)
  })

  it('Lò Giả Kim: holding a weapon deals its fusion partner far more often', () => {
    const partnerRate = (fusionDeal: number) => {
      const s = game({ fusionDeal })
      // Fix the rest of the hand so its glyphs never block the partners (circle, line-h).
      const p = f(s, 'p')
      p.cards = ['bow', 'thunder-hammer', 'claws', 'umbrella'].map((weaponId) => ({ weaponId, readyAt: 0 }))
      let hits = 0
      for (let i = 0; i < 600; i++) if (['fireball', 'snowball'].includes(dealWeaponId(s, f(s, 'p'), 0, 'bow'))) hits++
      return hits
    }
    expect(partnerRate(2.2)).toBeGreaterThan(partnerRate(1) * 1.5)
  })

  it('Kỷ Băng Hà: winter weapons are dealt far more often', () => {
    const set = dailySetup({ key: 'k', seed: 1, difficulty: 'normal', mutators: ['ice-age', 'moon'] })
    // Same rest of the hand in both games, so its glyphs block the same cards (line-h, caret, heart stay free).
    const hand = ['bow', 'thunder-hammer', 'claws', 'star-shield'].map((weaponId) => ({ weaponId, readyAt: 0 }))
    const s = game(set.rules)
    f(s, 'p').cards = hand.map((c) => ({ ...c }))
    let winter = 0
    for (let i = 0; i < 1000; i++) if (['snowball', 'ice-wall', 'cocoa'].includes(dealWeaponId(s, f(s, 'p'), 0))) winter++
    const base = game(undefined)
    f(base, 'p').cards = hand.map((c) => ({ ...c }))
    let winter0 = 0
    for (let i = 0; i < 1000; i++) if (['snowball', 'ice-wall', 'cocoa'].includes(dealWeaponId(base, f(base, 'p'), 0))) winter0++
    expect(winter).toBeGreaterThan(winter0 * 2)
  })

  it('Đêm Giáng Sinh deals the Noel pack, drops gifts, and never shares a day with Mưa Quà', () => {
    const m = MUTATOR_BY_ID['giang-sinh']
    expect(m.rules?.weaponWeights?.['keo-gay']).toBe(3)
    expect(m.rules?.weaponWeights?.['ong-gia-noel']).toBe(3)
    expect(m.gifts).toBe(true)
    const d = new Date(2026, 0, 1)
    for (let i = 0; i < 365; i++) {
      const ids = dailyChallenge(dateKey(d)).mutators
      expect(ids.includes('giang-sinh') && ids.includes('gift-rain')).toBe(false)
      d.setDate(d.getDate() + 1)
    }
  })
})
