import { makeCamera, screenToWorld, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import * as eng from '@/lib/games/doodle-duel/engine'
import * as hm from '@/lib/games/doodle-duel/hand-model'
import { ARM_DELAY_MS, HandAction, HandController, HandSample, handDistance } from '@/lib/games/doodle-duel/interaction'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

const cam = makeCamera(390, 844)
const target = v3(0, DUEL_CONFIG.world.opponentBodyY, -DUEL_CONFIG.world.arenaLength)

/** Feed a sequence of (x, y, engaged) samples 16ms apart; collect actions. */
function play(weaponId: string, path: [number, number, boolean][], start = 0): { actions: HandAction[]; ctl: HandController } {
  const ctl = new HandController()
  const weapon = getWeapon(weaponId)
  const actions: HandAction[] = []
  // Hand appears relaxed (not engaged) so the weapon is "fresh".
  ctl.update({ t: start, x: 200, y: 600, depth: 0.5, engaged: false, tracked: true }, { cam, weapon, target })
  path.forEach(([x, y, engaged], i) => {
    const s: HandSample = { t: start + ARM_DELAY_MS + 16 * (i + 1), x, y, depth: 0.5, engaged, tracked: true }
    actions.push(...ctl.update(s, { cam, weapon, target }).actions)
  })
  return { actions, ctl }
}

function line(from: [number, number], to: [number, number], frames: number, engaged: boolean): [number, number, boolean][] {
  return Array.from({ length: frames }, (_, i) => {
    const k = (i + 1) / frames
    return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, engaged] as [number, number, boolean]
  })
}

describe('doodle-duel camera model', () => {
  it('screen ↔ world round-trips', () => {
    const w = screenToWorld(cam, 120, 300, 3)
    const s = worldToScreen(cam, w)
    expect(s.x).toBeCloseTo(120)
    expect(s.y).toBeCloseTo(300)
    expect(s.behind).toBe(false)
  })

  it('the opponent is on screen, near the middle', () => {
    const s = worldToScreen(cam, target)
    expect(s.x).toBeCloseTo(195)
    expect(s.y).toBeGreaterThan(200)
    expect(s.y).toBeLessThan(500)
  })

  it('a closer hand is nearer the camera', () => {
    expect(handDistance(1)).toBeLessThan(handDistance(0))
  })
})

