import { BOSSES, BOSS_BY_ID, BOSS_OFF_DECK, BossId, bossRules, isBossId, nightmareBoss, nightmareUnlocked, parseBossRecords, recordBoss } from '@/lib/games/doodle-duel/boss'
import { COUNTDOWN_MS, DEFAULT_MODS, GameEvent, GameState, createGame, getFighter, hasStatus, step } from '@/lib/games/doodle-duel/engine'
import { WEAPONS, fusionOf } from '@/lib/games/doodle-duel/weapons'
import { BotBrain } from '@/lib/games/doodle-duel/bot'

const IDS = new Set(WEAPONS.map((w) => w.id))

function bossGame(id: BossId = 'landlady'): GameState {
  const b = BOSS_BY_ID[id]
  const s = createGame({ seed: 3, hazardsEnabled: false, boss: { fighterId: 'b', phases: bossRules(b) } }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: b.name, avatar: b.avatar, team: 1, isBot: true, maxHp: b.maxHp },
  ])
  step(s, COUNTDOWN_MS)
  return s
}
const boss = (s: GameState) => {
  const f = getFighter(s, 'b')
  if (!f) throw new Error('no boss')
  return f
}

describe('doodle-duel bosses', () => {
  it('every boss has three phases that start at full health and step down', () => {
    for (const b of BOSSES) {
      expect(b.phases).toHaveLength(3)
      expect(b.phases[0].below).toBe(1)
      for (let i = 1; i < b.phases.length; i++) expect(b.phases[i].below).toBeLessThan(b.phases[i - 1].below)
      for (const p of b.phases) for (const id of Object.keys(p.deck ?? {})) expect(IDS.has(id)).toBe(true)
      expect(b.stars).toBeGreaterThanOrEqual(1)
      expect(b.stars).toBeLessThanOrEqual(3)
    }
    expect(isBossId('proctor')).toBe(true)
    expect(isBossId('nope')).toBe(false)
  })

  it('starts in phase 1 with that phase’s deck', () => {
    const s = bossGame()
    expect(s.boss?.phase).toBe(0)
    const deck = BOSS_BY_ID.landlady.phases[0].deck ?? {}
    for (const [id, w] of Object.entries(deck)) expect(boss(s).deck?.[id]).toBe(w)
    expect(boss(s).deck?.dart).toBe(BOSS_OFF_DECK)
  })

  it('the deck decides which weapons the boss is dealt', () => {
    let fromDeck = 0
    let total = 0
    for (let seed = 1; seed <= 30; seed++) {
      const s = createGame({ seed, hazardsEnabled: false, boss: { fighterId: 'b', phases: bossRules(BOSS_BY_ID.proctor) } }, [
        { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
        { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
      ])
      const deck = BOSS_BY_ID.proctor.phases[0].deck ?? {}
      for (const c of boss(s).cards) {
        total++
        if (c.weaponId in deck) fromDeck++
      }
    }
    // Deck weapons are 3 of 26 but everything else is dealt × 0.2: most cards come from the deck.
    expect(fromDeck / total).toBeGreaterThan(0.5)
  })

  it('dropping below a threshold moves to the next phase once, with an event, mods, heal and status', () => {
    const s = bossGame('landlady')
    const b = boss(s)
    b.hp = Math.floor(b.maxHp * 0.6)
    let ev: GameEvent[] = step(s, 16)
    expect(ev.filter((e) => e.type === 'boss-phase')).toHaveLength(1)
    expect(s.boss?.phase).toBe(1)
    expect(b.mods.damage).toBeCloseTo(BOSS_BY_ID.landlady.phases[1].mods.damage ?? 1)
    ev = step(s, 16)
    expect(ev.some((e) => e.type === 'boss-phase')).toBe(false)

    const before = Math.floor(b.maxHp * 0.3)
    b.hp = before
    ev = step(s, 16)
    const ph = ev.find((e) => e.type === 'boss-phase')
    expect(ph && ph.type === 'boss-phase' && ph.title).toBe(BOSS_BY_ID.landlady.phases[2].title)
    expect(b.hp).toBe(before + BOSS_BY_ID.landlady.phases[2].heal)
    expect(hasStatus(s, b, 'haste')).toBe(true)
    expect(b.mods.cooldown).toBeCloseTo(0.9)
  })

  it('the new phase re-deals cards from its deck', () => {
    const deck = BOSS_BY_ID['paper-dragon'].phases[1].deck ?? {}
    // Share of the boss's hand that is in the phase deck, with the boss rules and without.
    const share = (withBoss: boolean) => {
      let inDeck = 0
      let total = 0
      for (let seed = 1; seed <= 40; seed++) {
        const s = createGame({ seed, hazardsEnabled: false, boss: withBoss ? { fighterId: 'b', phases: bossRules(BOSS_BY_ID['paper-dragon']) } : undefined }, [
          { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
          { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 100 },
        ])
        step(s, COUNTDOWN_MS)
        boss(s).hp = 50
        step(s, 16)
        for (const c of boss(s).cards) {
          total++
          if (c.weaponId in deck) inDeck++
        }
      }
      return inDeck / total
    }
    // Glyph de-duplication in a hand caps how many deck cards can show at once, so compare with chance.
    expect(share(true)).toBeGreaterThan(share(false) * 1.6)
  })

  it('a phase skipped by a big hit is reached on the following step', () => {
    const s = bossGame('proctor')
    const b = boss(s)
    b.hp = 5
    step(s, 16)
    expect(s.boss?.phase).toBe(1)
    step(s, 16)
    expect(s.boss?.phase).toBe(2)
  })

  it('ordinary matches have no boss and keep default mods', () => {
    const s = createGame({ seed: 1, hazardsEnabled: false }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    expect(s.boss).toBeNull()
    expect(boss(s).mods).toEqual(DEFAULT_MODS)
  })

  it('records tries, wins, best time and furthest phase', () => {
    let r = recordBoss({}, 'landlady', false, 50000, 1)
    r = recordBoss(r, 'landlady', true, 70000, 2)
    r = recordBoss(r, 'landlady', true, 60000, 2)
    expect(r.landlady).toEqual({ tries: 3, wins: 2, bestMs: 60000, bestPhase: 2, nmWins: 0 })
    r = recordBoss(r, 'landlady', true, 90000, 2, true)
    r = recordBoss(r, 'landlady', false, 20000, 0, true)
    expect(r.landlady).toEqual({ tries: 5, wins: 3, bestMs: 60000, bestPhase: 2, nmWins: 1 })
    // Old saves without nmWins read as 0.
    expect(parseBossRecords('{"proctor":{"tries":2,"wins":1,"bestMs":5000,"bestPhase":2}}').proctor?.nmWins).toBe(0)
    expect(parseBossRecords(JSON.stringify(r))).toEqual(r)
    expect(parseBossRecords('{"nope":{"tries":1}}')).toEqual({})
    expect(parseBossRecords('bad')).toEqual({})
  })
})

describe('boss flavour', () => {
  it('every boss has lines for every moment and a shout for every phase', () => {
    for (const b of BOSSES) {
      for (const k of ['start', 'hurt', 'low', 'win', 'lose', 'perfect'] as const) expect(b.quips[k].length).toBeGreaterThan(0)
      for (const p of b.phases) expect(p.shout.length).toBeGreaterThan(0)
    }
  })

  it('the alchemist deals itself fusion pairs in every phase', () => {
    for (const p of BOSS_BY_ID.alchemist.phases) {
      const ids = Object.keys(p.deck ?? {})
      const pairs = ids.filter((a) => ids.some((b) => fusionOf(a, b)))
      expect(pairs.length).toBeGreaterThanOrEqual(4)
    }
  })

  it('the alchemist fuses weapons during a fight', () => {
    let fused = 0
    for (let seed = 1; seed <= 6 && fused === 0; seed++) {
      const b = BOSS_BY_ID.alchemist
      const s = createGame({ seed, hazardsEnabled: false, boss: { fighterId: 'b', phases: bossRules(b) } }, [
        { id: 'p', name: 'P', avatar: '', team: 0, isBot: false, maxHp: 1000 },
        { id: 'b', name: b.name, avatar: b.avatar, team: 1, isBot: true, maxHp: b.maxHp },
      ])
      step(s, COUNTDOWN_MS)
      const brain = new BotBrain('b', b.phases[0].brain)
      for (let t = 0; t < 60000 && s.phase !== 'over'; t += 50) {
        for (const e of [...step(s, 50), ...brain.update(s, 50)]) if (e.type === 'fused' && e.fighterId === 'b') fused++
      }
    }
    expect(fused).toBeGreaterThan(0)
  })

  it('Chị Hằng fights at Đêm Rằm, throws star lanterns and draws her rabbit', () => {
    const b = BOSS_BY_ID['chi-hang']
    expect(b.arena).toBe('trung-thu')
    let lanterns = 0
    let rabbits = 0
    for (let seed = 1; seed <= 4; seed++) {
      const s = createGame({ seed, hazardsEnabled: false, boss: { fighterId: 'b', phases: bossRules(b) } }, [
        { id: 'p', name: 'P', avatar: '', team: 0, isBot: false, maxHp: 1000 },
        { id: 'b', name: b.name, avatar: b.avatar, team: 1, isBot: true, maxHp: b.maxHp },
      ])
      step(s, COUNTDOWN_MS)
      const brain = new BotBrain('b', b.phases[1].brain)
      getFighter(s, 'b')!.hp = Math.floor(b.maxHp * 0.6) // phase 2: the rabbit's phase
      for (let t = 0; t < 40000 && s.phase !== 'over'; t += 50) {
        for (const e of [...step(s, 50), ...brain.update(s, 50)]) {
          if (e.type === 'launch' && e.ownerId === 'b' && e.weaponId === 'den-ong-sao') lanterns++
          if (e.type === 'cast' && e.fighterId === 'b' && e.weaponId === 'tho-ngoc') rabbits++
        }
      }
    }
    expect(lanterns).toBeGreaterThan(0)
    expect(rabbits).toBeGreaterThan(0)
  })

  it('😈 Ác Mộng: one brain smarter in every phase, a bit more HP, same id; opens after a normal win', () => {
    for (const b of BOSSES) {
      const nm = nightmareBoss(b)
      expect(nm.id).toBe(b.id)
      expect(nm.maxHp).toBeGreaterThan(b.maxHp)
      nm.phases.forEach((p, i) => {
        const order = ['easy', 'normal', 'hard', 'nightmare']
        expect(order.indexOf(p.brain)).toBe(Math.min(3, order.indexOf(b.phases[i].brain) + 1))
        expect(p.deck).toEqual(b.phases[i].deck)
      })
    }
    expect(nightmareUnlocked({}, 'landlady')).toBe(false)
    expect(nightmareUnlocked(recordBoss({}, 'landlady', false, 1000, 1), 'landlady')).toBe(false)
    expect(nightmareUnlocked(recordBoss({}, 'landlady', true, 1000, 2), 'landlady')).toBe(true)
  })
})

import { BOSS_DODGE_SCALE as DODGE_SCALE } from '@/lib/games/doodle-duel/boss'

describe('doodle-duel bosses and the side-step', () => {
  it('bosses side-step less often than a bot of the same brain, but still sometimes', () => {
    expect(DODGE_SCALE).toBeGreaterThan(0)
    expect(DODGE_SCALE).toBeLessThan(1)
  })
})
