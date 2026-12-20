import { ARENAS } from '@/lib/games/doodle-duel/arenas'
import { THEMES, barNotes } from '@/lib/games/doodle-duel/music'
import { DUCK, Sound, TUNED_CUES, UI_CUES, UiCue, shouldDuck, soundLength, soundPeak } from '@/lib/games/doodle-duel/weapon-fx'

const pitched = (s: Sound) => s.filter((x) => x.wave !== 'noise')
const startsAt = (s: Sound, t: number) => s.filter((x) => Math.abs((x.at ?? 0) - t) < 1e-6)
const CUES = Object.keys(UI_CUES) as UiCue[]

describe('doodle-duel UI cues', () => {
  it('every cue is a short, sane recipe', () => {
    expect(CUES.length).toBeGreaterThanOrEqual(17)
    for (const cue of CUES) {
      const s = UI_CUES[cue]
      expect(s.length).toBeGreaterThan(0)
      expect(soundLength(s)).toBeLessThanOrEqual(1.5)
      for (const x of s) {
        expect(x.dur).toBeGreaterThan(0)
        expect(x.at ?? 0).toBeGreaterThanOrEqual(0)
        expect(x.vol).toBeGreaterThan(0)
        expect(x.vol).toBeLessThanOrEqual(0.6)
        for (const f of [x.f, x.to ?? x.f]) {
          expect(f).toBeGreaterThanOrEqual(30)
          expect(f).toBeLessThanOrEqual(12000)
        }
      }
    }
  })

  it('musical cues play in tune (no pitch jitter)', () => {
    for (const c of ['win', 'lose', 'countdownTick', 'countdownGo', 'heal'] as UiCue[]) expect(TUNED_CUES).toContain(c)
    for (const c of ['hurt', 'hit', 'splat'] as UiCue[]) expect(TUNED_CUES).not.toContain(c)
  })

  it('win is a fanfare that lands on a major chord', () => {
    const win = pitched(UI_CUES.win)
    const lastStart = Math.max(...win.map((x) => x.at ?? 0))
    expect(lastStart).toBeGreaterThan(0.3) // a little run-up before the chord
    // Find the moment the most distinct pitches start together: that's the chord.
    const times = Array.from(new Set(win.map((x) => x.at ?? 0)))
    const chordAt = times.reduce((best, t) => (new Set(startsAt(win, t).map((x) => x.f)).size > new Set(startsAt(win, best).map((x) => x.f)).size ? t : best))
    const freqs = Array.from(new Set(startsAt(win, chordAt).map((x) => x.f))).sort((a, b) => a - b)
    expect(freqs.length).toBeGreaterThanOrEqual(3)
    // Contains a major third (5:4) and a perfect fifth (3:2) over some note.
    const has = (ratio: number) => freqs.some((a) => freqs.some((b) => Math.abs(b / a - ratio) < 0.01))
    expect(has(1.26)).toBe(true)
    expect(has(1.5)).toBe(true)
    // It rises: the chord sits above the pickup notes.
    const pickup = Math.min(...startsAt(win, 0).map((x) => x.f))
    expect(Math.max(...freqs)).toBeGreaterThan(pickup)
  })

  it('lose is a descending "wah wah wah waaah" with a sinking last note', () => {
    const lead = UI_CUES.lose.filter((x) => x.wave === 'sawtooth')
    expect(lead.length).toBeGreaterThanOrEqual(4)
    const byTime = [...lead].sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
    for (let i = 1; i < byTime.length; i++) expect(byTime[i].f).toBeLessThan(byTime[i - 1].f)
    const last = byTime[byTime.length - 1]
    expect(last.to ?? last.f).toBeLessThan(last.f)
    expect(last.dur).toBeGreaterThan(byTime[0].dur)
  })

  it('countdown ticks are short and the final GO is clearly bigger', () => {
    const tick = UI_CUES.countdownTick
    const go = UI_CUES.countdownGo
    expect(soundLength(tick)).toBeLessThanOrEqual(0.15)
    expect(soundLength(go)).toBeGreaterThan(soundLength(tick) * 3)
    expect(soundPeak(go)).toBeGreaterThan(soundPeak(tick) * 2)
    expect(new Set(pitched(go).map((x) => x.f)).size).toBeGreaterThanOrEqual(3)
  })

  it('hurt is a punchy low thump; fizzle is a falling two-tone "nope"', () => {
    const hurt = pitched(UI_CUES.hurt)
    const low = hurt.reduce((a, b) => (a.vol > b.vol ? a : b)) // the body of the thump
    expect(low.f).toBeLessThan(200)
    expect(low.to ?? low.f).toBeLessThan(low.f / 2)
    expect(soundLength(UI_CUES.hurt)).toBeLessThanOrEqual(0.4)
    const sq = UI_CUES.fizzle.filter((x) => x.wave === 'square').sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
    expect(sq).toHaveLength(2)
    expect(sq[1].f).toBeLessThan(sq[0].f)
    expect(sq[1].at ?? 0).toBeGreaterThan(sq[0].at ?? 0)
  })
})

