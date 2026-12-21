// Party (2–6 players in a circle): layout, every use mode seat-to-seat, FFA / teams,
// seat-frame netcode, turn-to-aim, joining rules and snapshot rates.

import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  anchorOf,
  attackAxis,
  castSpell,
  circleSeats,
  createGame,
  dodge,
  enemyOf,
  facingOf,
  getFighter,
  lateralOf,
  placements,
  predictCrossingAt,
  setTarget,
  shieldPlaneFor,
  slamLaneAt,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { NET_ME, NET_OPP, NetAction, keepLocalDodge, mirrorAction, mirrorEvent, mirrorState } from '@/lib/games/doodle-duel/netcode'
import {
  PartyMode,
  actionFromSeat,
  applySeatAction,
  applySeatHand,
  bearingOf,
  createPartyGame,
  dirFromSeat,
  dirToSeat,
  eventFromSeat,
  eventToSeat,
  eventsForSeat,
  idFromSeat,
  partyId,
  partyJoinCheck,
  partyStartFor,
  partyTeams,
  pickTargetByYaw,
  pointFromSeat,
  pointToSeat,
  seatFrame,
  seatOfId,
  snapshotHz,
  toSeatView,
  validPartyTeams,
} from '@/lib/games/doodle-duel/party'
import { Vec3, add, dist, dot, len, norm, rightOf, scale, sub, v3 } from '@/lib/games/doodle-duel/vec'
import { FUSIONS, WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

const PT = DUEL_CONFIG.party
const DG = DUEL_CONFIG.dodge
const DEG = Math.PI / 180

const cards = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, avatar: '🙂', glove: 'magic' }))

function party(n: number, mode: PartyMode = 'ffa', teams?: number[], gifts = false): GameState {
  const s = createPartyGame({ seed: 7, hazards: false, gifts, mode, players: cards(n), teams })
  step(s, COUNTDOWN_MS)
  return s
}

const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error(`no fighter ${id}`)
  return x
}
const seatF = (s: GameState, seat: number) => f(s, partyId(seat))

function run(s: GameState, ms: number, until?: (e: GameEvent) => boolean): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) {
    const ev = step(s, 16)
    out.push(...ev)
    if (until && ev.some(until)) break
  }
  return out
}

/** Seat `seat` draws `weaponId` (through its own view, as a guest would). */
function give(s: GameState, seat: number, weaponId: string, quality = 0.7): GameEvent[] {
  const x = seatF(s, seat)
  x.cards[0] = { weaponId, readyAt: 0 }
  x.drawReadyAt = 0
  return applySeatAction(s, seat, { a: 'cast', slot: 0, quality })
}

/** Seat `a` turns to `t` (a target id in a's view is the world id for anyone but itself). */
const aim = (s: GameState, a: number, t: number) => applySeatAction(s, a, { a: 'target', id: partyId(t) })

/** Velocity seat `a` would throw `weaponId` at seat `t` with, worked out in a's OWN view. */
function viewAim(s: GameState, a: number, t: number, weaponId: string): Vec3 {
  const view = toSeatView(s, a)
  const spec = getWeapon(weaponId).projectile
  return aimVelocity(f(view, NET_ME).hand, f(view, partyId(t)).body, spec?.speed ?? 20, spec?.gravity ?? 0)
}

const hitOn = (ev: GameEvent[], target: number, owner?: number) =>
  ev.some((e) => e.type === 'hit' && e.targetId === partyId(target) && (owner === undefined || e.ownerId === partyId(owner)) && e.damage > 0)
const anyHitOtherThan = (ev: GameEvent[], target: number) => ev.some((e) => e.type === 'hit' && e.targetId !== partyId(target) && e.ownerId !== e.targetId)

/** Pairs (attacker, target) to try for n seats: a few attackers × every other seat. */
function pairs(n: number): [number, number][] {
  const out: [number, number][] = []
  for (const a of [0, 1, n - 1]) for (let t = 0; t < n; t++) if (t !== a && !out.some(([x, y]) => x === a && y === t)) out.push([a, t])
  return out
}

/**
 * Put seat `who`'s hand (its shield) where a shot from `from`'s hand with velocity v
 * crosses 1.3 m in front of `who` along the line of attack — sent from who's own view.
 */
function shieldOnPath(s: GameState, who: number, from: number, v: Vec3, gravity: number) {
  const tgt = seatF(s, who)
  const src = seatF(s, from)
  const axis = attackAxis(src, tgt)
  const h0 = src.hand
  const t = (-1.3 - dot(sub(h0, tgt.body), axis)) / dot(v, axis)
  const p = v3(h0.x + v.x * t, h0.y + v.y * t - 0.5 * DUEL_CONFIG.world.gravity * gravity * t * t, h0.z + v.z * t)
  const fr = seatFrame(s, who)
  if (!fr) throw new Error('no frame')
  applySeatHand(s, who, pointToSeat(fr, p), v3())
}

// ── layout ────────────────────────────────────────────────────

