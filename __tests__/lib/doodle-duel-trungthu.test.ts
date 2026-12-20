import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, getFighter, setHand, step, summon, throwHeld } from '@/lib/games/doodle-duel/engine'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { FUSIONS, WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'
import { MUTATOR_BY_ID } from '@/lib/games/doodle-duel/daily'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { HAZARDS } from '@/lib/games/doodle-duel/hazards'

function newGame(): GameState {
  const s = createGame({ seed: 9, hazardsEnabled: false }, [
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
/** b holds a shield still, right in the line between the fighters (kept up the whole time). */
function holdShield(s: GameState, weaponId: string) {
  give(s, 'b', weaponId)
  const b = f(s, 'b')
  b.held!.since -= DUEL_CONFIG.shield.perfectWindowMs + 1 // raised long ago: plain blocks, not perfect ones
  const at = v3(b.body.x, b.body.y, b.body.z + b.forwardZ * 0.55)
  setHand(s, 'b', at, v3())
}
function throwLantern(s: GameState, weaponId = 'den-ong-sao') {
  give(s, 'p', weaponId)
  const p = f(s, 'p')
  const spec = getWeapon(weaponId).projectile!
  return throwHeld(s, 'p', aimVelocity(p.hand, f(s, 'b').body, spec.speed, spec.gravity), 1)
}
const count = (ev: GameEvent[], type: GameEvent['type']) => ev.filter((e) => e.type === type).length

describe('doodle-duel Trung Thu pack', () => {
  it('the new weapons are in the catalogue; Rước Đèn is a fusion', () => {
    for (const id of ['den-ong-sao', 'tho-ngoc']) expect(WEAPONS.find((w) => w.id === id)?.glyph).toBeTruthy()
    expect(FUSIONS.find((w) => w.id === 'ruoc-den')?.fusion).toEqual(['den-ong-sao', 'fireworks'])
    expect(MUTATOR_BY_ID['trung-thu'].rules?.weaponWeights?.['den-ong-sao']).toBeGreaterThan(1)
  })

  it('Đèn Ông Sao bounces off a shield and comes back for a second go', () => {
    const s = newGame()
    holdShield(s, 'star-shield') // 3 charges
    throwLantern(s)
    const ev = run(s, 6000)
    expect(count(ev, 'bounced')).toBe(1)
    expect(count(ev, 'blocked')).toBe(2) // blocked once, bounced, blocked again
    expect(f(s, 'b').hp).toBe(200)
    expect(s.projectiles.length).toBe(0)
  })

  it('a bounced lantern hits if the shield is gone by the time it comes back', () => {
    const s = newGame()
    holdShield(s, 'frying-pan') // 2 charges, held still (no swing → plain block)
    f(s, 'b').held!.charges = 1
    throwLantern(s)
    const ev = run(s, 6000)
    expect(count(ev, 'bounced')).toBe(1)
    expect(count(ev, 'shield-broken')).toBe(1)
    expect(ev.some((e) => e.type === 'hit' && e.targetId === 'b' && e.weaponId === 'den-ong-sao')).toBe(true)
    expect(f(s, 'b').hp).toBeLessThan(200)
  })

  it('without a shield it just hits once; Rước Đèn bounces up to twice', () => {
    const s = newGame()
    throwLantern(s)
    const ev = run(s, 5000)
    expect(count(ev, 'bounced')).toBe(0)
    expect(count(ev, 'hit')).toBe(1)

    const r = newGame()
    holdShield(r, 'star-shield')
    throwLantern(r, 'ruoc-den')
    const ev2 = run(r, 9000)
    expect(count(ev2, 'bounced')).toBe(2)
    expect(count(ev2, 'shield-broken')).toBe(1) // 3 charges: block, block, block → broken, no 3rd bounce
    expect(f(r, 'b').hp).toBe(200)
  })

  it('Thỏ Ngọc flies over and keeps throwing mooncakes', () => {
    const s = newGame()
    give(s, 'p', 'tho-ngoc')
    summon(s, 'p')
    const ev = run(s, getWeapon('tho-ngoc').creature!.lifeMs + 500)
    expect(count(ev, 'creature-fire')).toBeGreaterThanOrEqual(5)
    expect(f(s, 'b').hp).toBeLessThan(200)
    expect(s.creatures.length).toBe(0)
  })

  it('Thả Đèn Trời is a real hazard that comes and goes, and the Trung Thu day brings it', () => {
    expect(MUTATOR_BY_ID['trung-thu'].rules?.hazardPool).toEqual(['sky-lanterns'])
    expect(MUTATOR_BY_ID['trung-thu'].hazards).toBe(true)
    const s = createGame({ seed: 2, hazardsEnabled: true, rules: { hazardPool: ['sky-lanterns'] } }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    const ev = run(s, COUNTDOWN_MS + DUEL_CONFIG.hazards.firstMs + HAZARDS['sky-lanterns'].durationMs + 200)
    expect(ev).toContainEqual({ type: 'hazard-start', hazard: 'sky-lanterns' })
    expect(ev).toContainEqual({ type: 'hazard-end', hazard: 'sky-lanterns' })
  })
})

