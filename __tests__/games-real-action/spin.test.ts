import { FingerSpin, Spin, type Vec } from '@/lib/games/real-action/spin'

const G = 9.81
/** A repeatable "random" −1…1. */
const noise = (seed: number) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s / 2147483647) * 2 - 1 } }

/** Feeds `seconds` of acceleration, differentiated from where the hand is, plus gravity as the phone sees it. */
function play(hand: (t: number) => Vec, seconds: number, o: { hz?: number; grain?: number; tilt?: (t: number) => number; spin?: Spin } = {}) {
  const { hz = 60, grain = 0.4, tilt = () => 0.4 } = o
  const spin = o.spin ?? new Spin()
  const rnd = noise(7)
  const h = 1e-3
  for (let i = 0; i < seconds * hz; i++) {
    const t = i / hz
    const [p, c, n] = [hand(t - h), hand(t), hand(t + h)]
    const acc = (k: keyof Vec) => (p[k] - 2 * c[k] + n[k]) / (h * h)
    const a = tilt(t)
    // The phone is turned about its x axis by `a`.
    const y = acc('y') + G, z = acc('z')
    spin.push({ x: acc('x') + rnd() * grain, y: y * Math.cos(a) + z * Math.sin(a) + rnd() * grain, z: -y * Math.sin(a) + z * Math.cos(a) + rnd() * grain }, 1000 + t * 1000)
  }
  return spin
}
/** Circles up and forward, as when winding wool. */
const wind = (perSecond: number, r = 0.12, flat = 1) => (t: number): Vec => ({ x: 0, y: r * Math.sin(2 * Math.PI * perSecond * t), z: r * flat * Math.cos(2 * Math.PI * perSecond * t) })

describe('counting circles of the hand', () => {
  it.each([[1.5, 0.15], [2.5, 0.12], [3.5, 0.1], [5, 0.07]])('%p turns a second', (f, r) => {
    const { turns } = play(wind(f, r), 10)
    // It takes about half a second to be sure that it is a circle.
    expect(turns).toBeGreaterThan(f * 9.3)
    expect(turns).toBeLessThan(f * 10 + 0.5)
  })
  it('counts the same on a slow sensor', () => {
    expect(play(wind(3), 10, { hz: 30 }).turns).toBeGreaterThan(28)
  })
  it('counts squashed circles, whichever way round', () => {
    expect(play(wind(3, 0.12, 0.35), 10).turns).toBeGreaterThan(28)
    expect(play((t) => wind(3)(-t), 10).turns).toBeGreaterThan(28)
  })
  it('counts when the wrist rocks along', () => {
    const { turns } = play(wind(3), 10, { tilt: (t) => 0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * t) })
    expect(turns).toBeGreaterThan(28)
    expect(turns).toBeLessThan(31)
  })
  it('counts when the phone tumbles with the circle', () => {
    const { turns } = play(wind(2.5, 0.05), 10, { tilt: (t) => 2 * Math.PI * 2.5 * t })
    expect(turns).toBeGreaterThan(23)
    expect(turns).toBeLessThan(26)
  })
  it('is not doubled by an uneven arm', () => {
    const uneven = (t: number): Vec => { const c = wind(3)(t), d = wind(6, 0.014)(t + 0.05); return { x: 0, y: c.y + d.y, z: c.z + d.z } }
    const { turns } = play(uneven, 10)
    expect(turns).toBeGreaterThan(28)
    expect(turns).toBeLessThan(31)
  })
  it('a stronger arm gains nothing', () => {
    expect(Math.abs(play(wind(3, 0.08), 10).turns - play(wind(3, 0.2), 10).turns)).toBeLessThan(0.5)
  })
})

describe('what is not a circle', () => {
  it('a phone lying still, or held', () => {
    expect(play(() => ({ x: 0, y: 0, z: 0 }), 10).turns).toBeLessThan(0.1)
    expect(play((t) => ({ x: 0.01 * Math.sin(5 * t), y: 0.01 * Math.sin(3 * t), z: 0 }), 10).turns).toBeLessThan(0.3)
  })
  it.each([3, 5, 7])('shaking, %p times a second', (f) => {
    const spin = play((t) => ({ x: 0.004 * Math.cos(2 * Math.PI * f * t), y: 0.08 * Math.sin(2 * Math.PI * f * t), z: 0.05 * Math.sin(2 * Math.PI * f * t) }), 10)
    expect(spin.turns).toBeLessThan(1)
    expect(spin.shaky).toBe(true)
  })
  it('does not call circles shaking', () => expect(play(wind(3), 5).shaky).toBe(false))
})

it('keeps the count over a gap in the readings', () => {
  const spin = play(wind(3), 4)
  const before = spin.turns
  spin.push({ x: 0, y: G, z: 0 }, 9000)
  expect(spin.turns).toBe(before)
  spin.reset()
  expect(spin.turns).toBe(0)
})

it('counts a finger going round, and not one going to and fro', () => {
  const round = new FingerSpin(), fro = new FingerSpin()
  for (let i = 0; i <= 360; i++) {
    const a = (i / 36) * 2 * Math.PI
    round.move(-90 * Math.cos(a), 90 * Math.sin(a))
    fro.move(90 * Math.cos(Math.sin(a)), 90 * Math.sin(Math.sin(a)))
  }
  expect(round.turns).toBeCloseTo(10)
  expect(fro.turns).toBeLessThan(0.4)
})