describe('party layout: seats on a circle', () => {
  it('2 seats are exactly the pvp duel', () => {
    const duel = createGame({ seed: 1, hazardsEnabled: false, pvp: true }, [
      { id: 'a', name: 'A', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: false },
    ])
    const circ = createGame({ seed: 1, hazardsEnabled: false, pvp: true, circle: {} }, [
      { id: 'a', name: 'A', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: false },
    ])
    for (let i = 0; i < 2; i++) {
      expect(circ.fighters[i].body).toEqual(duel.fighters[i].body)
      expect(circ.fighters[i].forwardZ).toBe(duel.fighters[i].forwardZ)
      expect(circ.fighters[i].hand).toEqual(duel.fighters[i].hand)
      expect(circ.fighters[i].hitRadius).toBe(duel.fighters[i].hitRadius)
      expect(facingOf(circ.fighters[i])).toEqual(facingOf(duel.fighters[i]))
    }
    expect(circ.fighters[1].body.z).toBe(-DUEL_CONFIG.world.arenaLength)
  })

  it('a 1v1 in the circle plays out exactly like the duel', () => {
    const mk = (circle: boolean) => {
      const s = createGame({ seed: 3, hazardsEnabled: false, pvp: true, ...(circle ? { circle: {} } : {}) }, [
        { id: 'a', name: 'A', avatar: '', team: 0, isBot: false },
        { id: 'b', name: 'B', avatar: '', team: 1, isBot: false },
      ])
      step(s, COUNTDOWN_MS)
      return s
    }
    const duel = mk(false)
    const circ = mk(true)
    const log: string[][] = [[], []]
    ;[duel, circ].forEach((s, k) => {
      for (const [who, to, w] of [
        ['a', 'b', 'fireball'],
        ['b', 'a', 'durian'],
        ['a', 'b', 'dart'],
      ] as const) {
        const x = f(s, who)
        x.cards[0] = { weaponId: w, readyAt: 0 }
        x.drawReadyAt = 0
        castSpell(s, who, 0, 0.8)
        const spec = getWeapon(w).projectile!
        throwHeld(s, who, aimVelocity(x.hand, f(s, to).body, spec.speed, spec.gravity))
        log[k].push(...run(s, 1500).map((e) => `${e.type}:${'damage' in e ? e.damage : ''}`))
      }
    })
    expect(log[1]).toEqual(log[0])
    expect(circ.fighters.map((x) => x.hp)).toEqual(duel.fighters.map((x) => x.hp))
  })

  it.each([3, 4, 5, 6])('%i seats: evenly round the centre, facing it, at head height', (n) => {
    const s = party(n)
    const c = s.circle!
    expect(c.radius).toBe(PT.radiusBySeats[n])
    expect(c.centre).toEqual(v3(0, 0, -c.radius))
    s.fighters.forEach((x, i) => {
      expect(x.id).toBe(partyId(i))
      expect(Math.hypot(x.body.x - c.centre.x, x.body.z - c.centre.z)).toBeCloseTo(c.radius, 9)
      expect(x.body.y).toBe(DUEL_CONFIG.world.playerHead.y)
      expect(x.hitRadius).toBe(DUEL_CONFIG.world.pvpHitRadius)
      const F = facingOf(x)
      expect(len(F)).toBeCloseTo(1, 9)
      expect(dot(F, norm(sub(v3(c.centre.x, x.body.y, c.centre.z), x.body)))).toBeCloseTo(1, 9)
      // Lateral = the seat's own right-hand side.
      expect(lateralOf(x)).toEqual(rightOf(F))
      expect(x.forwardZ).toBeCloseTo(F.z, 12)
    })
    // Seat 0 is the local spot; neighbours are evenly spaced.
    expect(s.fighters[0].body).toEqual(v3(0, DUEL_CONFIG.world.playerHead.y, 0))
    expect(facingOf(s.fighters[0])).toEqual(v3(0, 0, -1))
    const chord = 2 * c.radius * Math.sin(Math.PI / n)
    for (let i = 0; i < n; i++) expect(dist(s.fighters[i].body, s.fighters[(i + 1) % n].body)).toBeCloseTo(chord, 9)
    // Clockwise seen from above: seat 1 stands on seat 0's left (−x).
    expect(s.fighters[1].body.x).toBeLessThan(0)
  })

  it('neighbours are never closer than ~5.5 m and the farthest is ≤ 11.2 m', () => {
    for (let n = 2; n <= 6; n++) {
      const seats = circleSeats(n)
      let lo = Infinity
      let hi = 0
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const d = dist(seats[i].pos, seats[j].pos)
        lo = Math.min(lo, d)
        hi = Math.max(hi, d)
      }
      expect(lo).toBeGreaterThan(5.5)
      expect(hi).toBeLessThanOrEqual(11.2 + 1e-9)
    }
  })

  it('ids map to seats', () => {
    expect(partyId(4)).toBe('p4')
    expect(seatOfId('p4')).toBe(4)
    expect(seatOfId('me')).toBeNull()
    expect(seatOfId('p12')).toBeNull()
  })
})

// ── every use mode, seat to seat ──────────────────────────────