describe('doodle-duel hand controller', () => {
  const tgt = worldToScreen(cam, target)

  it('grab + fast upward flick towards the opponent + release = an accurate throw', () => {
    const path = [...line([tgt.x, 700], [tgt.x, 700], 3, true), ...line([tgt.x, 700], [tgt.x, 420], 6, true), [tgt.x, 400, false] as [number, number, boolean]]
    const { actions } = play('fireball', path)
    const thr = actions.find((a) => a.type === 'throw')
    expect(thr).toBeDefined()
    if (thr && thr.type === 'throw') {
      expect(thr.velocity.z).toBeLessThan(0)
      expect(Math.abs(thr.velocity.x)).toBeLessThan(1)
    }
  })

  it('a flick to the side throws to the side', () => {
    const path = [...line([tgt.x, 700], [tgt.x + 150, 420], 6, true), [tgt.x + 170, 400, false] as [number, number, boolean]]
    const thr = play('fireball', path).actions.find((a) => a.type === 'throw')
    if (!thr || thr.type !== 'throw') throw new Error('no throw')
    expect(thr.velocity.x).toBeGreaterThan(0.5)
  })

  it('letting go without a flick just drops it', () => {
    const path = [...line([200, 700], [200, 690], 6, true), [200, 690, false] as [number, number, boolean]]
    const { actions } = play('fireball', path)
    expect(actions.map((a) => a.type)).toEqual(['weak-throw'])
  })

  it('a weapon cannot be swung in the first moment after it appears', () => {
    const ctl = new HandController()
    const weapon = getWeapon('dart')
    ctl.update({ t: 0, x: 200, y: 700, depth: 0.5, engaged: true, tracked: true }, { cam, weapon, target })
    const out = ctl.update({ t: 16, x: 200, y: 300, depth: 0.5, engaged: false, tracked: true }, { cam, weapon, target })
    expect(out.actions).toHaveLength(0)
  })

  it('still holding the fist that finished the drawing: just swing — no need to let go and grab again', () => {
    const ctl = new HandController()
    const weapon = getWeapon('flip-flop')
    const actions: HandAction[] = []
    const feed = (t: number, y: number, engaged: boolean) =>
      actions.push(...ctl.update({ t, x: tgt.x, y, depth: 0.5, engaged, tracked: true }, { cam, weapon, target }).actions)
    for (let t = 0; t <= 400; t += 33) feed(t, 700, true) // fist held from the ✊ that finished the drawing
    // Swing up and stop, fist still closed (camera ~30 fps).
    const ys = [690, 620, 520, 430, 380, 370, 368, 368]
    ys.forEach((y, i) => feed(433 + i * 33, y, true))
    expect(actions.filter((a) => a.type === 'throw')).toHaveLength(1)
  })

  it('camera: an open-hand swing throws too, but slow repositioning does not', () => {
    const run = (ys: number[], dt: number) => {
      const ctl = new HandController()
      const weapon = getWeapon('fireball')
      const out: HandAction[] = []
      ctl.update({ t: 0, x: tgt.x, y: 700, depth: 0.5, engaged: false, tracked: true, freeSwing: true }, { cam, weapon, target })
      ys.forEach((y, i) => out.push(...ctl.update({ t: 400 + i * dt, x: tgt.x, y, depth: 0.5, engaged: false, tracked: true, freeSwing: true }, { cam, weapon, target }).actions))
      return out.filter((a) => a.type === 'throw')
    }
    expect(run([700, 600, 480, 380, 340, 335, 335], 33)).toHaveLength(1)
    expect(run([700, 680, 660, 640, 620, 600, 580, 560, 540, 520], 60)).toHaveLength(0)
  })

  it('touch: a hovering mouse (no press) never throws', () => {
    const path = line([tgt.x, 700], [tgt.x, 300], 5, false)
    expect(play('fireball', path).actions.filter((a) => a.type === 'throw')).toHaveLength(0)
  })

  it('gun fires once per pinch (rising edge)', () => {
    const path: [number, number, boolean][] = [
      [tgt.x, tgt.y, true], [tgt.x, tgt.y, true], [tgt.x, tgt.y, false],
      [tgt.x, tgt.y, true], [tgt.x, tgt.y, true],
    ]
    expect(play('water-gun', path).actions.filter((a) => a.type === 'shot')).toHaveLength(2)
  })

  it('bow: grab, pull down, release fires; a full pull charges fully', () => {
    const pull = cam.height * (DUEL_CONFIG.bow.fullPull + 0.02)
    const path = [[tgt.x, 400, true] as [number, number, boolean], ...line([tgt.x, 400], [tgt.x, 400 + pull], 10, true), [tgt.x, 400 + pull, false] as [number, number, boolean]]
    const bow = play('bow', path).actions.find((a) => a.type === 'bow')
    if (!bow || bow.type !== 'bow') throw new Error('no arrow')
    expect(bow.charge).toBeCloseTo(1)
    expect(bow.velocity.z).toBeLessThan(0)
  })

  it('bow released without pulling does nothing', () => {
    const path: [number, number, boolean][] = [[200, 400, true], [200, 402, true], [200, 402, false]]
    expect(play('bow', path).actions).toHaveLength(0)
  })

  it('hammer: a fast downward smash slams once', () => {
    const path = line([200, 300], [200, 800], 6, true)
    expect(play('thunder-hammer', path).actions.filter((a) => a.type === 'slam')).toHaveLength(1)
  })

  it('touch: a new press far from the resting hand is a jump, not a swing (fresh)', () => {
    // The hand rests mid-screen; the finger lands well below it, then holds still.
    const run = (fresh: boolean, weaponId: string, y: number) => {
      const ctl = new HandController()
      const weapon = getWeapon(weaponId)
      const out: HandAction[] = []
      for (let t = 0; t <= ARM_DELAY_MS + 200; t += 16) {
        out.push(...ctl.update({ t, x: 296, y: 540, depth: 0.5, engaged: false, tracked: true }, { cam, weapon, target }).actions)
      }
      const t0 = ARM_DELAY_MS + 216
      for (let i = 0; i < 20; i++) {
        const s: HandSample = { t: t0 + 16 * i, x: 296, y, depth: 0.5, engaged: true, tracked: true, fresh: fresh && i === 0 }
        out.push(...ctl.update(s, { cam, weapon, target }).actions)
      }
      return out
    }
    expect(run(true, 'thunder-hammer', 710)).toHaveLength(0)
    expect(run(true, 'fireball', 300)).toHaveLength(0)
    // Without the flag the jump would read as a smash (why the flag exists).
    expect(run(false, 'thunder-hammer', 710).some((a) => a.type === 'slam')).toBe(true)
  })

  it('touch: a real smash right after a fresh press still slams', () => {
    const ctl = new HandController()
    const weapon = getWeapon('thunder-hammer')
    ctl.update({ t: 0, x: 296, y: 540, depth: 0.5, engaged: false, tracked: true }, { cam, weapon, target })
    const t0 = ARM_DELAY_MS + 16
    const acts: HandAction[] = []
    acts.push(...ctl.update({ t: t0, x: 200, y: 300, depth: 0.5, engaged: true, tracked: true, fresh: true }, { cam, weapon, target }).actions)
    line([200, 300], [200, 800], 6, true).forEach(([x, y, engaged], i) => {
      acts.push(...ctl.update({ t: t0 + 16 * (i + 1), x, y, depth: 0.5, engaged, tracked: true }, { cam, weapon, target }).actions)
    })
    expect(acts.filter((a) => a.type === 'slam')).toHaveLength(1)
  })

  it('hammer: a slow move does not slam', () => {
    const path = line([200, 300], [200, 400], 30, true)
    expect(play('thunder-hammer', path).actions).toHaveLength(0)
  })

  // ── realistic sampled swings: minimum-jerk motion (a real hand's bell-shaped
  // speed profile), tracker at `trackerHz` but fed every 60 Hz frame (the
  // battle screen repeats the last tracked position between camera frames).
  const minJerk = (u: number) => {
    const k = Math.max(0, Math.min(1, u))
    return 10 * k ** 3 - 15 * k ** 4 + 6 * k ** 5
  }
  function swingActions(
    weaponId: string,
    from: [number, number],
    to: [number, number],
    durMs: number,
    opts: { trackerHz: number; grip: boolean; releaseAtEnd?: boolean }
  ): HandAction[] {
    const ctl = new HandController()
    const weapon = getWeapon(weaponId)
    const out: HandAction[] = []
    const start = 600
    let held = from
    let lastTrack = -1e9
    ctl.update({ t: 0, x: from[0], y: from[1], depth: 0.5, engaged: opts.grip, tracked: true, freeSwing: true }, { cam, weapon, target })
    for (let t = 1000 / 60; t < start + durMs + 400; t += 1000 / 60) {
      if (t - lastTrack >= 1000 / opts.trackerHz - 0.01) {
        lastTrack = t
        const u = minJerk((t - start) / durMs)
        held = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u]
      }
      const engaged = opts.grip && !(opts.releaseAtEnd && t > start + durMs + 30)
      out.push(...ctl.update({ t, x: held[0], y: held[1], depth: 0.5, engaged, tracked: true, freeSwing: true }, { cam, weapon, target }).actions)
    }
    return out
  }

  it('camera: an open-hand throw hits as hard as the same swing with a fist (the free-swing factor only gates)', () => {
    const fist = swingActions('fireball', [tgt.x, 700], [tgt.x, 450], 300, { trackerHz: 30, grip: true, releaseAtEnd: true }).find((a) => a.type === 'throw')
    const open = swingActions('fireball', [tgt.x, 700], [tgt.x, 450], 300, { trackerHz: 30, grip: false }).find((a) => a.type === 'throw')
    if (!fist || fist.type !== 'throw' || !open || open.type !== 'throw') throw new Error('no throw')
    expect(open.power).toBeCloseTo(fist.power, 1)
  })

  it('camera: an open hand still has to swing faster than a fist for it to count', () => {
    // Peak ≈ 0.78 screen heights/s: enough with a fist (0.7), not open-handed (0.7 × 1.25).
    const from: [number, number] = [tgt.x, 700]
    const to: [number, number] = [tgt.x, 700 - 0.78 * 844 * 0.5 / 1.875]
    expect(swingActions('fireball', from, to, 500, { trackerHz: 30, grip: true, releaseAtEnd: true }).some((a) => a.type === 'throw')).toBe(true)
    expect(swingActions('fireball', from, to, 500, { trackerHz: 30, grip: false }).some((a) => a.type === 'throw')).toBe(false)
  })

  it('camera at 30 or 20 fps: a flick throws exactly once, on target', () => {
    for (const trackerHz of [30, 20]) {
      const thr = swingActions('fireball', [tgt.x, 700], [tgt.x, 430], 280, { trackerHz, grip: true }).filter((a) => a.type === 'throw')
      expect(thr).toHaveLength(1)
      const t0 = thr[0]
      if (t0.type !== 'throw') throw new Error('no throw')
      expect(Math.abs(t0.velocity.x)).toBeLessThan(0.3)
    }
  })

  it('hammer (camera, open hand): a smash over a quarter of the screen registers (was too strict)', () => {
    const acts = swingActions('thunder-hammer', [200, 300], [200, 500], 300, { trackerHz: 30, grip: false })
    expect(acts.filter((a) => a.type === 'slam')).toHaveLength(1)
  })

  it('hammer: calmly lowering the hand to rest does not slam', () => {
    expect(swingActions('thunder-hammer', [200, 300], [200, 500], 700, { trackerHz: 30, grip: true }).some((a) => a.type === 'slam')).toBe(false)
    expect(swingActions('thunder-hammer', [200, 300], [200, 600], 900, { trackerHz: 30, grip: false }).some((a) => a.type === 'slam')).toBe(false)
  })

  it('claws: a fast sideways swipe sends three waves', () => {
    const path = line([30, 500], [370, 500], 5, true)
    const sl = play('claws', path).actions.find((a) => a.type === 'slash')
    if (!sl || sl.type !== 'slash') throw new Error('no slash')
    expect(sl.velocities).toHaveLength(DUEL_CONFIG.slash.waves)
  })

  it('beam is on while pinching and aims where the hand points', () => {
    const { actions } = play('laser-glasses', [[100, 300, true], [100, 300, false]])
    const beams = actions.filter((a) => a.type === 'beam')
    expect(beams.map((b) => b.type === 'beam' && b.on)).toEqual([true, false])
    const first = beams[0]
    if (first.type === 'beam') expect(first.dir.x).toBeLessThan(0)
  })

  it('food: hold it at your mouth (bottom of the screen) to eat', () => {
    const frames = Math.ceil(DUEL_CONFIG.eat.holdMs / 16) + 2
    const low = cam.height * (DUEL_CONFIG.eat.mouthZoneY + 0.05)
    const path = Array.from({ length: frames }, () => [195, low, true] as [number, number, boolean])
    expect(play('banh-mi', path).actions.filter((a) => a.type === 'eat')).toHaveLength(1)
    const high = Array.from({ length: frames }, () => [195, 300, true] as [number, number, boolean])
    expect(play('banh-mi', high).actions).toHaveLength(0)
  })

  it('food: a relaxed hand resting low on the screen does not eat by accident', () => {
    const frames = Math.ceil(DUEL_CONFIG.eat.holdMs / 16) * 2
    const low = cam.height * (DUEL_CONFIG.eat.mouthZoneY + 0.05)
    const resting = Array.from({ length: frames }, () => [195, low, false] as [number, number, boolean])
    expect(play('banh-mi', resting).actions).toHaveLength(0)
  })

  it('dragon: release to summon', () => {
    const path: [number, number, boolean][] = [[200, 500, true], [200, 480, true], [200, 470, false]]
    expect(play('paper-dragon', path).actions.map((a) => a.type)).toEqual(['summon'])
  })

  it('the hand position follows the screen and is in front of the camera', () => {
    const ctl = new HandController()
    const f = ctl.update({ t: 0, x: 195, y: 422, depth: 0.5, engaged: false, tracked: true }, { cam, weapon: getWeapon('star-shield'), target })
    expect(f.handWorld.z).toBeLessThan(-0.4)
    expect(Math.abs(f.handWorld.x)).toBeLessThan(0.01)
  })

  it("a shield is held out at arm's length; a throwable stays in the hand", () => {
    const at = (weaponId: string) => {
      const f = new HandController().update({ t: 0, x: 195, y: 422, depth: 0.5, engaged: false, tracked: true }, { cam, weapon: getWeapon(weaponId), target })
      return Math.hypot(f.handWorld.x - cam.pos.x, f.handWorld.y - cam.pos.y, f.handWorld.z - cam.pos.z)
    }
    expect(at('star-shield')).toBeCloseTo(DUEL_CONFIG.shield.holdDistance)
    expect(at('fireball')).toBeCloseTo(handDistance(0.5))
  })
})

