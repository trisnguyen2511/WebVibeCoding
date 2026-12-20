import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, createGame, getFighter, step } from '@/lib/games/doodle-duel/engine'
import { NET_ME, NET_OPP, applyNetAction, applyRemoteHand, mirrorAction, mirrorEvent, mirrorState, EMOTES, isEmoteId } from '@/lib/games/doodle-duel/netcode'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'
import { makeRoomCode, normalizeRoomCode } from '@/lib/games/p2p'

function pvp(): GameState {
  const s = createGame({ seed: 11, hazardsEnabled: false, pvp: true }, [
    { id: NET_ME, name: 'Host', avatar: '🧙', team: 0, isBot: false },
    { id: NET_OPP, name: 'Guest', avatar: '🧝', team: 1, isBot: false },
  ])
  step(s, COUNTDOWN_MS)
  return s
}

const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error('no fighter')
  return x
}

describe('doodle-duel multiplayer: symmetric arena', () => {
  it('both players stand the same way and are the same size', () => {
    const s = pvp()
    expect(f(s, NET_ME).body.y).toBe(f(s, NET_OPP).body.y)
    expect(f(s, NET_ME).hitRadius).toBe(f(s, NET_OPP).hitRadius)
  })

  it('mirroring twice gives back the same game', () => {
    const s = pvp()
    s.windDir = 1
    const round = (x: GameState) => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v)))
    expect(round(mirrorState(mirrorState(s)))).toEqual(round(s))
  })

  it("the guest's view puts the guest at the camera spot, looking at the host", () => {
    const s = pvp()
    const g = mirrorState(s)
    const me = f(g, NET_ME)
    const opp = f(g, NET_OPP)
    expect(me.name).toBe('Guest')
    expect(me.body).toEqual(f(s, NET_ME).body)
    expect(opp.body).toEqual(f(s, NET_OPP).body)
    expect(me.forwardZ).toBe(-1)
    expect(me.team).toBe(0)
    expect(g.fighters[0].id).toBe(NET_ME)
  })

  it('events are mirrored too', () => {
    const e: GameEvent = { type: 'hit', targetId: NET_ME, ownerId: NET_OPP, weaponId: 'dart', damage: 5, status: null, pos: { x: 1, y: 2, z: -1 } }
    const m = mirrorEvent(e)
    expect(m).toMatchObject({ targetId: NET_OPP, ownerId: NET_ME, pos: { x: -1, y: 2, z: -8 } })
    expect(mirrorEvent({ type: 'game-over', winnerTeam: 0 })).toEqual({ type: 'game-over', winnerTeam: 1 })
  })
})

describe('doodle-duel multiplayer: guest actions reach the host', () => {
  it('an action from a newer build that this one does not know is ignored, not a crash', () => {
    const host = pvp()
    const unknown = JSON.parse('{"a":"some-future-action","x":1}') as Parameters<typeof applyNetAction>[2]
    expect(applyNetAction(host, NET_OPP, unknown)).toEqual([])
  })

  it('a fireball the guest aims at the host (in their own view) hits the host', () => {
    const host = pvp()
    const guestId = NET_OPP
    const g = f(host, guestId)
    g.cards[0] = { weaponId: 'fireball', readyAt: 0 }
    // The guest draws…
    expect(applyNetAction(host, guestId, mirrorAction({ a: 'cast', slot: 0, quality: 0.7 }))[0]).toMatchObject({ type: 'cast' })
    // …and throws from their own view of the arena.
    const view = mirrorState(host)
    const me = f(view, NET_ME)
    const spec = getWeapon('fireball').projectile!
    const vel = aimVelocity(me.hand, f(view, NET_OPP).body, spec.speed, spec.gravity)
    applyRemoteHand(host, guestId, me.hand, { x: 0, y: 0, z: 0 })
    applyNetAction(host, guestId, mirrorAction({ a: 'throw', velocity: vel, power: 1 }))
    const hp = f(host, NET_ME).hp
    let hit = false
    for (let t = 0; t < 2500 && !hit; t += 16) hit = step(host, 16).some((e) => e.type === 'hit' && e.targetId === NET_ME)
    expect(hit).toBe(true)
    expect(f(host, NET_ME).hp).toBeLessThan(hp)
  })

  it('a hammer slam lane is mirrored to the right side', () => {
    expect(mirrorAction({ a: 'slam', laneX: 0.8 })).toEqual({ a: 'slam', laneX: -0.8 })
  })

  it("the guest's drawing shows as an intent over their head on the host", () => {
    const host = pvp()
    applyNetAction(host, NET_OPP, { a: 'intent', weaponId: 'dart' })
    expect(f(host, NET_OPP).intent?.weaponId).toBe('dart')
    applyNetAction(host, NET_OPP, { a: 'intent', weaponId: null })
    expect(f(host, NET_OPP).intent).toBeNull()
  })
})

describe('room codes', () => {
  it('are readable and survive sloppy typing', () => {
    const code = makeRoomCode()
    expect(code).toMatch(/^[A-Z2-9]{5}$/)
    expect(normalizeRoomCode(` ${code.toLowerCase()} `)).toBe(code)
    expect(normalizeRoomCode('ab')).toBeNull()
    expect(normalizeRoomCode('ab-cd-e')).toBe('ABCDE')
  })
})

describe('doodle-duel quick chat', () => {
  it('emote ids are unique and validated', () => {
    expect(new Set(EMOTES.map((e) => e.id)).size).toBe(EMOTES.length)
    expect(isEmoteId('gg')).toBe(true)
    expect(isEmoteId('<script>')).toBe(false)
    expect(isEmoteId(undefined)).toBe(false)
  })
})