describe('party: every way of attacking works between any two seats', () => {
  const ns = [3, 4, 5, 6]

  it.each(ns)('%i seats: thrown, shot, bow, blast and slash attacks hit the chosen seat (and only it)', (n) => {
    for (const [a, t] of pairs(n)) {
      for (const [weaponId, act] of [
        ['fireball', (v: Vec3): NetAction => ({ a: 'throw', velocity: v, power: 1 })],
        ['durian', (v: Vec3): NetAction => ({ a: 'throw', velocity: v, power: 1 })],
        ['water-gun', (v: Vec3): NetAction => ({ a: 'shot', velocity: v })],
        ['bow', (v: Vec3): NetAction => ({ a: 'bow', velocity: v, charge: 1 })],
        ['repulsor-glove', (v: Vec3): NetAction => ({ a: 'blast', velocity: v, charge: 1 })],
        ['claws', (v: Vec3): NetAction => ({ a: 'slash', velocities: [v, v, v] })],
      ] as const) {
        const s = party(n)
        aim(s, a, t)
        give(s, a, weaponId)
        expect(enemyOf(s, seatF(s, a))?.id).toBe(partyId(t))
        applySeatAction(s, a, act(viewAim(s, a, t, weaponId)))
        const ev = run(s, 2500, (e) => e.type === 'hit')
        if (!hitOn(ev, t, a)) throw new Error(`${n} seats: ${weaponId} from ${a} → ${t} missed`)
        expect(anyHitOtherThan(ev, t)).toBe(false)
      }
    }
  })

  it.each(ns)('%i seats: a hammer wave runs along the attacker→target line and hits; off its lane it misses', (n) => {
    for (const [a, t] of pairs(n)) {
      const s = party(n)
      aim(s, a, t)
      give(s, a, 'thunder-hammer')
      const view = toSeatView(s, a)
      const lane = slamLaneAt(view, NET_ME, f(view, partyId(t)).body)
      applySeatAction(s, a, { a: 'slam', laneX: lane })
      const wave = s.projectiles[0]
      // It travels along the line of attack.
      const axis = attackAxis(seatF(s, a), seatF(s, t))
      expect(dot(norm(wave.vel), axis)).toBeCloseTo(1, 9)
      const ev = run(s, 3000, (e) => e.type === 'hit' || e.type === 'miss')
      if (!hitOn(ev, t, a)) throw new Error(`slam ${a} → ${t} missed`)

      const s2 = party(n)
      aim(s2, a, t)
      give(s2, a, 'thunder-hammer')
      applySeatAction(s2, a, { a: 'slam', laneX: lane + 2.5 })
      const ev2 = run(s2, 3000, (e) => e.type === 'hit' || e.type === 'miss')
      expect(hitOn(ev2, t)).toBe(false)
      expect(ev2.some((e) => e.type === 'miss')).toBe(true)
    }
  })

  it.each(ns)('%i seats: a laser beam burns the chosen seat; a snap hits it', (n) => {
    for (const [a, t] of pairs(n)) {
      const s = party(n)
      aim(s, a, t)
      give(s, a, 'laser-glasses')
      const view = toSeatView(s, a)
      const me = f(view, NET_ME)
      applySeatAction(s, a, { a: 'beam', on: true, origin: me.hand, dir: sub(f(view, partyId(t)).body, me.hand) })
      const ev = run(s, 1200)
      expect(ev.some((e) => e.type === 'beam-hit' && e.targetId === partyId(t) && e.damage > 0)).toBe(true)

      const s2 = party(n)
      aim(s2, a, t)
      give(s2, a, 'six-gem-gauntlet')
      const ev2 = applySeatAction(s2, a, { a: 'snap' })
      expect(ev2.find((e) => e.type === 'snap')).toMatchObject({ targetId: partyId(t), hit: true })
      expect(hitOn(ev2, t, a)).toBe(true)
    }
  })

  it.each(ns)('%i seats: a summoned dragon hovers in front of its target and shoots it', (n) => {
    for (const [a, t] of pairs(n).slice(0, 3)) {
      const s = party(n)
      aim(s, a, t)
      give(s, a, 'paper-dragon')
      applySeatAction(s, a, { a: 'summon' })
      expect(s.creatures).toHaveLength(1)
      const ev = run(s, 6000, (e) => e.type === 'hit')
      const tgt = seatF(s, t)
      // In front of the target (towards the centre), not behind it.
      expect(dot(sub(s.creatures[0]?.pos ?? tgt.body, tgt.body), facingOf(tgt))).toBeGreaterThan(1.5)
      expect(ev.some((e) => e.type === 'hit' && e.targetId === partyId(t) && e.weaponId === 'paper-dragon')).toBe(true)
    }
  })

  it('eating works for any seat', () => {
    const s = party(5)
    seatF(s, 3).hp = 50
    give(s, 3, 'banh-mi')
    const ev = applySeatAction(s, 3, { a: 'eat' })
    expect(ev.some((e) => e.type === 'heal' && e.fighterId === 'p3' && e.amount > 0)).toBe(true)
  })

  it.each(ns)('%i seats: a shield held on the line of attack blocks; a fresh one reflects back to the sender; held aside it does nothing', (n) => {
    for (const [a, t] of pairs(n)) {
      const spec = getWeapon('dart').projectile!
      // Plain block (raised a while ago).
      const s = party(n)
      aim(s, a, t)
      give(s, t, 'star-shield')
      run(s, DUEL_CONFIG.shield.perfectWindowMs + 100)
      give(s, a, 'dart')
      const v = viewAim(s, a, t, 'dart')
      shieldOnPath(s, t, a, dirFromSeat(seatFrame(s, a)!, v), spec.gravity)
      applySeatAction(s, a, { a: 'throw', velocity: v, power: 1 })
      const ev = run(s, 1500, (e) => e.type === 'blocked' || e.type === 'hit')
      if (!ev.some((e) => e.type === 'blocked' && e.targetId === partyId(t))) throw new Error(`block ${a} → ${t} failed`)
      expect(hitOn(ev, t)).toBe(false)

      // Perfect block: raised just in time → reflected back at the sender.
      const s2 = party(n)
      aim(s2, a, t)
      give(s2, a, 'dart')
      give(s2, t, 'star-shield')
      const v2 = viewAim(s2, a, t, 'dart')
      shieldOnPath(s2, t, a, dirFromSeat(seatFrame(s2, a)!, v2), spec.gravity)
      applySeatAction(s2, a, { a: 'throw', velocity: v2, power: 1 })
      const ev2 = run(s2, 2500, (e) => e.type === 'hit')
      expect(ev2.some((e) => e.type === 'reflected' && e.targetId === partyId(t) && e.ownerId === partyId(a))).toBe(true)
      expect(hitOn(ev2, a, t)).toBe(true)

      // The same shield held the wrong way (behind, away from the attacker): the dart gets through.
      const s3 = party(n)
      aim(s3, a, t)
      give(s3, t, 'star-shield')
      give(s3, a, 'dart')
      const tg = seatF(s3, t)
      const away = scale(norm(sub(anchorOf(tg), anchorOf(seatF(s3, a)))), 1.3)
      applySeatHand(s3, t, pointToSeat(seatFrame(s3, t)!, add(tg.body, away)), v3())
      applySeatAction(s3, a, { a: 'throw', velocity: viewAim(s3, a, t, 'dart'), power: 1 })
      expect(hitOn(run(s3, 1500, (e) => e.type === 'hit'), t, a)).toBe(true)
    }
  })

  it('a low shield on the wave\'s line stops a hammer wave from any seat', () => {
    const n = 5
    for (const [a, t] of pairs(n)) {
      const s = party(n)
      aim(s, a, t)
      give(s, t, 'star-shield')
      run(s, 900)
      give(s, a, 'thunder-hammer')
      const tg = seatF(s, t)
      const toward = norm(sub(anchorOf(seatF(s, a)), anchorOf(tg)))
      const low = add(add(tg.body, scale(toward, 1.0)), v3(0, -0.6, 0))
      applySeatHand(s, t, pointToSeat(seatFrame(s, t)!, low), v3())
      const view = toSeatView(s, a)
      applySeatAction(s, a, { a: 'slam', laneX: slamLaneAt(view, NET_ME, f(view, partyId(t)).body) })
      const ev = run(s, 3000, (e) => e.type === 'blocked' || e.type === 'hit')
      expect(ev.some((e) => e.type === 'blocked' && e.targetId === partyId(t))).toBe(true)
    }
  })

  it.each(ns)('%i seats: a portal ring drops the attack on its sender from above', (n) => {
    for (const [a, t] of pairs(n).slice(0, 4)) {
      const s = party(n)
      aim(s, a, t)
      give(s, a, 'dart')
      give(s, t, 'portal-ring')
      const v = viewAim(s, a, t, 'dart')
      shieldOnPath(s, t, a, dirFromSeat(seatFrame(s, a)!, v), 0)
      applySeatAction(s, a, { a: 'throw', velocity: v, power: 1 })
      const ev = run(s, 2500, (e) => e.type === 'hit')
      const exit = ev.find((e) => e.type === 'portal-exit')
      expect(exit).toMatchObject({ targetId: partyId(a) })
      if (exit?.type === 'portal-exit') expect(Math.hypot(exit.pos.x - seatF(s, a).body.x, exit.pos.z - seatF(s, a).body.z)).toBeLessThan(0.6)
      expect(hitOn(ev, a, t)).toBe(true)
    }
  })

  it('boomerangs come home: the flying shield after a hit, the nón lá after a miss', () => {
    for (const [a, t] of pairs(6)) {
      const s = party(6)
      aim(s, a, t)
      give(s, a, 'boomerang-shield')
      applySeatAction(s, a, { a: 'throw', velocity: viewAim(s, a, t, 'boomerang-shield'), power: 1 })
      const ev = run(s, 2500, (e) => e.type === 'returned')
      expect(hitOn(ev, t, a)).toBe(true)
      expect(ev.some((e) => e.type === 'returned' && e.fighterId === partyId(a))).toBe(true)
      expect(seatF(s, a).held?.weaponId).toBe('boomerang-shield')
    }
    const s = party(4)
    aim(s, 2, 1)
    give(s, 2, 'non-la')
    applySeatAction(s, 2, { a: 'throw', velocity: v3(0, -6, -1), power: 1 })
    const ev = run(s, 1500, (e) => e.type === 'returned')
    expect(ev.some((e) => e.type === 'returned' && e.fighterId === 'p2')).toBe(true)
  })

  it('fireworks burst around the chosen seat (sparks hit only it)', () => {
    const s = party(6)
    aim(s, 4, 1)
    give(s, 4, 'fireworks')
    applySeatAction(s, 4, { a: 'throw', velocity: viewAim(s, 4, 1, 'fireworks'), power: 1 })
    const ev = run(s, 2500)
    expect(ev.some((e) => e.type === 'burst')).toBe(true)
    expect(hitOn(ev, 1, 4)).toBe(true)
    expect(anyHitOtherThan(ev, 1)).toBe(false)
  })
})

