import { BotBrain } from '@/lib/games/doodle-duel/bot'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  COUNTDOWN_MS,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  enemyOf,
  FighterSpec,
  getFighter,
  opponentsOf,
  setTarget,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { NET_ME, NET_OPP, applyNetAction, mirrorAction, mirrorState } from '@/lib/games/doodle-duel/netcode'
import {
  AimView,
  aimTargetFor,
  botPickTarget,
  hasSeveralOpponents,
  offCentreAngle,
  pickAimTarget,
  targetChips,
  targetHint,
} from '@/lib/games/doodle-duel/targeting'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const L = DUEL_CONFIG.world.arenaLength
const GAP = DUEL_CONFIG.world.lineupSpacing
const MARGIN = (DUEL_CONFIG.targeting.switchMarginDeg * Math.PI) / 180
const EYE = v3(0, 1.6, 0)

const spec = (id: string, team: number, extra: Partial<FighterSpec> = {}): FighterSpec => ({ id, name: id, avatar: '🎃', team, isBot: true, ...extra })

/** Player + `n` opponents (ids o1…on), already fighting. */
function crowd(n: number): GameState {
  const s = createGame({ seed: 5, hazardsEnabled: false }, [spec('me', 0, { isBot: false }), ...Array.from({ length: n }, (_, i) => spec(`o${i + 1}`, 1))])
  step(s, COUNTDOWN_MS)
  return s
}

const f = (s: GameState, id: string) => {
  const x = getFighter(s, id)
  if (!x) throw new Error(`no fighter ${id}`)
  return x
}

/** The camera turned to look straight at x on the far line (yaw > 0 = turned left). */
const lookAtX = (x: number): AimView => ({ pos: EYE, yaw: Math.atan2(-x, L) })

describe('doodle-duel targeting: line-up', () => {
  it('one opponent stands dead centre, exactly as before', () => {
    const s = crowd(1)
    expect(f(s, 'o1').body.x).toBe(0)
    expect(f(s, 'o1').body.z).toBe(-L)
  })

  it('several opponents stand side by side, centred, lineupSpacing apart', () => {
    const s = crowd(3)
    expect(['o1', 'o2', 'o3'].map((id) => f(s, id).body.x)).toEqual([-GAP, 0, GAP])
    const two = crowd(2)
    expect(f(two, 'o1').body.x).toBeCloseTo(-GAP / 2)
    expect(f(two, 'o2').body.x).toBeCloseTo(GAP / 2)
  })
})

describe('doodle-duel targeting: engine (enemyOf / setTarget)', () => {
  it('one opponent: that opponent, no choice needed', () => {
    const s = crowd(1)
    expect(enemyOf(s, f(s, 'me'))?.id).toBe('o1')
    expect(hasSeveralOpponents(s, f(s, 'me'))).toBe(false)
  })

  it('with no choice, the nearest living opponent is attacked', () => {
    const s = crowd(3)
    expect(enemyOf(s, f(s, 'me'))?.id).toBe('o2')
  })

  it('setTarget picks a living opponent and emits an event', () => {
    const s = crowd(3)
    expect(setTarget(s, 'me', 'o3')).toEqual([{ type: 'target', fighterId: 'me', targetId: 'o3' }])
    expect(f(s, 'me').targetId).toBe('o3')
    expect(enemyOf(s, f(s, 'me'))?.id).toBe('o3')
    // Same target again: nothing new.
    expect(setTarget(s, 'me', 'o3')).toEqual([])
  })

  it('setTarget refuses allies, yourself, the dead and unknown ids', () => {
    const s = createGame({ seed: 1, hazardsEnabled: false }, [spec('me', 0), spec('o1', 1), spec('o2', 1), spec('pal', 0)])
    step(s, COUNTDOWN_MS)
    f(s, 'o1').hp = 0
    for (const bad of ['pal', 'me', 'o1', 'ghost']) {
      expect(setTarget(s, 'me', bad)).toEqual([])
      expect(f(s, 'me').targetId ?? null).toBeNull()
    }
    expect(setTarget(s, 'me', 'o2')).toHaveLength(1)
    expect(setTarget(s, 'me', null)).toEqual([])
    expect(f(s, 'me').targetId).toBeNull()
  })

  it('a chosen target that dies falls back to the nearest living opponent', () => {
    const s = crowd(3)
    setTarget(s, 'me', 'o1')
    f(s, 'o1').hp = 0
    expect(enemyOf(s, f(s, 'me'))?.id).toBe('o2')
    f(s, 'o2').hp = 0
    expect(enemyOf(s, f(s, 'me'))?.id).toBe('o3')
    expect(opponentsOf(s, f(s, 'me')).map((o) => o.id)).toEqual(['o3'])
  })

  it('a stale ally id in state is ignored (validated on every read)', () => {
    const s = createGame({ seed: 1, hazardsEnabled: false }, [spec('me', 0), spec('o1', 1), spec('pal', 0)])
    f(s, 'me').targetId = 'pal'
    expect(enemyOf(s, f(s, 'me'))?.id).toBe('o1')
  })

  it('a thrown weapon flies at the chosen target', () => {
    const s = crowd(3)
    setTarget(s, 'me', 'o3')
    const me = f(s, 'me')
    me.cards[0] = { weaponId: 'fireball', readyAt: 0 }
    me.drawReadyAt = 0
    castSpell(s, 'me', 0, 0.8)
    const p = getWeapon('fireball').projectile
    if (!p) throw new Error('fireball flies')
    const ev = throwHeld(s, 'me', aimVelocity(me.hand, f(s, 'o3').body, p.speed, p.gravity))
    expect(ev[0]?.type).toBe('launch')
    expect(s.projectiles[s.projectiles.length - 1].targetId).toBe('o3')
  })

  it('the state stays serialisable with a target chosen', () => {
    const s = crowd(2)
    setTarget(s, 'me', 'o1')
    expect(JSON.parse(JSON.stringify(s))).toEqual(s)
  })
})

