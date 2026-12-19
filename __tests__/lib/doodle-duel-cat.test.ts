import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  creatureGoal,
  getFighter,
  step,
  summon,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { len, sub } from '@/lib/games/doodle-duel/vec'

function newGame(): GameState {
  const s = createGame({ seed: 4, hazardsEnabled: false }, [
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

describe('doodle-duel Mèo Thần Tài', () => {
  it('sits beside its owner (not over by the opponent) and heals the owner while it lives', () => {
    const s = newGame()
    const p = f(s, 'p')
    p.hp = 50
    give(s, 'p', 'lucky-cat', 0.5)
    summon(s, 'p')
    expect(s.creatures).toHaveLength(1)
    const ev = run(s, 3000)
    const c = s.creatures[0]
    expect(len(sub(c.pos, creatureGoal(s, c)))).toBeLessThan(0.05)
    expect(Math.abs(c.pos.z - p.body.z)).toBeLessThan(2.5)
    expect(ev.some((e) => e.type === 'heal' && e.fighterId === 'p')).toBe(true)
    // It never shoots.
    expect(s.projectiles.filter((x) => x.weaponId === 'lucky-cat')).toHaveLength(0)
    // Runs out after its life.
    run(s, getWeapon('lucky-cat').creature!.lifeMs)
    expect(s.creatures).toHaveLength(0)
    const healed = p.hp - 50
    const spec = getWeapon('lucky-cat').creature!
    expect(healed).toBeGreaterThanOrEqual(spec.guardHeal! * 5)
    expect(healed).toBeLessThanOrEqual(spec.guardHeal! * Math.ceil(spec.lifeMs / spec.fireEveryMs))
  })

  it('sits far enough aside that a thin straight shot (dart) at the owner flies past it', () => {
    const dart = getWeapon('dart').projectile!.radius
    expect(Math.hypot(DUEL_CONFIG.creatures.guardSide, DUEL_CONFIG.creatures.guardUp)).toBeGreaterThan(0.5 + dart)
  })

  it('the opponent can knock it out with a throw', () => {
    const s = newGame()
    give(s, 'p', 'lucky-cat', 0.5)
    summon(s, 'p')
    run(s, 1500)
    const c = s.creatures[0]
    give(s, 'b', 'durian')
    const b = f(s, 'b')
    throwHeld(s, 'b', aimVelocity(b.hand, c.pos, 12, 0.6), 1)
    const ev = run(s, 2000)
    expect(ev.some((e) => e.type === 'creature-hit')).toBe(true)
    expect(ev.some((e) => e.type === 'creature-down' && e.weaponId === 'lucky-cat')).toBe(true)
  })
})
