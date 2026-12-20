// Nghiêng & né: lean, then step a fixed distance sideways to make shots miss.
import { BotBrain, DIFFICULTIES, Difficulty, DifficultySpec } from '@/lib/games/doodle-duel/bot'
import { getWindUp } from '@/lib/games/doodle-duel/telegraph'
import { DEFAULT_PITCH, makeCamera, screenRay, screenToWorld, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import {
  DODGE_BUTTONS,
  DODGE_REDUCED_ROLL,
  dodgeButtonSide,
  dodgeCooldownShare,
  dodgeFeedback,
  dodgeKeyDir,
  dodgeRoll,
  dodgeYaw,
  opponentLeanZ,
} from '@/lib/games/doodle-duel/dodge-ui'
import {
  COUNTDOWN_MS,
  GameEvent,
  GameState,
  aimVelocity,
  canDodge,
  castSpell,
  createGame,
  dodge,
  dodgeCooldownLeft,
  dodgeEndsAt,
  dodgeLean,
  dodgeX,
  getFighter,
  isDodging,
  setBodyX,
  slam,
  step,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { HAPTICS, hapticFor } from '@/lib/games/doodle-duel/haptics'
import { NET_ME, NET_OPP, applyNetAction, keepLocalDodge, mirrorAction, mirrorEvent, mirrorState } from '@/lib/games/doodle-duel/netcode'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const DG = DUEL_CONFIG.dodge
const W = DUEL_CONFIG.world
const STEP_MS = DG.leanMs + DG.moveMs

function newGame(seed = 1): GameState {
  const s = createGame({ seed, hazardsEnabled: false }, [
    { id: 'p', name: 'Bạn', avatar: '🧑', team: 0, isBot: false },
    { id: 'b', name: 'Bot', avatar: '🤖', team: 1, isBot: true },
  ])
  step(s, COUNTDOWN_MS)
  return s
}

function pvp(): GameState {
  const s = createGame({ seed: 5, hazardsEnabled: false, pvp: true }, [
    { id: NET_ME, name: 'Host', avatar: '🧙', team: 0, isBot: false },
    { id: NET_OPP, name: 'Guest', avatar: '🧝', team: 1, isBot: false },
  ])
  step(s, COUNTDOWN_MS)
  return s
}

const fighter = (s: GameState, id: string) => {
  const f = getFighter(s, id)
  if (!f) throw new Error('no fighter')
  return f
}

function give(s: GameState, id: string, weaponId: string) {
  const f = fighter(s, id)
  f.cards[0] = { weaponId, readyAt: 0 }
  f.drawReadyAt = 0
  return castSpell(s, id, 0, 0.8)
}

/** Fighter `from` throws `weaponId` at where `to` stands right now (speed × `speedK`). */
function throwAt(s: GameState, from: string, to: string, weaponId: string, speedK = 1): GameEvent[] {
  give(s, from, weaponId)
  const f = fighter(s, from)
  const spec = getWeapon(weaponId).projectile
  if (!spec) throw new Error('not a missile')
  return throwHeld(s, from, aimVelocity(f.hand, fighter(s, to).body, spec.speed * speedK, spec.gravity * s.rules.gravity), 1)
}

function run(s: GameState, ms: number, each?: () => GameEvent[]): GameEvent[] {
  const out: GameEvent[] = []
  for (let t = 0; t < ms && s.phase !== 'over'; t += 16) {
    out.push(...step(s, 16))
    if (each) out.push(...each())
  }
  return out
}

const hitsOn = (evs: GameEvent[], id: string) => evs.filter((e) => e.type === 'hit' && e.targetId === id)

describe('doodle-duel dodge: the step', () => {
  it('leans first (a small shift), then steps the full distance and stops there', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    const ev = dodge(s, 'p', 1)
    expect(ev).toEqual([{ type: 'dodge', fighterId: 'p', dir: 1 }])
    const t0 = s.time
    run(s, DG.leanMs - 8)
    // Still in the lean: moved, but only a little.
    expect(p.body.x).toBeGreaterThan(0)
    expect(p.body.x).toBeLessThanOrEqual(DG.distance * DG.leanShare + 1e-9)
    expect(isDodging(p, s.time)).toBe(true)
    run(s, STEP_MS)
    expect(p.body.x).toBeCloseTo(DG.distance, 6)
    expect(isDodging(p, s.time)).toBe(false)
    expect(dodgeEndsAt(p.dodge ?? { dir: 1, startedAt: 0, fromX: 0, toX: 0, seq: 0 })).toBe(t0 + STEP_MS)
    // It stays put after the step.
    run(s, 500)
    expect(p.body.x).toBeCloseTo(DG.distance, 6)
  })

  it('the step position is monotonic and ends exactly on the target', () => {
    const d = { dir: -1 as const, startedAt: 100, fromX: 0.5, toX: -0.45, seq: 1 }
    let last = dodgeX(d, 100)
    expect(last).toBe(0.5)
    for (let t = 100; t <= 100 + STEP_MS + 50; t += 5) {
      const x = dodgeX(d, t)
      expect(x).toBeLessThanOrEqual(last + 1e-12)
      last = x
    }
    expect(dodgeX(d, 100 + STEP_MS)).toBeCloseTo(-0.45, 9)
  })

  it('the hand goes along with the body', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    const hx = p.hand.x
    dodge(s, 'p', -1)
    run(s, STEP_MS + 20)
    expect(p.hand.x - hx).toBeCloseTo(-DG.distance, 6)
  })

  it('has a cooldown, and the cooldown runs out', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    expect(dodge(s, 'p', 1)).toHaveLength(1)
    expect(dodgeCooldownLeft(s, p)).toBe(DG.cooldownMs)
    expect(dodge(s, 'p', -1)).toEqual([])
    run(s, DG.cooldownMs - 50)
    expect(dodge(s, 'p', -1)).toEqual([])
    run(s, 60)
    expect(dodgeCooldownLeft(s, p)).toBe(0)
    expect(dodge(s, 'p', -1)).toHaveLength(1)
    expect(p.dodge?.seq).toBe(2)
  })

  it('people stay within dodge.maxX, bots within the strafe range; a step against the edge does not start', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    for (let i = 0; i < 3; i++) {
      p.dodgeReadyAt = 0
      dodge(s, 'p', 1)
      run(s, STEP_MS + 20)
    }
    expect(p.body.x).toBeCloseTo(DG.maxX, 6)
    p.dodgeReadyAt = 0
    expect(canDodge(s, p, 1)).toBe(false)
    expect(dodge(s, 'p', 1)).toEqual([])
    expect(canDodge(s, p, -1)).toBe(true)

    const b = fighter(s, 'b')
    setBodyX(s, 'b', 2.0)
    dodge(s, 'b', 1)
    run(s, STEP_MS + 20)
    expect(b.body.x).toBeCloseTo(W.opponentStrafe, 6)
  })

  it('no dodging during the countdown, while stunned, or knocked out', () => {
    const s = createGame({ seed: 1, hazardsEnabled: false }, [
      { id: 'p', name: 'A', avatar: 'a', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: 'b', team: 1, isBot: true },
    ])
    expect(dodge(s, 'p', 1)).toEqual([])
    step(s, COUNTDOWN_MS)
    const p = fighter(s, 'p')
    p.status.stun = s.time + 500
    expect(dodge(s, 'p', 1)).toEqual([])
    p.status.stun = 0
    p.hp = 0
    expect(dodge(s, 'p', 1)).toEqual([])
  })

  it('the lean tips in, holds, then straightens up', () => {
    const d = { dir: 1 as const, startedAt: 0, fromX: 0, toX: 1, seq: 1 }
    expect(dodgeLean(d, 0)).toBe(0)
    expect(dodgeLean(d, DG.leanMs)).toBeCloseTo(1, 6)
    expect(dodgeLean(d, DG.leanMs + DG.moveMs * 0.4)).toBe(1)
    expect(dodgeLean({ ...d, dir: -1 }, DG.leanMs)).toBeCloseTo(-1, 6)
    expect(dodgeLean(d, STEP_MS + DG.recoverMs)).toBeCloseTo(0, 6)
    expect(dodgeLean(null, 50)).toBe(0)
  })

  it('stays plain serialisable data', () => {
    const s = newGame()
    dodge(s, 'p', 1)
    run(s, 100)
    const copy = JSON.parse(JSON.stringify(s)) as GameState
    expect(copy).toEqual(s)
    // The copy carries on the same way.
    run(s, 300)
    run(copy, 300)
    expect(fighter(copy, 'p').body.x).toBeCloseTo(fighter(s, 'p').body.x, 9)
  })
})