// ── side-steps ────────────────────────────────────────────────

describe('party: side-steps go sideways relative to the seat', () => {
  it.each([3, 4, 5, 6])('%i seats: +1 steps to the seat\'s right, in the world and on its own screen', (n) => {
    for (let k = 0; k < n; k++) {
      const s = party(n)
      const x = seatF(s, k)
      const start = { ...x.body }
      const R = rightOf(facingOf(x))
      applySeatAction(s, k, { a: 'dodge', dir: 1 })
      run(s, DG.leanMs + DG.moveMs + 50)
      const moved = sub(x.body, start)
      expect(dot(moved, R)).toBeCloseTo(DG.distance, 6)
      expect(dot(moved, facingOf(x))).toBeCloseTo(0, 9)
      expect(f(toSeatView(s, k), NET_ME).body.x).toBeCloseTo(DG.distance, 6)
    }
  })

  it('a shot aimed where the seat stood flies past a dodge and counts as dodged', () => {
    const s = party(6)
    aim(s, 0, 2)
    give(s, 0, 'durian')
    applySeatAction(s, 0, { a: 'throw', velocity: viewAim(s, 0, 2, 'durian'), power: 1 })
    applySeatAction(s, 2, { a: 'dodge', dir: -1 })
    const ev = run(s, 2500, (e) => e.type === 'miss' || e.type === 'hit')
    expect(hitOn(ev, 2)).toBe(false)
    expect(ev.some((e) => e.type === 'dodged' && e.fighterId === 'p2')).toBe(true)
  })

  it('the guest\'s predicted side-step survives a snapshot in its seat view', () => {
    const s = party(4)
    const prev = toSeatView(s, 3)
    // Predict locally in the view…
    expect(dodge(prev, NET_ME, 1)).toEqual([{ type: 'dodge', fighterId: NET_ME, dir: 1 }])
    run(prev, 100)
    // …the host hasn't got it yet.
    run(s, 100)
    const next = toSeatView(s, 3)
    keepLocalDodge(next, prev, NET_ME)
    expect(f(next, NET_ME).body.x).toBeCloseTo(f(prev, NET_ME).body.x, 9)
    expect(f(next, NET_ME).body.x).toBeGreaterThan(0)
  })
})

