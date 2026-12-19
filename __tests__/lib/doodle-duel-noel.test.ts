import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, getFighter, hasStatus, slash, step, summon } from '@/lib/games/doodle-duel/engine'
import { add, v3 } from '@/lib/games/doodle-duel/vec'
import { FUSIONS, WEAPONS, fusionOf, getWeapon } from '@/lib/games/doodle-duel/weapons'
import { SEASON_EVENTS } from '@/lib/games/doodle-duel/events'

function newGame(): GameState {
  const s = createGame({ seed: 5, hazardsEnabled: false }, [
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
function give(s: GameState, id: string, weaponId: string) {
  const x = f(s, id)
  x.cards[0] = { weaponId, readyAt: 0 }
  x.drawReadyAt = 0
  return castSpell(s, id, 0, 0.7)
}

describe('doodle-duel Giáng Sinh pack', () => {
  it('Kẹo Gậy and Ông Già Noel are in the catalogue and the Noel event deals them more', () => {
    expect(WEAPONS.find((w) => w.id === 'keo-gay')?.use).toBe('slash')
    expect(WEAPONS.find((w) => w.id === 'ong-gia-noel')?.category).toBe('summon')
    const noel = SEASON_EVENTS.find((e) => e.id === 'noel')
    expect(noel?.rules.weaponWeights?.['keo-gay']).toBeGreaterThan(1)
    expect(noel?.rules.weaponWeights?.['ong-gia-noel']).toBeGreaterThan(1)
  })

  it('a candy cane swipe stuns for a moment', () => {
    const s = newGame()
    give(s, 'p', 'keo-gay')
    const p = f(s, 'p')
    const b = f(s, 'b')
    slash(s, 'p', [aimVelocity(p.hand, add(b.body, v3(0, 0, 0)), 20, 0)])
    const ev: GameEvent[] = []
    let stunnedSeen = false
    for (let t = 0; t < 2000; t += 16) {
      ev.push(...step(s, 16))
      if (hasStatus(s, f(s, 'b'), 'stun')) stunnedSeen = true
    }
    expect(ev.some((e) => e.type === 'hit' && e.weaponId === 'keo-gay')).toBe(true)
    expect(stunnedSeen).toBe(true)
    expect(hasStatus(s, f(s, 'b'), 'stun')).toBe(false) // short: 0.6 s
    expect(getWeapon('keo-gay').projectile?.onHit?.durationMs).toBeLessThan(1000)
  })

  it('Ông Già Noel throws gifts until he leaves', () => {
    const s = newGame()
    give(s, 'p', 'ong-gia-noel')
    summon(s, 'p')
    const ev: GameEvent[] = []
    for (let t = 0; t < getWeapon('ong-gia-noel').creature!.lifeMs + 500; t += 16) ev.push(...step(s, 16))
    expect(ev.filter((e) => e.type === 'creature-fire').length).toBeGreaterThanOrEqual(4)
    expect(f(s, 'b').hp).toBeLessThan(200)
    expect(s.creatures).toHaveLength(0)
  })

  it('Ông Già Noel + Cầu Tuyết fuse into Ông Già Tuyết, whose snowballs chill', () => {
    expect(fusionOf('ong-gia-noel', 'snowball')).toBe('ong-gia-tuyet')
    expect(fusionOf('snowball', 'ong-gia-noel')).toBe('ong-gia-tuyet')
    expect(FUSIONS.some((x) => x.id === 'ong-gia-tuyet')).toBe(true)
    const s = newGame()
    give(s, 'p', 'ong-gia-tuyet')
    summon(s, 'p')
    const ev: GameEvent[] = []
    let chilled = false
    for (let t = 0; t < getWeapon('ong-gia-tuyet').creature!.lifeMs + 500; t += 16) {
      ev.push(...step(s, 16))
      if (hasStatus(s, f(s, 'b'), 'chill')) chilled = true
    }
    expect(ev.some((e) => e.type === 'hit' && e.weaponId === 'ong-gia-tuyet' && e.status === 'chill')).toBe(true)
    expect(chilled).toBe(true)
  })

  it('plain creature shots still carry no status', () => {
    const s = newGame()
    give(s, 'p', 'ong-gia-noel')
    summon(s, 'p')
    const ev: GameEvent[] = []
    for (let t = 0; t < 6000; t += 16) ev.push(...step(s, 16))
    const hits = ev.filter((e) => e.type === 'hit' && e.weaponId === 'ong-gia-noel')
    expect(hits.length).toBeGreaterThan(0)
    for (const h of hits) if (h.type === 'hit') expect(h.status).toBeNull()
  })
})
