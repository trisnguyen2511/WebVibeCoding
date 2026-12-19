import { AIR_AUTO_FINISH_MS, AirPen, POSE_HOLD_MS, PoseOrNone } from '@/lib/games/doodle-duel/air-pen'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { COUNTDOWN_MS, GameEvent, GameState, aimVelocity, castSpell, createGame, drawCooldownLeft, getFighter, recordFizzle, step, throwHeld } from '@/lib/games/doodle-duel/engine'
import { OneEuro, PointSetFilter, SCREEN_PX_FILTER, easeFactor } from '@/lib/games/doodle-duel/filters'
import { DEFAULT_GLOVE, GLOVES, getGlove, isGloveId } from '@/lib/games/doodle-duel/gloves'
import { depthFromPalm, reachOffset, templateHand } from '@/lib/games/doodle-duel/hand-model'
import { AIR_DRAWING_GAP_MS, StrokeCollector } from '@/lib/games/doodle-duel/stroke'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

// ── air drawing gestures ─────────────────────────────────────

/** Feed a pose for `ms` in 16ms frames; returns every frame's output. */
function hold(pen: AirPen, from: number, ms: number, pose: PoseOrNone, ctx = { hasInk: false, holding: false }) {
  const out = []
  for (let t = from; t <= from + ms; t += 16) out.push({ t, ...pen.update(t, pose, ctx) })
  return out
}

describe('doodle-duel air pen (☝️ draw · ✊ finish · ✌️ erase)', () => {
  it('one finger up puts the pen down, quickly', () => {
    const pen = new AirPen()
    const frames = hold(pen, 0, 120, 'point')
    const first = frames.find((f) => f.penDown)
    expect(first).toBeDefined()
    expect(first!.t).toBeLessThanOrEqual(POSE_HOLD_MS.point + 16)
  })

  it('a single misread frame does not lift the pen', () => {
    const pen = new AirPen()
    hold(pen, 0, 100, 'point')
    expect(pen.update(116, 'other', { hasInk: true, holding: false }).penDown).toBe(true)
    expect(pen.update(132, 'point', { hasInk: true, holding: false }).penDown).toBe(true)
  })

  it('a fist finishes the drawing once', () => {
    const pen = new AirPen()
    hold(pen, 0, 200, 'point', { hasInk: true, holding: false })
    const frames = hold(pen, 216, 400, 'grab', { hasInk: true, holding: false })
    expect(frames.filter((f) => f.finish)).toHaveLength(1)
    expect(frames.some((f) => f.pending?.pose === 'grab')).toBe(true)
  })

  it('a fist with nothing drawn does not "finish" anything (it grabs the weapon)', () => {
    const pen = new AirPen()
    const frames = hold(pen, 0, 400, 'grab', { hasInk: false, holding: true })
    expect(frames.some((f) => f.finish)).toBe(false)
    expect(frames[frames.length - 1].pose).toBe('grab')
  })

  it('✌️ erases the drawing — only after being held for a moment', () => {
    const pen = new AirPen()
    hold(pen, 0, 200, 'point', { hasInk: true, holding: false })
    const brief = hold(pen, 216, 120, 'peace', { hasInk: true, holding: false })
    expect(brief.some((f) => f.clear)).toBe(false)
    const frames = hold(pen, 352, 400, 'peace', { hasInk: true, holding: false })
    expect(frames.filter((f) => f.clear)).toHaveLength(1)
    expect(frames.some((f) => f.finish)).toBe(false)
  })

  it('✌️ with nothing drawn drops the held weapon', () => {
    const pen = new AirPen()
    const frames = hold(pen, 0, 500, 'peace', { hasInk: false, holding: true })
    expect(frames.filter((f) => f.drop)).toHaveLength(1)
    expect(frames.some((f) => f.clear)).toBe(false)
  })

  it('an open hand pauses; the drawing finishes by itself after a while', () => {
    const pen = new AirPen()
    hold(pen, 0, 200, 'point', { hasInk: true, holding: false })
    const frames = hold(pen, 216, AIR_AUTO_FINISH_MS + 400, 'open', { hasInk: true, holding: false })
    const done = frames.find((f) => f.finish)
    expect(done).toBeDefined()
    expect(done!.t - 216).toBeGreaterThanOrEqual(AIR_AUTO_FINISH_MS)
    expect(frames.filter((f) => f.finish)).toHaveLength(1)
  })
})

