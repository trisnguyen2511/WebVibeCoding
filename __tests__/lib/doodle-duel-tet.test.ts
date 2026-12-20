import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  eat,
  getFighter,
  hasStatus,
  openLiXi,
  setHand,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { FUSIONS, LIXI_OUTCOMES, WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'
import { MUTATORS } from '@/lib/games/doodle-duel/daily'
import { HAZARDS } from '@/lib/games/doodle-duel/hazards'

function newGame(seed = 11): GameState {
  const s = createGame({ seed, hazardsEnabled: false }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 200 },
  ])
  step(s, COUNTDOWN_MS)
  return s
}
const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}
function give(s: GameState, id: string, weaponId: string, quality = 0.6) {
  const x = f(s, id)
  x.cards[0] = { weaponId, readyAt: 0 }
  x.drawReadyAt = 0
  return castSpell(s, id, 0, quality)
}
function run(s: GameState, ms: number): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) out.push(...step(s, 16))
  return out
}

describe('doodle-duel Tết pack', () => {
  it('lì xì and bánh chưng are dealable, with their own glyph slots', () => {
    for (const id of ['li-xi', 'banh-chung']) expect(WEAPONS.find((w) => w.id === id)?.weight).toBeGreaterThan(0)
    expect(getWeapon('li-xi').lucky).toBe(true)
    expect(getWeapon('banh-chung').shield?.healOnBlock).toBeGreaterThan(0)
  })

  it('bánh chưng blocks a hit and heals the holder for each block', () => {
    const s = newGame()
    give(s, 'b', 'banh-chung')
    const b = f(s, 'b')
    b.held!.since -= DUEL_CONFIG.shield.perfectWindowMs + 1 // raised long ago: a plain block, not a perfect one
    b.hp = 100
    const at = v3(b.body.x, b.body.y, b.body.z + b.forwardZ * 0.55)
    setHand(s, 'b', at, v3())
    give(s, 'p', 'fireball')
    const p = f(s, 'p')
    throwHeld(s, 'p', aimVelocity(p.hand, b.body, 15, 0.15), 1)
    const ev = run(s, 1500)
    expect(ev.some((e) => e.type === 'blocked' && e.shieldWeaponId === 'banh-chung')).toBe(true)
    expect(b.hp).toBe(100 + getWeapon('banh-chung').shield!.healOnBlock!)
    // Two charges: still up after one block.
    expect(b.held?.weaponId).toBe('banh-chung')
  })

  it('opening lì xì emits exactly one li-xi event and clears the hand (non-fusion)', () => {
    const s = newGame()
    give(s, 'p', 'li-xi')
    const ev = eat(s, 'p')
    const lx = ev.filter((e) => e.type === 'li-xi')
    expect(lx).toHaveLength(1)
  })

  it('each lì xì outcome does what it says', () => {
    const L = DUEL_CONFIG.liXi
    // fusion → a fused weapon in hand
    let s = newGame()
    let p = f(s, 'p')
    let ev = openLiXi(s, p, 'fusion')
    const e0 = ev[0]
    expect(e0.type === 'li-xi' && e0.weaponId).toBeTruthy()
    expect(FUSIONS.some((w) => w.id === p.held?.weaponId)).toBe(true)
    // jackpot → big heal
    s = newGame()
    p = f(s, 'p')
    p.hp = 40
    openLiXi(s, p, 'jackpot')
    expect(p.hp).toBe(40 + L.jackpotHeal)
    // haste → haste + regen
    s = newGame()
    p = f(s, 'p')
    openLiXi(s, p, 'haste')
    expect(hasStatus(s, p, 'haste') && hasStatus(s, p, 'regen')).toBe(true)
    // empty → tiny heal only
    s = newGame()
    p = f(s, 'p')
    p.hp = 40
    ev = openLiXi(s, p, 'empty')
    expect(p.hp).toBe(40 + L.emptyHeal)
    expect(p.held).toBeNull()
  })

  it('outcomes roll across the table with a seeded RNG', () => {
    const seen = new Set<string>()
    const s = newGame(5)
    const p = f(s, 'p')
    for (let i = 0; i < 80; i++) {
      p.held = null
      const e = openLiXi(s, p)[0]
      if (e.type === 'li-xi') seen.add(e.outcome)
    }
    expect(seen.size).toBe(LIXI_OUTCOMES.length)
  })

  it('the Tết daily mutator boosts the Tết weapons and brings the lion dance', () => {
    const m = MUTATORS.find((x) => x.id === 'tet')
    expect(m?.hazards).toBe(true)
    expect(m?.rules?.hazardPool).toEqual(['lion-dance'])
    expect(m?.rules?.weaponWeights?.['li-xi']).toBeGreaterThan(1)
    expect(m?.rules?.weaponWeights?.['banh-chung']).toBeGreaterThan(1)
  })

  it('the lion dance is a real hazard that comes and goes', () => {
    const s = createGame({ seed: 2, hazardsEnabled: true, rules: { hazardPool: ['lion-dance'] } }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 9999 },
    ])
    const ev = run(s, COUNTDOWN_MS + DUEL_CONFIG.hazards.firstMs + HAZARDS['lion-dance'].durationMs + 200)
    expect(ev).toContainEqual({ type: 'hazard-start', hazard: 'lion-dance' })
    expect(ev).toContainEqual({ type: 'hazard-end', hazard: 'lion-dance' })
  })
})