describe('doodle-duel targeting: aim (centre of view + hysteresis)', () => {
  const cands = [
    { id: 'L', pos: v3(-GAP, 1.35, -L) },
    { id: 'M', pos: v3(0, 1.35, -L) },
    { id: 'R', pos: v3(GAP, 1.35, -L) },
  ]

  it('off-centre angle: 0 straight ahead, symmetric left/right, follows the camera yaw', () => {
    expect(offCentreAngle({ pos: EYE, yaw: 0 }, v3(0, 1, -L))).toBeCloseTo(0)
    const a = offCentreAngle({ pos: EYE, yaw: 0 }, v3(-GAP, 1, -L))
    expect(a).toBeCloseTo(Math.atan2(GAP, L))
    expect(offCentreAngle({ pos: EYE, yaw: 0 }, v3(GAP, 1, -L))).toBeCloseTo(a)
    // Turned left (yaw > 0) to face the left one.
    expect(offCentreAngle(lookAtX(-GAP), v3(-GAP, 1, -L))).toBeCloseTo(0)
    // Behind you is π away.
    expect(offCentreAngle({ pos: EYE, yaw: 0 }, v3(0, 1, 5))).toBeCloseTo(Math.PI)
  })

  it('picks the opponent nearest the centre of the view', () => {
    expect(pickAimTarget(cands, { pos: EYE, yaw: 0 }, null)).toBe('M')
    expect(pickAimTarget(cands, lookAtX(-GAP), null)).toBe('L')
    expect(pickAimTarget(cands, lookAtX(GAP), null)).toBe('R')
  })

  it('hysteresis: keeps the current target until another is clearly closer to the centre', () => {
    const half = Math.atan2(GAP, L) / 2
    // Just past halfway towards R: R is nearer, but not by the margin → stay on M.
    expect(pickAimTarget(cands, { pos: EYE, yaw: -(half + MARGIN / 4) }, 'M')).toBe('M')
    // Far enough past halfway → switch to R.
    expect(pickAimTarget(cands, { pos: EYE, yaw: -(half + MARGIN) }, 'M')).toBe('R')
    // …and coming back, R holds until M is clearly better.
    expect(pickAimTarget(cands, { pos: EYE, yaw: -(half - MARGIN / 4) }, 'R')).toBe('R')
    expect(pickAimTarget(cands, { pos: EYE, yaw: -(half - MARGIN) }, 'R')).toBe('M')
  })

  it('a tiny wobble around the midpoint never flickers', () => {
    const half = Math.atan2(GAP, L) / 2
    let cur: string | null = 'M'
    const seen = new Set<string>()
    for (let i = 0; i < 60; i++) {
      cur = pickAimTarget(cands, { pos: EYE, yaw: -half + Math.sin(i) * MARGIN * 0.4 }, cur)
      if (cur) seen.add(cur)
    }
    expect(Array.from(seen)).toEqual(['M'])
  })

  it('a current target that is gone (dead / not a candidate) is replaced by the centre-most', () => {
    expect(pickAimTarget(cands, lookAtX(GAP), 'ghost')).toBe('R')
    expect(pickAimTarget([cands[0]], { pos: EYE, yaw: 0 }, 'M')).toBe('L')
    expect(pickAimTarget([], { pos: EYE, yaw: 0 }, 'M')).toBeNull()
  })

  it('aimTargetFor: only asks for a change, never with one opponent, not while a chip tap holds', () => {
    const s = crowd(3)
    const me = f(s, 'me')
    // Default (nearest) is the middle one; looking at the middle changes nothing.
    expect(aimTargetFor(s, me, lookAtX(0), { now: 0, manualUntil: 0 })).toBeNull()
    expect(aimTargetFor(s, me, lookAtX(GAP), { now: 0, manualUntil: 0 })).toBe('o3')
    expect(aimTargetFor(s, me, lookAtX(GAP), { now: 100, manualUntil: 200 })).toBeNull()
    // Dead opponents are never aimed at.
    f(s, 'o3').hp = 0
    expect(aimTargetFor(s, me, lookAtX(GAP), { now: 0, manualUntil: 0 })).toBeNull()
    const one = crowd(1)
    expect(aimTargetFor(one, f(one, 'me'), lookAtX(GAP), { now: 0, manualUntil: 0 })).toBeNull()
  })
})