describe('doodle-duel virtual hand', () => {

  it('template hand has 21 joints, fingers above the wrist when open', () => {
    const j = hm.templateHand('open')
    expect(j).toHaveLength(21)
    expect(j[12].y).toBeGreaterThan(j[0].y + 0.15)
  })

  it('a grabbing hand has its fingertips curled in', () => {
    const open = hm.templateHand('open')
    const grab = hm.templateHand('grab')
    expect(grab[8].y).toBeLessThan(open[8].y - 0.05)
  })

  it('placed hand sits under the finger on screen, upright', () => {
    const joints = hm.placeTemplateHand(cam, 195, 600, 0.55, 'open')
    const palm = worldToScreen(cam, joints[9])
    expect(Math.abs(palm.x - 195)).toBeLessThan(40)
    const wrist = worldToScreen(cam, joints[0])
    const tip = worldToScreen(cam, joints[12])
    expect(tip.y).toBeLessThan(wrist.y)
  })

  it('a left hand is the mirror image of the right hand across the screen', () => {
    const right = hm.placeTemplateHand(cam, 290, 600, 0.55, 'open', -0.2)
    const left = hm.placeTemplateHand(cam, 100, 600, 0.55, 'open', 0.2, true)
    const r = right.map((j) => worldToScreen(cam, j))
    const l = left.map((j) => worldToScreen(cam, j))
    // Thumb tip (4) is left of the pinky tip (20) on a right hand seen from the back, and the other way round on a left hand.
    expect(Math.sign(r[4].x - r[20].x)).toBe(-Math.sign(l[4].x - l[20].x))
    // Same pose otherwise: fingertips stay above the wrist.
    expect(l[12].y).toBeLessThan(l[0].y)
  })

  it('maps video to screen like object-fit: cover, mirrored for selfie cameras', () => {
    const screen = { w: 390, h: 844 }
    const video = { w: 640, h: 480 }
    expect(hm.videoToScreen({ x: 0.5, y: 0.5 }, video, screen, false)).toEqual({ x: 195, y: 422 })
    const a = hm.videoToScreen({ x: 0.6, y: 0.5 }, video, screen, false)
    const b = hm.videoToScreen({ x: 0.6, y: 0.5 }, video, screen, true)
    expect(a.x + b.x).toBeCloseTo(390)
  })

  it('tracked landmarks land on their screen points', () => {
    const lms = Array.from({ length: 21 }, (_, i) => ({ x: 0.4 + i * 0.005, y: 0.5, z: 0 }))
    const toScreen = (l: { x: number; y: number }) => ({ x: l.x * 390, y: l.y * 844 })
    const w = hm.landmarksToWorld(cam, lms, toScreen, 0.6, 0.15)
    const s = worldToScreen(cam, w[10])
    expect(s.x).toBeCloseTo(toScreen(lms[10]).x)
  })
})

