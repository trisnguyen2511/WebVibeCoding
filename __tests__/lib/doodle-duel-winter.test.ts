import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  drawCooldownFor,
  eat,
  getFighter,
  hasStatus,
  setHand,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

function newGame(): GameState {
  const s = createGame({ seed: 11, hazardsEnabled: false }, [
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
function throwAt(s: GameState, from: string, weaponId: string, at: ReturnType<typeof v3>) {
  give(s, from, weaponId)
  const x = f(s, from)
  const spec = getWeapon(weaponId).projectile!
  return throwHeld(s, from, aimVelocity(x.hand, at, spec.speed, spec.gravity), 1)
}

describe('doodle-duel winter pack', () => {
  it('snowball, ice wall and cocoa are dealable', () => {
    for (const id of ['snowball', 'ice-wall', 'cocoa']) expect(WEAPONS.find((w) => w.id === id)?.weight).toBeGreaterThan(0)
  })

  it('a snowball chills: cards respin slower and drawing cools down longer', () => {
    const s = newGame()
    throwAt(s, 'p', 'snowball', f(s, 'b').body)
    const ev = run(s, 1500)
    expect(ev.some((e) => e.type === 'hit' && e.weaponId === 'snowball' && e.status === 'chill')).toBe(true)
    const b = f(s, 'b')
    expect(hasStatus(s, b, 'chill')).toBe(true)
    const fireball = getWeapon('fireball')
    const chilled = drawCooldownFor(s, b, fireball)
    expect(chilled).toBeCloseTo(DUEL_CONFIG.drawCooldownMs.attack * DUEL_CONFIG.chill.cooldown)
    // Respin of the card just used.
    b.cards[1] = { weaponId: 'fireball', readyAt: 0 }
    b.drawReadyAt = 0
    castSpell(s, 'b', 1, 0.5)
    expect(b.cards[1].readyAt - s.time).toBeCloseTo(DUEL_CONFIG.spinMs * DUEL_CONFIG.chill.spin)
    // Wears off.
    run(s, 5200)
    expect(hasStatus(s, b, 'chill')).toBe(false)
  })

  it('the ice wall blocks one hit and chills whoever threw it', () => {
    const s = newGame()
    give(s, 'b', 'ice-wall')
    const b = f(s, 'b')
    const at = v3(b.body.x, b.body.y, b.body.z + b.forwardZ * 0.55)
    setHand(s, 'b', at, v3())
    throwAt(s, 'p', 'fireball', b.body)
    const ev = run(s, 1500)
    expect(ev.some((e) => e.type === 'blocked' && e.shieldWeaponId === 'ice-wall')).toBe(true)
    expect(ev.some((e) => e.type === 'shield-broken' && e.weaponId === 'ice-wall')).toBe(true)
    expect(hasStatus(s, f(s, 'p'), 'chill')).toBe(true)
    expect(b.hp).toBe(b.maxHp)
  })

  it('hot cocoa heals and clears bad statuses, but keeps good ones', () => {
    const s = newGame()
    const p = f(s, 'p')
    p.hp = 50
    p.status.chill = s.time + 5000
    p.status.soaked = s.time + 5000
    p.status.stink = s.time + 5000
    p.status.haste = s.time + 5000
    give(s, 'p', 'cocoa', 1)
    const ev = eat(s, 'p')
    expect(ev.some((e) => e.type === 'heal')).toBe(true)
    const c = ev.find((e) => e.type === 'cleansed')
    expect(c && c.type === 'cleansed' && c.statuses.slice().sort()).toEqual(['chill', 'soaked', 'stink'])
    expect(hasStatus(s, p, 'chill') || hasStatus(s, p, 'soaked') || hasStatus(s, p, 'stink')).toBe(false)
    expect(hasStatus(s, p, 'haste')).toBe(true)
    expect(p.hp).toBeGreaterThan(50)
  })
})