describe('doodle-duel dodge: shots', () => {
  it('a straight shot aimed at you hits if you stand still…', () => {
    const s = newGame()
    throwAt(s, 'b', 'p', 'dart')
    expect(hitsOn(run(s, 1200), 'p')).toHaveLength(1)
  })

  it('…and flies past if you step as it is thrown: "Né đẹp!"', () => {
    const s = newGame()
    throwAt(s, 'b', 'p', 'dart')
    dodge(s, 'p', 1)
    const evs = run(s, 1200)
    expect(hitsOn(evs, 'p')).toHaveLength(0)
    const d = evs.find((e) => e.type === 'dodged')
    expect(d).toMatchObject({ type: 'dodged', fighterId: 'p', ownerId: 'b', weaponId: 'dart', perfect: true })
    expect(evs.filter((e) => e.type === 'dodged')).toHaveLength(1)
  })

  it('a dodge made well before a slow shot arrives still gets the credit, but not "perfect"', () => {
    const s = newGame()
    // Thrown at where you stood, then you step early: it lands after the perfect window.
    give(s, 'b', 'fireball')
    const b = fighter(s, 'b')
    const spec = getWeapon('fireball').projectile
    if (!spec) throw new Error('x')
    const aimed = { ...fighter(s, 'p').body }
    dodge(s, 'p', -1)
    run(s, 200)
    throwHeld(s, 'b', aimVelocity(b.hand, aimed, spec.speed * 1.2, spec.gravity), 1)
    const evs = run(s, 1500)
    expect(hitsOn(evs, 'p')).toHaveLength(0)
    expect(evs.find((e) => e.type === 'dodged')).toMatchObject({ perfect: false })
  })

  it('shots aimed at where you are now still hit — dodging is a reaction, not armour', () => {
    const s = newGame()
    dodge(s, 'p', 1)
    run(s, STEP_MS + 20)
    throwAt(s, 'b', 'p', 'dart')
    const evs = run(s, 1200)
    expect(hitsOn(evs, 'p')).toHaveLength(1)
    expect(evs.some((e) => e.type === 'dodged')).toBe(false)
  })

  it('strong homing (Dép Tổ Ong) turns after you and still hits', () => {
    const s = newGame()
    throwAt(s, 'b', 'p', 'flip-flop')
    dodge(s, 'p', 1)
    expect(hitsOn(run(s, 2000), 'p')).toHaveLength(1)
  })

  it('weak homing (Diều Sáo) follows an early dodge but misses a late one', () => {
    const early = newGame()
    throwAt(early, 'b', 'p', 'kite')
    dodge(early, 'p', 1)
    expect(hitsOn(run(early, 3000), 'p')).toHaveLength(1)

    const late = newGame()
    throwAt(late, 'b', 'p', 'kite')
    const kite = late.projectiles[0]
    let dodged = false
    const evs = run(late, 3000, () => {
      if (!dodged && kite.pos.z > -2.4) {
        dodged = true
        return dodge(late, 'p', 1)
      }
      return []
    })
    expect(dodged).toBe(true)
    expect(hitsOn(evs, 'p')).toHaveLength(0)
    expect(evs.some((e) => e.type === 'dodged')).toBe(true)
  })

  it('a ground shockwave in your lane can be side-stepped', () => {
    const s = newGame()
    give(s, 'b', 'thunder-hammer')
    slam(s, 'b', fighter(s, 'p').body.x)
    dodge(s, 'p', 1)
    const evs = run(s, 2500)
    expect(hitsOn(evs, 'p')).toHaveLength(0)
    expect(evs.find((e) => e.type === 'dodged')).toMatchObject({ fighterId: 'p', weaponId: 'thunder-hammer' })
  })
})

