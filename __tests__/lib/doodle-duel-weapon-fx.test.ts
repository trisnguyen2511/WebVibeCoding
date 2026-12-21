import { FX_WEAPON_IDS, Note, UI_SOUNDS, WEAPON_FX, WEAPON_SOUNDS, Sound, soundLength, weaponFx } from '@/lib/games/doodle-duel/weapon-fx'
import { hurtSound } from '@/lib/games/doodle-duel/hurt-sounds'
import { VOICE_CAP, soundVoices } from '@/lib/games/doodle-duel/synth'

const inRange = (x: number | undefined, lo: number, hi: number) => {
  if (x === undefined) return
  expect(x).toBeGreaterThanOrEqual(lo)
  expect(x).toBeLessThanOrEqual(hi)
}

/** Every field of a note — old and new — is in a range the player can render safely. */
const saneNote = (n: Note) => {
  expect(n.dur).toBeGreaterThan(0)
  expect(n.vol).toBeGreaterThan(0)
  expect(n.vol).toBeLessThanOrEqual(0.6)
  inRange(n.f, 20, 12000)
  inRange(n.to, 20, 12000)
  expect(n.at ?? 0).toBeGreaterThanOrEqual(0)
  inRange(n.q, 0.1, 20)
  inRange(n.attack, 0.0005, n.dur)
  inRange(n.hold, 0, n.dur)
  inRange(n.glide, 0.001, n.dur)
  inRange(n.drive, 0, 1)
  inRange(n.space, 0, 1)
  if (n.vibrato) {
    inRange(n.vibrato.rate, 0.5, 50)
    inRange(n.vibrato.depth, 1, 1200)
  }
  if (n.wave === 'noise') {
    // FM / unison / oscillator filter sweeps don't apply to noise.
    expect(n.fm).toBeUndefined()
    expect(n.unison).toBeUndefined()
    expect(n.ff).toBeUndefined()
    expect(n.fto).toBeUndefined()
  } else {
    expect(n.noise).toBeUndefined()
    if (n.fm) {
      inRange(n.fm.ratio, 0.1, 16)
      inRange(n.fm.index, 0, 20)
      inRange(n.fm.to, 0, 20)
    }
    if (n.unison) {
      expect([2, 3]).toContain(n.unison.voices)
      inRange(n.unison.cents, 1, 50)
    }
    // A filter sweep needs a filter to sweep.
    if (n.ff !== undefined || n.fto !== undefined) expect(n.filter).toBeDefined()
    if (n.fto !== undefined) expect(n.ff).toBeDefined()
    inRange(n.ff, 20, 12000)
    inRange(n.fto, 20, 12000)
  }
}

const sane = (s: Sound, maxLen = 1.6) => {
  expect(s.length).toBeGreaterThan(0)
  for (const n of s) saneNote(n)
  expect(soundLength(s)).toBeLessThanOrEqual(maxLen)
}

const parts = (id: string): Sound[] => [weaponFx(id).cast, weaponFx(id).launch, weaponFx(id).impact]