// ── FFA / teams ───────────────────────────────────────────────

/** KO `victim` with a snap from `by` (hp set to 1 first). */
function ko(s: GameState, by: number, victim: number): GameEvent[] {
  seatF(s, victim).hp = 1
  aim(s, by, victim)
  give(s, by, 'six-gem-gauntlet')
  return applySeatAction(s, by, { a: 'snap' })
}

describe('party rules: free-for-all and two teams', () => {
  it('team lists', () => {
    expect(partyTeams('ffa', 4)).toEqual([0, 1, 2, 3])
    expect(partyTeams('teams', 5)).toEqual([0, 1, 0, 1, 0])
    expect(partyTeams('teams', 4, [0, 0, 1, 1])).toEqual([0, 0, 1, 1])
    expect(partyTeams('teams', 4, [0, 0, 0, 0])).toEqual([0, 1, 0, 1])
    expect(validPartyTeams([0, 2, 1], 3)).toBe(false)
    expect(partyStartFor(2, 'teams', cards(4), [1, 1, 0, 0])).toMatchObject({ you: 2, mode: 'teams', teams: [1, 1, 0, 0], rules: { arOnly: true } })
  })

  it('FFA: last one standing wins; eliminations come with places; dead fighters stay and can\'t act', () => {
    const s = party(4)
    const e1 = ko(s, 0, 1)
    expect(e1).toEqual(expect.arrayContaining([{ type: 'ko', fighterId: 'p1' }, { type: 'eliminated', fighterId: 'p1', place: 4 }]))
    expect(s.phase).toBe('fight')
    expect(s.fighters).toHaveLength(4)
    // The dead one spectates: can't draw, throw or dodge.
    seatF(s, 1).cards[0] = { weaponId: 'dart', readyAt: 0 }
    expect(applySeatAction(s, 1, { a: 'cast', slot: 0, quality: 0.9 })).toEqual([])
    expect(applySeatAction(s, 1, { a: 'dodge', dir: 1 })).toEqual([])
    run(s, 100)
    expect(ko(s, 0, 3)).toEqual(expect.arrayContaining([{ type: 'eliminated', fighterId: 'p3', place: 3 }]))
    run(s, 100)
    const last = ko(s, 0, 2)
    expect(last).toEqual(expect.arrayContaining([{ type: 'eliminated', fighterId: 'p2', place: 2 }, { type: 'game-over', winnerTeam: 0 }]))
    expect(placements(s).map((p) => [p.fighterId, p.place])).toEqual([
      ['p0', 1],
      ['p2', 2],
      ['p3', 3],
      ['p1', 4],
    ])
  })

  it('teams: teammates can\'t be targeted; the match ends when one team is wiped out', () => {
    const s = party(4, 'teams', [0, 1, 0, 1])
    // p0 and p2 are teammates.
    expect(setTarget(s, 'p0', 'p2')).toEqual([])
    expect(applySeatAction(s, 0, { a: 'target', id: 'p2' })).toEqual([])
    expect(enemyOf(s, seatF(s, 0))?.team).toBe(1)
    ko(s, 0, 1)
    expect(s.phase).toBe('fight')
    run(s, 100)
    ko(s, 2, 3)
    expect(s.phase).toBe('over')
    expect(s.winnerTeam).toBe(0)
    expect(placements(s).slice(0, 2).every((p) => p.team === 0)).toBe(true)
  })

  it('teams: firework sparks hurt only the targeted enemy, never the thrower\'s teammates', () => {
    const s = party(6, 'teams', [0, 1, 0, 1, 0, 1])
    aim(s, 0, 3)
    give(s, 0, 'fireworks')
    applySeatAction(s, 0, { a: 'throw', velocity: viewAim(s, 0, 3, 'fireworks'), power: 1 })
    const ev = run(s, 2500)
    const hurt = new Set(ev.filter((e) => e.type === 'hit' && e.damage > 0).map((e) => (e.type === 'hit' ? e.targetId : '')))
    expect(Array.from(hurt)).toEqual(['p3'])
    for (const x of s.fighters) if (x.team === 0) expect(x.hp).toBe(x.maxHp)
  })

  it('when your target goes down you turn to the nearest opponent in front of you', () => {
    const s = party(5)
    aim(s, 3, 1)
    const ev = ko(s, 0, 1)
    const turned = ev.find((e) => e.type === 'target' && e.fighterId === 'p3')
    expect(turned).toBeDefined()
    const now = seatF(s, 3).targetId
    expect(now && now !== 'p1' && now !== 'p3').toBeTruthy()
    // One of the nearest living opponents of p3 (its neighbours p2 / p4).
    const me = seatF(s, 3)
    const others = s.fighters.filter((x) => x.id !== 'p3' && x.hp > 0)
    const best = Math.min(...others.map((x) => dist(x.body, me.body)))
    expect(dist(f(s, now as string).body, me.body)).toBeCloseTo(best, 6)
  })

  it('a creature whose target went down goes after its owner\'s next opponent', () => {
    const s = party(4)
    aim(s, 0, 2)
    give(s, 0, 'paper-dragon')
    applySeatAction(s, 0, { a: 'summon' })
    ko(s, 1, 2)
    const ev = run(s, 200)
    expect(ev.some((e) => e.type === 'creature-down')).toBe(false)
    expect(s.creatures[0].targetId).not.toBe('p2')
  })

  it('the gift floats near the centre of the circle', () => {
    const s = party(6, 'ffa', undefined, true)
    const ev = run(s, DUEL_CONFIG.gifts.firstMs + 500)
    const g = ev.find((e) => e.type === 'gift-spawn')
    expect(g).toBeDefined()
    if (g?.type === 'gift-spawn') {
      const c = s.circle!.centre
      const r = Math.hypot(g.pos.x - c.x, g.pos.z - c.z)
      expect(r).toBeGreaterThanOrEqual(PT.giftOffset[0] - 1e-9)
      expect(r).toBeLessThanOrEqual(PT.giftOffset[1] + 1e-9)
    }
  })

  it('wind pushes along the world axis, whatever seat throws', () => {
    const s = party(4)
    s.hazard = { id: 'wind', startedAt: s.time, endsAt: s.time + 10000 }
    s.windDir = 1
    aim(s, 1, 3)
    give(s, 1, 'dart')
    applySeatAction(s, 1, { a: 'throw', velocity: viewAim(s, 1, 3, 'dart'), power: 1 })
    const vx = s.projectiles[0].vel.x
    step(s, 16)
    expect(s.projectiles[0].vel.x).toBeGreaterThan(vx)
  })
})