describe('doodle-duel dodge: bots', () => {
  /** Out of `n` slow shots thrown straight at it, how many does the bot side-step? */
  function dodgeRate(d: Difficulty, n: number, opts?: { canDodge?: boolean }): number {
    let count = 0
    for (let i = 0; i < n; i++) {
      const s = newGame(100 + i)
      const brain = new BotBrain('b', d, opts)
      // A slow lob so even the slowest bot sees it in time.
      throwAt(s, 'p', 'b', 'fireball', 0.45)
      const evs = run(s, 2200, () => brain.update(s, 16))
      if (evs.some((e) => e.type === 'dodge' && e.fighterId === 'b')) count++
    }
    return count / n
  }

  it('side-steps through the same action, more often at higher difficulty, never always', () => {
    const easy = dodgeRate('easy', 40)
    const nightmare = dodgeRate('nightmare', 40)
    expect(easy).toBeLessThan(0.3)
    expect(nightmare).toBeGreaterThan(easy)
    expect(nightmare).toBeGreaterThan(0.3)
    expect(nightmare).toBeLessThan(0.95)
  })

  it('better bots read your lean: step before they let go and they aim where you are going', () => {
    const NO_READ = 'sim-no-read' as Difficulty
    ;(DIFFICULTIES as Record<string, DifficultySpec>)[NO_READ] = { ...DIFFICULTIES.nightmare, trackDodge: 0 }
    expect(DIFFICULTIES.easy.trackDodge ?? 0).toBe(0)
    expect(DIFFICULTIES.nightmare.trackDodge ?? 0).toBeGreaterThan(DIFFICULTIES.normal.trackDodge ?? 0)
    /** Hits on a player who side-steps just before the bot's dart comes out. */
    const hits = (d: Difficulty) => {
      let n = 0
      for (let i = 0; i < 30; i++) {
        const s = newGame(300 + i)
        const brain = new BotBrain('b', d, { canDodge: false })
        give(s, 'b', 'dart')
        let stepped = false
        const evs = run(s, 2500, () => {
          const w = getWindUp(s, 'b')
          if (!stepped && w && w.releaseAt - s.time <= 120) {
            stepped = true
            dodge(s, 'p', i % 2 ? 1 : -1)
          }
          return brain.update(s, 16)
        })
        if (evs.some((e) => e.type === 'hit' && e.targetId === 'p' && e.weaponId === 'dart')) n++
      }
      return n
    }
    expect(hits('nightmare')).toBeGreaterThan(hits(NO_READ))
  })

  it('a bot that stands its ground (the Tập Đỡ Đòn scarecrow) never dodges', () => {
    expect(dodgeRate('nightmare', 15, { canDodge: false })).toBe(0)
  })

  it('a bot dodge shows the lean before the body has moved far (telegraph)', () => {
    const s = newGame()
    dodge(s, 'b', 1)
    run(s, 64)
    const b = fighter(s, 'b')
    expect(Math.abs(dodgeLean(b.dodge, s.time))).toBeGreaterThan(0.5)
    expect(Math.abs(b.body.x - (b.dodge?.fromX ?? 0))).toBeLessThan(DG.distance * DG.leanShare)
  })
})

