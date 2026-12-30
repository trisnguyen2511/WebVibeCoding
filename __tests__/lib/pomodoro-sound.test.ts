import { AMBIENT_KINDS, DEFAULT_SOUND, LOOP_SECONDS, chimeNotes, fillSound, gainFor, restoreSound } from '@/lib/pomodoro-sound'

const RATE = 8000
/** The same numbers every run. */
function seeded(seed = 1) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
}
const make = (kind: (typeof AMBIENT_KINDS)[number], seed = 1) => {
  const out = new Float32Array(RATE * LOOP_SECONDS[kind])
  fillSound(kind, out, RATE, seeded(seed))
  return out
}
const rms = (x: Float32Array, from = 0, to = x.length) => Math.sqrt(x.slice(from, to).reduce((n, v) => n + v * v, 0) / (to - from))
/** How alike neighbouring samples are: near 1 for a rumble, near 0 for hiss. */
const smoothness = (x: Float32Array) => {
  let same = 0, power = 0
  for (let i = 1; i < x.length; i++) { same += x[i] * x[i - 1]; power += x[i] * x[i] }
  return same / power
}

describe('pomodoro sound', () => {
  it.each(AMBIENT_KINDS)('%s is audible, never clips and has no broken samples', (kind) => {
    const out = make(kind)
    expect(out.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true)
    expect(rms(out)).toBeGreaterThan(0.01)
    // Two channels made one after the other must differ, or the noise sits in the middle of the head.
    const other = new Float32Array(out.length)
    fillSound(kind, other, RATE, seeded(2))
    if (kind !== 'tick') expect(Array.from(other.slice(0, 50))).not.toEqual(Array.from(out.slice(0, 50)))
  })

  it('brown noise is a rumble, white noise a hiss, rain in between', () => {
    const [white, rain, brown] = [smoothness(make('white')), smoothness(make('rain')), smoothness(make('brown'))]
    expect(Math.abs(white)).toBeLessThan(0.05)
    expect(brown).toBeGreaterThan(0.97)
    expect(rain).toBeGreaterThan(white + 0.1)
    expect(rain).toBeLessThan(brown)
  })

  it('loops without a click: the last sample leads into the first', () => {
    for (const kind of ['brown', 'rain'] as const) {
      const out = make(kind)
      let step = 0
      for (let i = 1; i < out.length; i++) step = Math.max(step, Math.abs(out[i] - out[i - 1]))
      expect(Math.abs(out[0] - out[out.length - 1])).toBeLessThanOrEqual(step)
    }
  })

  it('the clock ticks once a second and is silent in between', () => {
    const out = make('tick')
    expect(LOOP_SECONDS.tick).toBe(2)
    expect(rms(out, 0, RATE * 0.03)).toBeGreaterThan(0.1)
    expect(rms(out, RATE, RATE * 1.03)).toBeGreaterThan(0.1)
    expect(rms(out, RATE * 0.2, RATE)).toBe(0)
    expect(rms(out, RATE * 1.2, RATE * 2)).toBe(0)
  })

  it('volume follows the slider on a curve and stays in range', () => {
    expect(gainFor('rain', 0)).toBe(0)
    expect(gainFor('rain', 50)).toBeCloseTo(gainFor('rain', 100) / 4)
    expect([gainFor('brown', 500), gainFor('brown', -5)]).toEqual([gainFor('brown', 100), 0])
    for (const kind of AMBIENT_KINDS) expect(gainFor(kind, 100)).toBeLessThanOrEqual(1)
    expect(gainFor('white', 100)).toBeLessThan(gainFor('brown', 100))
  })

  it('end of focus and end of a break ring differently', () => {
    const [focus, rest] = [chimeNotes('focus'), chimeNotes('break')]
    expect(focus.map((n) => n.pitch)).not.toEqual(rest.map((n) => n.pitch))
    expect(focus[focus.length - 1].pitch).toBeGreaterThan(focus[0].pitch) // up: time to rest
    expect(rest[rest.length - 1].pitch).toBeLessThan(rest[0].pitch) // down: back to work
    for (const n of [...focus, ...rest]) expect(n.at + n.length).toBeLessThan(3)
  })

  it('reads saved settings defensively', () => {
    for (const bad of [null, 3, 'x', [], {}]) expect(restoreSound(bad)).toEqual(DEFAULT_SOUND)
    expect(restoreSound({ kind: 'rain', volume: 250, onBreak: true, chime: false })).toEqual({ kind: 'rain', volume: 100, onBreak: true, chime: false })
    expect(restoreSound({ kind: 'mp3', volume: 'loud', onBreak: 1 })).toEqual(DEFAULT_SOUND)
    expect(DEFAULT_SOUND.kind).toBe('off') // nothing plays until it is asked for
  })
})