describe('doodle-duel stroke collector (air drawing)', () => {
  it('trims the hook left as the finger curls into a fist', () => {
    const c = new StrokeCollector({ gapMs: AIR_DRAWING_GAP_MS })
    c.penDown(0, 0, 0)
    for (let t = 16; t <= 400; t += 16) c.penMove(t, 0, t) // straight line
    for (let t = 416; t <= 560; t += 16) c.penMove(400, t - 400, t) // the hook
    c.penUp(560, 180)
    const maxY = Math.max(...c.points.map((p) => p.y))
    expect(maxY).toBeLessThan(40)
    expect(c.points.length).toBeGreaterThan(15)
  })

  it('keeps a short stroke instead of trimming it away', () => {
    const c = new StrokeCollector()
    c.penDown(0, 0, 0)
    c.penMove(10, 0, 50)
    c.penMove(20, 0, 100)
    c.penUp(100, 180)
    expect(c.points).toHaveLength(3)
  })

  it('finish() hands over the drawing now; the pause backstop is long', () => {
    const c = new StrokeCollector({ gapMs: AIR_DRAWING_GAP_MS })
    c.penDown(0, 0, 0)
    c.penMove(100, 0, 100)
    c.penUp(100)
    expect(c.tick(1000)).toBeNull()
    expect(c.finish()).toHaveLength(2)
    expect(c.hasInk).toBe(false)
    expect(c.finish()).toBeNull()
  })
})

// ── smoothing ────────────────────────────────────────────────

describe('doodle-duel hand smoothing', () => {
  it('One Euro filter calms jitter on a still hand', () => {
    const f = new OneEuro(SCREEN_PX_FILTER)
    let maxDev = 0
    for (let i = 0; i < 120; i++) {
      const noisy = 200 + (i % 2 ? 6 : -6)
      const out = f.filter(noisy, i * 33)
      if (i > 20) maxDev = Math.max(maxDev, Math.abs(out - 200))
    }
    expect(maxDev).toBeLessThan(2.5)
  })

  it('…but follows a fast move with little lag', () => {
    const f = new OneEuro(SCREEN_PX_FILTER)
    let out = 0
    for (let i = 0; i <= 10; i++) out = f.filter(i * 100, i * 33) // ≈ 3000 px/s
    expect(1000 - out).toBeLessThan(160)
  })

  it('filters every landmark independently', () => {
    const f = new PointSetFilter()
    const a = f.filter([{ x: 0, y: 0, z: 0 }, { x: 100, y: 100, z: 0.1 }], 0)
    expect(a[1]).toEqual({ x: 100, y: 100, z: 0.1 })
    const b = f.filter([{ x: 10, y: 0, z: 0 }, { x: 100, y: 100, z: 0.1 }], 33)
    expect(b[0].x).toBeGreaterThan(0)
    expect(b[0].x).toBeLessThan(10)
    expect(b[1].x).toBeCloseTo(100)
  })

  it('easing is frame-rate independent', () => {
    const k60 = easeFactor(16, 30)
    const twoFrames = 1 - (1 - k60) * (1 - k60)
    expect(easeFactor(32, 30)).toBeCloseTo(twoFrames, 6)
    expect(easeFactor(30, 30)).toBeCloseTo(0.5, 6)
  })
})

