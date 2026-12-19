import { ARENAS } from '@/lib/games/doodle-duel/arenas'
import { BARS_PER_LOOP, THEMES, barNotes, degreeToMidi, intensityFor, midiToHz, stepSeconds } from '@/lib/games/doodle-duel/music'

const inScale = (theme: (typeof THEMES)['rooftop'], midi: number) =>
  theme.scale.includes((((midi - theme.root) % 12) + 12) % 12)

describe('doodle-duel procedural music', () => {
  it('every arena has its own theme', () => {
    for (const a of ARENAS) expect(THEMES[a.id]).toBeDefined()
    const bpms = new Set(ARENAS.map((a) => THEMES[a.id].bpm))
    expect(bpms.size).toBe(ARENAS.length)
    for (const a of ARENAS) {
      const t = THEMES[a.id]
      for (const g of [t.kick, t.snare, t.hat]) expect(g).toMatch(/^[xo.]{16}$/)
    }
  })

  it('converts pitches correctly', () => {
    expect(midiToHz(69)).toBeCloseTo(440)
    expect(midiToHz(81)).toBeCloseTo(880)
    const t = THEMES.rooftop
    expect(degreeToMidi(t, 0)).toBe(t.root)
    expect(degreeToMidi(t, t.scale.length)).toBe(t.root + 12)
    expect(degreeToMidi(t, -1)).toBe(t.root - 12 + t.scale[t.scale.length - 1])
    expect(stepSeconds({ ...t, bpm: 60 })).toBeCloseTo(0.25)
  })

  it('is deterministic for a seed and differs between seeds', () => {
    const t = THEMES['night-market']
    expect(barNotes(t, 5, 0.6, 42)).toEqual(barNotes(t, 5, 0.6, 42))
    const lead = (seed: number) => barNotes(t, 0, 0.6, seed).filter((n) => n.voice === 'lead').map((n) => `${n.step}:${n.midi}`).join(',')
    const variants = new Set([1, 2, 3, 4, 5, 6].map(lead))
    expect(variants.size).toBeGreaterThan(2)
  })

  it('melody, bass and pads stay in the key', () => {
    for (const a of ARENAS) {
      const t = THEMES[a.id]
      for (let bar = 0; bar < 16; bar++) {
        for (const n of barNotes(t, bar, 0.8, 7 + bar)) {
          expect(n.step).toBeGreaterThanOrEqual(0)
          expect(n.step).toBeLessThan(16)
          expect(n.dur).toBeGreaterThan(0)
          expect(n.vel).toBeGreaterThan(0)
          expect(n.vel).toBeLessThanOrEqual(1)
          if (n.voice === 'lead' || n.voice === 'pad' || n.voice === 'bass') {
            // The bass may add a fifth/octave above the chord root: check it's a scale tone or a perfect fifth of one.
            const ok = inScale(t, n.midi) || (n.voice === 'bass' && inScale(t, n.midi - 7))
            expect(ok).toBe(true)
          }
        }
      }
    }
  })

  it('the lead keeps a singable range', () => {
    const t = THEMES.beach
    for (let bar = 0; bar < 40; bar++) {
      for (const n of barNotes(t, bar, 1, 99).filter((x) => x.voice === 'lead')) {
        expect(n.midi).toBeGreaterThanOrEqual(t.root)
        expect(n.midi).toBeLessThanOrEqual(t.root + 36)
      }
    }
  })

  it('bars of a loop share a rhythm, and the loop turns around on its last bar', () => {
    const t = THEMES.rooftop
    const rhythm = (bar: number) => barNotes(t, bar, 0.6, 11).filter((n) => n.voice === 'lead').map((n) => n.step).join(',')
    expect(rhythm(0)).toBe(rhythm(1))
    expect(rhythm(1)).toBe(rhythm(2))
    expect(barNotes(t, BARS_PER_LOOP, 0.6, 11)).not.toEqual(barNotes(t, 0, 0.6, 11)) // new loop, fresh motif
  })

  it('builds up with intensity: calm = hats + bass + pad, tense = full drums and more notes', () => {
    const t = THEMES['night-market']
    const calm = barNotes(t, 0, 0.1, 3)
    const tense = barNotes(t, 0, 1, 3)
    expect(calm.some((n) => n.voice === 'kick')).toBe(false)
    expect(calm.some((n) => n.voice === 'snare')).toBe(false)
    expect(tense.some((n) => n.voice === 'kick')).toBe(true)
    expect(tense.some((n) => n.voice === 'snare')).toBe(true)
    expect(tense.filter((n) => n.voice === 'hat').length).toBeGreaterThan(calm.filter((n) => n.voice === 'hat').length)
    expect(tense.length).toBeGreaterThan(calm.length)
  })

  it('intensity rises as either fighter gets low', () => {
    const start = intensityFor(1, 1)
    expect(start).toBeLessThan(0.4)
    expect(intensityFor(0.5, 1)).toBeGreaterThan(start)
    expect(intensityFor(1, 0.5)).toBeGreaterThan(start)
    expect(intensityFor(0.1, 1)).toBeGreaterThan(0.85)
    expect(intensityFor(-1, 2)).toBeLessThanOrEqual(1)
  })
})