// ── seat-frame netcode ────────────────────────────────────────

const round = (x: unknown) => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 || 0 : v)))

describe('party netcode: each phone sees itself at the camera spot', () => {
  it.each([2, 3, 4, 5, 6])('%i seats: every seat view puts "me" at z = 0 looking down -z, team 0, first', (n) => {
    const s = party(n, n > 3 ? 'teams' : 'ffa')
    for (let k = 0; k < n; k++) {
      const v = toSeatView(s, k)
      const me = v.fighters[0]
      expect(me.id).toBe(NET_ME)
      expect(me.name).toBe(`P${k}`)
      expect(me.team).toBe(0)
      expect(me.body.x).toBeCloseTo(0, 9)
      expect(me.body.z).toBeCloseTo(0, 9)
      expect(facingOf(me).x).toBeCloseTo(0, 9)
      expect(facingOf(me).z).toBeCloseTo(-1, 9)
      expect(me.forwardZ).toBeCloseTo(-1, 9)
      expect(lateralOf(me).x).toBeCloseTo(1, 9)
      // Others keep their world ids, clockwise from me.
      expect(v.fighters.slice(1).map((x) => x.id)).toEqual(Array.from({ length: n - 1 }, (_, i) => partyId((k + 1 + i) % n)))
      // Distances are kept.
      for (let j = 0; j < n; j++) {
        const id = j === k ? NET_ME : partyId(j)
        expect(dist(f(v, id).body, me.body)).toBeCloseTo(dist(seatF(s, j).body, seatF(s, k).body), 9)
      }
      // Team swap keeps who is with whom.
      for (let j = 0; j < n; j++) {
        const id = j === k ? NET_ME : partyId(j)
        expect(f(v, id).team === me.team).toBe(seatF(s, j).team === seatF(s, k).team)
      }
    }
  })

  it('points and directions go there and back', () => {
    const s = party(5)
    const fr = seatFrame(s, 3)!
    const p = v3(1.2, 0.7, -3.3)
    expect(round(pointFromSeat(fr, pointToSeat(fr, p)))).toEqual(round(p))
    expect(round(dirFromSeat(fr, dirToSeat(fr, p)))).toEqual(round(p))
    expect(idFromSeat(fr, NET_ME)).toBe('p3')
    expect(idFromSeat(fr, 'p1')).toBe('p1')
  })

  it('the pvp duel\'s frames are exactly the mirror', () => {
    const s = createGame({ seed: 11, hazardsEnabled: false, pvp: true }, [
      { id: NET_ME, name: 'Host', avatar: '', team: 0, isBot: false },
      { id: NET_OPP, name: 'Guest', avatar: '', team: 1, isBot: false },
    ])
    step(s, COUNTDOWN_MS)
    expect(toSeatView(s, 1)).toEqual(mirrorState(s))
    expect(toSeatView(s, 0)).toEqual(JSON.parse(JSON.stringify(s)))
    const e: GameEvent = { type: 'hit', targetId: NET_ME, ownerId: NET_OPP, weaponId: 'dart', damage: 5, status: null, pos: v3(1, 2, -1) }
    expect(eventsForSeat([e], s, 1)).toEqual([mirrorEvent(e)])
    const act: NetAction = { a: 'slam', laneX: 0.8 }
    expect(actionFromSeat(seatFrame(s, 1)!, act)).toEqual(mirrorAction(act))
    const dodge: NetAction = { a: 'dodge', dir: 1 }
    expect(actionFromSeat(seatFrame(s, 1)!, dodge)).toEqual(mirrorAction(dodge))
  })

  it('events are renamed and turned for each seat; creature-fire stays local', () => {
    const s = party(4)
    const fr = seatFrame(s, 2)!
    const pos = seatF(s, 0).body
    const hit: GameEvent = { type: 'hit', targetId: 'p0', ownerId: 'p2', weaponId: 'dart', damage: 5, status: null, pos }
    const [mine] = eventsForSeat([hit, { type: 'creature-fire', creatureId: 1 }], s, 2)
    expect(mine).toMatchObject({ targetId: 'p0', ownerId: NET_ME })
    if (mine.type === 'hit') expect(round(mine.pos)).toEqual(round(toSeatView(s, 2).fighters.find((x) => x.id === 'p0')!.body))
    expect(round(eventFromSeat(fr, eventToSeat(fr, hit)))).toEqual(round(hit))
    expect(eventToSeat(fr, { type: 'game-over', winnerTeam: 2 })).toEqual({ type: 'game-over', winnerTeam: 0 })
    expect(eventToSeat(fr, { type: 'game-over', winnerTeam: 0 })).toEqual({ type: 'game-over', winnerTeam: 2 })
    expect(eventToSeat(fr, { type: 'dodge', fighterId: 'p2', dir: 1 })).toEqual({ type: 'dodge', fighterId: NET_ME, dir: 1 })
  })

  it('a guest\'s hand reaches the host in world coordinates', () => {
    const s = party(6)
    const fr = seatFrame(s, 4)!
    const viewHand = v3(0.2, 1.3, -1.3)
    applySeatHand(s, 4, viewHand, v3(0, 0, -2))
    expect(round(seatF(s, 4).hand)).toEqual(round(pointFromSeat(fr, viewHand)))
    // …which is 1.3 m in front of that seat.
    expect(dot(sub(seatF(s, 4).hand, seatF(s, 4).body), facingOf(seatF(s, 4)))).toBeCloseTo(1.3, 9)
    expect(dot(seatF(s, 4).handVel, facingOf(seatF(s, 4)))).toBeCloseTo(2, 9)
  })

  it('the host seat\'s view needs no turn at all (same numbers, just ids)', () => {
    const s = party(6)
    const v = toSeatView(s, 0)
    expect(v.fighters[0].body).toEqual(s.fighters[0].body)
    expect(v.fighters[2].body).toEqual(s.fighters[2].body)
    expect(v.fighters[0].id).toBe(NET_ME)
  })
})