describe('doodle-duel camera lens & reach', () => {
  it('a wide-angle lens reads the same hand as just as close', () => {
    expect(depthFromPalm(0.1, 0.55)).toBeCloseTo(depthFromPalm(0.1 / 0.55, 1))
    expect(depthFromPalm(0.05, 0.55)).toBeGreaterThan(depthFromPalm(0.05, 1))
  })

  it('reach gain moves the palm further from the centre, clamped to the screen', () => {
    const screen = { w: 400, h: 800 }
    const off = reachOffset({ x: 300, y: 400 }, screen, 1.5)
    expect(off.x).toBeCloseTo(50) // 200 + 100 × 1.5 = 350
    expect(off.y).toBeCloseTo(0)
    const edge = reachOffset({ x: 400, y: 800 }, screen, 2)
    expect(400 + edge.x).toBeLessThanOrEqual(420)
    expect(800 + edge.y).toBeLessThanOrEqual(840)
    expect(reachOffset({ x: 123, y: 456 }, screen, 1)).toEqual({ x: 0, y: 0 })
  })

  it('the template hand has a ✌️ pose with the two fingers spread', () => {
    const j = templateHand('peace')
    expect(j).toHaveLength(21)
    expect(Math.abs(j[8].x - j[12].x)).toBeGreaterThan(0.05)
    expect(j[16].y).toBeLessThan(j[14].y + 0.02) // ring finger curled
  })
})

describe('doodle-duel gloves', () => {
  it('every glove has a unique id and a valid look', () => {
    const ids = GLOVES.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    const hex = /^#[0-9A-F]{6}$/i
    for (const g of GLOVES) {
      expect(g.base.color).toMatch(hex)
      expect(g.ink).toMatch(hex)
      expect(g.rim).toMatch(hex)
      expect(g.thickness).toBeGreaterThan(0.4)
      expect(g.thickness).toBeLessThan(1.6)
      expect(g.name.length).toBeGreaterThan(0)
    }
  })

  it('unknown ids fall back to the default glove', () => {
    expect(getGlove('nope').id).toBe(DEFAULT_GLOVE)
    expect(getGlove(null).id).toBe(DEFAULT_GLOVE)
    expect(isGloveId('golden')).toBe(true)
    expect(isGloveId(42)).toBe(false)
  })
})

// ── engine: combos & perfect drawings ────────────────────────

function newGame(): GameState {
  const s = createGame({ seed: 3, hazardsEnabled: false }, [
    { id: 'p', name: 'Bạn', avatar: '🧑', team: 0, isBot: false },
    { id: 'b', name: 'Bot', avatar: '🤖', team: 1, isBot: true, maxHp: 400 },
  ])
  step(s, COUNTDOWN_MS)
  return s
}

const fighter = (s: GameState, id: string) => {
  const f = getFighter(s, id)
  if (!f) throw new Error('no fighter')
  return f
}

/** Draw a fireball (fixed quality) and throw it straight at the other fighter; returns the hit event. */
function fireballHit(s: GameState, from: string, to: string): Extract<GameEvent, { type: 'hit' }> {
  // Leave a beat after the last hit so two throws never count as one volley (combo.minGapMs).
  for (let i = 0; i < 40; i++) step(s, 16)
  const f = fighter(s, from)
  f.cards[0] = { weaponId: 'fireball', readyAt: 0 }
  f.drawReadyAt = 0
  castSpell(s, from, 0, 0.6)
  const spec = getWeapon('fireball').projectile!
  throwHeld(s, from, aimVelocity(f.hand, fighter(s, to).body, spec.speed, spec.gravity), 1)
  for (let i = 0; i < 300; i++) {
    const hit = step(s, 16).find((e): e is Extract<GameEvent, { type: 'hit' }> => e.type === 'hit')
    if (hit) return hit
  }
  throw new Error('no hit')
}

