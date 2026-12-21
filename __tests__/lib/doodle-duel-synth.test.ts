import {
  DEFAULT_ATTACK_S,
  ENV_FLOOR,
  VOICE_CAP,
  driveCurve,
  driveKey,
  envelopeAt,
  envelopePoints,
  glideTime,
  impulseResponse,
  noiseSamples,
  noteVoices,
  seededRandom,
  soundVoices,
  voiceBudgetAllows,
} from '@/lib/games/doodle-duel/synth'
import type { Note } from '@/lib/games/doodle-duel/weapon-fx'

const tone = (extra: Partial<Note> = {}): Note => ({ wave: 'sine', f: 440, dur: 0.3, vol: 0.2, ...extra })
const rms = (d: Float32Array) => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length)
const roughness = (d: Float32Array) => {
  let s = 0
  for (let i = 1; i < d.length; i++) s += Math.abs(d[i] - d[i - 1])
  return s / (d.length - 1)
}

describe('doodle-duel synth: envelopes', () => {
  it('defaults to the old punchy shape: 12 ms exponential click-in, exponential decay to silence at dur', () => {
    const pts = envelopePoints(tone())
    expect(pts.map((p) => p.kind)).toEqual(['set', 'exp', 'exp'])
    expect(pts[0]).toEqual({ t: 0, v: ENV_FLOOR, kind: 'set' })
    expect(pts[1].t).toBeCloseTo(DEFAULT_ATTACK_S)
    expect(pts[1].v).toBe(1)
    expect(pts[2].t).toBeCloseTo(0.3)
    expect(pts[2].v).toBe(ENV_FLOOR)
  })

  it('very short notes keep the attack within a third of the note', () => {
    expect(envelopePoints(tone({ dur: 0.012 }))[1].t).toBeCloseTo(0.004)
  })

  it('a long attack + hold gives a swell, a plateau, then the decay', () => {
    const pts = envelopePoints(tone({ dur: 0.6, attack: 0.4, hold: 0.1 }))
    expect(pts.map((p) => p.t)).toEqual([0, 0.4, 0.5, 0.6])
    expect(envelopeAt(pts, 0.45)).toBeCloseTo(1)
    expect(envelopeAt(pts, 0.2)).toBeLessThan(0.05) // exponential swell stays low, then rushes up
    expect(envelopeAt(pts, 0.39)).toBeGreaterThan(0.7)
  })

  it("'lin' curve starts and ends at true silence and fades evenly", () => {
    const pts = envelopePoints(tone({ dur: 1, attack: 0.5, curve: 'lin' }))
    expect(pts[0].v).toBe(0)
    expect(pts[pts.length - 1].v).toBe(0)
    expect(envelopeAt(pts, 0.25)).toBeCloseTo(0.5)
    expect(envelopeAt(pts, 0.75)).toBeCloseTo(0.5)
  })

  it('attack / hold never run past the note, and times only go forward', () => {
    for (const extra of [{ attack: 5 }, { attack: 0.2, hold: 9 }, { hold: 0.5 }, { attack: 0 }] as Partial<Note>[]) {
      const pts = envelopePoints(tone(extra))
      for (let i = 1; i < pts.length; i++) expect(pts[i].t).toBeGreaterThanOrEqual(pts[i - 1].t)
      expect(pts[pts.length - 1].t).toBeCloseTo(0.3)
      expect(pts[1].t).toBeGreaterThan(0)
      expect(pts[1].t).toBeLessThan(0.3)
    }
  })

  it('glide time defaults to the whole note and is clamped to it', () => {
    expect(glideTime({ dur: 0.4 })).toBeCloseTo(0.4)
    expect(glideTime({ dur: 0.4, glide: 0.05 })).toBeCloseTo(0.05)
    expect(glideTime({ dur: 0.4, glide: 2 })).toBeCloseTo(0.4)
  })
})

describe('doodle-duel synth: drive (soft clip)', () => {
  it('stays within ±1, hits the rails at the ends, is odd-symmetric and monotonic', () => {
    for (const d of [0, 0.3, 1]) {
      const c = driveCurve(d, 513)
      expect(c.length).toBe(513)
      expect(c[0]).toBeCloseTo(-1)
      expect(c[512]).toBeCloseTo(1)
      expect(c[256]).toBeCloseTo(0)
      for (let i = 0; i < c.length; i++) {
        expect(Math.abs(c[i])).toBeLessThanOrEqual(1 + 1e-6)
        expect(c[i]).toBeCloseTo(-c[c.length - 1 - i], 5)
        if (i) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1])
      }
    }
  })

  it('more drive = more gain on quiet signals (punch) and more squash (grit)', () => {
    const slope = (d: number) => {
      const c = driveCurve(d, 1001)
      return (c[501] - c[499]) / (4 / 1000)
    }
    expect(slope(0)).toBeLessThan(1.4)
    expect(slope(0.5)).toBeGreaterThan(slope(0))
    expect(slope(1)).toBeGreaterThan(slope(0.5))
    expect(slope(1)).toBeGreaterThan(5)
  })

  it('buckets drive amounts so only a few curves are ever built', () => {
    expect(driveKey(0.52)).toBe(0.5)
    expect(driveKey(0.53)).toBe(0.55)
    expect(driveKey(-1)).toBe(0)
    expect(driveKey(7)).toBe(1)
  })
})

