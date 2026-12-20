// Siêu Anh Hùng hand signs (camera) + the touch double-tap, and how the hand controller turns them into actions.

import { makeCamera, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { classifyPose, Landmark } from '@/lib/games/doodle-duel/hand-pose'
import {
  DoubleTap,
  SIGN_ENTER_MS,
  SIGN_EXIT_MS,
  SIGN_HINT_AFTER_MS,
  SIGN_POINT_GRACE_MS,
  SNAP,
  SignPenGate,
  SignTracker,
  SnapDetector,
  classifySign,
  signEngaged,
  signHintDue,
} from '@/lib/games/doodle-duel/hand-sign'
import { ARM_DELAY_MS, HandAction, HandController, HandSample, touchRestPoint } from '@/lib/games/doodle-duel/interaction'
import { v3 } from '@/lib/games/doodle-duel/vec'
import { getWeapon } from '@/lib/games/doodle-duel/weapons'

type Fingers = { index: boolean; middle: boolean; ring: boolean; pinky: boolean }
const NAMES = ['index', 'middle', 'ring', 'pinky'] as const
// Knuckle (MCP), middle joint (PIP), two more joints, tip — MediaPipe numbering.
const BASE = { index: 5, middle: 9, ring: 13, pinky: 17 } as const

/**
 * An upright right hand, palm to the camera (image coords, y down). `width` scales the knuckle
 * row (0 ≈ seen edge-on), `spread` fans the extended fingertips out.
 */
function hand(ext: Fingers, opts: { width?: number; spread?: number; thumb?: Landmark } = {}): Landmark[] {
  const width = opts.width ?? 1
  const spread = opts.spread ?? 1
  const wrist = { x: 0.5, y: 0.8 }
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ ...wrist }))
  NAMES.forEach((n, i) => {
    const off = (i - 1.5) / 1.5 // -1 … 1
    const mcp = { x: 0.5 + off * 0.08 * width, y: 0.6 }
    const b = BASE[n]
    lm[b] = mcp
    if (ext[n]) {
      const dx = off * 0.03 * spread
      lm[b + 1] = { x: mcp.x + dx * 0.4, y: mcp.y - 0.07 }
      lm[b + 2] = { x: mcp.x + dx * 0.7, y: mcp.y - 0.12 }
      lm[b + 3] = { x: mcp.x + dx, y: mcp.y - 0.18 }
    } else {
      lm[b + 1] = { x: mcp.x, y: mcp.y - 0.06 }
      lm[b + 2] = { x: mcp.x, y: mcp.y - 0.02 }
      lm[b + 3] = { x: mcp.x, y: mcp.y + 0.03 }
    }
  })
  // Thumb tucked in front of the palm unless placed.
  lm[1] = { x: 0.44, y: 0.76 }
  lm[2] = { x: 0.41, y: 0.72 }
  lm[3] = { x: 0.4, y: 0.69 }
  lm[4] = opts.thumb ?? { x: 0.42, y: 0.66 }
  return lm
}

/** Rotate a hand around its wrist (degrees, clockwise on screen). */
function rotate(lm: Landmark[], deg: number): Landmark[] {
  const a = (deg * Math.PI) / 180
  const w = lm[0]
  return lm.map((p) => {
    const x = p.x - w.x
    const y = p.y - w.y
    return { x: w.x + x * Math.cos(a) - y * Math.sin(a), y: w.y + x * Math.sin(a) + y * Math.cos(a) }
  })
}

