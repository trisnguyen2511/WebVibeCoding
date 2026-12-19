import { COUNTDOWN_MS, GameEvent, createGame, dealWeaponId, getFighter, step } from '@/lib/games/doodle-duel/engine'
import { BotBrain } from '@/lib/games/doodle-duel/bot'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import {
  DRILL_BOT_HP,
  DRILL_MS,
  DRILL_PLAYER_HP,
  AIM_STAR_DAMAGE,
  aimAccuracy,
  aimBotDeck,
  aimPlayerDeck,
  aimPoints,
  aimStars,
  botDrillDeck,
  drillAccuracy,
  drillPoints,
  drillStars,
  emptyDrillRecord,
  parseDrillRecord,
  playerDrillDeck,
  recordAim,
  recordDrill,
} from '@/lib/games/doodle-duel/drill'

function drillGame(seed = 1) {
  const s = createGame({ seed, hazardsEnabled: false, timeLimitMs: DRILL_MS }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false, maxHp: DRILL_PLAYER_HP, deck: playerDrillDeck() },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: DRILL_BOT_HP, deck: botDrillDeck() },
  ])
  return s
}

describe('doodle-duel Tập Đỡ Đòn', () => {
  it('timed matches end when the clock runs out; the healthier side wins', () => {
    const s = createGame({ seed: 3, hazardsEnabled: false, timeLimitMs: 5000 }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    const ev: GameEvent[] = []
    getFighter(s, 'b')!.hp = 50
    for (let t = 0; t < COUNTDOWN_MS + 5100; t += 50) ev.push(...step(s, 50))
    expect(s.phase).toBe('over')
    expect(ev).toContainEqual({ type: 'time-up' })
    expect(ev).toContainEqual({ type: 'game-over', winnerTeam: 0 })
    // Untimed games never time out.
    const u = createGame({ seed: 3, hazardsEnabled: false }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    for (let t = 0; t < 200000; t += 500) step(u, 500)
    expect(u.phase).toBe('fight')
  })

  it('a timed draw has no winner', () => {
    const s = createGame({ seed: 3, hazardsEnabled: false, timeLimitMs: 1000 }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    const ev: GameEvent[] = []
    for (let t = 0; t < COUNTDOWN_MS + 1200; t += 50) ev.push(...step(s, 50))
    expect(ev).toContainEqual({ type: 'game-over', winnerTeam: null })
  })

  it('you are only dealt shields; the thrower only plain attacks', () => {
    const s = drillGame()
    const p = getFighter(s, 'p')!
    const b = getFighter(s, 'b')!
    for (const c of p.cards) expect(getWeapon(c.weaponId).category).toBe('defense')
    for (let i = 0; i < 200; i++) {
      expect(getWeapon(dealWeaponId(s, p, i % 4)).category).toBe('defense')
      const w = getWeapon(dealWeaponId(s, b, i % 4))
      expect(w.category).toBe('attack')
      expect(w.use).not.toBe('beam')
    }
  })

  it('the thrower keeps attacking for the whole minute and nobody is knocked out', () => {
    const s = drillGame(7)
    const bot = new BotBrain('b', 'normal')
    let attacks = 0
    for (let t = 0; t < COUNTDOWN_MS + DRILL_MS + 200 && s.phase !== 'over'; t += 50) {
      const ev = [...step(s, 50), ...bot.update(s, 50)]
      attacks += ev.filter((e) => e.type === 'cast').length
    }
    expect(s.phase).toBe('over')
    expect(attacks).toBeGreaterThan(8)
    expect(getFighter(s, 'p')!.hp).toBeGreaterThan(0)
  })

  it('scoring, stars and the record', () => {
    const sc = { blocks: 10, reflects: 2, hits: 3 }
    expect(drillPoints(sc)).toBe(14)
    expect(drillAccuracy(sc)).toBeCloseTo(12 / 15)
    expect(drillStars(sc)).toBe(3) // 80%
    expect(drillStars({ blocks: 5, reflects: 0, hits: 5 })).toBe(2) // 50%
    expect(drillStars({ blocks: 3, reflects: 0, hits: 7 })).toBe(1) // 30%
    expect(drillStars({ blocks: 2, reflects: 0, hits: 8 })).toBe(0)
    expect(drillStars({ blocks: 3, reflects: 0, hits: 0 })).toBe(0) // too few attempts
    expect(drillStars({ blocks: 18, reflects: 1, hits: 1 })).toBe(3)
    const r1 = recordDrill(emptyDrillRecord(), sc)
    expect(r1.newBest).toBe(true)
    const r2 = recordDrill(r1.record, { blocks: 1, reflects: 0, hits: 9 })
    expect(r2.newBest).toBe(false)
    expect(r2.record).toEqual({ tries: 2, bestPoints: 14, bestStars: 3 })
    expect(parseDrillRecord(JSON.stringify(r2.record))).toEqual(r2.record)
    expect(parseDrillRecord('{bad')).toEqual(emptyDrillRecord())
    expect(parseDrillRecord(JSON.stringify({ tries: -3, bestPoints: 'x', bestStars: 9 }))).toEqual({ tries: 0, bestPoints: 0, bestStars: 3 })
  })

  it('Tập Bắn Bia: you only get attacks, the dummy only shields — and it never hits back', () => {
    for (const [id, w] of Object.entries(aimPlayerDeck())) if (w > 0) expect(getWeapon(id)?.category).toBe('attack')
    for (const [id, w] of Object.entries(aimBotDeck())) if (w > 0) expect(getWeapon(id)?.category).toBe('defense')
    const s = createGame({ seed: 4, hazardsEnabled: false, gifts: false, timeLimitMs: DRILL_MS }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: true, maxHp: DRILL_PLAYER_HP, deck: aimPlayerDeck() },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: DRILL_BOT_HP, deck: aimBotDeck() },
    ])
    const P = new BotBrain('p', 'hard')
    const B = new BotBrain('b', 'normal')
    let dealt = 0
    let stopped = 0
    let dummyLaunches = 0
    for (let t = 0; t < COUNTDOWN_MS + DRILL_MS + 500 && s.phase !== 'over'; t += 50) {
      for (const e of [...P.update(s, 50), ...B.update(s, 50), ...step(s, 50)]) {
        if (e.type === 'launch' && e.ownerId === 'b') dummyLaunches++
        if (e.type === 'hit' && e.targetId === 'b') dealt += e.damage
        if (e.type === 'blocked' && e.targetId === 'b') stopped++
      }
    }
    expect(s.phase).toBe('over')
    expect(dealt).toBeGreaterThan(AIM_STAR_DAMAGE[0])
    // It never throws anything (only your own attacks can come back, off a frying pan).
    expect(dummyLaunches).toBe(0)
    expect(getFighter(s, 'p')!.hp).toBeGreaterThan(DRILL_PLAYER_HP * 0.8)
    expect(stopped).toBeGreaterThan(0) // the dummy does put its shields up
  })

  it('Tập Bắn Bia scoring, stars and the record', () => {
    const a = { damage: 150.4, landed: 12, stopped: 4 }
    expect(aimPoints(a)).toBe(150)
    expect(aimAccuracy(a)).toBeCloseTo(0.75)
    expect(aimAccuracy({ damage: 0, landed: 0, stopped: 0 })).toBe(0)
    expect(aimStars(a)).toBe(2)
    expect(aimStars({ damage: AIM_STAR_DAMAGE[0] - 1, landed: 3, stopped: 0 })).toBe(0)
    expect(aimStars({ damage: AIM_STAR_DAMAGE[2], landed: 20, stopped: 0 })).toBe(3)
    const r1 = recordAim(emptyDrillRecord(), a)
    expect(r1).toEqual({ record: { tries: 1, bestPoints: 150, bestStars: 2 }, newBest: true })
    const r2 = recordAim(r1.record, { damage: 40, landed: 2, stopped: 9 })
    expect(r2).toEqual({ record: { tries: 2, bestPoints: 150, bestStars: 2 }, newBest: false })
  })
})