describe('doodle-duel combos', () => {
  it('hits in a row stack bonus damage, up to the cap', () => {
    const s = newGame()
    const base = fireballHit(s, 'p', 'b').damage
    const dmg = [base]
    for (let i = 0; i < 4; i++) dmg.push(fireballHit(s, 'p', 'b').damage)
    const { stepBonus, maxStacks } = DUEL_CONFIG.combo
    expect(dmg[1]).toBe(Math.round(base * (1 + stepBonus)))
    expect(dmg[2]).toBe(Math.round(base * (1 + 2 * stepBonus)))
    expect(dmg[4]).toBe(Math.round(base * (1 + maxStacks * stepBonus)))
    expect(fighter(s, 'p').combo).toBe(5)
  })

  it('getting hit breaks your combo', () => {
    const s = newGame()
    fireballHit(s, 'p', 'b')
    fireballHit(s, 'p', 'b')
    expect(fighter(s, 'p').combo).toBe(2)
    const ev: GameEvent[] = []
    const hit = fireballHit(s, 'b', 'p')
    ev.push(hit)
    expect(fighter(s, 'p').combo).toBe(0)
    expect(fighter(s, 'b').combo).toBe(1)
  })

  it('a combo fades if you stop hitting', () => {
    const s = newGame()
    fireballHit(s, 'p', 'b')
    fireballHit(s, 'p', 'b')
    for (let t = 0; t < DUEL_CONFIG.combo.windowMs + 100; t += 50) step(s, 50)
    expect(fighter(s, 'p').combo).toBe(0)
  })
})

describe('doodle-duel perfect drawings', () => {
  it('a perfect drawing is flagged and its card respins twice as fast', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    p.cards[0] = { weaponId: 'fireball', readyAt: 0 }
    p.cards[1] = { weaponId: 'dart', readyAt: 0 }
    const sloppy = castSpell(s, 'p', 0, 0.5)[0]
    p.drawReadyAt = 0
    const clean = castSpell(s, 'p', 1, 0.95)[0]
    expect(sloppy).toMatchObject({ type: 'cast', perfect: false })
    expect(clean).toMatchObject({ type: 'cast', perfect: true })
    const t0 = s.time
    expect(p.cards[0].readyAt - t0).toBeCloseTo(DUEL_CONFIG.spinMs)
    expect(p.cards[1].readyAt - t0).toBeCloseTo(DUEL_CONFIG.spinMs * DUEL_CONFIG.perfect.spinMultiplier)
  })
})

describe('doodle-duel draw cooldown', () => {
  it('after a weapon appears you cannot draw again until the cooldown is over', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    p.cards[0] = { weaponId: 'fireball', readyAt: 0 }
    p.cards[1] = { weaponId: 'star-shield', readyAt: 0 }
    expect(castSpell(s, 'p', 0, 0.6)[0]).toMatchObject({ type: 'cast' })
    expect(drawCooldownLeft(s, p)).toBe(DUEL_CONFIG.drawCooldownMs.attack)
    expect(castSpell(s, 'p', 1, 0.6)[0]).toMatchObject({ type: 'fizzle', reason: 'cooldown' })
    expect(p.held?.weaponId).toBe('fireball') // the fizzle doesn't take your weapon away
    for (let t = 0; t < DUEL_CONFIG.drawCooldownMs.attack; t += 50) step(s, 50)
    expect(drawCooldownLeft(s, p)).toBe(0)
    expect(castSpell(s, 'p', 1, 0.6)[0]).toMatchObject({ type: 'cast', weaponId: 'star-shield' })
  })

  it('the cooldown depends on what you drew, and haste halves it', () => {
    const s = newGame()
    const p = fighter(s, 'p')
    p.cards[0] = { weaponId: 'paper-dragon', readyAt: 0 }
    castSpell(s, 'p', 0, 0.6)
    expect(drawCooldownLeft(s, p)).toBe(DUEL_CONFIG.drawCooldownMs.summon)
    p.drawReadyAt = 0
    p.status.haste = s.time + 5000
    p.cards[1] = { weaponId: 'umbrella', readyAt: 0 }
    castSpell(s, 'p', 1, 0.6)
    expect(drawCooldownLeft(s, p)).toBe(DUEL_CONFIG.drawCooldownMs.defense * DUEL_CONFIG.hasteSpinMultiplier)
  })

  it('a failed drawing does not start the cooldown', () => {
    const s = newGame()
    recordFizzle(s, 'p')
    expect(drawCooldownLeft(s, fighter(s, 'p'))).toBe(0)
  })
})
