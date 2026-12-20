import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, getFighter, hasStatus, setHand, slam, step, throwHeld } from '@/lib/games/doodle-duel/engine'
import { add, v3 } from '@/lib/games/doodle-duel/vec'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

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
function run(s: GameState, ms: number, every?: () => void): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) {
    every?.()
    out.push(...step(s, 16))
  }
  return out
}
function throwAt(s: GameState, weaponId: string, at: ReturnType<typeof v3>) {
  give(s, 'p', weaponId)
  const p = f(s, 'p')
  const spec = getWeapon(weaponId).projectile!
  return throwHeld(s, 'p', aimVelocity(p.hand, at, spec.speed, spec.gravity), 1)
}
/** b raises the fan right in front of its chest (not low). */
function raiseFan(s: GameState) {
  give(s, 'b', 'palm-fan')
  const b = f(s, 'b')
  b.held!.since -= DUEL_CONFIG.shield.perfectWindowMs + 1 // raised long ago: a plain block, not a perfect one
  const at = v3(b.body.x, b.body.y, b.body.z + b.forwardZ * 0.55)
  setHand(s, 'b', at, v3())
  return at
}

describe('doodle-duel weapon pack 4', () => {
  it('coconut, kite and palm fan are dealable and drawable', () => {
    for (const id of ['coconut', 'kite', 'palm-fan']) {
      const w = WEAPONS.find((x) => x.id === id)
      expect(w?.glyph).toBeTruthy()
      expect(w?.weight).toBeGreaterThan(0)
    }
  })

  it('a coconut lands hard and stuns', () => {
    const s = newGame()
    const b = f(s, 'b')
    throwAt(s, 'coconut', b.body)
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'hit' && e.targetId === 'b')).toBe(true)
    expect(200 - b.hp).toBeGreaterThanOrEqual(15)
    expect(ev.some((e) => e.type === 'status' && e.fighterId === 'b' && e.status === 'stun')).toBe(true)
  })

  it('a kite thrown wide still finds its target', () => {
    const s = newGame()
    const b = f(s, 'b')
    throwAt(s, 'kite', add(b.body, v3(1.4, 0.6, 0)))
    const ev = run(s, 5000)
    expect(ev.some((e) => e.type === 'hit' && e.targetId === 'b')).toBe(true)
    expect(b.hp).toBeLessThan(200)
  })

  it('the palm fan stops a ground wave even when held high', () => {
    const s = newGame()
    raiseFan(s)
    give(s, 'p', 'thunder-hammer')
    slam(s, 'p', f(s, 'b').body.x)
    const ev = run(s, 3000)
    expect(ev.some((e) => e.type === 'blocked' && e.targetId === 'b')).toBe(true)
    expect(f(s, 'b').hp).toBe(200)
  })

  it('a block while fanning costs no hit; a still block does', () => {
    const still = newGame()
    const at = raiseFan(still)
    const before = f(still, 'b').held!.charges
    throwAt(still, 'dart', at)
    run(still, 2000)
    expect(f(still, 'b').held?.charges ?? 0).toBe(before - 1)

    const s = newGame()
    const at2 = raiseFan(s)
    const charges = f(s, 'b').held!.charges
    throwAt(s, 'dart', at2)
    // Keep fanning: the hand moves fast the whole time.
    const ev = run(s, 2000, () => setHand(s, 'b', at2, v3(0, 0, 4)))
    const block = ev.find((e) => e.type === 'blocked' && e.targetId === 'b')
    expect(block).toMatchObject({ free: true })
    expect(f(s, 'b').held?.charges).toBe(charges)
  })
})
