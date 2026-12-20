// Siêu Anh Hùng — the hero gadget pack: engine rules (webbed, blast, snap, rage fist, boomerang shield, portal ring).

import { readCaps } from '@/lib/games/doodle-duel/ar-only'
import { BotBrain } from '@/lib/games/doodle-duel/bot'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  canDodge,
  canThrowShield,
  castSpell,
  createGame,
  dodge,
  fireBlast,
  fireShot,
  getFighter,
  hasStatus,
  setHand,
  slam,
  snapFingers,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import * as net from '@/lib/games/doodle-duel/netcode'
import { getWindUp } from '@/lib/games/doodle-duel/telegraph'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { HERO_IDS, SIGN_HINT, WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

const H = DUEL_CONFIG.heroes

function newGame(seed = 5): GameState {
  const s = createGame({ seed, hazardsEnabled: false }, [
    { id: 'p', name: 'Bạn', avatar: '🧑', team: 0, isBot: false },
    { id: 'b', name: 'Bot', avatar: '🤖', team: 1, isBot: true },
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

/** Put `who`'s hand (and so its shield) right on the path of a shot fired from `from`'s hand with velocity v. */
function handOnPath(s: GameState, who: string, from: string, v: { x: number; y: number; z: number }) {
  const a = f(s, from)
  const z = f(s, who).body.z - 0.55
  const t = (z - a.hand.z) / v.z
  setHand(s, who, v3(a.hand.x + v.x * t, a.hand.y + v.y * t, z), v3())
}

function aimAt(s: GameState, from: string, to: string, weaponId: string) {
  const spec = getWeapon(weaponId).projectile
  return aimVelocity(f(s, from).hand, f(s, to).body, spec?.speed ?? 20, spec?.gravity ?? 0)
}

describe('hero catalogue', () => {
  it('has the six items, original Vietnamese names and a Vietnamese how-to naming the sign', () => {
    expect(HERO_IDS).toHaveLength(6)
    for (const id of HERO_IDS) {
      const w = getWeapon(id)
      expect(w.howTo.length).toBeGreaterThan(20)
      if (w.sign) expect(SIGN_HINT[w.sign].text.length).toBeGreaterThan(3)
      expect(w.name).not.toMatch(/iron|spider|thor|hulk|thanos|captain|avenger|marvel|stark|infinity/i)
    }
    expect(getWeapon('web-shooter').sign).toBe('spider')
    expect(getWeapon('repulsor-glove').sign).toBe('palm')
    expect(getWeapon('rage-fist').sign).toBe('fist')
    expect(getWeapon('six-gem-gauntlet').sign).toBe('snap')
  })

  it('the snap gauntlet is rare', () => {
    const gauntlet = getWeapon('six-gem-gauntlet').weight
    const median = [...WEAPONS].map((w) => w.weight).sort((a, b) => a - b)[Math.floor(WEAPONS.length / 2)]
    expect(gauntlet).toBeLessThan(median)
  })
})

describe('Tơ Nhện Bắn Tay — webbed', () => {
  it('a web shot sticks: the target is webbed and cannot side-step', () => {
    const s = newGame()
    give(s, 'p', 'web-shooter')
    expect(f(s, 'p').held?.ammo).toBe(3)
    fireShot(s, 'p', aimAt(s, 'p', 'b', 'web-shooter'))
    const ev = run(s, 1500)
    expect(ev.some((e) => e.type === 'status' && e.fighterId === 'b' && e.status === 'webbed')).toBe(true)
    const b = f(s, 'b')
    expect(hasStatus(s, b, 'webbed')).toBe(true)
    b.dodgeReadyAt = 0
    expect(canDodge(s, b, 1)).toBe(false)
    expect(canDodge(s, b, -1)).toBe(false)
    expect(dodge(s, 'b', 1)).toEqual([])
    run(s, 3000)
    expect(hasStatus(s, b, 'webbed')).toBe(false)
  })

  it('what a webbed fighter throws flies slower', () => {
    const plain = newGame()
    give(plain, 'b', 'water-balloon')
    const v = aimAt(plain, 'b', 'p', 'water-balloon')
    throwHeld(plain, 'b', v)
    const fast = plain.projectiles[plain.projectiles.length - 1]

    const s = newGame()
    give(s, 'b', 'water-balloon')
    f(s, 'b').status.webbed = s.time + 2000
    throwHeld(s, 'b', v)
    const slow = s.projectiles[s.projectiles.length - 1]
    expect(slow.vel.z / fast.vel.z).toBeCloseTo(H.webbedSpeed, 5)
    expect(slow.gravity / fast.gravity).toBeCloseTo(H.webbedSpeed * H.webbedSpeed, 5)
  })

  it('uses one ammo per shot and is gone after three', () => {
    const s = newGame()
    give(s, 'p', 'web-shooter')
    const v = aimAt(s, 'p', 'b', 'web-shooter')
    fireShot(s, 'p', v)
    fireShot(s, 'p', v)
    expect(f(s, 'p').held?.ammo).toBe(1)
    fireShot(s, 'p', v)
    expect(f(s, 'p').held).toBeNull()
  })
})

describe('Găng Phản Lực — charged blast', () => {
  it('too short a charge fires nothing and keeps the ammo', () => {
    const s = newGame()
    give(s, 'p', 'repulsor-glove')
    const ammo = f(s, 'p').held?.ammo
    expect(fireBlast(s, 'p', aimAt(s, 'p', 'b', 'repulsor-glove'), H.blastMinCharge - 0.05)).toEqual([])
    expect(f(s, 'p').held?.ammo).toBe(ammo)
  })

  it('a full charge hits harder than a minimum one; two blasts then it is spent', () => {
    const s = newGame()
    give(s, 'p', 'repulsor-glove', 0.6)
    const v = aimAt(s, 'p', 'b', 'repulsor-glove')
    fireBlast(s, 'p', v, H.blastMinCharge)
    const weak = s.projectiles[s.projectiles.length - 1].damage
    fireBlast(s, 'p', v, 1)
    const strong = s.projectiles[s.projectiles.length - 1].damage
    expect(strong).toBeGreaterThan(weak)
    // Damage is rounded to whole HP: allow a point either way.
    const ratio = (H.blastBase + H.blastSpan) / (H.blastBase + H.blastSpan * H.blastMinCharge)
    expect(Math.abs(strong - weak * ratio)).toBeLessThanOrEqual(1.5)
    expect(f(s, 'p').held).toBeNull()
  })

  it('only the blast action works it (not a plain gun shot)', () => {
    const s = newGame()
    give(s, 'p', 'repulsor-glove')
    expect(fireShot(s, 'p', aimAt(s, 'p', 'b', 'repulsor-glove'))).toEqual([])
  })
})

describe('Găng Lục Ngọc — snap', () => {
  it('strips the opponent’s shield and hits hard, one use', () => {
    const s = newGame()
    give(s, 'b', 'star-shield')
    give(s, 'p', 'six-gem-gauntlet', 0.6)
    const before = f(s, 'b').hp
    const ev = snapFingers(s, 'p')
    expect(ev[0]).toMatchObject({ type: 'snap', fighterId: 'p', targetId: 'b', hit: true, stripped: 'star-shield' })
    expect(f(s, 'b').held).toBeNull()
    expect(f(s, 'b').hp).toBeLessThan(before)
    expect(before - f(s, 'b').hp).toBeGreaterThanOrEqual(12)
    expect(f(s, 'p').held).toBeNull()
    expect(snapFingers(s, 'p')).toEqual([])
  })

  it('misses a fighter who is side-stepping — and is still used up', () => {
    const s = newGame()
    give(s, 'p', 'six-gem-gauntlet')
    const b = f(s, 'b')
    b.dodgeReadyAt = 0
    expect(dodge(s, 'b', 1).length).toBeGreaterThan(0)
    const hp = b.hp
    const ev = snapFingers(s, 'p')
    expect(ev[0]).toMatchObject({ type: 'snap', hit: false })
    expect(ev.some((e) => e.type === 'dodged')).toBe(true)
    expect(b.hp).toBe(hp)
    expect(f(s, 'p').held).toBeNull()
  })
})

describe('Nắm Đấm Cuồng Nộ — rage fist', () => {
  it('slams a wide ground shockwave and gives yourself haste', () => {
    const s = newGame()
    give(s, 'p', 'rage-fist')
    const ev = slam(s, 'p', f(s, 'b').body.x)
    expect(ev.some((e) => e.type === 'launch')).toBe(true)
    expect(ev.some((e) => e.type === 'status' && e.fighterId === 'p' && e.status === 'haste')).toBe(true)
    const p = s.projectiles[s.projectiles.length - 1]
    expect(p.kind).toBe('ground')
    expect(p.laneWidth).toBeGreaterThan(getWeapon('thunder-hammer').ground?.laneWidth ?? 0)
    const hp = f(s, 'b').hp
    run(s, 2500)
    expect(f(s, 'b').hp).toBeLessThan(hp)
  })
})

describe('Khiên Bay Hồi Lực — boomerang shield', () => {
  it('blocks like a shield and can be flicked twice, flying home after the first', () => {
    const s = newGame()
    give(s, 'p', 'boomerang-shield')
    const p = f(s, 'p')
    expect(p.held?.charges).toBe(2)
    expect(canThrowShield(p)).toBe(true)
    throwHeld(s, 'p', aimAt(s, 'p', 'b', 'boomerang-shield'))
    expect(p.held).toBeNull()
    const ev = run(s, 3000)
    expect(ev.some((e) => e.type === 'returned' && e.fighterId === 'p' && e.weaponId === 'boomerang-shield')).toBe(true)
    expect(p.held?.weaponId).toBe('boomerang-shield')
    expect(p.held?.throwsLeft).toBe(1)
    expect(p.held?.charges).toBe(2)
    // Coming back doesn't open a free perfect-block window.
    expect(s.time - (p.held?.since ?? 0)).toBeGreaterThan(DUEL_CONFIG.shield.perfectWindowMs)
    throwHeld(s, 'p', aimAt(s, 'p', 'b', 'boomerang-shield'))
    const ev2 = run(s, 3000)
    expect(ev2.some((e) => e.type === 'returned' && e.fighterId === 'p')).toBe(false)
    expect(p.held).toBeNull()
  })

  it('does not come back once its time is up', () => {
    const s = newGame()
    give(s, 'p', 'boomerang-shield')
    const p = f(s, 'p')
    if (p.held) p.held.expiresAt = s.time + 100
    throwHeld(s, 'p', aimAt(s, 'p', 'b', 'boomerang-shield'))
    run(s, 3000)
    expect(p.held).toBeNull()
  })

  it('a plain shield still can’t be thrown', () => {
    const s = newGame()
    give(s, 'p', 'star-shield')
    expect(canThrowShield(f(s, 'p'))).toBe(false)
    expect(throwHeld(s, 'p', aimAt(s, 'p', 'b', 'dart'))).toEqual([])
    expect(f(s, 'p').held?.weaponId).toBe('star-shield')
  })
})

describe('Vòng Cổng Không Gian — portal ring', () => {
  function portalVsDart(shieldOnSender?: string) {
    const s = newGame()
    if (shieldOnSender) {
      give(s, 'b', shieldOnSender)
      // Not freshly raised: no perfect-block window on the sender's side either.
      const bh = f(s, 'b').held
      if (bh) bh.since -= 1000
    }
    give(s, 'p', 'portal-ring')
    const ph = f(s, 'p').held
    if (ph) ph.since -= 1000
    const v = aimAt(s, 'b', 'p', 'dart')
    handOnPath(s, 'p', 'b', v)
    // The sender throws the dart (the shield the sender may hold is set aside for the throw).
    const shield = f(s, 'b').held
    f(s, 'b').held = null
    give(s, 'b', 'dart')
    throwHeld(s, 'b', v)
    if (shield) f(s, 'b').held = shield
    return s
  }

  it('swallows the next attack and drops it on its sender from above', () => {
    const s = portalVsDart()
    const ev = run(s, 2500)
    const portal = ev.find((e) => e.type === 'portal')
    expect(portal).toMatchObject({ type: 'portal', fighterId: 'p', targetId: 'b', weaponId: 'dart' })
    const exit = ev.find((e) => e.type === 'portal-exit')
    expect(exit && exit.type === 'portal-exit' && exit.pos.y).toBeGreaterThan(f(s, 'b').body.y + 1)
    expect(ev.some((e) => e.type === 'hit' && e.targetId === 'b' && e.weaponId === 'dart')).toBe(true)
    expect(f(s, 'p').hp).toBe(f(s, 'p').maxHp)
    // One charge: the ring is used up.
    expect(f(s, 'p').held).toBeNull()
    expect(ev.some((e) => e.type === 'reflected')).toBe(false)
  })

  it('the drop ignores the sender’s own shield', () => {
    const s = portalVsDart('star-shield')
    const hp = f(s, 'b').hp
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'portal')).toBe(true)
    expect(ev.some((e) => e.type === 'hit' && e.targetId === 'b')).toBe(true)
    expect(f(s, 'b').hp).toBeLessThan(hp)
    expect(ev.some((e) => e.type === 'blocked' && e.targetId === 'b')).toBe(false)
  })
})

describe('bots use the hero items through the same actions, and telegraph them', () => {

  function botWith(weaponId: string, d: 'normal' | 'hard' = 'hard') {
    const s = newGame(9)
    const bot = new BotBrain('b', d)
    // Keep the bot from drawing something else meanwhile.
    f(s, 'b').cards = f(s, 'b').cards.map((c) => ({ ...c, readyAt: 1e9 }))
    give(s, 'b', weaponId, 0.8)
    f(s, 'b').cards = f(s, 'b').cards.map((c) => ({ ...c, readyAt: 1e9 }))
    const ev: GameEvent[] = []
    const windUps: string[] = []
    for (let t = 0; t < 9000 && s.phase !== 'over'; t += 16) {
      ev.push(...bot.update(s, 16))
      const w = getWindUp(s, 'b')
      if (w) windUps.push(w.use)
      ev.push(...step(s, 16))
    }
    return { s, ev, windUps }
  }

  it.each([
    ['web-shooter', 'webbed'],
    ['repulsor-glove', null],
    ['rage-fist', 'haste'],
  ])('%s: the bot fires it', (id, status) => {
    const { ev } = botWith(id)
    expect(ev.some((e) => e.type === 'launch' && e.ownerId === 'b' && e.weaponId === id)).toBe(true)
    if (status) expect(ev.some((e) => e.type === 'status' && e.status === status)).toBe(true)
  })

  it('six-gem gauntlet: a long, readable wind-up before the snap', () => {
    const { ev, windUps } = botWith('six-gem-gauntlet')
    expect(ev.some((e) => e.type === 'snap' && e.fighterId === 'b')).toBe(true)
    expect(windUps.filter((u) => u === 'snap').length * 16).toBeGreaterThanOrEqual(800)
  })

  it('boomerang shield: the bot flicks it at you instead of just letting it fade', () => {
    const { ev } = botWith('boomerang-shield')
    expect(ev.some((e) => e.type === 'launch' && e.ownerId === 'b' && e.weaponId === 'boomerang-shield')).toBe(true)
  })
})

describe('online: hero actions', () => {

  function pvp(): GameState {
    const s = createGame({ seed: 11, hazardsEnabled: false, pvp: true }, [
      { id: net.NET_ME, name: 'Host', avatar: '🧙', team: 0, isBot: false },
      { id: net.NET_OPP, name: 'Guest', avatar: '🧝', team: 1, isBot: false },
    ])
    step(s, COUNTDOWN_MS)
    return s
  }

  it('a guest blast (aimed in their own view) reaches the host; its x is mirrored', () => {
    expect(net.mirrorAction({ a: 'blast', velocity: v3(1, 2, -3), charge: 0.7 })).toEqual({ a: 'blast', velocity: v3(-1, 2, 3), charge: 0.7 })
    const host = pvp()
    give(host, net.NET_OPP, 'repulsor-glove')
    const view = net.mirrorState(host)
    const spec = getWeapon('repulsor-glove').projectile
    const vel = aimVelocity(f(view, net.NET_ME).hand, f(view, net.NET_OPP).body, spec?.speed ?? 30, 0)
    net.applyRemoteHand(host, net.NET_OPP, f(view, net.NET_ME).hand, v3())
    expect(net.applyNetAction(host, net.NET_OPP, net.mirrorAction({ a: 'blast', velocity: vel, charge: 1 }))[0]).toMatchObject({ type: 'launch' })
    const hp = f(host, net.NET_ME).hp
    run(host, 2500)
    expect(f(host, net.NET_ME).hp).toBeLessThan(hp)
  })

  it('a guest snap strips the host’s shield', () => {
    const host = pvp()
    give(host, net.NET_ME, 'star-shield')
    give(host, net.NET_OPP, 'six-gem-gauntlet')
    expect(net.mirrorAction({ a: 'snap' })).toEqual({ a: 'snap' })
    expect(net.applyNetAction(host, net.NET_OPP, { a: 'snap' })[0]).toMatchObject({ type: 'snap', hit: true, stripped: 'star-shield' })
    expect(f(host, net.NET_ME).held).toBeNull()
  })

  it('an older peer: unknown actions are ignored; hero items are never dealt to a rival without them', () => {
    const host = pvp()
    const future = JSON.parse('{"a":"blast2","charge":1}') as Parameters<typeof net.applyNetAction>[2]
    expect(net.applyNetAction(host, net.NET_OPP, future)).toEqual([])
    expect(net.NET_CAPS).toContain('heroes')
    expect(readCaps(['heroes', 'ar-only', 'bogus'])).toEqual(['heroes', 'ar-only'])
    expect(net.heroWeightsFor(['heroes'])).toBeNull()
    const old = net.heroWeightsFor(['ar-only'])
    expect(old && HERO_IDS.every((id) => old[id] === 0)).toBe(true)
    expect(net.heroWeightsFor(null)).not.toBeNull()
  })
})
