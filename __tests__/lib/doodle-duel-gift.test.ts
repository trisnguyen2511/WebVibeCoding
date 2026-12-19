import { makeCamera, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { BotBrain } from '@/lib/games/doodle-duel/bot'
import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, getFighter, step, throwHeld } from '@/lib/games/doodle-duel/engine'
import { ARM_DELAY_MS, HandAction, HandController } from '@/lib/games/doodle-duel/interaction'
import { mirrorState } from '@/lib/games/doodle-duel/netcode'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { FUSIONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

const G = DUEL_CONFIG.gifts
const L = DUEL_CONFIG.world.arenaLength

function newGame(gifts = true): GameState {
  const s = createGame({ seed: 4, hazardsEnabled: false, gifts }, [
    { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
    { id: 'b', name: 'B', avatar: '', team: 1, isBot: true, maxHp: 300 },
  ])
  step(s, COUNTDOWN_MS)
  return s
}
const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}
function run(s: GameState, ms: number): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) out.push(...step(s, 16))
  return out
}
function spawnGift(s: GameState) {
  const ev = run(s, G.firstMs + 100)
  expect(ev.some((e) => e.type === 'gift-spawn')).toBe(true)
  const g = s.gift
  if (!g) throw new Error('no gift')
  return g
}
function throwAt(s: GameState, id: string, weaponId: string, at: ReturnType<typeof v3>) {
  const x = f(s, id)
  x.cards[0] = { weaponId, readyAt: 0 }
  x.drawReadyAt = 0
  castSpell(s, id, 0, 0.6)
  const spec = getWeapon(weaponId).projectile!
  return throwHeld(s, id, aimVelocity(x.hand, at, spec.speed, spec.gravity), 1)
}

describe('doodle-duel 🎁 Hộp Quà Bí Ẩn', () => {
  it('no gifts unless the match turns them on', () => {
    const s = newGame(false)
    const ev = run(s, 90000)
    expect(ev.some((e) => e.type === 'gift-spawn')).toBe(false)
    expect(s.gift).toBeNull()
  })

  it('a gift floats mid-field between the fighters, then vanishes if nobody takes it', () => {
    const s = newGame()
    const g = spawnGift(s)
    expect(g.pos.z).toBeLessThan(-L * G.zShare[0] + 0.01)
    expect(g.pos.z).toBeGreaterThan(-L * G.zShare[1] - 0.01)
    expect(Math.abs(g.pos.x)).toBeLessThanOrEqual(G.xMax)
    expect(Math.abs(g.pos.x)).toBeGreaterThanOrEqual(G.xMin)
    expect(g.pos.y).toBeGreaterThanOrEqual(G.y[0])
    const ev = run(s, G.lifeMs + 100)
    expect(ev.some((e) => e.type === 'gift-expired')).toBe(true)
    expect(s.gift).toBeNull()
    // …and another comes later.
    const later = run(s, G.gapMs[1] + 500)
    expect(later.some((e) => e.type === 'gift-spawn')).toBe(true)
  })

  it('a missile through the gift gives its thrower a fusion weapon, and flies on', () => {
    const s = newGame()
    const g = spawnGift(s)
    throwAt(s, 'p', 'fireball', g.pos)
    expect(f(s, 'p').held).toBeNull()
    const ev = run(s, 1200)
    const taken = ev.find((e) => e.type === 'gift-taken')
    expect(taken && taken.type === 'gift-taken' && taken.fighterId).toBe('p')
    expect(s.gift).toBeNull()
    const held = f(s, 'p').held
    expect(held && FUSIONS.some((w) => w.id === held.weaponId)).toBe(true)
    expect(held?.quality).toBeCloseTo(G.quality)
  })

  it('a throw that misses the gift does nothing to it', () => {
    const s = newGame()
    const g = spawnGift(s)
    throwAt(s, 'p', 'fireball', v3(g.pos.x > 0 ? -2.5 : 2.5, g.pos.y, g.pos.z))
    run(s, 1000)
    expect(s.gift).not.toBeNull()
  })

  it('the opponent can take it too', () => {
    const s = newGame()
    const g = spawnGift(s)
    throwAt(s, 'b', 'fireball', g.pos)
    const ev = run(s, 1200)
    expect(ev.some((e) => e.type === 'gift-taken' && e.fighterId === 'b')).toBe(true)
  })

  it('multiplayer: the gift is mirrored for the guest', () => {
    const s = newGame()
    const g = spawnGift(s)
    const m = mirrorState(s)
    expect(m.gift?.pos.x).toBeCloseTo(-g.pos.x || 0)
    expect(m.gift?.pos.z).toBeCloseTo(-L - g.pos.z)
  })

  it('flicking a throw at the gift aims it at the gift', () => {
    const cam = makeCamera(390, 844)
    const target = v3(0, DUEL_CONFIG.world.opponentBodyY, -L)
    const gift = v3(0.7, 1.3, -L / 2)
    const gs = worldToScreen(cam, gift)
    const ctl = new HandController()
    const weapon = getWeapon('fireball')
    const actions: HandAction[] = []
    ctl.update({ t: 0, x: 200, y: 600, depth: 0.5, engaged: false, tracked: true }, { cam, weapon, target, gift })
    const from: [number, number] = [gs.x, 760]
    const to: [number, number] = [gs.x, gs.y - 40]
    for (let i = 1; i <= 7; i++) {
      const k = i / 6
      const engaged = i < 7
      const x = from[0] + (to[0] - from[0]) * Math.min(1, k)
      const y = from[1] + (to[1] - from[1]) * Math.min(1, k)
      actions.push(...ctl.update({ t: ARM_DELAY_MS + 16 * i, x, y, depth: 0.5, engaged, tracked: true }, { cam, weapon, target, gift }).actions)
    }
    const thr = actions.find((a) => a.type === 'throw')
    if (!thr || thr.type !== 'throw') throw new Error('no throw')
    // Heading right, towards the gift — not straight at the opponent.
    expect(thr.velocity.x).toBeGreaterThan(0.5)
  })

  it('bots go for the gift sometimes', () => {
    let taken = 0
    for (let seed = 1; seed <= 6; seed++) {
      const s = createGame({ seed, hazardsEnabled: false, gifts: true }, [
        { id: 'p', name: 'P', avatar: '', team: 0, isBot: false, maxHp: 2000 },
        { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
      ])
      const bot = new BotBrain('b', 'hard')
      for (let t = 0; t < 150000 && s.phase !== 'over'; t += 50) {
        for (const e of step(s, 50)) if (e.type === 'gift-taken' && e.fighterId === 'b') taken++
        bot.update(s, 50)
      }
    }
    expect(taken).toBeGreaterThan(0)
  })
})