describe('doodle-duel music ducking', () => {
  it('dips the music 40% for about 0.4 s', () => {
    expect(DUCK.level).toBeCloseTo(0.6)
    expect(DUCK.ms).toBe(400)
  })

  it('peak sums notes that overlap, not notes that follow each other', () => {
    const tone = (vol: number, at = 0) => ({ wave: 'sine' as const, f: 440, dur: 0.1, vol, at })
    expect(soundPeak([tone(0.3), tone(0.4)])).toBeCloseTo(0.7)
    expect(soundPeak([tone(0.3), tone(0.4, 0.2)])).toBeCloseTo(0.4)
    expect(soundPeak([])).toBe(0)
  })

  it('big moments duck, small ticks do not, and quieter playback may skip it', () => {
    expect(shouldDuck(UI_CUES.hurt)).toBe(true)
    expect(shouldDuck(UI_CUES.win)).toBe(true)
    expect(shouldDuck(UI_CUES.countdownGo)).toBe(true)
    for (const c of ['countdownTick', 'zap', 'gift', 'cast', 'block'] as UiCue[]) expect(shouldDuck(UI_CUES[c])).toBe(false)
    expect(shouldDuck(UI_CUES.win, 0.5)).toBe(false)
  })
})

describe('doodle-duel arena themes sound different', () => {
  it('every arena has a theme with its own tempo, scale and instrument', () => {
    const sig = (id: (typeof ARENAS)[number]['id']) => {
      const t = THEMES[id]
      return `${t.lead}|${t.timbre.layer}|${t.timbre.vibrato}|${t.timbre.leadRelease}|${t.timbre.pad}`
    }
    expect(new Set(ARENAS.map((a) => THEMES[a.id].bpm)).size).toBe(ARENAS.length)
    expect(new Set(ARENAS.map((a) => THEMES[a.id].scale.join(','))).size).toBe(ARENAS.length)
    expect(new Set(ARENAS.map((a) => sig(a.id))).size).toBe(ARENAS.length)
    expect(new Set(ARENAS.map((a) => THEMES[a.id].name)).size).toBe(ARENAS.length)
  })

  it('timbres stay in a safe range', () => {
    for (const a of ARENAS) {
      const tb = THEMES[a.id].timbre
      expect(tb.leadAttack).toBeGreaterThan(0)
      expect(tb.leadAttack).toBeLessThan(tb.leadRelease)
      expect(tb.leadRelease).toBeLessThanOrEqual(1)
      expect(tb.echo).toBeGreaterThanOrEqual(0)
      expect(tb.echo).toBeLessThanOrEqual(0.45) // feedback below this never runs away
      expect(tb.echoSteps).toBeGreaterThan(0)
      for (const hz of [tb.leadCutoff, tb.padCutoff]) {
        expect(hz).toBeGreaterThanOrEqual(200)
        expect(hz).toBeLessThanOrEqual(8000)
      }
      expect(tb.kickHz).toBeGreaterThanOrEqual(60)
      expect(tb.kickHz).toBeLessThanOrEqual(200)
      expect(tb.vibrato).toBeLessThanOrEqual(30)
      expect(tb.layer === 0 || tb.layer >= 1).toBe(true)
    }
  })

  it('pads in every arena are consonant triads or stacked fourths (no tritones)', () => {
    for (const a of ARENAS) {
      const t = THEMES[a.id]
      for (let bar = 0; bar < 4; bar++) {
        const pad = barNotes(t, bar, 0.5, 1).filter((n) => n.voice === 'pad').map((n) => n.midi).sort((x, y) => x - y)
        for (let i = 0; i < pad.length; i++) for (let j = i + 1; j < pad.length; j++) expect((pad[j] - pad[i]) % 12).not.toBe(6)
      }
    }
  })
})