describe('doodle-duel per-weapon sound & FX', () => {
  it('every weapon has its own non-empty cast / launch / impact sounds and impact effect (no fallback)', () => {
    for (const id of FX_WEAPON_IDS) {
      expect(WEAPON_FX[id]).toBeDefined()
      expect(WEAPON_SOUNDS[id]).toBeDefined()
      for (const s of parts(id)) expect(s.length).toBeGreaterThan(0)
    }
    for (const id of Object.keys(WEAPON_SOUNDS)) expect(FX_WEAPON_IDS).toContain(id)
  })

  it('all sounds are audible, every new synth field is in range, and they stay short', () => {
    for (const id of FX_WEAPON_IDS) {
      const fx = weaponFx(id)
      sane(fx.cast, 0.9)
      sane(fx.launch, 1.2)
      sane(fx.impact, 1.2)
    }
    for (const s of Object.values(UI_SOUNDS)) sane(s)
  })

  it('no sound needs more than half the voice budget, and a heavy hit you take still fits', () => {
    for (const id of FX_WEAPON_IDS) {
      for (const s of parts(id)) expect(soundVoices(s)).toBeLessThanOrEqual(32)
      expect(soundVoices(hurtSound(id, 30))).toBeLessThanOrEqual(VOICE_CAP)
    }
  })

  it('every weapon launches with its own sound, and no two land the same either', () => {
    const launches = new Map<string, string>()
    const impacts = new Map<string, string>()
    for (const id of FX_WEAPON_IDS) {
      const l = JSON.stringify(weaponFx(id).launch)
      const i = JSON.stringify(weaponFx(id).impact)
      expect(launches.get(l) ?? id).toBe(id)
      expect(impacts.get(i) ?? id).toBe(id)
      launches.set(l, id)
      impacts.set(i, id)
    }
  })

  it('impact effects have sane particle layers', () => {
    for (const id of FX_WEAPON_IDS) {
      const { fx } = weaponFx(id)
      expect(fx.layers.length).toBeGreaterThan(0)
      for (const l of fx.layers) {
        expect(l.colors.length).toBeGreaterThan(0)
        for (const c of l.colors) expect(c).toMatch(/^#[0-9A-F]{6}$/i)
        expect(l.count).toBeGreaterThan(0)
        expect(l.count).toBeLessThanOrEqual(60)
      }
    }
  })

  it('unknown ids fall back instead of crashing', () => {
    expect(weaponFx('not-a-weapon').impact.length).toBeGreaterThan(0)
  })
})

// Each hero sound is built to read as the thing it depicts. These check the recipe
// has the ingredients of that sound (the offline render checks the actual audio).
describe('doodle-duel sounds read as what they are', () => {
  const fx = (id: string) => weaponFx(id)
  const first = (s: Sound) => s.filter((x) => (x.at ?? 0) === 0)

  it('web shooter: the launch is a short, bright, downward-sweeping "thwip"; the hit is a sticky splat', () => {
    const thwip = fx('web-shooter').launch
    expect(soundLength(thwip)).toBeLessThan(0.15)
    const body = thwip.reduce((a, b) => (a.vol > b.vol ? a : b))
    expect(body.wave).toBe('noise')
    expect(body.f).toBeGreaterThanOrEqual(3000)
    expect(body.to ?? body.f).toBeLessThan(body.f)
    expect(fx('web-shooter').impact.some((x) => x.vibrato && x.wave === 'noise')).toBe(true) // stretchy strands
  })

  it('repulsor glove: the charge whines upward with vibrato and swells in; the blast has bass, drive and a sizzle tail', () => {
    const charge = fx('repulsor-glove').cast
    expect(soundLength(charge)).toBeLessThanOrEqual(0.65)
    const whine = charge.filter((x) => x.wave !== 'noise' && (x.to ?? 0) > x.f * 3)
    expect(whine.length).toBeGreaterThanOrEqual(2)
    for (const w of whine) {
      expect(w.vibrato).toBeDefined()
      expect(w.attack ?? 0).toBeGreaterThanOrEqual(0.4)
    }
    const blast = fx('repulsor-glove').launch
    expect(blast.some((x) => x.wave === 'sine' && x.f <= 150 && (x.to ?? x.f) < 60)).toBe(true)
    expect(blast.some((x) => (x.drive ?? 0) > 0)).toBe(true)
    expect(blast.some((x) => x.wave === 'noise' && x.filter === 'highpass' && (x.at ?? 0) > 0 && x.vibrato)).toBe(true)
  })

  it('six-gem gauntlet: a crisp snap first, then a reversed swell chord', () => {
    const s = fx('six-gem-gauntlet').launch
    const snap = first(s)
    expect(snap.length).toBeGreaterThan(0)
    for (const x of snap) expect(x.dur).toBeLessThanOrEqual(0.05)
    const swell = s.filter((x) => (x.attack ?? 0) >= 0.6)
    expect(new Set(swell.filter((x) => x.wave !== 'noise').map((x) => x.f)).size).toBeGreaterThanOrEqual(4)
    for (const x of swell) expect(x.at ?? 0).toBeGreaterThan(Math.max(...snap.map((y) => y.dur)))
  })

  it('frying pan: an FM metal clang that rings for over a second', () => {
    const s = fx('frying-pan').impact
    expect(s.some((x) => x.fm && x.dur >= 1)).toBe(true)
    expect(soundLength(s)).toBeGreaterThanOrEqual(1)
  })

  it('firework: a whistle that climbs, then a bang with a long crackle', () => {
    const whistle = fx('fireworks').launch.find((x) => x.wave === 'sine')
    expect(whistle).toBeDefined()
    expect(whistle?.to ?? 0).toBeGreaterThan((whistle?.f ?? 0) * 2)
    const bang = fx('fireworks').impact
    expect(bang.filter((x) => x.wave === 'noise' && x.dur < 0.05).length).toBeGreaterThanOrEqual(10)
    expect(soundLength(bang)).toBeGreaterThanOrEqual(0.8)
  })

  it('thunder hammer: an electric crack, then a long rolling brown-noise rumble in a big space', () => {
    const s = fx('thunder-hammer').impact
    expect(s.some((x) => x.noise === 'brown' && x.dur >= 0.9 && (x.space ?? 0) >= 0.5 && x.vibrato)).toBe(true)
    expect(s.some((x) => x.filter === 'highpass' && x.dur <= 0.08)).toBe(true)
  })

  it('rage fist: a thick growling roar, and a slam with a sub drop and falling rubble', () => {
    expect(fx('rage-fist').cast.some((x) => x.unison && x.vibrato && (x.drive ?? 0) > 0)).toBe(true)
    const slam = fx('rage-fist').impact
    expect(slam.some((x) => x.wave === 'sine' && x.f < 80)).toBe(true)
    expect(slam.filter((x) => x.wave === 'noise' && (x.at ?? 0) > 0.1).length).toBeGreaterThanOrEqual(6)
  })

  it('creatures: the chicken crows (voiced, long), hornets buzz in a swarm, cats meow, Santa says "ho ho ho"', () => {
    const crowing = fx('chicken').launch
    expect(soundLength(crowing)).toBeGreaterThanOrEqual(0.7)
    expect(crowing.filter((x) => x.wave === 'sawtooth' && x.filter === 'bandpass').length).toBeGreaterThanOrEqual(4)
    expect(fx('hornets').launch.filter((x) => x.wave === 'sawtooth' && x.vibrato).length).toBeGreaterThanOrEqual(3)
    const meow = fx('lucky-cat').cast.filter((x) => x.filter === 'bandpass')
    expect(meow.some((x) => (x.to ?? 0) > x.f && (x.fto ?? 0) > (x.ff ?? 0))).toBe(true) // pitch + vowel open…
    expect(meow.some((x) => (x.to ?? x.f) < x.f && (x.fto ?? 0) < (x.ff ?? 0))).toBe(true) // …then close
    const ho = fx('ong-gia-noel').launch.filter((x) => x.wave === 'sawtooth' && x.f < 150 && x.filter === 'bandpass')
    expect(new Set(ho.map((x) => x.at)).size).toBe(3)
  })

  it('boomerang shield: a wobbling metal "wang" on the throw, a metal clang on the block', () => {
    expect(fx('boomerang-shield').launch.some((x) => x.fm && x.vibrato)).toBe(true)
    expect(fx('boomerang-shield').impact.some((x) => x.fm && x.dur >= 1)).toBe(true)
  })
})