const SPIDER = hand({ index: true, middle: false, ring: false, pinky: true })
const PALM = hand({ index: true, middle: true, ring: true, pinky: true })
const POINT = hand({ index: true, middle: false, ring: false, pinky: false })
const PEACE = hand({ index: true, middle: true, ring: false, pinky: false }, { spread: 3 })
const FIST = hand({ index: false, middle: false, ring: false, pinky: false })
/** Thumb pressed on the (straight) middle fingertip. */
const SNAP_PRESS = (() => {
  const lm = hand({ index: false, middle: true, ring: false, pinky: false })
  return hand({ index: false, middle: true, ring: false, pinky: false }, { thumb: { ...lm[12] } })
})()
/** Just after the snap: middle finger slapped down, thumb flung away. */
const SNAP_OPEN = hand({ index: false, middle: false, ring: false, pinky: false }, { thumb: { x: 0.3, y: 0.56 } })
/** Half way: thumb sliding off slowly. */
const SNAP_HALF = hand({ index: false, middle: true, ring: false, pinky: false }, { thumb: { x: 0.38, y: 0.42 } })

describe('classifySign — single frames', () => {
  it('reads 🤟 and ✋', () => {
    expect(classifySign(SPIDER)).toBe('spider')
    expect(classifySign(PALM)).toBe('palm')
    // A little tilt is still fine.
    expect(classifySign(rotate(PALM, 20))).toBe('palm')
    expect(classifySign(rotate(SPIDER, -30))).toBe('spider')
  })

  it('does not mistake the existing poses for signs', () => {
    expect(classifySign(POINT)).toBeNull()
    expect(classifySign(PEACE)).toBeNull()
    expect(classifySign(FIST)).toBeNull()
    expect(classifySign(SNAP_PRESS)).toBeNull()
    expect(classifySign([])).toBeNull()
  })

  it('✋ must face the camera: sideways, edge-on or bunched fingers are not a palm', () => {
    expect(classifySign(rotate(PALM, 80))).toBeNull()
    expect(classifySign(rotate(PALM, 180))).toBeNull()
    expect(classifySign(hand({ index: true, middle: true, ring: true, pinky: true }, { width: 0.2 }))).toBeNull()
    expect(classifySign(hand({ index: true, middle: true, ring: true, pinky: true }, { spread: -2.6 }))).toBeNull()
  })

  it('leaves the basic pose classifier as it was (☝️ ✌️ ✋ ✊ still read the same)', () => {
    expect(classifyPose(POINT)).toBe('point')
    expect(classifyPose(PEACE)).toBe('peace')
    expect(classifyPose(PALM)).toBe('open')
    expect(classifyPose(FIST)).toBe('grab')
  })
})

describe('SignTracker — hysteresis', () => {
  it('a sign counts only after being held, then is kept through a one-frame dropout', () => {
    const t = new SignTracker()
    expect(t.update(0, 'spider')).toEqual({ sign: null, entered: null })
    expect(t.update(SIGN_ENTER_MS.spider - 10, 'spider').sign).toBeNull()
    expect(t.update(SIGN_ENTER_MS.spider, 'spider')).toEqual({ sign: 'spider', entered: 'spider' })
    expect(t.update(SIGN_ENTER_MS.spider + 33, 'spider').entered).toBeNull()
    // One misread frame: still on.
    expect(t.update(SIGN_ENTER_MS.spider + 66, null).sign).toBe('spider')
    expect(t.update(SIGN_ENTER_MS.spider + 99, 'spider').sign).toBe('spider')
    // Gone for longer than SIGN_EXIT_MS: dropped.
    const t0 = SIGN_ENTER_MS.spider + 132
    t.update(t0, null)
    expect(t.update(t0 + SIGN_EXIT_MS, null).sign).toBeNull()
  })

  it('a single flicker frame never fires', () => {
    const t = new SignTracker()
    t.update(0, 'palm')
    expect(t.update(33, null).sign).toBeNull()
    expect(t.update(200, null).sign).toBeNull()
  })
})