describe('doodle-duel dodge: online', () => {
  it("the guest's button goes through the host: right on the guest's screen is right in the guest's view", () => {
    const host = pvp()
    // Guest presses "right" (+x in its own view); the host mirrors and applies it.
    const ev = applyNetAction(host, NET_OPP, mirrorAction({ a: 'dodge', dir: 1 }))
    expect(ev).toEqual([{ type: 'dodge', fighterId: NET_OPP, dir: -1 }])
    run(host, STEP_MS + 20)
    expect(fighter(host, NET_OPP).body.x).toBeCloseTo(-DG.distance, 6)
    // The guest's own view: it stepped to its right.
    const guestView = mirrorState(host)
    expect(fighter(guestView, NET_ME).body.x).toBeCloseTo(DG.distance, 6)
    expect(fighter(guestView, NET_ME).dodge?.dir).toBe(1)
    // The event the guest gets back says the same.
    expect(mirrorEvent(ev[0])).toEqual({ type: 'dodge', fighterId: NET_ME, dir: 1 })
  })

  it('a dodge already applied is not applied twice (cooldown on the host)', () => {
    const host = pvp()
    applyNetAction(host, NET_OPP, { a: 'dodge', dir: 1 })
    expect(applyNetAction(host, NET_OPP, { a: 'dodge', dir: 1 })).toEqual([])
    run(host, STEP_MS + 20)
    expect(fighter(host, NET_OPP).body.x).toBeCloseTo(DG.distance, 6)
  })

  it('mirroring a dodging game twice gives it back', () => {
    const s = pvp()
    dodge(s, NET_ME, 1)
    run(s, 100)
    const round = (x: GameState) => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v)))
    expect(round(mirrorState(mirrorState(s)))).toEqual(round(s))
  })

  it("the host's shot misses the guest who stepped, as seen on both phones", () => {
    const host = pvp()
    throwAt(host, NET_ME, NET_OPP, 'dart')
    applyNetAction(host, NET_OPP, mirrorAction({ a: 'dodge', dir: -1 }))
    const evs = run(host, 1200)
    expect(hitsOn(evs, NET_OPP)).toHaveLength(0)
    const d = evs.find((e) => e.type === 'dodged')
    expect(d).toBeDefined()
    if (d) expect(mirrorEvent(d)).toMatchObject({ type: 'dodged', fighterId: NET_ME, perfect: true })
  })

  it('guest prediction: shown at once, kept through snapshots that lag behind, and the camera never jumps back', () => {
    const host = pvp()
    let guest = mirrorState(host)
    // Guest presses right: predicted locally at once…
    expect(dodge(guest, NET_ME, 1)).toHaveLength(1)
    const sent = { a: 'dodge' as const, dir: 1 as const }
    let lastX = fighter(guest, NET_ME).body.x
    let hostGotIt = false
    // 60 ms one-way lag, snapshots every 48 ms.
    for (let t = 0; t <= 900; t += 16) {
      step(host, 16)
      step(guest, 16)
      if (!hostGotIt && t >= 60) {
        hostGotIt = true
        applyNetAction(host, NET_OPP, mirrorAction(sent))
      }
      if (t % 48 === 0) {
        const snap = mirrorState(host)
        keepLocalDodge(snap, guest, NET_ME)
        guest = snap
      }
      const x = fighter(guest, NET_ME).body.x
      expect(x).toBeGreaterThanOrEqual(lastX - 1e-9)
      lastX = x
    }
    expect(fighter(guest, NET_ME).body.x).toBeCloseTo(DG.distance, 6)
    expect(fighter(host, NET_OPP).body.x).toBeCloseTo(-DG.distance, 6)
    expect(fighter(guest, NET_ME).dodge?.seq).toBe(1)
  })

  it('guest prediction the host never confirmed is dropped once it would have ended', () => {
    const host = pvp()
    const guest = mirrorState(host)
    dodge(guest, NET_ME, 1)
    run(guest, 100)
    const early = mirrorState(host)
    early.time = guest.time
    keepLocalDodge(early, guest, NET_ME)
    expect(fighter(early, NET_ME).body.x).toBeGreaterThan(0)
    const late = mirrorState(host)
    late.time = guest.time + STEP_MS
    keepLocalDodge(late, guest, NET_ME)
    expect(fighter(late, NET_ME).body.x).toBe(0)
  })

  it("a host that is already a dodge ahead wins over the guest's older prediction", () => {
    const host = pvp()
    const guest = mirrorState(host)
    dodge(guest, NET_ME, 1)
    applyNetAction(host, NET_OPP, { a: 'dodge', dir: -1 })
    const h = fighter(host, NET_OPP)
    if (h.dodge) h.dodge.seq = 2
    const snap = mirrorState(host)
    keepLocalDodge(snap, guest, NET_ME)
    expect(fighter(snap, NET_ME).dodge?.seq).toBe(2)
  })
})