describe('doodle-duel gesture → engine (end to end)', () => {

  it.each(['fireball', 'dart', 'flip-flop', 'durian'])('a straight flick with %s hits a standing opponent', (weaponId) => {
    const s = eng.createGame({ seed: 3, hazardsEnabled: false }, [
      { id: 'p', name: 'P', avatar: '', team: 0, isBot: false },
      { id: 'b', name: 'B', avatar: '', team: 1, isBot: true },
    ])
    eng.step(s, eng.COUNTDOWN_MS)
    const p = s.fighters[0]
    const b = s.fighters[1]
    p.cards[0] = { weaponId, readyAt: 0 }
    eng.castSpell(s, 'p', 0, 0.7)
    const ctl = new HandController()
    const weapon = getWeapon(weaponId)
    const tgt = worldToScreen(cam, b.body)
    const path: [number, number, boolean][] = [[tgt.x, 700, false], [tgt.x, 700, true], [tgt.x, 700, true]]
    for (let i = 1; i <= 6; i++) path.push([tgt.x, 700 - i * 50, true])
    path.push([tgt.x, 390, false])
    path.forEach(([x, y, engaged], i) => {
      const t = i === 0 ? 0 : ARM_DELAY_MS + i * 16
      const f = ctl.update({ t, x, y, depth: 0.5, engaged, tracked: true }, { cam, weapon, target: b.body })
      eng.setHand(s, 'p', f.handWorld, f.handVel)
      for (const a of f.actions) if (a.type === 'throw') eng.throwHeld(s, 'p', a.velocity, a.power)
    })
    expect(s.projectiles).toHaveLength(1)
    const hp = b.hp
    for (let t = 0; t < 2500 && s.projectiles.length; t += 16) eng.step(s, 16)
    expect(b.hp).toBeLessThan(hp)
  })
})