describe('SnapDetector', () => {
  function feed(frames: [number, Landmark[] | null][]): boolean[] {
    const d = new SnapDetector()
    return frames.map(([t, lm]) => d.update(t, lm))
  }

  it('press, then a quick fling apart = one snap', () => {
    const out = feed([
      [0, SNAP_PRESS],
      [33, SNAP_PRESS],
      [66, SNAP_PRESS],
      [100, SNAP_OPEN],
    ])
    expect(out).toEqual([false, false, false, true])
  })

  it('fist → open hand is not a snap (no fingertip pressed out from the palm)', () => {
    expect(feed([[0, FIST], [33, FIST], [66, FIST], [100, PALM], [133, SNAP_OPEN]])).not.toContain(true)
  })

  it('a slow opening is not a snap', () => {
    const frames: [number, Landmark[]][] = [[0, SNAP_PRESS], [100, SNAP_PRESS]]
    for (let t = 133; t < 133 + SNAP.windowMs + 100; t += 33) frames.push([t, SNAP_HALF])
    frames.push([133 + SNAP.windowMs + 120, SNAP_OPEN])
    expect(feed(frames)).not.toContain(true)
  })

  it('a too-brief touch is not a snap, and losing the hand cancels', () => {
    expect(feed([[0, SNAP_PRESS], [20, SNAP_OPEN]])).not.toContain(true)
    expect(feed([[0, SNAP_PRESS], [100, SNAP_PRESS], [133, null], [166, SNAP_OPEN]])).not.toContain(true)
  })

  it('a cooldown stops a double fire', () => {
    const out = feed([
      [0, SNAP_PRESS],
      [100, SNAP_PRESS],
      [133, SNAP_OPEN],
      [166, SNAP_PRESS],
      [266, SNAP_PRESS],
      [300, SNAP_OPEN],
    ])
    expect(out.filter(Boolean)).toHaveLength(1)
  })
})

describe('DoubleTap (touch snap)', () => {
  it('two taps close in time and place', () => {
    const d = new DoubleTap()
    expect(d.press(0, 100, 100)).toBe(false)
    expect(d.press(200, 110, 105)).toBe(true)
    // A third tap starts over.
    expect(d.press(300, 110, 105)).toBe(false)
  })

  it('too slow or too far apart is two single taps', () => {
    const d = new DoubleTap()
    d.press(0, 100, 100)
    expect(d.press(500, 100, 100)).toBe(false)
    expect(d.press(600, 300, 100)).toBe(false)
  })
})

describe('SignPenGate — 🤟 never starts a drawing', () => {
  it('with the web shooter in hand: the sign lifts the pen; ☝️ draws only after a short grace', () => {
    const g = new SignPenGate()
    expect(g.filter(0, 'point', 'spider', 'spider')).toBe('other')
    expect(g.filter(33, 'point', null, 'spider')).toBe('other')
    expect(g.filter(33 + SIGN_POINT_GRACE_MS, 'point', null, 'spider')).toBe('point')
    expect(g.filter(300, 'grab', null, 'spider')).toBe('grab')
  })

  it('with any other item (or none) poses pass straight through', () => {
    const g = new SignPenGate()
    expect(g.filter(0, 'point', 'spider', null)).toBe('point')
    expect(g.filter(0, 'point', 'palm', 'palm')).toBe('point')
    expect(g.filter(0, 'pinch', null, 'snap')).toBe('pinch')
  })
})

describe('signEngaged / signHintDue', () => {
  it('sign items engage only on their sign; others keep the normal rule', () => {
    expect(signEngaged(null, null, 'grab', true)).toBe(true)
    expect(signEngaged(undefined, 'spider', 'open', false)).toBe(false)
    expect(signEngaged('spider', 'spider', 'point', false)).toBe(true)
    expect(signEngaged('spider', null, 'grab', true)).toBe(false)
    expect(signEngaged('palm', 'palm', 'open', false)).toBe(true)
    expect(signEngaged('palm', null, 'pinch', true)).toBe(false)
    expect(signEngaged('fist', null, 'grab', true)).toBe(true)
    expect(signEngaged('fist', null, 'pinch', true)).toBe(false)
    expect(signEngaged('snap', null, 'grab', true)).toBe(false)
  })

  it('hints only after holding the item a while without making the sign', () => {
    expect(signHintDue(null, 10_000, 0, -1e9)).toBe(false)
    expect(signHintDue('palm', SIGN_HINT_AFTER_MS - 1, 0, -1e9)).toBe(false)
    expect(signHintDue('palm', SIGN_HINT_AFTER_MS, 0, -1e9)).toBe(true)
    expect(signHintDue('palm', SIGN_HINT_AFTER_MS + 100, 0, 1000)).toBe(false)
  })
})