describe('doodle-duel dodge: camera and presentation', () => {
  it('a rolled camera still maps screen ↔ world exactly (aiming follows the lean)', () => {
    const cam = { ...makeCamera(390, 844, 0.1, DEFAULT_PITCH), pos: v3(0.6, 1.6, 0), roll: -0.14 }
    for (const [x, y] of [[50, 100], [195, 422], [370, 800]]) {
      const w = screenToWorld(cam, x, y, 4)
      const back = worldToScreen(cam, w)
      expect(back.x).toBeCloseTo(x, 6)
      expect(back.y).toBeCloseTo(y, 6)
    }
  })

  it('roll 0 is the old camera; a right lean turns the horizon the right way', () => {
    const flat = makeCamera(390, 844)
    expect(screenRay({ ...flat, roll: 0 }, 10, 20)).toEqual(screenRay(flat, 10, 20))
    // Head tilted right (negative roll): a point straight ahead and to the right shows up higher than flat.
    const tilted = { ...flat, roll: dodgeRoll(1, false) }
    const p = v3(1, 1.6, -5)
    expect(worldToScreen(tilted, p).y).toBeLessThan(worldToScreen(flat, p).y)
  })

  it('reduced motion keeps only a hint of the roll; the opponent leans the way it steps', () => {
    expect(Math.abs(dodgeRoll(1, true))).toBeCloseTo(Math.abs(dodgeRoll(1, false)) * DODGE_REDUCED_ROLL, 9)
    expect(dodgeRoll(1, false)).toBeLessThan(0)
    expect(dodgeRoll(0, false)).toBe(0)
    // rotation.z < 0 tips the top of the model towards +x.
    expect(opponentLeanZ(1)).toBeLessThan(0)
    expect(opponentLeanZ(-1)).toBeGreaterThan(0)
  })

  it('buttons sit under the hand that does not draw; top = right, bottom = left', () => {
    expect(dodgeButtonSide(false)).toBe('left')
    expect(dodgeButtonSide(true)).toBe('right')
    expect(DODGE_BUTTONS.map((b) => [b.dir, b.label])).toEqual([
      [1, 'Né sang phải'],
      [-1, 'Né sang trái'],
    ])
  })

  it('A / D and the arrow keys dodge', () => {
    expect(dodgeKeyDir('a')).toBe(-1)
    expect(dodgeKeyDir('ArrowLeft')).toBe(-1)
    expect(dodgeKeyDir('D')).toBe(1)
    expect(dodgeKeyDir('ArrowRight')).toBe(1)
    expect(dodgeKeyDir('w')).toBeNull()
  })

  it('cooldown ring share', () => {
    expect(dodgeCooldownShare(0)).toBe(0)
    expect(dodgeCooldownShare(DG.cooldownMs / 2)).toBeCloseTo(0.5, 9)
    expect(dodgeCooldownShare(DG.cooldownMs * 2)).toBe(1)
  })

  it('feedback text and haptics', () => {
    const e: GameEvent = { type: 'dodged', fighterId: 'me', ownerId: 'opp', weaponId: 'dart', pos: v3(), perfect: true }
    expect(dodgeFeedback(e, 'me')).toMatchObject({ text: 'Né đẹp! 💨', mine: true })
    expect(dodgeFeedback({ ...e, perfect: false }, 'me')?.text).toBe('Né! 💨')
    expect(dodgeFeedback(e, 'opp')?.mine).toBe(false)
    expect(dodgeFeedback({ type: 'fight-start' }, 'me')).toBeNull()
    expect(hapticFor(e, { me: 'me', myTeam: 0 })?.pattern).toEqual([...HAPTICS.dodged])
    expect(hapticFor({ type: 'dodge', fighterId: 'me', dir: 1 }, { me: 'me', myTeam: 0 })?.pattern).toBe(HAPTICS.dodge)
    expect(hapticFor({ type: 'dodge', fighterId: 'opp', dir: 1 }, { me: 'me', myTeam: 0 })).toBeNull()
  })
})

describe('doodle-duel dodge: framing', () => {
  it('after a step the view turns just enough to keep facing the middle line, so the rival stays on screen', () => {
    // Worst case: you at the right edge, the rival strafed all the way to its left.
    const x = DG.maxX
    const cam = { ...makeCamera(390, 844), pos: v3(x, 1.6, 0), yaw: dodgeYaw(x) }
    const rival = worldToScreen(cam, v3(-W.opponentStrafe, 1.35, -W.arenaLength))
    expect(rival.x).toBeGreaterThan(0)
    expect(rival.x).toBeLessThan(390)
    expect(dodgeYaw(0)).toBe(0)
    expect(dodgeYaw(1)).toBeGreaterThan(0)
    // The middle of the far end stays dead centre.
    expect(worldToScreen(cam, v3(0, 1.6, -W.arenaLength)).x).toBeCloseTo(195, 6)
  })
})