import { touchRestPoint } from '@/lib/games/doodle-duel/interaction'

describe('doodle-duel touch hand resting spot', () => {
  it('rests on the drawing-hand side in portrait, above the weapon panel and card tray, mirrored for left-handers', () => {
    expect(touchRestPoint(390, 844, false)).toEqual({ x: 390 * 0.76, y: 844 * 0.64 })
    // the weapon panel starts around 72 % of a 390×844 portrait screen
    expect(touchRestPoint(390, 844, false).y).toBeLessThan(844 * 0.7)
    expect(touchRestPoint(390, 844, true).x).toBeCloseTo(390 * 0.24)
  })
  it('an empty hand tucks low (out of the way); holding something it rests high — a press below the resting hand is still never a swing', () => {
    expect(touchRestPoint(390, 844, false, false)).toEqual({ x: 390 * 0.76, y: 844 * 0.84 })
    expect(touchRestPoint(390, 844, false, true).y).toBeLessThan(touchRestPoint(390, 844, false, false).y)
    expect(touchRestPoint(844, 390, false, false).y).toBeGreaterThan(touchRestPoint(844, 390, false, true).y)
    // the press jump is covered by HandSample.fresh whichever spot the hand rests at (see the touch tests above)
  })
  it('rests higher on a short landscape screen so it is not hidden behind the cards', () => {
    const land = touchRestPoint(844, 390, false)
    expect(land.y / 390).toBeLessThan(0.66)
    expect(land.y).toBeLessThan(390 - 100)
  })
})
