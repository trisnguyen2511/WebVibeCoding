import type { Landmark } from '@/lib/games/doodle-duel/hand-pose'
import { WATCH, createWatchGesture, fingerAimZ, twoFingers3d, watchUpdate } from '@/lib/games/doodle-duel/watch-gesture'

/**
 * A synthetic hand: wrist at (0.5, 0.7), knuckles above it, palm `s` units big.
 * `aim`: where index + middle point — 'me' (at the camera: −z), 'away' (+z), 'up' (in the picture).
 * Ring + pinky folded back towards the palm. `spread` keeps the two fingers apart.
 */
function hand(aim: 'me' | 'away' | 'up', s = 0.12, fold = true): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7, z: 0 }))
  const w = { x: 0.5, y: 0.7, z: 0 }
  lm[0] = w
  const knuckle = (dx: number) => ({ x: w.x + dx * s, y: w.y - s, z: 0 })
  const dir = aim === 'me' ? { x: 0, y: -0.15, z: -1 } : aim === 'away' ? { x: 0, y: -0.5, z: 0.85 } : { x: 0, y: -1, z: 0 }
  const finger = (base: number, dx: number, out: boolean) => {
    const m = knuckle(dx)
    lm[base] = m
    for (let k = 1; k <= 3; k++) {
      const r = out ? k * 0.33 * s : k * 0.12 * s
      // folded fingers curl back towards the wrist
      const d = out ? dir : { x: 0, y: 0.9, z: -0.3 }
      lm[base + k] = { x: m.x + d.x * r + (out ? dx * 0.05 * k * s : 0), y: m.y + d.y * r, z: (m.z ?? 0) + d.z * r }
    }
  }
  finger(1, -0.45, false) // thumb, folded
  finger(5, -0.18, true) // index
  finger(9, 0.08, true) // middle
  finger(13, 0.3, !fold) // ring
  finger(17, 0.5, !fold) // pinky
  return lm
}

function run(g: ReturnType<typeof createWatchGesture>, steps: { lm: Landmark[] | null; palm: number; dt: number }[], t0 = 0) {
  let t = t0
  let fired = false
  let lastArmed = false
  for (const s of steps) {
    t += s.dt
    const f = watchUpdate(g, s.lm, s.palm, t)
    fired = fired || f.fired
    lastArmed = f.armed
  }
  return { fired, armed: lastArmed, t }
}

const repeat = (n: number, step: { lm: Landmark[] | null; palm: number; dt: number }) => Array.from({ length: n }, () => step)

describe('👁️ "I\'m watching you" sign: look straight at the opponent again', () => {
  it('reads two fingers in 3D, even aimed straight at the camera', () => {
    expect(twoFingers3d(hand('me'))).toBe(true)
    expect(twoFingers3d(hand('away'))).toBe(true)
    expect(twoFingers3d(hand('me', 0.12, false))).toBe(false) // open hand
    expect(fingerAimZ(hand('me'))).toBeLessThan(WATCH.towardZ)
    expect(fingerAimZ(hand('away'))).toBeGreaterThan(WATCH.awayZ)
    expect(Math.abs(fingerAimZ(hand('up')))).toBeLessThan(0.1)
  })

  it('fires on: two fingers at me, close — then turned to the opponent and pulled away', () => {
    const g = createWatchGesture()
    const a = run(g, repeat(8, { lm: hand('me', 0.16), palm: 0.16, dt: 33 }))
    expect(a.armed).toBe(true)
    const b = run(g, [{ lm: hand('away', 0.11), palm: 0.11, dt: 33 }], a.t)
    expect(b.fired).toBe(true)
  })

  it('does not fire without pulling the hand away', () => {
    const g = createWatchGesture()
    const a = run(g, repeat(8, { lm: hand('me', 0.16), palm: 0.16, dt: 33 }))
    const b = run(g, repeat(10, { lm: hand('away', 0.155), palm: 0.155, dt: 33 }), a.t)
    expect(b.fired).toBe(false)
  })

  it('a quick flick past "at me" (shorter than the hold) does not arm', () => {
    const g = createWatchGesture()
    const a = run(g, repeat(3, { lm: hand('me', 0.16), palm: 0.16, dt: 33 }))
    const b = run(g, [{ lm: hand('away', 0.1), palm: 0.1, dt: 33 }], a.t)
    expect(b.fired).toBe(false)
  })

  it('the everyday ✌️ (fingers up) and pointing never trigger it', () => {
    const g = createWatchGesture()
    const r = run(g, [...repeat(20, { lm: hand('up', 0.16), palm: 0.16, dt: 33 }), ...repeat(10, { lm: hand('up', 0.1), palm: 0.1, dt: 33 })])
    expect(r.fired).toBe(false)
    expect(r.armed).toBe(false)
  })

  it('gives up if the turn comes too late, or the hand leaves the camera', () => {
    const g = createWatchGesture()
    const a = run(g, repeat(8, { lm: hand('me', 0.16), palm: 0.16, dt: 33 }))
    const late = run(g, [{ lm: hand('up', 0.16), palm: 0.16, dt: WATCH.windowMs + 50 }, { lm: hand('away', 0.1), palm: 0.1, dt: 33 }], a.t)
    expect(late.fired).toBe(false)

    const g2 = createWatchGesture()
    const b = run(g2, repeat(8, { lm: hand('me', 0.16), palm: 0.16, dt: 33 }))
    const lost = run(g2, [{ lm: null, palm: 0, dt: WATCH.lostMs + 50 }, { lm: hand('away', 0.1), palm: 0.1, dt: 33 }], b.t)
    expect(lost.fired).toBe(false)
  })

  it('keeps other hand gestures off while armed and just after it fires, then has a cooldown', () => {
    const g = createWatchGesture()
    let t = 0
    let busyWhileArmed = true
    for (let i = 0; i < 8; i++) {
      t += 33
      const f = watchUpdate(g, hand('me', 0.16), 0.16, t)
      if (f.armed && !f.busy) busyWhileArmed = false
    }
    expect(busyWhileArmed).toBe(true)
    t += 33
    expect(watchUpdate(g, hand('away', 0.1), 0.1, t).fired).toBe(true)
    expect(watchUpdate(g, hand('up', 0.1), 0.1, t + 100).busy).toBe(true)
    expect(watchUpdate(g, hand('up', 0.1), 0.1, t + WATCH.settleMs + 50).busy).toBe(false)
    // right away again: cooldown
    const again = run(g, [...repeat(8, { lm: hand('me', 0.16), palm: 0.16, dt: 33 }), { lm: hand('away', 0.1), palm: 0.1, dt: 33 }], t + WATCH.settleMs + 60)
    expect(again.fired).toBe(false)
  })
})