describe('doodle-duel targeting: bots', () => {
  it('bots go for the weakest opponent (share of HP), then the nearest; nothing to pick with one', () => {
    const s = createGame({ seed: 2, hazardsEnabled: false }, [spec('p1', 0), spec('bot', 1), spec('p2', 0)])
    step(s, COUNTDOWN_MS)
    const bot = f(s, 'bot')
    // Equal health: the nearer one (p2 stands on the bot's side of the arena).
    expect(botPickTarget(s, bot)).toBe('p2')
    f(s, 'p1').hp = 40
    expect(botPickTarget(s, bot)).toBe('p1')
    f(s, 'p1').hp = 0
    expect(botPickTarget(s, bot)).toBeNull()
  })

  it('BotBrain sets its pick through the same setTarget action', () => {
    const s = createGame({ seed: 2, hazardsEnabled: false }, [spec('p1', 0), spec('bot', 1), spec('p2', 0)])
    step(s, COUNTDOWN_MS)
    f(s, 'p1').hp = 30
    const brain = new BotBrain('bot', 'normal')
    const ev = brain.update(s, 16)
    expect(f(s, 'bot').targetId).toBe('p1')
    expect(ev).toContainEqual({ type: 'target', fighterId: 'bot', targetId: 'p1' })
  })

  it('one opponent: the bot never sets a target (1v1 behaves as before)', () => {
    const s = crowd(1)
    const brain = new BotBrain('o1', 'normal')
    const ev = brain.update(s, 16)
    expect(f(s, 'o1').targetId ?? null).toBeNull()
    expect(ev.some((e) => e.type === 'target')).toBe(false)
  })
})

describe('doodle-duel targeting: HUD + online', () => {
  it('target chips: none with one opponent; living opponents with the selected one marked', () => {
    expect(targetChips(crowd(1), f(crowd(1), 'me'))).toEqual([])
    const s = crowd(3)
    setTarget(s, 'me', 'o1')
    f(s, 'o3').hp = 0
    const chips = targetChips(s, f(s, 'me'))
    expect(chips.map((c) => [c.id, c.selected])).toEqual([
      ['o1', true],
      ['o2', false],
    ])
    expect(chips[0].hpShare).toBe(1)
  })

  it('hint says how to change target with what the phone has', () => {
    expect(targetHint(true)).toContain('Xoay')
    expect(targetHint(false)).toContain('Chạm')
  })

  it('a guest target action is mirrored (ids swap) and applied by the host engine', () => {
    expect(mirrorAction({ a: 'target', id: NET_OPP })).toEqual({ a: 'target', id: NET_ME })
    const s = createGame({ seed: 3, hazardsEnabled: false, pvp: true }, [spec(NET_ME, 0), spec(NET_OPP, 1)])
    step(s, COUNTDOWN_MS)
    // The guest ("me" on their phone) targets the host ("opp" on their phone).
    const ev = applyNetAction(s, NET_OPP, mirrorAction({ a: 'target', id: NET_OPP }))
    expect(ev).toEqual([{ type: 'target', fighterId: NET_OPP, targetId: NET_ME }])
    // An invalid id from the wire changes nothing.
    expect(applyNetAction(s, NET_OPP, { a: 'target', id: NET_OPP })).toEqual([])
  })

  it('mirrorState swaps the chosen target id too, and twice gives back the original ids', () => {
    const s = createGame({ seed: 3, hazardsEnabled: false, pvp: true }, [spec(NET_ME, 0), spec(NET_OPP, 1)])
    setTarget(s, NET_ME, NET_OPP)
    const m = mirrorState(s)
    expect(getFighter(m, NET_OPP)?.targetId).toBe(NET_ME)
    expect(getFighter(m, NET_ME)?.targetId).toBeUndefined()
    const back = mirrorState(m)
    expect(back.fighters.map((x) => [x.id, x.targetId ?? null])).toEqual(s.fighters.map((x) => [x.id, x.targetId ?? null]))
  })
})