describe('doodle-duel synth: noise colours', () => {
  it('seeded random is deterministic and in [0, 1)', () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    for (let i = 0; i < 100; i++) {
      const x = a()
      expect(x).toBe(b())
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
    expect(seededRandom(1)()).not.toBe(seededRandom(2)())
  })

  it('every colour is centred, equally loud and never clips', () => {
    for (const c of ['white', 'pink', 'brown'] as const) {
      const d = noiseSamples(c, 20000, seededRandom(3))
      expect(d.length).toBe(20000)
      expect(rms(d)).toBeGreaterThan(0.45)
      expect(rms(d)).toBeLessThan(0.52)
      expect(Math.abs(d.reduce((s, x) => s + x, 0) / d.length)).toBeLessThan(0.02)
      for (let i = 0; i < d.length; i++) expect(Math.abs(d[i])).toBeLessThanOrEqual(1)
    }
  })

  it('white hisses, pink is softer, brown rumbles (less sample-to-sample change)', () => {
    const w = roughness(noiseSamples('white', 20000, seededRandom(5)))
    const p = roughness(noiseSamples('pink', 20000, seededRandom(5)))
    const b = roughness(noiseSamples('brown', 20000, seededRandom(5)))
    expect(p).toBeLessThan(w * 0.8)
    expect(b).toBeLessThan(p * 0.5)
  })
})

describe('doodle-duel synth: room reverb impulse', () => {
  const [l, r] = impulseResponse(8000, 1.3, 7)

  it('is stereo, RT60-long, finite and reproducible', () => {
    expect(l.length).toBe(Math.floor(8000 * 1.3))
    expect(r.length).toBe(l.length)
    for (let i = 0; i < l.length; i++) expect(Number.isFinite(l[i])).toBe(true)
    expect(Array.from(impulseResponse(8000, 1.3, 7)[0].slice(0, 50))).toEqual(Array.from(l.slice(0, 50)))
    expect(Array.from(l.slice(0, 200))).not.toEqual(Array.from(r.slice(0, 200)))
  })

  it('decays: the last tenth is ≥ 40 dB quieter than the first', () => {
    const tenth = Math.floor(l.length / 10)
    const head = rms(l.slice(0, tenth))
    const tail = rms(l.slice(l.length - tenth))
    expect(20 * Math.log10(tail / head)).toBeLessThan(-40)
  })

  it('the tail gets darker as it fades (smoother late than early)', () => {
    const q = Math.floor(l.length / 4)
    const early = l.slice(0, q)
    const late = l.slice(2 * q, 3 * q)
    expect(roughness(late) / rms(late)).toBeLessThan(roughness(early) / rms(early))
  })
})

describe('doodle-duel synth: voice budget', () => {
  it('counts every source: oscillators, unison copies, LFOs, FM modulators', () => {
    expect(noteVoices(tone())).toBe(1)
    expect(noteVoices(tone({ unison: { voices: 3, cents: 10 } }))).toBe(3)
    expect(noteVoices(tone({ unison: { voices: 3, cents: 10 }, vibrato: { rate: 5, depth: 10 }, fm: { ratio: 2, index: 1 } }))).toBe(5)
    // Noise ignores FM / unison but its filter wobble is a real LFO.
    expect(noteVoices({ wave: 'noise', f: 900, dur: 0.2, vol: 0.2, vibrato: { rate: 9, depth: 400 } })).toBe(2)
    expect(soundVoices([tone(), tone({ fm: { ratio: 1, index: 3 } })])).toBe(3)
  })

  it('a sound starts only if it fits (an idle player always lets one through)', () => {
    expect(voiceBudgetAllows(0, 200)).toBe(true)
    expect(voiceBudgetAllows(VOICE_CAP - 10, 10)).toBe(true)
    expect(voiceBudgetAllows(VOICE_CAP - 10, 11)).toBe(false)
  })
})