describe('hand controller — hero items', () => {
  const cam = makeCamera(390, 844)
  const target = v3(0, DUEL_CONFIG.world.opponentBodyY, -DUEL_CONFIG.world.arenaLength)
  const tgt = worldToScreen(cam, target)

  function play(weaponId: string, frames: Partial<HandSample>[], stepMs = 16): HandAction[] {
    const ctl = new HandController()
    const weapon = getWeapon(weaponId)
    const out: HandAction[] = []
    ctl.update({ t: 0, x: tgt.x, y: 700, depth: 0.5, engaged: false, tracked: true }, { cam, weapon, target })
    frames.forEach((f, i) => {
      const s: HandSample = { t: ARM_DELAY_MS + stepMs * (i + 1), x: tgt.x, y: 700, depth: 0.5, engaged: false, tracked: true, ...f }
      out.push(...ctl.update(s, { cam, weapon, target }).actions)
    })
    return out
  }

  it('repulsor: holding the sign charges and fires a full blast by itself', () => {
    const n = Math.ceil(DUEL_CONFIG.heroes.blastChargeMs / 16) + 2
    const acts = play('repulsor-glove', Array.from({ length: n }, () => ({ engaged: true })))
    const blasts = acts.filter((a) => a.type === 'blast')
    expect(blasts).toHaveLength(1)
    const b = blasts[0]
    if (b.type !== 'blast') throw new Error('no blast')
    expect(b.charge).toBe(1)
    expect(b.velocity.z).toBeLessThan(0)
  })

  it('repulsor: let go half way = a weaker blast; a quick tap = nothing', () => {
    const half = Math.round((DUEL_CONFIG.heroes.blastChargeMs * 0.6) / 16)
    const acts = play('repulsor-glove', [...Array.from({ length: half }, () => ({ engaged: true })), { engaged: false }])
    const b = acts.find((a) => a.type === 'blast')
    expect(b && b.type === 'blast' && b.charge).toBeGreaterThanOrEqual(DUEL_CONFIG.heroes.blastMinCharge)
    expect(b && b.type === 'blast' && b.charge).toBeLessThan(1)
    expect(play('repulsor-glove', [{ engaged: true }, { engaged: true }, { engaged: false }]).some((a) => a.type === 'blast')).toBe(false)
  })

  it('gauntlet: a snap fires once', () => {
    const acts = play('six-gem-gauntlet', [{ snap: false }, { snap: true }, { snap: true }])
    expect(acts.map((a) => a.type)).toEqual(['snap'])
  })

  it('boomerang shield: a hard upward flick with the hand gripped throws it; holding still keeps it', () => {
    const flick: Partial<HandSample>[] = [
      ...Array.from({ length: 3 }, () => ({ engaged: true, y: 700 })),
      ...Array.from({ length: 6 }, (_, i) => ({ engaged: true, y: 700 - (i + 1) * 50 })),
      { engaged: false, y: 380 },
    ]
    expect(play('boomerang-shield', flick).some((a) => a.type === 'throw')).toBe(true)
    expect(play('boomerang-shield', Array.from({ length: 12 }, () => ({ engaged: true })))).toEqual([])
    // A plain shield never flies.
    expect(play('star-shield', flick).some((a) => a.type === 'throw')).toBe(false)
  })
})

describe('touch rest spot for worn gauntlets', () => {
  it('rests a little higher than a held item so the wrist device clears the panel', () => {
    for (const [w, h] of [[390, 844], [844, 390]]) {
      const worn = touchRestPoint(w, h, false, 'worn')
      const held = touchRestPoint(w, h, false, true)
      expect(worn.x).toBe(held.x)
      expect(worn.y).toBeLessThan(held.y)
      expect(worn.y).toBeGreaterThan(h * 0.5)
    }
  })
})