// ── turn-to-aim ───────────────────────────────────────────────

describe('party: turn the phone to choose who to attack', () => {
  it('bearings from seat 0 of six: +60°, +30°, 0, -30°, -60° (left is positive)', () => {
    const v = toSeatView(party(6), 0)
    const b = [1, 2, 3, 4, 5].map((i) => (bearingOf(v, partyId(i)) ?? NaN) / DEG)
    ;[60, 30, 0, -30, -60].forEach((want, i) => expect(b[i]).toBeCloseTo(want, 6))
    expect(bearingOf(v, NET_ME)).toBeNull()
  })

  it('the same bearings from any seat, in its own view', () => {
    const s = party(6)
    const v = toSeatView(s, 4)
    expect((bearingOf(v, 'p5') ?? NaN) / DEG).toBeCloseTo(60, 6)
    expect((bearingOf(v, 'p1') ?? NaN) / DEG).toBeCloseTo(0, 6)
  })

  it('picks who the phone looks at, with hysteresis, and nobody outside the cone', () => {
    const v = toSeatView(party(6), 0)
    expect(pickTargetByYaw(v, 0, null)).toBe('p3')
    expect(pickTargetByYaw(v, 25 * DEG, null)).toBe('p2')
    expect(pickTargetByYaw(v, -55 * DEG, null)).toBe('p5')
    // Hysteresis: at 17° p2 is nearer (13° vs 17°) but not by the 6° margin.
    expect(pickTargetByYaw(v, 17 * DEG, 'p3')).toBe('p3')
    expect(pickTargetByYaw(v, 21 * DEG, 'p3')).toBe('p2')
    // Way past the last seat: nobody.
    expect(pickTargetByYaw(v, 100 * DEG, null)).toBeNull()
    expect(pickTargetByYaw(v, 110 * DEG, 'p1')).toBeNull()
  })

  it('skips teammates and the fallen', () => {
    const s = party(6, 'teams', [0, 1, 0, 1, 0, 1])
    seatF(s, 3).hp = 0
    const v = toSeatView(s, 0)
    // Straight ahead is p3 (down); p2/p4 are teammates → the nearest live enemy in the cone is none at 0°±35°…
    expect(pickTargetByYaw(v, 0, null)).toBeNull()
    expect(pickTargetByYaw(v, 50 * DEG, null)).toBe('p1')
    expect(pickTargetByYaw(v, -50 * DEG, null)).toBe('p5')
  })
})

// ── joining & rates ───────────────────────────────────────────

describe('party room: who may join, how often the host sends', () => {
  const room = { players: 1, maxPlayers: 6, started: false, legacy: false }
  it('party builds join until the room is full; an older build only makes a 1v1', () => {
    expect(partyJoinCheck({ v: 1, caps: ['party'] }, room)).toEqual({ ok: true, legacy: false })
    expect(partyJoinCheck({ v: 1, caps: ['party'] }, { ...room, players: 6 })).toEqual({ ok: false, reason: 'full' })
    expect(partyJoinCheck({ v: 1, caps: ['ar-only', 'heroes'] }, room)).toEqual({ ok: true, legacy: true })
    expect(partyJoinCheck({ v: 1 }, { ...room, players: 3 })).toEqual({ ok: false, reason: 'needs-update' })
    expect(partyJoinCheck({ v: 1, caps: ['party'] }, { ...room, players: 2, legacy: true })).toEqual({ ok: false, reason: 'full' })
    expect(partyJoinCheck({ v: 1, caps: ['party'] }, { ...room, started: true })).toEqual({ ok: false, reason: 'started' })
    expect(partyJoinCheck({ v: 99, caps: ['party'] }, room)).toEqual({ ok: false, reason: 'version' })
  })

  it('snapshot rates ease off with more guests, and the relay stays within its budget', () => {
    for (const link of ['direct', 'relay'] as const) {
      for (let g = 2; g <= 5; g++) expect(snapshotHz(link, g)).toBeLessThanOrEqual(snapshotHz(link, g - 1))
    }
    for (let g = 1; g <= 5; g++) {
      expect(snapshotHz('relay', g)).toBeLessThan(snapshotHz('direct', g))
      expect(snapshotHz('relay', g)).toBeLessThanOrEqual(7)
      expect(snapshotHz('relay', g)).toBeGreaterThanOrEqual(3)
    }
    expect(snapshotHz('direct', 1)).toBe(20)
    expect(snapshotHz('relay', 1)).toBe(7)
    expect(snapshotHz('relay', 99)).toBe(snapshotHz('relay', 5))
  })
})

// ── the whole catalogue ───────────────────────────────────────

describe('party: every attacking item in the catalogue reaches a seat across the circle', () => {
  const attacks = [...WEAPONS, ...FUSIONS].filter((w) => (w.category === 'attack' || w.category === 'summon') && !w.creature?.guardHeal)

  /** Use the held item the way a player would, aimed (in the attacker's own view) at seat t. */
  function use(s: GameState, a: number, t: number, weaponId: string) {
    const w = getWeapon(weaponId)
    const view = toSeatView(s, a)
    const me = f(view, NET_ME)
    const to = f(view, partyId(t)).body
    const v = w.projectile ? aimVelocity(me.hand, to, w.projectile.speed, w.projectile.gravity) : v3()
    const acts: Record<string, NetAction> = {
      throw: { a: 'throw', velocity: v, power: 1 },
      gun: { a: 'shot', velocity: v },
      bow: { a: 'bow', velocity: v, charge: 1 },
      blast: { a: 'blast', velocity: v, charge: 1 },
      slash: { a: 'slash', velocities: [v, v, v] },
      slam: { a: 'slam', laneX: slamLaneAt(view, NET_ME, to) },
      beam: { a: 'beam', on: true, origin: me.hand, dir: sub(to, me.hand) },
      snap: { a: 'snap' },
      summon: { a: 'summon' },
    }
    const act = acts[w.use]
    if (!act) throw new Error(`no use for ${w.use}`)
    return applySeatAction(s, a, act)
  }

  it.each(attacks.map((w) => w.id))('%s: from seat 1 to seat 4 of six', (id) => {
    const s = party(6)
    aim(s, 1, 4)
    give(s, 1, id, 0.8)
    const ev = [...use(s, 1, 4, id), ...run(s, 8000, (e) => (e.type === 'hit' || e.type === 'beam-hit') && e.targetId === 'p4')]
    const target = seatF(s, 4)
    const chaos = ev.some((e) => e.type === 'chicken')
    if (!chaos) expect(target.hp).toBeLessThan(target.maxHp)
    // Nobody else was hurt by it (the chicken may peck its own thrower).
    for (const x of s.fighters) if (x.id !== 'p4' && !(chaos && x.id === 'p1')) expect(x.hp).toBe(x.maxHp)
  })
})

describe('party: a guard creature sits in front of its own seat', () => {
  it.each([0, 2, 5])('seat %i of six: the lucky cat guards and heals its owner', (k) => {
    const s = party(6)
    const owner = seatF(s, k)
    owner.hp = 60
    give(s, k, 'lucky-cat')
    applySeatAction(s, k, { a: 'summon' })
    const ev = run(s, 4000)
    const cat = s.creatures[0]
    const off = sub(cat.pos, owner.body)
    expect(dot(off, facingOf(owner))).toBeCloseTo(DUEL_CONFIG.creatures.guardAhead, 1)
    expect(Math.abs(dot(off, lateralOf(owner)))).toBeCloseTo(DUEL_CONFIG.creatures.guardSide, 1)
    expect(ev.some((e) => e.type === 'heal' && e.fighterId === owner.id && e.amount > 0)).toBe(true)
  })
})

describe('party: helpers for the shield ring and the slam lane', () => {
  it('the shield plane sits across the line of attack, in front of the target, and the shot crosses it there', () => {
    const s = party(6)
    aim(s, 5, 2)
    give(s, 5, 'dart')
    applySeatAction(s, 5, { a: 'throw', velocity: viewAim(s, 5, 2, 'dart'), power: 1 })
    // Seen from the target's own seat.
    const view = toSeatView(s, 2)
    const p = view.projectiles[0]
    const plane = shieldPlaneFor(view, p)!
    const me = f(view, NET_ME)
    expect(dist(plane.point, me.body)).toBeCloseTo(DUEL_CONFIG.shield.holdDistance, 9)
    expect(dot(plane.normal, norm(sub(me.body, f(view, 'p5').body)))).toBeCloseTo(1, 2)
    const cross = predictCrossingAt(p, plane.point, plane.normal)!
    expect(cross.t).toBeGreaterThan(0)
    expect(dist(cross.pos, plane.point)).toBeLessThan(0.3)
  })

  it('in the duel the slam lane is just the x of the point', () => {
    const s = createGame({ seed: 2, hazardsEnabled: false }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    expect(slamLaneAt(s, 'p', v3(0.7, 0, -9))).toBe(0.7)
    expect(slamLaneAt(s, 'b', v3(-0.4, 0, 0))).toBe(-0.4)
  })
})
