// Per-weapon sound & impact effects — pure data, no Web Audio / three.js here.
// The sound player (sfx.ts) and the particle renderer (scene/effects.tsx) read it.
//
// A sound is a short list of notes: oscillator tones or coloured noise, each with
// its own start time, length, volume, envelope, pitch slide and (optionally)
// vibrato, FM, unison, a filter sweep, saturation and a send to the room reverb.
// Every weapon gets three:
//   cast   — the moment the drawing turns into the item in your hand
//   launch — thrown / fired / swung (shield raised, food eaten, creature released)
//   impact — it lands on someone (for shields: it stops a hit)
// Each one is built to read instantly as the real thing (a squirt, a clang, a
// crow, a thwip…) rather than a generic blip.

import { WEAPON_BY_ID } from './weapons'

export type Wave = 'sine' | 'square' | 'sawtooth' | 'triangle' | 'noise'
export type FilterKind = 'lowpass' | 'highpass' | 'bandpass'
/** white = hiss / sparks, pink = air, water, whooshes, brown = rumble, thunder, blasts. */
export type NoiseColour = 'white' | 'pink' | 'brown'

export interface Note {
  wave: Wave
  /** Hz: oscillator pitch, or the filter frequency for noise. */
  f: number
  /** Slide to this Hz (by `glide`, default the end of the note). */
  to?: number
  /** Seconds. */
  dur: number
  /** 0..1 peak gain. */
  vol: number
  /** Start offset, seconds. */
  at?: number
  /** Filter on the note (noise defaults to bandpass at f). */
  filter?: FilterKind
  q?: number
  // ── Optional shaping (all default to the old behaviour) ──
  /** Seconds to reach the peak (default 12 ms, at most a third of the note). */
  attack?: number
  /** Seconds held at the peak before the decay starts. */
  hold?: number
  /** 'exp' (default): click-in + natural decay. 'lin': smooth swell + steady fade. */
  curve?: 'exp' | 'lin'
  /** Shape of the slide toward `to` (default 'exp'). */
  slide?: 'exp' | 'lin'
  /** Seconds the slide takes (default the whole note): a fast drop, then a held pitch. */
  glide?: number
  /** Wobble: LFO rate (Hz) and depth (cents) on the pitch — on noise, on its filter. */
  vibrato?: { rate: number; depth: number }
  /** FM (oscillators only): modulator at f·ratio, index = deviation ÷ modulator Hz, moving to `to`. */
  fm?: { ratio: number; index: number; to?: number }
  /** 2–3 detuned copies (±cents) for a thick, chorused tone (oscillators only). */
  unison?: { voices: 2 | 3; cents: number }
  /** Oscillator filter cutoff (Hz) and where it sweeps to (default f×4, fixed). */
  ff?: number
  fto?: number
  /** Colour of a noise note (default white). */
  noise?: NoiseColour
  /** Soft-clip saturation 0..1 — punch and grit. */
  drive?: number
  /** Send to the shared room reverb 0..1 — gives a hit its tail. */
  space?: number
}

export type Sound = Note[]

export type ParticleShape = 'spark' | 'chunk' | 'drop' | 'shard' | 'puff' | 'confetti'

export interface BurstLayer {
  shape: ParticleShape
  colors: string[]
  count: number
  /** Outward speed, m/s. */
  speed: number
  /** Downward pull (negative = rises, like smoke or steam). */
  gravity: number
  /** Particle size multiplier (1 = normal spark). */
  size?: number
  /** Seconds (default 0.75). */
  life?: number
}

export interface ImpactFx {
  layers: BurstLayer[]
  /** Shock ring colour. */
  ring?: string
  /** Big, heavy hit: a little screen shake + hit-stop. */
  heavy?: boolean
}

export interface WeaponFx {
  cast: Sound
  launch: Sound
  impact: Sound
  fx: ImpactFx
}

export interface WeaponSounds {
  cast: Sound
  launch: Sound
  impact: Sound
}

// ── Helpers ────────────────────────────────────────────────────────

const n = (wave: Wave, f: number, dur: number, vol: number, extra: Partial<Note> = {}): Note => ({ wave, f, dur, vol, ...extra })
const join = (...s: (Sound | Note)[]): Sound => s.flat()
const at = (s: Sound, t: number): Sound => s.map((x) => ({ ...x, at: (x.at ?? 0) + t }))
/** Scale every note's volume (keeps the 0.6 ceiling). */
const gain = (s: Sound, k: number): Sound => s.map((x) => ({ ...x, vol: Math.min(0.6, x.vol * k) }))
/** Same sound with a room tail on every note. */
const room = (s: Sound, space: number): Sound => s.map((x) => ({ ...x, space: Math.max(x.space ?? 0, space) }))
/** Deterministic 0..1 "random" so recipes stay pure and stable between builds. */
const rr = (i: number, salt = 0): number => {
  const x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

// ── Air & motion (p = pitch multiplier) ────────────────────────────

/** Air rushing past: a pink-noise band that swells while it rises, then falls away. */
const whoosh = (p = 1, dur = 0.24, vol = 0.24, t = 0): Sound => [
  n('noise', 380 * p, dur, vol, { to: 1900 * p, q: 1.1, noise: 'pink', attack: dur * 0.5, curve: 'lin', at: t }),
  n('noise', 1700 * p, dur * 0.55, vol * 0.4, { to: 700 * p, q: 1.8, noise: 'pink', attack: dur * 0.2, curve: 'lin', at: t + dur * 0.45 }),
]
/** A big, slow object swung hard: low rushing air plus a sub "vvm". */
const heavyWhoosh = (p = 1, dur = 0.34, vol = 0.34): Sound => [
  n('noise', 220 * p, dur, vol, { to: 950 * p, filter: 'lowpass', q: 2.2, noise: 'pink', attack: dur * 0.55, curve: 'lin' }),
  n('sine', 85 * p, dur, vol * 0.45, { to: 60 * p, attack: dur * 0.5, curve: 'lin' }),
]
/** Blade through air: a bright, fast hiss sweep. */
const swish = (p = 1, t = 0): Sound => [
  n('noise', 1700 * p, 0.13, 0.3, { to: 6800 * p, q: 2.4, attack: 0.04, curve: 'lin', at: t }),
  n('noise', 5200 * p, 0.08, 0.1, { filter: 'highpass', attack: 0.02, curve: 'lin', at: t + 0.06 }),
]
/** Something spinning through the air: "whup-whup-whup". */
const whirr = (p = 1, dur = 0.6, rate = 9, vol = 0.22): Sound => [
  n('noise', 900 * p, dur, vol, { q: 2.2, noise: 'pink', vibrato: { rate, depth: 650 }, attack: dur * 0.3, curve: 'lin' }),
]

// ── Hits ───────────────────────────────────────────────────────────

/** Body-blow kick: a fast-dropping sine with a little bite plus a muffled thump. */
const thud = (p = 1, vol = 0.42): Sound => [
  n('sine', 150 * p, 0.24, vol, { to: 45 * p, glide: 0.09, drive: 0.3 }),
  n('noise', 900 * p, 0.08, vol * 0.5, { filter: 'lowpass', noise: 'pink' }),
]
/** Explosion: a sharp crack, a saturated rumble that hangs, a sub drop, a room tail. */
const boom = (p = 1, vol = 0.5): Sound => [
  n('noise', 2600 * p, 0.05, vol * 0.6, { filter: 'highpass', attack: 0.001, drive: 0.5 }),
  n('noise', 1300 * p, 0.85, vol, { to: 90, filter: 'lowpass', q: 0.8, noise: 'brown', attack: 0.004, hold: 0.06, drive: 0.55, space: 0.45 }),
  n('sine', 88 * p, 0.6, vol * 0.9, { to: 30, glide: 0.4, drive: 0.25 }),
]
/** Sparks / embers popping: tiny bright clicks scattered over `spread` seconds. */
const crackle = (p = 1, count = 6, spread = 0.3, t = 0, vol = 0.24, salt = 1): Sound =>
  Array.from({ length: count }, (_, i) =>
    n('noise', Math.min(11000, (2200 + rr(i, salt) * 4200) * p), 0.01 + rr(i, salt + 3) * 0.02, vol * (0.55 + 0.45 * rr(i, salt + 5)), {
      q: 4,
      attack: 0.001,
      at: t + (i / count) * spread + rr(i, salt + 7) * (spread / count) * 0.8,
    })
  )
/** Rock / rubble pattering down after a slam. */
const debris = (p = 1, count = 8, spread = 0.7, t = 0.1, vol = 0.22): Sound =>
  Array.from({ length: count }, (_, i) =>
    n('noise', (650 + rr(i, 11) * 1300) * p, 0.04 + rr(i, 12) * 0.04, vol * (1 - (i / count) * 0.6), {
      q: 3,
      noise: 'pink',
      attack: 0.002,
      at: t + (i / count) * spread + rr(i, 13) * 0.05,
    })
  )
/**
 * Struck metal: an FM partial with an inharmonic ratio (the "clang" colour) that
 * mellows as it rings, a beating upper partial, the strike transient and the mass thump.
 */
const clang = (p = 1, vol = 0.16, ring = 1): Sound => [
  n('sine', 410 * p, 1.05 * ring, vol, { fm: { ratio: 1.41, index: 3.5, to: 0.25 }, space: 0.35 }),
  n('sine', 1130 * p, 0.8 * ring, vol * 0.55, { fm: { ratio: 2.76, index: 1.4, to: 0.1 }, vibrato: { rate: 5, depth: 7 } }),
  n('sine', 2290 * p, 0.5 * ring, vol * 0.35),
  n('noise', 3600 * p, 0.035, vol * 1.3, { q: 0.7, attack: 0.001 }),
  n('sine', 180 * p, 0.12, vol * 0.9, { to: 90 * p }),
]
/** A light metal "ting" (a tap, not a hit). */
const ting = (p = 1, vol = 0.1, t = 0): Sound => [n('sine', 1650 * p, 0.45, vol, { fm: { ratio: 1.41, index: 2, to: 0 }, attack: 0.002, at: t, space: 0.25 })]
/** Hollow wood: a pitched knock with its second resonance and a click. */
const tok = (p = 1, vol = 0.32, t = 0): Sound => [
  n('triangle', 640 * p, 0.1, vol, { to: 520 * p, glide: 0.02, attack: 0.002, at: t }),
  n('sine', 1580 * p, 0.05, vol * 0.4, { attack: 0.001, at: t }),
  n('noise', 2600 * p, 0.015, vol * 0.5, { q: 3, attack: 0.001, at: t }),
]
/** Flat smack (rubber / skin): a broadband crack and a fleshy thump. */
const slap = (p = 1, vol = 0.45): Sound => [
  n('noise', 2200 * p, 0.05, vol, { q: 0.9, attack: 0.001, drive: 0.45 }),
  n('noise', 650 * p, 0.09, vol * 0.5, { filter: 'lowpass', noise: 'pink', attack: 0.002 }),
  n('sine', 210 * p, 0.1, vol * 0.5, { to: 80 * p, glide: 0.05 }),
]
/** Water hits: a wide wash, a spray hiss and droplets that "bloop" upward. */
const splash = (p = 1, vol = 0.32): Sound => [
  n('noise', 1900 * p, 0.42, vol, { to: 600 * p, q: 0.8, noise: 'pink', attack: 0.004 }),
  n('noise', 5200 * p, 0.25, vol * 0.35, { filter: 'highpass', attack: 0.004 }),
  ...Array.from({ length: 4 }, (_, i) =>
    n('sine', (650 + rr(i, 21) * 700) * p, 0.05, vol * 0.35, { to: (1400 + rr(i, 22) * 1300) * p, glide: 0.03, attack: 0.003, at: 0.06 + i * 0.07 + rr(i, 23) * 0.03 })
  ),
]
/** Wet, slimy squish: a gurgling low-pass wash and a sinking squelch tone. */
const squelch = (p = 1, vol = 0.3): Sound => [
  n('noise', 1400 * p, 0.26, vol, { to: 250 * p, filter: 'lowpass', q: 4, noise: 'pink', vibrato: { rate: 22, depth: 300 }, attack: 0.004 }),
  n('sawtooth', 150 * p, 0.2, vol * 0.45, { to: 60 * p, filter: 'lowpass', ff: 700 * p, fto: 200 * p, q: 6 }),
  n('sine', 240 * p, 0.14, vol * 0.6, { to: 80 * p, glide: 0.08 }),
]
/** Balloon / cork pop. */
const pop = (p = 1, t = 0, vol = 0.36): Sound => [
  n('noise', 1500 * p, 0.04, vol, { filter: 'highpass', attack: 0.001, at: t, space: 0.15 }),
  n('sine', 400 * p, 0.05, vol * 0.6, { to: 1200 * p, glide: 0.02, at: t }),
]

// ── Bells, glass, sparkle ──────────────────────────────────────────

/** A struck bell: FM at a bell ratio whose brightness dies away, plus the octave hum. */
const bellTone = (f: number, dur = 0.7, vol = 0.12, t = 0): Sound => [
  n('sine', f, dur, vol, { fm: { ratio: 3.5, index: 2.4, to: 0.15 }, attack: 0.002, at: t, space: 0.3 }),
  n('sine', f * 2, dur * 0.5, vol * 0.3, { attack: 0.002, at: t }),
]
const bell = (p = 1, vol = 0.12, t = 0): Sound => join(bellTone(1046 * p, 0.7, vol, t), bellTone(1568 * p, 0.5, vol * 0.5, t + 0.02))
/** Thin glass pings. */
const tinkle = (p = 1, t = 0, vol = 0.08): Sound =>
  [2637, 3520, 4186].map((f, i) => n('sine', f * p, 0.28 - i * 0.05, vol, { fm: { ratio: 3.01, index: 0.8, to: 0 }, attack: 0.001, at: t + i * 0.05, space: 0.3 }))
/** Sleigh bells being shaken: clusters of tiny bright jingles. */
const jingle = (p = 1, shakes = 3, t = 0): Sound =>
  Array.from({ length: shakes }, (_, k) => [
    n('sine', (2900 + rr(k, 31) * 900) * p, 0.14, 0.07, { fm: { ratio: 1.48, index: 1.5, to: 0.2 }, attack: 0.001, at: t + k * 0.11 }),
    n('sine', (3900 + rr(k, 32) * 900) * p, 0.12, 0.06, { fm: { ratio: 1.48, index: 1.5, to: 0.2 }, attack: 0.001, at: t + k * 0.11 + 0.018 }),
    n('noise', 8000 * p, 0.05, 0.07, { filter: 'highpass', attack: 0.001, at: t + k * 0.11 }),
  ]).flat()
/** A rising magic run of soft chorused tones. */
const shimmer = (p = 1, base = 660): Sound =>
  [1, 1.25, 1.5, 2].map((r, i) => n('sine', base * p * r, 0.3, 0.08, { at: i * 0.05, unison: { voices: 2, cents: 9 }, attack: 0.02, space: 0.35 }))
/** Three quick glittering pings going up. */
const sparkle = (p = 1, t = 0): Sound =>
  [1760, 2640, 3520].map((f, i) => n('sine', f * p, 0.12, 0.07, { fm: { ratio: 2, index: 1, to: 0 }, attack: 0.002, at: t + i * 0.045, space: 0.25 }))
/** Coins clinking. */
const coins = (p = 1, count = 4, t = 0): Sound =>
  Array.from({ length: count }, (_, i) =>
    n('sine', (3200 + rr(i, 41) * 1300) * p, 0.16 + rr(i, 42) * 0.1, 0.08, { fm: { ratio: 1.73, index: 1.6, to: 0 }, attack: 0.001, at: t + i * 0.06 + rr(i, 43) * 0.03 })
  )

// ── Elements ───────────────────────────────────────────────────────

/** Flames roaring: fluttering low-passed pink noise with a few pops. */
const flame = (p = 1, dur = 0.5, vol = 0.28): Sound => [
  n('noise', 1100 * p, dur, vol, { filter: 'lowpass', q: 0.7, noise: 'pink', vibrato: { rate: 11, depth: 350 }, attack: 0.05, hold: dur * 0.3, drive: 0.3 }),
  ...crackle(p, 4, dur * 0.8, 0.05, 0.16, 2),
]
/** "Fwoomp" — something catching fire. */
const ignite = (p = 1): Sound => [
  n('noise', 200 * p, 0.38, 0.32, { to: 1700 * p, glide: 0.12, filter: 'lowpass', q: 1.5, noise: 'pink', attack: 0.05 }),
  n('sine', 90 * p, 0.25, 0.22, { to: 60 * p }),
  ...crackle(p, 3, 0.25, 0.08, 0.14, 3),
]
/** Hot oil / fuse sizzle. */
const sizzle = (p = 1, dur = 0.45, vol = 0.13, t = 0): Sound => [
  n('noise', 5000 * p, dur, vol, { filter: 'highpass', vibrato: { rate: 40, depth: 900 }, attack: 0.03, curve: 'lin', at: t }),
  ...crackle(p * 1.3, 5, dur * 0.85, t, 0.14, 4),
]
const steam = (p = 1, dur = 0.6, vol = 0.2, t = 0): Sound => [n('noise', 5500 * p, dur, vol, { to: 4200 * p, q: 0.6, attack: 0.04, hold: dur * 0.4, curve: 'lin', at: t })]
/** Ice cracking: a glassy snap, high splinters and a crystal ring. */
const iceCrack = (p = 1): Sound => [
  n('noise', 4500 * p, 0.07, 0.34, { filter: 'highpass', attack: 0.001 }),
  ...Array.from({ length: 5 }, (_, i) => n('noise', (6000 + rr(i, 51) * 3000) * p, 0.012, 0.18, { q: 5, attack: 0.001, at: 0.01 + i * 0.024 })),
  n('sine', 2600 * p, 0.42, 0.08, { fm: { ratio: 2.41, index: 2, to: 0 }, attack: 0.001, space: 0.3 }),
]
/** Electric crack: a saturated snap and a buzzing spark. */
const zapCrack = (p = 1, vol = 0.38): Sound => [
  n('noise', 3000 * p, 0.06, vol, { filter: 'highpass', attack: 0.001, drive: 0.6 }),
  n('square', 1400 * p, 0.12, vol * 0.32, { to: 200 * p, glide: 0.05, fm: { ratio: 0.53, index: 8, to: 2 }, drive: 0.5 }),
]
/** Mains-hum arc: gritty low buzz plus sizzling crackle. */
const electricHum = (p = 1, dur = 0.5, vol = 0.12, t = 0): Sound => [
  n('sawtooth', 120 * p, dur, vol, { fm: { ratio: 0.25, index: 6 }, filter: 'lowpass', ff: 1800 * p, drive: 0.5, attack: 0.04, curve: 'lin', at: t }),
  n('noise', 4000 * p, dur, vol * 0.7, { filter: 'highpass', vibrato: { rate: 30, depth: 600 }, attack: 0.04, curve: 'lin', at: t }),
]
/** Thunder: the strike crack, then a rolling, rumbling brown-noise tail. */
const thunder = (p = 1): Sound => [
  ...zapCrack(p, 0.42),
  n('noise', 520 * p, 1.05, 0.55, { to: 110, filter: 'lowpass', q: 1, noise: 'brown', vibrato: { rate: 3.5, depth: 700 }, attack: 0.05, hold: 0.15, drive: 0.4, space: 0.6, at: 0.03 }),
  n('sine', 70 * p, 0.7, 0.38, { to: 35, at: 0.05, drive: 0.2 }),
]
/** Sci-fi "pew": a fast downward square sweep with a bright chirp. */
const pew = (p = 1): Sound => [
  n('square', 2400 * p, 0.18, 0.13, { to: 280 * p, glide: 0.14, fm: { ratio: 0.5, index: 1.5, to: 0 }, space: 0.15 }),
  n('sine', 4800 * p, 0.12, 0.06, { to: 600 * p, glide: 0.1 }),
]
/** A steady energy beam: chorused buzz with a fast flutter and a singing top. */
const beamHum = (p = 1, dur = 0.5, vol = 0.1, t = 0): Sound => [
  n('sawtooth', 180 * p, dur, vol, { unison: { voices: 3, cents: 20 }, vibrato: { rate: 28, depth: 30 }, filter: 'lowpass', ff: 2400 * p, attack: 0.03, curve: 'lin', at: t }),
  n('sine', 1440 * p, dur, vol * 0.5, { vibrato: { rate: 8, depth: 20 }, attack: 0.03, curve: 'lin', at: t }),
]

// ── Strings, rubber, wood ──────────────────────────────────────────

/** A plucked string: FM at ratio 1 starts bright (saw-like) and mellows to a sine. */
const pluck = (f: number, dur = 0.35, vol = 0.3, t = 0): Note => n('sine', f, dur, vol, { fm: { ratio: 1, index: 3, to: 0 }, attack: 0.002, at: t })
/** Bow release: the low string thrum plus the arrow's "fft". */
const twang = (p = 1): Sound => [pluck(150 * p, 0.34, 0.32), pluck(300 * p, 0.2, 0.1), ...whoosh(p * 2.2, 0.14, 0.16, 0.01)]
/** Bowstring being drawn: a creaky, rising stretch. */
const creak = (p = 1, dur = 0.35): Sound => [
  n('sawtooth', 95 * p, dur, 0.1, { to: 140 * p, slide: 'lin', filter: 'bandpass', ff: 1100 * p, q: 8, vibrato: { rate: 23, depth: 60 }, attack: dur * 0.4, curve: 'lin', drive: 0.6 }),
]
/** Rubber stretched tight: a squeaky rising whine. */
const rubber = (p = 1): Sound => [
  n('square', 260 * p, 0.2, 0.12, { to: 560 * p, slide: 'lin', filter: 'lowpass', ff: 1300 * p, vibrato: { rate: 18, depth: 40 }, attack: 0.06, curve: 'lin' }),
  n('triangle', 520 * p, 0.12, 0.08, { to: 300 * p, at: 0.12 }),
]
/** Rubber let go: a snap and a low "thwack". */
const rubberSnap = (p = 1): Sound => [
  n('noise', 1400 * p, 0.03, 0.35, { q: 1, attack: 0.001 }),
  n('triangle', 220 * p, 0.13, 0.26, { to: 90 * p, glide: 0.06 }),
]
/** Something stuck in wood quivering: "thwack-a-wobble". */
const quiver = (p = 1, t = 0.02): Note => n('triangle', 380 * p, 0.32, 0.12, { vibrato: { rate: 24, depth: 90 }, attack: 0.004, at: t })

// ── Paper, cloth, wings ────────────────────────────────────────────

/** Paper crinkling: scattered bright scratches over a soft rustle. */
const paper = (p = 1, t = 0): Sound => [
  n('noise', 1600 * p, 0.16, 0.12, { q: 1, noise: 'pink', attack: 0.03, curve: 'lin', at: t }),
  ...Array.from({ length: 5 }, (_, i) => n('noise', (3000 + rr(i, 61) * 3000) * p, 0.02 + rr(i, 62) * 0.02, 0.15, { q: 2, attack: 0.001, at: t + i * 0.03 + rr(i, 63) * 0.02 })),
]
/** Wings / cloth flapping. */
const flutter = (p = 1, count = 5, gap = 0.06, t = 0): Sound =>
  Array.from({ length: count }, (_, i) => n('noise', 1200 * p, 0.05, 0.14, { q: 1.5, noise: 'pink', attack: 0.012, at: t + i * gap }))
/** Fabric ripping. */
const rip = (p = 1, dur = 0.18, t = 0): Note => n('noise', 2500 * p, dur, 0.24, { q: 1.5, vibrato: { rate: 45, depth: 500 }, attack: 0.01, curve: 'lin', at: t })

// ── Mouths: eating, drinking, voices ───────────────────────────────

/** Crunchy bite: crisp broadband snaps with fine crackle. */
const crunch = (p = 1, count = 4, spread = 0.24, t = 0): Sound =>
  Array.from({ length: count }, (_, i) => [
    n('noise', (2200 + rr(i, 71) * 2500) * p, 0.03 + rr(i, 72) * 0.025, 0.3, { q: 1.5, attack: 0.001, drive: 0.4, at: t + (i / count) * spread }),
    n('noise', 6000 * p, 0.012, 0.12, { filter: 'highpass', attack: 0.001, at: t + (i / count) * spread + 0.012 }),
  ]).flat()
/** Mouth-closed chewing. */
const chew = (p = 1, t = 0): Sound => [0, 0.14, 0.28].map((d) => n('noise', 500 * p, 0.08, 0.16, { filter: 'lowpass', noise: 'pink', attack: 0.015, at: t + d }))
/** Slurp: air and liquid through a gap — a gurgling band rising in pitch. */
const slurp = (p = 1, dur = 0.34, t = 0): Sound => [
  n('noise', 700 * p, dur, 0.2, { to: 2400 * p, q: 5, noise: 'pink', vibrato: { rate: 18, depth: 400 }, attack: dur * 0.3, curve: 'lin', at: t }),
  n('noise', 3200 * p, dur * 0.8, 0.06, { filter: 'highpass', attack: dur * 0.3, curve: 'lin', at: t }),
]
/** Swallow: "glk". */
const gulp = (p = 1, t = 0): Sound => [
  n('sine', 380 * p, 0.1, 0.26, { to: 150 * p, glide: 0.05, at: t }),
  n('noise', 400 * p, 0.06, 0.14, { filter: 'lowpass', noise: 'pink', at: t }),
]
/** Satisfied "aaah": a breathy voiced sigh. */
const ahh = (p = 1, t = 0, dur = 0.38): Sound => [
  n('sawtooth', 210 * p, dur, 0.11, { to: 160 * p, filter: 'bandpass', ff: 900 * p, fto: 700 * p, q: 5, attack: 0.05, curve: 'lin', at: t }),
  n('noise', 1200 * p, dur, 0.06, { q: 1, noise: 'pink', attack: 0.05, curve: 'lin', at: t }),
]
/** Burbling liquid: little bubbles popping up. */
const blub = (p = 1, count = 3, t = 0): Sound =>
  Array.from({ length: count }, (_, i) => n('sine', (260 + rr(i, 81) * 140) * p, 0.07, 0.2, { to: (700 + rr(i, 82) * 300) * p, glide: 0.04, attack: 0.004, at: t + i * 0.08 + rr(i, 83) * 0.03 }))
/** A voiced syllable: buzzy source through a vowel band, with an optional slide. */
const vox = (f0: number, f1: number, dur: number, vol: number, formant: number, t = 0, extra: Partial<Note> = {}): Sound => [
  n('sawtooth', f0, dur, vol, { to: f1, filter: 'bandpass', ff: formant, q: 4, attack: 0.012, drive: 0.35, at: t, ...extra }),
  n('sawtooth', f0, dur, vol * 0.45, { to: f1, filter: 'lowpass', ff: formant * 0.6, attack: 0.012, at: t, ...extra }),
]

// ── Creatures ──────────────────────────────────────────────────────

/** Hen: "buk-buk-bagawk". */
const cluck = (p = 1): Sound =>
  join(
    vox(480 * p, 640 * p, 0.06, 0.16, 1400 * p, 0, { glide: 0.03 }),
    vox(480 * p, 640 * p, 0.06, 0.16, 1400 * p, 0.1, { glide: 0.03 }),
    vox(620 * p, 980 * p, 0.17, 0.18, 1600 * p, 0.21, { glide: 0.05, vibrato: { rate: 32, depth: 40 } })
  )
/** Rooster: "cock-a-doodle-doooo". */
const crow = (p = 1): Sound =>
  join(
    vox(520 * p, 660 * p, 0.1, 0.17, 1500 * p, 0, { glide: 0.04, drive: 0.3 }),
    vox(660 * p, 760 * p, 0.09, 0.17, 1500 * p, 0.12, { glide: 0.04, drive: 0.3 }),
    vox(760 * p, 880 * p, 0.11, 0.18, 1500 * p, 0.23, { glide: 0.04, drive: 0.3 }),
    vox(900 * p, 1010 * p, 0.42, 0.19, 1500 * p, 0.36, { glide: 0.08, vibrato: { rate: 9, depth: 45 }, fto: 1100 * p, drive: 0.3 }),
    vox(1000 * p, 700 * p, 0.16, 0.15, 1100 * p, 0.76, { drive: 0.3 })
  )
/** Angry hornet swarm: four buzzing wings at slightly different pitches. */
const swarm = (p = 1, dur = 0.8, vol = 0.09, t = 0): Sound =>
  [190, 214, 236, 262].map((f, i) =>
    n('sawtooth', f * p, dur, vol, {
      to: f * p * (i % 2 ? 1.08 : 0.94),
      vibrato: { rate: 7 + i * 2, depth: 50 + i * 12 },
      filter: 'lowpass',
      ff: 1400 * p,
      q: 2,
      attack: 0.08,
      curve: 'lin',
      at: t + i * 0.015,
    })
  )
/** "Mi-a-ow": pitch up then down while the vowel opens and closes. */
const meow = (p = 1, t = 0): Sound => [
  n('sawtooth', 500 * p, 0.18, 0.16, { to: 820 * p, slide: 'lin', filter: 'bandpass', ff: 700 * p, fto: 1900 * p, q: 4, attack: 0.03, at: t }),
  n('sawtooth', 820 * p, 0.3, 0.16, { to: 520 * p, filter: 'bandpass', ff: 1900 * p, fto: 650 * p, q: 4, vibrato: { rate: 6, depth: 25 }, attack: 0.01, at: t + 0.17 }),
  n('triangle', 500 * p, 0.46, 0.07, { to: 540 * p, attack: 0.03, curve: 'lin', at: t }),
]
/** A deep, jolly "ho ho ho" (breathy h, chesty o, the last one longest). */
const hoHo = (p = 1, t = 0): Sound =>
  [0, 0.24, 0.48].flatMap((d, i) => [
    n('noise', 900 * p, 0.05, 0.1, { q: 1, noise: 'pink', attack: 0.01, at: t + d }),
    ...vox(125 * p - i * 5, 108 * p - i * 8, i === 2 ? 0.3 : 0.17, 0.22, 560 * p, t + d + 0.03, { unison: { voices: 2, cents: 8 } }),
  ])
/** Beast roar: thick, growling, saturated, with a breathy rumble. */
const roar = (p = 1, dur = 0.65): Sound => [
  n('sawtooth', 110 * p, dur, 0.3, { to: 78 * p, unison: { voices: 3, cents: 30 }, vibrato: { rate: 7, depth: 70 }, filter: 'lowpass', ff: 1100 * p, fto: 450 * p, q: 3, drive: 0.6, attack: 0.07, space: 0.3 }),
  n('noise', 700 * p, dur, 0.24, { filter: 'lowpass', noise: 'brown', attack: 0.05, hold: dur * 0.3, drive: 0.3 }),
]
/** Tiny squeak (rabbit / mouse). */
const squeak = (p = 1, t = 0): Sound => [
  n('sine', 1600 * p, 0.07, 0.15, { to: 2400 * p, glide: 0.04, vibrato: { rate: 30, depth: 60 }, at: t }),
  n('sine', 1900 * p, 0.08, 0.13, { to: 2700 * p, glide: 0.04, vibrato: { rate: 30, depth: 60 }, at: t + 0.09 }),
]
/** Cartoon spring hop: "boing". */
const boing = (p = 1, t = 0): Sound => [n('sine', 200 * p, 0.26, 0.2, { to: 620 * p, vibrato: { rate: 22, depth: 80 }, at: t }), n('triangle', 400 * p, 0.2, 0.06, { to: 1240 * p, at: t })]
/** Big drum (lion-dance / parade). */
const drum = (p = 1, t = 0, vol = 0.36): Sound => [
  n('sine', 130 * p, 0.32, vol, { to: 78 * p, glide: 0.08, drive: 0.25, at: t, space: 0.25 }),
  n('noise', 700 * p, 0.06, vol * 0.5, { filter: 'lowpass', noise: 'pink', attack: 0.002, at: t }),
]
/** Generic magic cast: a soft rising sweep with a glint. */
const magicCast = (p = 1): Sound => [
  n('triangle', 320 * p, 0.2, 0.14, { to: 900 * p, unison: { voices: 2, cents: 10 } }),
  n('sine', 960 * p, 0.14, 0.06, { at: 0.08, space: 0.3 }),
]
/** Shield coming up: a rising chorused swell that settles on a soft chime. */
const shieldUp = (p = 1): Sound => [
  n('sawtooth', 110 * p, 0.4, 0.16, { unison: { voices: 3, cents: 14 }, filter: 'lowpass', ff: 300 * p, fto: 2400 * p, attack: 0.25, curve: 'lin' }),
  ...bellTone(880 * p, 0.45, 0.08, 0.22),
]

// ── Particle palettes ───────────────────────────────────────────────

const L = (shape: ParticleShape, colors: string[], count: number, speed: number, gravity: number, size?: number, life?: number): BurstLayer => ({
  shape,
  colors,
  count,
  speed,
  gravity,
  ...(size !== undefined ? { size } : {}),
  ...(life !== undefined ? { life } : {}),
})
const FIRE = ['#FDE047', '#FB923C', '#EF4444']
const WATER = ['#7DD3FC', '#38BDF8', '#E0F2FE']
const ICE = ['#E0F2FE', '#A5F3FC', '#FFFFFF']
const GOLD = ['#FDE047', '#FACC15', '#FEF3C7']
const SMOKE = ['#52525B', '#71717A', '#A1A1AA']
const CONFETTI = ['#F472B6', '#FDE047', '#4ADE80', '#60A5FA', '#F87171']

// ── The catalogue: what each weapon sounds like ────────────────────

export const WEAPON_SOUNDS: Record<string, WeaponSounds> = {
  // ── Attack — throw ──
  // Fireball: catches with a "fwoomp", roars through the air, bursts in a fiery blast.
  fireball: {
    cast: ignite(1),
    launch: join(heavyWhoosh(1.3, 0.3, 0.22), flame(1.1, 0.5, 0.3)),
    impact: join(boom(1.1, 0.48), crackle(1, 8, 0.6, 0.06, 0.2), sizzle(1, 0.5, 0.08, 0.2)),
  },
  // Dart: a metal click, a thin "fft", a "thwack" with the quiver of a dart in a board.
  dart: {
    cast: [n('noise', 4200, 0.012, 0.24, { q: 5, attack: 0.001 }), n('sine', 2600, 0.06, 0.08, { fm: { ratio: 1.41, index: 1.5, to: 0 }, attack: 0.001 })],
    launch: [n('noise', 6200, 0.11, 0.3, { to: 3000, q: 2, attack: 0.03, curve: 'lin', drive: 0.4 }), n('sine', 3100, 0.1, 0.05, { to: 2500, attack: 0.02, curve: 'lin' })],
    impact: [n('triangle', 900, 0.05, 0.34, { to: 350, glide: 0.02, attack: 0.001 }), n('noise', 2800, 0.02, 0.3, { q: 3, attack: 0.001 }), n('sine', 220, 0.08, 0.2, { to: 150 }), quiver(1)],
  },
  // Flip-flop: a rubbery flap, a wobbling spin, a loud SMACK.
  'flip-flop': {
    cast: join(at(slap(1.4, 0.2), 0), at(slap(1.5, 0.16), 0.12)),
    launch: join(whirr(1.1, 0.42, 12, 0.22), [n('triangle', 300, 0.4, 0.05, { vibrato: { rate: 12, depth: 120 }, attack: 0.1, curve: 'lin' })]),
    impact: join(slap(1, 0.55), [n('triangle', 260, 0.18, 0.12, { to: 140, vibrato: { rate: 16, depth: 120 }, at: 0.02 })]),
  },
  // Durian: a thorny scratch, a heavy lob, a squelchy, spiky splat.
  durian: {
    cast: join(crackle(0.7, 6, 0.2, 0, 0.18, 9), thud(0.7, 0.22)),
    launch: heavyWhoosh(0.8, 0.36, 0.3),
    impact: join(thud(0.7, 0.5), squelch(0.8, 0.34), crunch(0.8, 3, 0.12, 0.01)),
  },
  // Firework: match strike + fuse, a whistle climbing into the sky, then BANG and glittering crackle.
  fireworks: {
    cast: join([n('noise', 2400, 0.12, 0.3, { to: 5200, q: 1.2, attack: 0.002 })], sizzle(1.1, 0.4, 0.1, 0.08)),
    launch: [
      n('sine', 900, 0.82, 0.14, { to: 2900, slide: 'lin', vibrato: { rate: 14, depth: 25 }, attack: 0.05, hold: 0.6, curve: 'lin' }),
      n('noise', 4200, 0.82, 0.12, { q: 1.2, attack: 0.05, hold: 0.5, curve: 'lin' }),
    ],
    impact: join(room(boom(1.35, 0.46), 0.5), crackle(1.2, 16, 0.75, 0.15, 0.2, 5)),
  },
  // Conical hat: straw rustle, "whup-whup-whup" spin, a bamboo bonk.
  'non-la': {
    cast: [n('noise', 2600, 0.22, 0.16, { q: 1.4, noise: 'pink', vibrato: { rate: 30, depth: 400 }, attack: 0.04, curve: 'lin' })],
    launch: whirr(0.9, 0.7, 7, 0.26),
    impact: join(tok(0.8, 0.34), paper(0.8, 0.03)),
  },
  // Shrimp-paste bomb: a cork pop and glug, a sloshing lob, a squelchy splat + a rude "pbbt".
  'mam-tom': {
    cast: join(pop(1.1, 0, 0.26), blub(0.9, 3, 0.06)),
    launch: join(whoosh(0.7, 0.3, 0.2), [n('noise', 600, 0.3, 0.12, { filter: 'lowpass', noise: 'pink', vibrato: { rate: 6, depth: 600 }, attack: 0.08, curve: 'lin' })]),
    impact: join(
      squelch(0.8, 0.36),
      [n('noise', 1500, 0.08, 0.3, { q: 1, noise: 'pink', attack: 0.002, drive: 0.4 })],
      [n('sawtooth', 90, 0.4, 0.18, { to: 70, filter: 'lowpass', ff: 700, vibrato: { rate: 28, depth: 120 }, drive: 0.5, attack: 0.02, at: 0.15 })]
    ),
  },
  // Chicken: clucks in your hand, a rooster's crow when thrown, a flapping, clucking fury on hit.
  chicken: {
    cast: cluck(1),
    launch: crow(1),
    impact: join(flutter(1.2, 6, 0.05), at(cluck(1.25), 0.05)),
  },
  // Water balloon: a squeaky rubber stretch, a sloshing throw, POP + splash.
  'water-balloon': {
    cast: [n('sine', 600, 0.3, 0.14, { to: 900, slide: 'lin', vibrato: { rate: 20, depth: 70 }, attack: 0.05, curve: 'lin' }), n('square', 300, 0.3, 0.05, { to: 450, filter: 'lowpass', ff: 900 })],
    launch: join(whoosh(0.9, 0.26, 0.22), [n('noise', 800, 0.26, 0.1, { filter: 'lowpass', noise: 'pink', vibrato: { rate: 8, depth: 500 }, attack: 0.06, curve: 'lin' })]),
    impact: join(pop(1, 0, 0.42), at(splash(1, 0.34), 0.01)),
  },
  // Coconut: a hollow knock-knock, a heavy lob, a hollow wooden BONK and a slosh.
  coconut: {
    cast: join(tok(0.75, 0.26), tok(0.75, 0.22, 0.12)),
    launch: heavyWhoosh(1, 0.3, 0.28),
    impact: join(
      [n('triangle', 520, 0.24, 0.46, { to: 410, glide: 0.03, attack: 0.001, drive: 0.35, space: 0.2 }), n('sine', 1340, 0.1, 0.2, { attack: 0.001 }), n('sine', 230, 0.16, 0.16, { to: 150, glide: 0.06 })],
      n('noise', 2400, 0.015, 0.36, { q: 2, attack: 0.001 }),
      at(gain(splash(1.4, 0.18).slice(0, 2), 1), 0.04)
    ),
  },
  // Flute kite: paper crinkle, the bamboo flute singing on the wind, a papery flap.
  kite: {
    cast: paper(1.1),
    launch: [
      n('sine', 520, 0.85, 0.14, { to: 620, slide: 'lin', vibrato: { rate: 5, depth: 30 }, attack: 0.12, curve: 'lin' }),
      n('sine', 780, 0.85, 0.05, { to: 930, slide: 'lin', vibrato: { rate: 5, depth: 30 }, attack: 0.12, curve: 'lin' }),
      n('noise', 1800, 0.85, 0.08, { q: 2, noise: 'pink', attack: 0.15, curve: 'lin' }),
    ],
    impact: join(flutter(1.4, 3, 0.05), paper(1.2, 0.02), [n('sine', 600, 0.3, 0.08, { to: 380, vibrato: { rate: 5, depth: 30 }, at: 0.05 })]),
  },
  // Snowball: packing crunches, a soft whoosh, a "pomf" of powder.
  snowball: {
    cast: [0, 0.13, 0.26].map((t, i) => n('noise', 1300 + i * 200, 0.09, 0.2, { filter: 'lowpass', q: 1.5, noise: 'pink', attack: 0.01, at: t })),
    launch: whoosh(1, 0.2, 0.2),
    impact: join([n('noise', 1100, 0.24, 0.36, { to: 300, filter: 'lowpass', noise: 'pink', attack: 0.003 }), n('sine', 160, 0.1, 0.2, { to: 70 })], crunch(0.6, 3, 0.1, 0.02), tinkle(1.3, 0.08, 0.04)),
  },
  // Candy cane: jingle bells, a swish, a sugary crack and tinkle.
  'keo-gay': {
    cast: jingle(1),
    launch: swish(1.3),
    impact: join([n('noise', 3800, 0.03, 0.34, { q: 1.5, attack: 0.001 }), n('triangle', 1800, 0.1, 0.12, { to: 2600, attack: 0.001 })], tinkle(1, 0.04, 0.07)),
  },
  // Star lantern: a temple-bell chime, a rustling paper throw, a crumple + chime.
  'den-ong-sao': {
    cast: bell(1.05, 0.12),
    launch: join(whoosh(1.1, 0.3, 0.16), paper(1, 0.05), bellTone(1760, 0.4, 0.06, 0.1)),
    impact: join(paper(0.9), bell(0.85, 0.12, 0.02)),
  },
  // ── Attack — bow / slingshot / gun / beam / slam / slash ──
  // Bow: the string creaks as it's drawn, "thrumm-fft" on release, "thunk" + quiver on hit.
  bow: {
    cast: creak(1, 0.4),
    launch: twang(1),
    impact: join(tok(0.6, 0.36), quiver(0.8), [n('noise', 2000, 0.03, 0.2, { q: 3, attack: 0.001 })]),
  },
  // Slingshot: rubber stretching, a snap + whizz, a pebble cracking and rattling away.
  slingshot: {
    cast: rubber(1.4),
    launch: join(rubberSnap(1), whoosh(2.2, 0.12, 0.16, 0.02)),
    impact: [0, 0.09, 0.16, 0.21].map((t, i) => n('triangle', 2100 - i * 150, 0.04, 0.34 * (1 - i * 0.22), { to: 1300, glide: 0.01, attack: 0.001, at: t })),
  },
  // Water gun: the pump "chk-chk", a pressurised turbulent squirt, a splashy hit.
  'water-gun': {
    cast: [
      n('noise', 2200, 0.03, 0.3, { q: 2, attack: 0.001, drive: 0.5 }),
      n('triangle', 900, 0.03, 0.14, { to: 700, attack: 0.001 }),
      n('noise', 1400, 0.06, 0.14, { noise: 'pink', at: 0.01 }),
      n('noise', 2600, 0.03, 0.3, { q: 2, attack: 0.001, drive: 0.5, at: 0.12 }),
      n('triangle', 1000, 0.03, 0.14, { to: 760, attack: 0.001, at: 0.12 }),
      n('noise', 900, 0.1, 0.16, { noise: 'pink', at: 0.13 }),
    ],
    launch: [
      n('noise', 3400, 0.24, 0.34, { to: 2600, q: 0.9, vibrato: { rate: 32, depth: 260 }, attack: 0.006, hold: 0.09 }),
      n('noise', 900, 0.2, 0.12, { filter: 'lowpass', noise: 'pink', vibrato: { rate: 24, depth: 400 }, attack: 0.006, hold: 0.06 }),
    ],
    impact: splash(1.3, 0.3),
  },
  // Laser glasses: a whining power-up, a "pew" with a humming beam, a sizzling burn.
  'laser-glasses': {
    cast: [n('sine', 220, 0.36, 0.12, { to: 1900, vibrato: { rate: 10, depth: 20 }, attack: 0.25, curve: 'lin' }), n('noise', 3000, 0.015, 0.2, { q: 4, attack: 0.001, at: 0.34 })],
    launch: join(pew(1), beamHum(1, 0.45, 0.09, 0.04)),
    impact: join(zapCrack(1.4, 0.3), sizzle(1.1, 0.4, 0.12, 0.03)),
  },
  // Thunder hammer: crackling static as it charges, a heavy swing, a lightning crack + rolling thunder.
  'thunder-hammer': {
    cast: join(electricHum(1, 0.55, 0.11), crackle(1.4, 5, 0.45, 0.05, 0.18, 8)),
    launch: join(heavyWhoosh(0.6, 0.34, 0.32), whoosh(0.8, 0.3, 0.2), crackle(1.5, 5, 0.3, 0, 0.18, 12)),
    impact: thunder(1),
  },
  // Werewolf claws: a low growl, a three-blade rake, a tearing slash + snarl.
  claws: {
    cast: [n('sawtooth', 95, 0.42, 0.18, { to: 80, unison: { voices: 2, cents: 25 }, vibrato: { rate: 11, depth: 80 }, filter: 'lowpass', ff: 700, q: 3, drive: 0.5, attack: 0.05 })],
    launch: join(swish(0.8), swish(1, 0.05), swish(0.9, 0.1)),
    impact: join(rip(1, 0.16), [n('sawtooth', 150, 0.24, 0.16, { to: 110, vibrato: { rate: 13, depth: 90 }, filter: 'lowpass', ff: 900, q: 3, drive: 0.5, at: 0.04 })]),
  },
  // ── Defense — launch = raise it, impact = it stops a hit ──
  // Star shield: a rising chime, an energy dome humming up, a bright "ptchoo" deflection.
  'star-shield': {
    cast: shimmer(1, 520),
    launch: shieldUp(1),
    impact: join([n('sine', 1400, 0.3, 0.12, { to: 900, glide: 0.08, fm: { ratio: 1.5, index: 2, to: 0 }, attack: 0.001, space: 0.3 }), n('noise', 3000, 0.03, 0.22, { q: 1, attack: 0.001 })], beamHum(1.3, 0.2, 0.06)),
  },
  // Cast-iron pan: a light ting, a heavy swing, the big ringing "BONNNG".
  'frying-pan': {
    cast: ting(1.1, 0.09),
    launch: heavyWhoosh(1, 0.26, 0.26),
    impact: join(
      [n('sine', 330, 1.15, 0.22, { fm: { ratio: 1.41, index: 3.2, to: 0.3 }, attack: 0.002, curve: 'lin', space: 0.4 })],
      [n('sine', 905, 0.9, 0.1, { fm: { ratio: 2.76, index: 1.2, to: 0.1 }, vibrato: { rate: 4.5, depth: 8 }, attack: 0.001 })],
      [n('sine', 1870, 0.6, 0.06, { attack: 0.001 })],
      [n('noise', 3000, 0.03, 0.34, { q: 0.7, attack: 0.001 }), n('sine', 150, 0.12, 0.26, { to: 75 })]
    ),
  },
  // Magic mirror: a glass-harmonica shimmer, a rising "shiiing", a ringing glass reflection.
  'magic-mirror': {
    cast: [1318, 1760, 2093].map((f, i) => n('sine', f, 0.6, 0.06, { vibrato: { rate: 5, depth: 12 }, attack: 0.2, curve: 'lin', at: i * 0.06, space: 0.4 })),
    launch: [n('noise', 3000, 0.4, 0.14, { to: 9000, q: 3, attack: 0.25, curve: 'lin' }), n('sine', 2400, 0.4, 0.06, { to: 3600, fm: { ratio: 2, index: 1 }, attack: 0.2, curve: 'lin', space: 0.3 })],
    impact: join(
      [n('sine', 2900, 0.6, 0.12, { fm: { ratio: 2.0, index: 1.5, to: 0 }, attack: 0.001, space: 0.45 })],
      [n('sine', 3900, 0.4, 0.06, { fm: { ratio: 2.0, index: 1.2, to: 0 }, attack: 0.001, at: 0.09 })],
      tinkle(1.2, 0.05)
    ),
  },
  // Umbrella: a strap rip and rustle, the spring-catch "click-FWUMP" opening, rain-drum taps.
  umbrella: {
    cast: join(rip(1.2, 0.1), [n('noise', 1500, 0.16, 0.12, { q: 1, noise: 'pink', attack: 0.03, at: 0.1 })]),
    launch: [
      n('noise', 3500, 0.012, 0.3, { q: 5, attack: 0.001 }),
      n('noise', 600, 0.2, 0.34, { to: 1800, glide: 0.05, q: 1.2, noise: 'pink', attack: 0.02, at: 0.02 }),
      n('sine', 150, 0.14, 0.22, { to: 80, at: 0.05 }),
    ],
    impact: join([n('sine', 220, 0.14, 0.34, { to: 140, glide: 0.04, attack: 0.002 }), n('noise', 900, 0.07, 0.26, { noise: 'pink', attack: 0.002 })], crackle(0.5, 5, 0.3, 0.06, 0.12, 14)),
  },
  // Magnet: an electric hum, the power-up whirr, a "ka-CHUNK" as metal snaps on.
  magnet: {
    cast: [n('sawtooth', 60, 0.4, 0.14, { to: 120, filter: 'lowpass', ff: 600, attack: 0.15, curve: 'lin' }), n('sine', 240, 0.4, 0.06, { to: 480, attack: 0.15, curve: 'lin' })],
    launch: [
      n('sawtooth', 50, 0.55, 0.16, { to: 100, unison: { voices: 2, cents: 10 }, filter: 'lowpass', ff: 300, fto: 1500, attack: 0.3, curve: 'lin' }),
      n('sine', 400, 0.55, 0.06, { to: 900, vibrato: { rate: 6, depth: 15 }, attack: 0.3, curve: 'lin' }),
    ],
    impact: join([n('noise', 2500, 0.015, 0.3, { q: 2, attack: 0.001 })], at(clang(1.6, 0.1, 0.4), 0.04), [n('sawtooth', 100, 0.3, 0.1, { to: 60, filter: 'lowpass', ff: 500 })]),
  },
  // Palm-leaf fan: dry leaf rustle, a big fanning "FWOOSH", a gust that blows the hit away.
  'palm-fan': {
    cast: [n('noise', 3000, 0.25, 0.14, { q: 1.2, noise: 'pink', vibrato: { rate: 25, depth: 500 }, attack: 0.05, curve: 'lin' })],
    launch: [n('noise', 260, 0.45, 0.36, { to: 1200, filter: 'lowpass', q: 1.5, noise: 'pink', attack: 0.15, curve: 'lin' }), n('noise', 1200, 0.3, 0.1, { to: 600, q: 1, noise: 'pink', attack: 0.1, curve: 'lin', at: 0.12 })],
    impact: join(whoosh(1.3, 0.34, 0.3), [n('noise', 3000, 0.2, 0.1, { q: 1.2, noise: 'pink', vibrato: { rate: 25, depth: 500 }, at: 0.1 })]),
  },
  // Ice wall: ice crystallising, a grinding wall rising, a hard crack and shatter.
  'ice-wall': {
    cast: join(crackle(2.2, 8, 0.4, 0, 0.14, 15), [n('sine', 1800, 0.5, 0.05, { to: 2700, attack: 0.3, curve: 'lin', space: 0.3 })]),
    launch: join([n('noise', 300, 0.55, 0.3, { to: 700, filter: 'lowpass', noise: 'brown', vibrato: { rate: 14, depth: 300 }, attack: 0.1, curve: 'lin', drive: 0.3 })], crackle(2, 8, 0.5, 0.05, 0.14, 16)),
    impact: join(iceCrack(1), crackle(1.8, 6, 0.3, 0.1, 0.14, 17)),
  },
  // Sticky-rice cake: banana leaves rustling, a heavy soft thump down, a dull squishy thud.
  'banh-chung': {
    cast: join(paper(0.6), [n('sine', 200, 0.12, 0.16, { to: 110, at: 0.15 })]),
    launch: thud(1, 0.4),
    impact: join(thud(1.2, 0.34), [n('noise', 600, 0.16, 0.2, { to: 250, filter: 'lowpass', q: 3, noise: 'pink', vibrato: { rate: 18, depth: 200 } })]),
  },
  // ── Support — launch = eat / drink it ──
  // Lucky money: an envelope crinkle, a paper tear + coins, a coin shower.
  'li-xi': {
    cast: paper(1.2),
    launch: join(rip(1.1, 0.16), coins(1, 4, 0.14)),
    impact: coins(1.1, 6),
  },
  // Baguette: a crackly crust, a big crunchy bite, munching.
  'banh-mi': {
    cast: crunch(1.2, 2, 0.08),
    launch: join(crunch(1, 6, 0.26), chew(1, 0.32)),
    impact: join(chew(1.1), crunch(1.1, 2, 0.15, 0.07)),
  },
  // Bubble tea: ice clinking, a straw slurp with boba "blups", a gulp + "aah".
  'milk-tea': {
    cast: join(tinkle(0.7, 0, 0.07), [n('noise', 1800, 0.05, 0.14, { q: 2, attack: 0.002, at: 0.15 })]),
    launch: join(slurp(1, 0.4), blub(1.2, 4, 0.12)),
    impact: join(gulp(1), ahh(1.05, 0.15)),
  },
  // Hot cocoa: a curl of steam, a careful hot sip, a swallow.
  cocoa: {
    cast: steam(1, 0.32, 0.14),
    launch: join(slurp(1.4, 0.22), ahh(0.95, 0.3)),
    impact: gulp(0.9),
  },
  // Pho: steam + chopsticks clacking, two long noodle slurps, a broth sip + swallow.
  'pho-bo': {
    cast: join(steam(0.9, 0.3, 0.12), tok(2.6, 0.16, 0.08), tok(2.8, 0.14, 0.16)),
    launch: join(slurp(0.8, 0.36), slurp(1, 0.32, 0.4)),
    impact: join(slurp(1.3, 0.18), gulp(1, 0.2)),
  },
  // Spicy Thai hotpot: sizzling, a slurp + a fiery "haaah", sizzle and a cough.
  'lau-thai': {
    cast: sizzle(1, 0.45),
    launch: join(slurp(1.1, 0.3), [n('noise', 1400, 0.4, 0.2, { q: 0.8, noise: 'pink', attack: 0.04, curve: 'lin', at: 0.32 })], sizzle(1.2, 0.4, 0.07, 0.3)),
    impact: join(sizzle(1, 0.3, 0.08), [n('noise', 700, 0.08, 0.26, { q: 1.2, noise: 'pink', attack: 0.002, at: 0.12 }), n('noise', 700, 0.08, 0.22, { q: 1.2, noise: 'pink', attack: 0.002, at: 0.26 })]),
  },
  // ── Summons — launch = released, impact = what it throws lands ──
  // Paper dragon: paper unfurling + a lion-dance drum, a roar, a fire-breath blast.
  'paper-dragon': {
    cast: join(paper(0.8), drum(1, 0.12, 0.3)),
    launch: join(roar(1, 0.65), flutter(0.9, 4, 0.12, 0.2)),
    impact: join(flame(1.2, 0.45, 0.3), tok(1, 0.2)),
  },
  // Hornets: an angry nest rattle, the buzzing swarm pouring out, a sting.
  hornets: {
    cast: swarm(1.15, 0.4, 0.07),
    launch: swarm(1, 0.85, 0.09),
    impact: join([n('sawtooth', 320, 0.12, 0.16, { to: 260, vibrato: { rate: 40, depth: 80 }, filter: 'lowpass', ff: 1800 })], [n('noise', 3800, 0.02, 0.24, { q: 4, attack: 0.001, at: 0.1 })]),
  },
  // Santa: sleigh bells, a jolly "ho ho ho" over bells, a present thumping down.
  'ong-gia-noel': {
    cast: jingle(1, 4),
    launch: join(hoHo(1), jingle(1.05, 3, 0.15)),
    impact: join(thud(1.3, 0.32), jingle(1.2, 2, 0.04)),
  },
  // Jade rabbit: a cute squeak, two springy hops, a mooncake landing and crumbling.
  'tho-ngoc': {
    cast: squeak(1),
    launch: join(boing(1), boing(1.25, 0.24), sparkle(1, 0.45)),
    impact: join(thud(1.5, 0.26), crunch(0.9, 3, 0.15, 0.04)),
  },
  // Lucky cat: a meow, a meow + coin cascade, coins raining.
  'lucky-cat': {
    cast: meow(1.1),
    launch: join(meow(1), coins(1, 5, 0.4)),
    impact: join(coins(1.2, 5), bellTone(2093, 0.3, 0.05, 0.1)),
  },
  // ── Fusions ──
  // Fire arrow: a creak + ignition, a twang with a flaming roar, a burning burst.
  'fire-arrow': {
    cast: join(creak(1.1, 0.3), at(ignite(1.2), 0.3)),
    launch: join(twang(1), flame(1.3, 0.45, 0.22)),
    impact: join(tok(0.6, 0.3), boom(1.25, 0.44), crackle(1.2, 8, 0.5, 0.08, 0.2, 18)),
  },
  // Steam bomb: a pressure hiss, a screaming kettle whistle, a big steam blast.
  'steam-bomb': {
    cast: steam(1, 0.3, 0.16),
    launch: join([n('sine', 2100, 0.5, 0.1, { to: 2400, slide: 'lin', vibrato: { rate: 9, depth: 30 }, attack: 0.08, curve: 'lin' })], steam(1.1, 0.5, 0.14), whoosh(0.8, 0.3, 0.14)),
    impact: join(pop(0.6, 0, 0.4), steam(0.9, 0.8, 0.3, 0.02), [n('noise', 900, 0.3, 0.2, { to: 300, filter: 'lowpass', noise: 'pink' })]),
  },
  // Storm hammer: static over a rain patter, a crackling swing, thunder over a downpour.
  'storm-hammer': {
    cast: join(electricHum(0.9, 0.5, 0.1), crackle(0.6, 8, 0.5, 0, 0.12, 19)),
    launch: join(heavyWhoosh(0.5, 0.36, 0.32), whoosh(0.7, 0.32, 0.2), crackle(1.6, 6, 0.3, 0, 0.18, 20)),
    impact: join(thunder(0.9), [n('noise', 2000, 1.0, 0.14, { q: 0.6, noise: 'pink', attack: 0.1, hold: 0.4, curve: 'lin', at: 0.1 })]),
  },
  // Magnet pan: a ting over a hum, power-up, a clang locked in a magnetic drone.
  'magnet-pan': {
    cast: join(ting(1.2, 0.08), [n('sawtooth', 80, 0.35, 0.1, { filter: 'lowpass', ff: 400, attack: 0.1, curve: 'lin' })]),
    launch: join(heavyWhoosh(1.1, 0.24, 0.2), [n('sawtooth', 55, 0.45, 0.12, { to: 110, filter: 'lowpass', ff: 300, fto: 1200, attack: 0.25, curve: 'lin' })]),
    impact: join(clang(0.9, 0.15, 0.9), [n('sawtooth', 70, 0.5, 0.1, { to: 140, filter: 'lowpass', ff: 600, vibrato: { rate: 6, depth: 20 }, attack: 0.05 })]),
  },
  // Deluxe hotpot: a bubbling pot and bell, slurp-slurp-gulp, a happy "aah".
  'hotpot-deluxe': {
    cast: join(blub(0.8, 4), bellTone(1397, 0.35, 0.05, 0.2)),
    launch: join(slurp(0.8, 0.3), slurp(1.1, 0.26, 0.32), gulp(1, 0.66)),
    impact: join(gulp(0.9), ahh(0.9, 0.14, 0.45)),
  },
  // Ice arrow: a creak + frost, a twang with an icy whistle, a crack + thunk.
  'ice-arrow': {
    cast: join(creak(1.2, 0.3), tinkle(1.3, 0.25)),
    launch: join(twang(1.15), [n('sine', 3200, 0.4, 0.06, { to: 2600, vibrato: { rate: 12, depth: 30 }, attack: 0.03, curve: 'lin' })]),
    impact: join(iceCrack(1), tok(0.55, 0.28)),
  },
  // Freeze ray: a cold charging whine, a glassy freeze beam, a frosty crack.
  'ice-gun': {
    cast: join([n('sine', 800, 0.45, 0.1, { to: 2400, vibrato: { rate: 14, depth: 30 }, attack: 0.3, curve: 'lin' })], tinkle(1.4, 0.3, 0.05)),
    launch: join([n('sine', 3200, 0.24, 0.13, { to: 1200, glide: 0.18, fm: { ratio: 3.01, index: 2, to: 0.3 }, space: 0.25 })], crackle(2.2, 5, 0.2, 0.02, 0.12, 21)),
    impact: gain(iceCrack(1.3), 0.85),
  },
  // Fortune cat: a purr + meow, a deep meow and a bell, a coin jackpot.
  'cat-fortune': {
    cast: join([n('sawtooth', 26, 0.4, 0.22, { filter: 'lowpass', ff: 380, q: 2, vibrato: { rate: 3, depth: 200 }, attack: 0.08, curve: 'lin' })], meow(1.2, 0.3)),
    launch: join(meow(0.85), bell(1.2, 0.1, 0.35)),
    impact: join(coins(1.3, 7), bellTone(2637, 0.3, 0.05, 0.12)),
  },
  // Firecracker string: a lighter flick + fuse, a fizzing toss, a rattling string of bangs.
  firecracker: {
    cast: join([n('noise', 3800, 0.03, 0.26, { q: 2, attack: 0.001 })], sizzle(1.4, 0.4, 0.1, 0.04)),
    launch: join(whoosh(1.1, 0.24, 0.18), sizzle(1.5, 0.4, 0.08)),
    impact: Array.from({ length: 9 }, (_, i) => {
      const t = i * 0.09 + rr(i, 91) * 0.05
      return [
        n('noise', 1500 + rr(i, 92) * 900, 0.04, 0.42, { q: 0.5, attack: 0.001, drive: 0.8, at: t, space: 0.3 }),
        n('sine', 220, 0.06, 0.2, { to: 70, glide: 0.04, at: t }),
      ]
    }).flat(),
  },
  // Lantern parade: a bell + drum tap, a drum roll under bells, a big drum boom + sparkle.
  'ruoc-den': {
    cast: join(bellTone(1175, 0.5, 0.1), drum(1.5, 0.1, 0.2)),
    launch: join(drum(1.2, 0, 0.26), drum(1.2, 0.14, 0.24), drum(1, 0.28, 0.3), bell(1.25, 0.07, 0.1)),
    impact: join(drum(0.8, 0, 0.44), boom(1.6, 0.3), bell(0.8, 0.12, 0.04), sparkle(1, 0.2)),
  },
  // ── Hero gadgets ──
  // Wrist web launcher: a cartridge click-clack, the short bright "thwip", a sticky splat with stretching strands.
  'web-shooter': {
    cast: [
      n('noise', 3500, 0.014, 0.26, { q: 3, attack: 0.001, drive: 0.6 }),
      n('triangle', 2200, 0.014, 0.1, { attack: 0.001 }),
      n('noise', 3000, 0.016, 0.28, { q: 3, attack: 0.001, drive: 0.6, at: 0.07 }),
      n('noise', 6000, 0.05, 0.08, { filter: 'highpass', at: 0.09 }),
    ],
    launch: [
      n('noise', 5200, 0.09, 0.5, { to: 1600, glide: 0.07, q: 1.4, attack: 0.002, drive: 0.55 }),
      n('noise', 3000, 0.07, 0.2, { to: 1100, glide: 0.05, q: 2, attack: 0.002, drive: 0.4 }),
      n('noise', 7000, 0.03, 0.22, { filter: 'highpass', attack: 0.001, drive: 0.3 }),
      n('triangle', 2600, 0.06, 0.08, { to: 900, glide: 0.05, attack: 0.001 }),
    ],
    impact: [
      n('noise', 2200, 0.14, 0.42, { to: 400, filter: 'lowpass', noise: 'pink', attack: 0.002 }),
      n('sine', 260, 0.1, 0.26, { to: 90, glide: 0.06 }),
      n('noise', 900, 0.2, 0.12, { to: 2600, slide: 'lin', q: 6, vibrato: { rate: 25, depth: 200 }, attack: 0.02, at: 0.06 }),
    ],
  },
  // Repulsor glove: a rising electric whine as it charges, a punchy "FWOOM" with bass and a sizzling tail.
  'repulsor-glove': {
    cast: [
      n('noise', 3000, 0.015, 0.2, { q: 4, attack: 0.001 }),
      n('sawtooth', 380, 0.6, 0.13, { to: 2200, unison: { voices: 2, cents: 7 }, vibrato: { rate: 9, depth: 30 }, filter: 'lowpass', ff: 1200, fto: 5000, q: 2, attack: 0.5, hold: 0.06 }),
      n('sine', 760, 0.6, 0.08, { to: 4400, vibrato: { rate: 11, depth: 20 }, attack: 0.5, hold: 0.06 }),
      n('sawtooth', 60, 0.6, 0.07, { filter: 'lowpass', ff: 300, attack: 0.3, curve: 'lin' }),
      n('noise', 7000, 0.6, 0.05, { filter: 'highpass', vibrato: { rate: 35, depth: 800 }, attack: 0.5 }),
    ],
    launch: [
      n('sine', 2600, 0.1, 0.14, { to: 500, glide: 0.06, attack: 0.001 }),
      n('noise', 2400, 0.45, 0.42, { to: 300, glide: 0.3, q: 0.9, noise: 'pink', attack: 0.004, drive: 0.5, space: 0.3 }),
      n('sawtooth', 240, 0.4, 0.28, { to: 55, glide: 0.25, unison: { voices: 2, cents: 20 }, filter: 'lowpass', ff: 2600, fto: 250, q: 3, drive: 0.6 }),
      n('sine', 120, 0.35, 0.48, { to: 38, glide: 0.15, drive: 0.3 }),
      n('noise', 5500, 0.6, 0.12, { filter: 'highpass', vibrato: { rate: 33, depth: 1000 }, attack: 0.03, curve: 'lin', at: 0.08 }),
    ],
    impact: join(boom(1.35, 0.46), [n('noise', 6000, 0.4, 0.12, { filter: 'highpass', vibrato: { rate: 30, depth: 900 }, attack: 0.01, curve: 'lin', at: 0.04 })], zapCrack(1.6, 0.2)),
  },
  // Rage fist: a deep roar, a heavy swing, an earth-shaking slam with rubble pattering down.
  'rage-fist': {
    cast: join(roar(0.75, 0.75), [n('sine', 60, 0.5, 0.2, { to: 45, attack: 0.1 })]),
    launch: join(heavyWhoosh(0.55, 0.32, 0.36), [n('sawtooth', 90, 0.22, 0.14, { vibrato: { rate: 9, depth: 80 }, filter: 'lowpass', ff: 600, drive: 0.5 })]),
    impact: join(
      [n('noise', 1800, 0.035, 0.5, { q: 0.7, attack: 0.001, drive: 0.6 })],
      [n('sine', 65, 0.85, 0.52, { to: 26, glide: 0.4, drive: 0.4 })],
      [n('noise', 900, 1.0, 0.46, { to: 80, filter: 'lowpass', noise: 'brown', attack: 0.003, hold: 0.08, drive: 0.5, space: 0.55 })],
      [n('noise', 160, 1.0, 0.24, { filter: 'lowpass', noise: 'brown', vibrato: { rate: 9, depth: 400 }, attack: 0.05, curve: 'lin' })],
      debris(1, 9, 0.75, 0.12, 0.2)
    ),
  },
  // Six-gem gauntlet: the gems lighting up one by one, a crisp finger SNAP into a reversed cosmic swell,
  // and a deep thump as the target crumbles to drifting dust.
  'six-gem-gauntlet': {
    cast: join(
      [440, 523, 659, 784, 880, 1047].map((f, i) => n('sine', f * 2, 0.3, 0.06, { fm: { ratio: 3.5, index: 1.6, to: 0 }, attack: 0.002, at: i * 0.07, space: 0.35 })),
      [n('sawtooth', 55, 0.8, 0.14, { unison: { voices: 3, cents: 12 }, filter: 'lowpass', ff: 300, fto: 900, attack: 0.5, curve: 'lin' })]
    ),
    launch: join(
      [
        n('noise', 2800, 0.03, 0.55, { q: 1.2, attack: 0.0015, drive: 0.7, space: 0.5 }),
        n('noise', 5000, 0.014, 0.3, { filter: 'highpass', attack: 0.001, drive: 0.5 }),
        n('sine', 1850, 0.03, 0.2, { to: 1200, glide: 0.01, attack: 0.001 }),
      ],
      [110, 165, 220, 261.6, 329.6, 493.9].map((f) =>
        n(f < 200 ? 'triangle' : 'sine', f, 0.95, 0.08, { unison: { voices: 2, cents: 10 }, vibrato: { rate: 5, depth: 8 }, attack: 0.85, at: 0.08 })
      ),
      [n('noise', 6000, 0.95, 0.12, { filter: 'highpass', attack: 0.85, at: 0.08 }), n('noise', 400, 0.9, 0.1, { to: 3000, q: 2, noise: 'pink', attack: 0.8, at: 0.1 })]
    ),
    impact: join(
      [n('sine', 60, 0.6, 0.45, { to: 30, glide: 0.3, drive: 0.3 })],
      [n('noise', 3000, 1.1, 0.2, { to: 1200, filter: 'highpass', noise: 'pink', vibrato: { rate: 17, depth: 300 }, attack: 0.1, hold: 0.2, curve: 'lin' })],
      crackle(1.6, 10, 0.9, 0.1, 0.1, 22),
      [n('sine', 1318, 1.0, 0.05, { vibrato: { rate: 4, depth: 10 }, attack: 0.05, space: 0.6 }), n('sine', 1975, 0.9, 0.04, { vibrato: { rate: 4.5, depth: 10 }, attack: 0.05, space: 0.6 })]
    ),
  },
  // Returning shield: a bright "shing", a wobbling metal "wangwangwang" whirring away, a heavy CLANG.
  'boomerang-shield': {
    cast: join(ting(0.55, 0.12), [n('noise', 4000, 0.18, 0.08, { q: 2, attack: 0.04, curve: 'lin' })]),
    launch: [
      n('sine', 620, 0.7, 0.14, { fm: { ratio: 1.5, index: 2.5, to: 0.6 }, vibrato: { rate: 13, depth: 90 }, attack: 0.005, space: 0.2 }),
      n('triangle', 1240, 0.6, 0.05, { vibrato: { rate: 13, depth: 60 }, attack: 0.005 }),
      ...whirr(1.1, 0.7, 9, 0.2),
    ],
    impact: clang(1.15, 0.16, 1),
  },
  // Space portal: sparks catching, a crackling, swirling vortex, a "vwoomp" as the hit is swallowed.
  'portal-ring': {
    cast: join(crackle(1.6, 12, 0.5, 0, 0.2, 23), [n('noise', 900, 0.5, 0.2, { to: 3000, q: 2, noise: 'pink', vibrato: { rate: 6, depth: 600 }, attack: 0.2, curve: 'lin' })]),
    launch: join(
      [n('noise', 700, 0.9, 0.22, { q: 3, noise: 'pink', vibrato: { rate: 4, depth: 1000 }, attack: 0.2, curve: 'lin' })],
      crackle(1.8, 16, 0.85, 0, 0.14, 24),
      [n('sawtooth', 70, 0.9, 0.14, { unison: { voices: 2, cents: 15 }, vibrato: { rate: 4, depth: 25 }, filter: 'lowpass', ff: 400, attack: 0.2, curve: 'lin' })],
      [n('sine', 300, 0.8, 0.06, { to: 900, slide: 'lin', vibrato: { rate: 4, depth: 50 }, attack: 0.3, curve: 'lin' })]
    ),
    impact: join([n('noise', 3200, 0.36, 0.26, { to: 300, q: 2, attack: 0.002 })], [n('sine', 900, 0.3, 0.12, { to: 150, glide: 0.2 })], crackle(1.6, 6, 0.3, 0.05, 0.14, 25)),
  },
  // Snowman: jingle bells over a snow crunch, a deep "ho ho" with a gust and tinkle, a snowball "pomf".
  'ong-gia-tuyet': {
    cast: join(jingle(0.9, 2), [n('noise', 1300, 0.12, 0.18, { filter: 'lowpass', noise: 'pink', at: 0.25 })]),
    launch: join(hoHo(0.85), whoosh(0.8, 0.5, 0.12, 0.2), tinkle(1.3, 0.55, 0.05)),
    impact: join([n('noise', 1100, 0.26, 0.36, { to: 280, filter: 'lowpass', noise: 'pink', attack: 0.003 })], crunch(0.6, 2, 0.08, 0.03), tinkle(1.1, 0.05, 0.05)),
  },
}

// Mix trims [cast, launch, impact]: volume multipliers that even out loudness across
// weapons (cast ≈ −30, launch ≈ −26, impact ≈ −24 dB A-weighted short-term, heavy
// impacts ≈ 3 dB hotter), measured by rendering every recipe offline.
const MIX: Record<string, [number, number, number]> = {
  'fireball': [0.95, 0.35, 0.30],
  'dart': [1.65, 0.30, 1.30],
  'flip-flop': [0.90, 1.65, 1.05],
  'durian': [1.35, 1.55, 0.90],
  'fireworks': [0.95, 0.45, 0.30],
  'non-la': [1.15, 1.60, 0.95],
  'mam-tom': [0.60, 1.65, 0.65],
  'chicken': [0.55, 0.80, 1.20],
  'water-balloon': [0.40, 1.45, 0.70],
  'coconut': [0.65, 1.40, 0.45],
  'kite': [1.40, 0.65, 1.70],
  'snowball': [1.15, 1.80, 1.25],
  'keo-gay': [0.95, 1.15, 1.80],
  'den-ong-sao': [0.40, 1.35, 0.75],
  'bow': [1.15, 0.60, 1.10],
  'slingshot': [0.45, 1.85, 1.65],
  'water-gun': [0.85, 0.60, 1.15],
  'laser-glasses': [0.40, 0.65, 0.90],
  'thunder-hammer': [0.65, 1.40, 0.45],
  'claws': [0.75, 0.90, 1.40],
  'star-shield': [1.05, 1.05, 0.95],
  'frying-pan': [0.60, 1.40, 0.40],
  'magic-mirror': [0.45, 1.40, 0.90],
  'umbrella': [0.80, 2.15, 2.15],
  'magnet': [1.05, 1.40, 0.85],
  'palm-fan': [1.35, 1.10, 1.25],
  'ice-wall': [0.80, 0.65, 1.05],
  'banh-chung': [1.60, 0.90, 0.90],
  'li-xi': [1.40, 1.30, 1.70],
  'banh-mi': [1.10, 1.05, 2.15],
  'milk-tea': [0.75, 1.00, 1.40],
  'cocoa': [0.80, 1.85, 2.00],
  'pho-bo': [0.45, 1.70, 2.15],
  'lau-thai': [0.75, 1.20, 2.15],
  'paper-dragon': [0.90, 0.45, 0.45],
  'hornets': [0.65, 0.95, 2.15],
  'ong-gia-noel': [0.90, 1.15, 1.05],
  'tho-ngoc': [0.55, 1.30, 1.25],
  'lucky-cat': [1.00, 1.30, 1.75],
  'fire-arrow': [0.80, 0.45, 0.45],
  'steam-bomb': [0.65, 0.55, 0.70],
  'storm-hammer': [0.80, 1.55, 0.45],
  'magnet-pan': [0.65, 1.65, 0.60],
  'hotpot-deluxe': [0.90, 1.90, 1.65],
  'ice-arrow': [0.80, 0.50, 0.90],
  'ice-gun': [0.45, 1.15, 1.45],
  'cat-fortune': [0.90, 0.80, 1.80],
  'firecracker': [1.05, 1.55, 1.80],
  'ruoc-den': [0.50, 1.05, 0.55],
  'web-shooter': [2.15, 0.55, 0.95],
  'repulsor-glove': [0.30, 0.30, 0.35],
  'rage-fist': [0.35, 2.15, 0.45],
  'six-gem-gauntlet': [0.90, 0.80, 1.40],
  'boomerang-shield': [0.45, 0.55, 0.55],
  'portal-ring': [1.15, 1.30, 1.05],
  'ong-gia-tuyet': [0.95, 1.50, 1.80],
}

// Particle bursts when a weapon lands (unchanged by the sound pass).
const IMPACT_FX: Record<string, ImpactFx> = {
  'fireball': { layers: [L('spark', FIRE, 30, 3.6, 3), L('puff', SMOKE, 8, 0.8, -1.2, 3, 1)], ring: '#FB923C' },
  'dart': { layers: [L('spark', ['#E5E7EB', '#F87171'], 14, 2.4, 2, 0.7)] },
  'flip-flop': { layers: [L('chunk', ['#FDE047', '#F59E0B'], 12, 2.6, 6, 1.1), L('spark', ['#FAFAFA'], 10, 2, 3)] },
  'durian': { layers: [L('shard', ['#84CC16', '#A3E635', '#FDE68A'], 22, 3, 6, 1.2), L('puff', ['#D9F99D', '#BEF264'], 6, 0.6, -0.6, 3, 1.1)], heavy: true },
  'fireworks': { layers: [L('spark', CONFETTI, 46, 4.4, 2.5), L('confetti', CONFETTI, 22, 2.2, 3, 1.2, 1.1)], ring: '#F472B6' },
  'non-la': { layers: [L('confetti', ['#FDE68A', '#D6B26F', '#A16207'], 18, 2.4, 2.5, 1.3, 0.9)] },
  'mam-tom': { layers: [L('puff', ['#A16207', '#854D0E', '#CA8A04'], 14, 1, -0.8, 3.2, 1.3), L('drop', ['#A16207', '#FDE68A'], 16, 2.2, 6)] },
  'chicken': { layers: [L('confetti', ['#FFFFFF', '#FDE68A', '#FCA5A5'], 24, 2, 1.2, 1, 1.2), L('spark', ['#FDE047'], 10, 2, 3)] },
  'water-balloon': { layers: [L('drop', WATER, 34, 3.2, 7), L('chunk', ['#F472B6', '#EC4899'], 6, 2.4, 6, 0.8)], ring: '#7DD3FC' },
  'coconut': { layers: [L('chunk', ['#78350F', '#92400E', '#FFFFFF'], 18, 2.6, 7, 1.2), L('drop', ['#FFFFFF', '#E0F2FE'], 12, 2, 6)], heavy: true },
  'kite': { layers: [L('confetti', ['#F87171', '#60A5FA', '#FDE047'], 20, 2, 1.5, 1.2, 1.1)] },
  'snowball': { layers: [L('puff', ['#FFFFFF', '#E0F2FE'], 12, 1.6, 1.5, 2.2, 0.9), L('shard', ICE, 14, 2.6, 4, 0.8)], ring: '#A5F3FC' },
  'den-ong-sao': { layers: [L('spark', GOLD, 28, 2.6, 1), L('confetti', ['#EF4444', '#FDE047'], 10, 1.8, 2, 1.1)], ring: '#FDE047' },
  'bow': { layers: [L('chunk', ['#A16207', '#FDE68A'], 10, 2.2, 6, 0.7), L('spark', ['#FAFAFA'], 12, 2.6, 2)] },
  'slingshot': { layers: [L('chunk', ['#A8A29E', '#78716C'], 14, 3, 7, 0.8), L('spark', ['#FAFAFA'], 10, 3, 3)] },
  'water-gun': { layers: [L('drop', WATER, 20, 2.6, 6)] },
  'laser-glasses': { layers: [L('spark', ['#F43F5E', '#FDA4AF'], 14, 2.4, 0.5)] },
  'thunder-hammer': { layers: [L('spark', ['#FDE047', '#BAE6FD', '#FFFFFF'], 40, 4.6, 2), L('chunk', ['#78716C', '#A8A29E'], 16, 3, 8, 1.1)], ring: '#FDE047', heavy: true },
  'claws': { layers: [L('spark', ['#F87171', '#FCA5A5', '#FAFAFA'], 22, 3.4, 2, 0.9)] },
  'keo-gay': { layers: [L('shard', ['#EF4444', '#FFFFFF', '#16A34A'], 18, 2.8, 4, 0.9), L('spark', ['#FFFFFF'], 10, 2, 1)] },
  'star-shield': { layers: [L('spark', ['#C4B5FD', '#FDE047'], 18, 2.4, 1)], ring: '#C4B5FD' },
  'frying-pan': { layers: [L('spark', ['#FDBA74', '#FAFAFA'], 24, 3, 3)], ring: '#FDBA74' },
  'magic-mirror': { layers: [L('shard', ['#E0E7FF', '#C7D2FE', '#FFFFFF'], 22, 2.6, 3, 0.9)], ring: '#E0E7FF' },
  'umbrella': { layers: [L('drop', ['#FAFAFA', '#C7D2FE'], 12, 2, 5)], ring: '#F472B6' },
  'magnet': { layers: [L('spark', ['#F87171', '#60A5FA'], 18, 1.6, 0)], ring: '#F87171' },
  'palm-fan': { layers: [L('confetti', ['#84CC16', '#A3E635', '#FDE68A'], 16, 2.6, 0.5, 1.3, 1)], ring: '#A3E635' },
  'ice-wall': { layers: [L('shard', ICE, 26, 2.6, 4, 1)], ring: '#A5F3FC' },
  'banh-chung': { layers: [L('chunk', ['#15803D', '#16A34A', '#FEF3C7'], 16, 2, 6, 1)], ring: '#16A34A' },
  'li-xi': { layers: [L('confetti', ['#DC2626', '#FDE047'], 20, 2, 2, 1.1)] },
  'banh-mi': { layers: [L('chunk', ['#D97706', '#FDE68A'], 16, 1.6, 6, 0.7)] },
  'milk-tea': { layers: [L('drop', ['#D6B48C', '#1F2937', '#FEF3C7'], 16, 1.6, 6)] },
  'cocoa': { layers: [L('puff', ['#FEF3C7', '#FFFFFF'], 10, 0.6, -1.4, 2, 1.1)] },
  'pho-bo': { layers: [L('puff', ['#FFFFFF', '#FEF3C7'], 12, 0.6, -1.5, 2.2, 1.2)] },
  'lau-thai': { layers: [L('spark', ['#EF4444', '#F97316'], 22, 2, -0.5), L('puff', ['#FCA5A5', '#FFFFFF'], 8, 0.6, -1.3, 2, 1)] },
  'paper-dragon': { layers: [L('spark', ['#EF4444', '#FDE047'], 18, 2.6, 3), L('confetti', ['#DC2626', '#FACC15'], 8, 1.8, 2, 1)] },
  'hornets': { layers: [L('spark', ['#FACC15', '#1F2937'], 12, 2.2, 1, 0.8)] },
  'ong-gia-noel': { layers: [L('chunk', ['#DC2626', '#16A34A', '#FDE047'], 14, 2.4, 6, 1), L('confetti', ['#FFFFFF', '#DC2626'], 10, 1.8, 2)] },
  'tho-ngoc': { layers: [L('chunk', ['#D97706', '#FDE68A'], 12, 2, 6, 0.9), L('spark', ['#FEF3C7'], 10, 1.6, 1)] },
  'lucky-cat': { layers: [L('spark', GOLD, 16, 1.6, 1)] },
  'fire-arrow': { layers: [L('spark', FIRE, 40, 4, 3), L('puff', SMOKE, 10, 0.9, -1.2, 3, 1)], ring: '#F97316', heavy: true },
  'steam-bomb': { layers: [L('puff', ['#FFFFFF', '#E0F2FE', '#CBD5E1'], 18, 1.4, -1.4, 3, 1.3), L('drop', WATER, 14, 2.6, 6)], ring: '#E0F2FE' },
  'storm-hammer': { layers: [L('spark', ['#FDE047', '#BAE6FD'], 40, 4.6, 2), L('drop', WATER, 26, 3.4, 7)], ring: '#38BDF8', heavy: true },
  'magnet-pan': { layers: [L('spark', ['#FDBA74', '#F87171', '#60A5FA'], 26, 2.8, 2)], ring: '#FDBA74' },
  'hotpot-deluxe': { layers: [L('puff', ['#FFFFFF', '#FCA5A5'], 14, 0.7, -1.5, 2.4, 1.2), L('spark', ['#F97316'], 10, 1.6, -0.4)] },
  'ice-arrow': { layers: [L('shard', ICE, 30, 3.4, 4, 1.1), L('puff', ['#FFFFFF'], 6, 1, 0.5, 2, 0.8)], ring: '#A5F3FC' },
  'ice-gun': { layers: [L('shard', ICE, 14, 2.4, 4, 0.8)] },
  'cat-fortune': { layers: [L('spark', GOLD, 22, 2, 1), L('confetti', ['#DC2626', '#FDE047'], 10, 1.6, 2)] },
  'firecracker': { layers: [L('spark', ['#DC2626', '#FDE047', '#FFFFFF'], 40, 4, 3), L('confetti', ['#DC2626', '#FACC15'], 24, 2.4, 3, 1.1, 1.2), L('puff', SMOKE, 8, 0.8, -1, 2.6, 1)], ring: '#DC2626', heavy: true },
  'ruoc-den': { layers: [L('spark', GOLD, 36, 3.4, 1), L('confetti', ['#EF4444', '#FDE047', '#F97316'], 18, 2.2, 2, 1.2)], ring: '#FACC15', heavy: true },
  'web-shooter': { layers: [L('drop', ['#FFFFFF', '#E5E7EB', '#D1D5DB'], 22, 2.2, 3, 0.9, 0.9), L('confetti', ['#F9FAFB'], 8, 1.4, 1, 1.4, 1.1)], ring: '#F9FAFB' },
  'repulsor-glove': { layers: [L('spark', ['#E0F2FE', '#7DD3FC', '#FFFFFF'], 36, 4.2, 1), L('puff', ['#BAE6FD', '#FFFFFF'], 8, 1, -0.8, 2.4, 0.8)], ring: '#7DD3FC', heavy: true },
  'rage-fist': { layers: [L('chunk', ['#57534E', '#78716C', '#A8A29E'], 26, 3.6, 9, 1.4), L('puff', ['#D6D3D1', '#A8A29E'], 10, 1.4, -0.6, 3, 1), L('spark', ['#FB923C', '#FDE047'], 14, 3, 3)], ring: '#FB923C', heavy: true },
  'six-gem-gauntlet': { layers: [L('shard', ['#34D399', '#A7F3D0', '#F0FDFA', '#0D9488'], 30, 3.2, 1.5, 1), L('spark', ['#6EE7B7', '#FFFFFF'], 20, 2.4, -0.4)], ring: '#34D399', heavy: true },
  'boomerang-shield': { layers: [L('spark', ['#FDE68A', '#60A5FA', '#FFFFFF'], 24, 3, 2.5)], ring: '#60A5FA' },
  'portal-ring': { layers: [L('spark', ['#22D3EE', '#E879F9', '#FFFFFF'], 30, 2.2, 0), L('confetti', ['#67E8F9', '#F0ABFC'], 12, 1.6, 0.5, 1, 1)], ring: '#22D3EE' },
  'ong-gia-tuyet': { layers: [L('puff', ['#FFFFFF', '#E0F2FE'], 12, 1.6, 1.5, 2.2, 0.9), L('shard', ICE, 12, 2.4, 4, 0.8)], ring: '#A5F3FC' },
}

export const WEAPON_FX: Record<string, WeaponFx> = Object.fromEntries(
  Object.keys(WEAPON_SOUNDS).map((id) => {
    const s = WEAPON_SOUNDS[id]
    const [c, l, i] = MIX[id] ?? [1, 1, 1]
    return [id, { cast: gain(s.cast, c), launch: gain(s.launch, l), impact: gain(s.impact, i), fx: IMPACT_FX[id] ?? { layers: [L('spark', ['#A78BFA'], 22, 3, 3)] } }]
  })
)

/** Fallback for anything new that hasn't been given its own sounds yet. */
const FALLBACK: WeaponFx = { cast: magicCast(1), launch: whoosh(1), impact: thud(1), fx: { layers: [L('spark', ['#A78BFA'], 22, 3, 3)] } }

export function weaponFx(id: string): WeaponFx {
  return WEAPON_FX[id] ?? FALLBACK
}

/** Every weapon that exists, so tests can check nothing falls back. */
export const FX_WEAPON_IDS = Object.keys(WEAPON_BY_ID)

/** Total length of a sound, seconds. */
export function soundLength(s: Sound): number {
  return s.reduce((m, x) => Math.max(m, (x.at ?? 0) + x.dur), 0)
}

// Small shared sounds for engine moments that are not about one weapon.
export const UI_SOUNDS = {
  summonPoof: join(whoosh(1.2, 0.18, 0.14), sparkle(0.9)),
  creatureDown: join(pop(0.8), paper(1.2), at(sparkle(0.7), 0.05)),
  creatureFire: whoosh(1.6, 0.1, 0.08),
  bounce: join(rubber(1.6), bell(1.4, 0.06)),
  pierce: join(tok(2), n('noise', 3000, 0.08, 0.2, { q: 4 })),
  intercept: join(clang(1.4, 0.12), thud(1, 0.25)),
}

// ── Game-moment cues (the old sfx.* one-liners, now real recipes) ──
// Each stays under ~1.5 s and every note under 0.6 peak; they play through
// the same compressor bus as weapon sounds so the volume slider applies.

export type UiCue =
  | 'cast'
  | 'fizzle'
  | 'hit'
  | 'hurt'
  | 'block'
  | 'reflect'
  | 'perfectBlock'
  | 'heal'
  | 'hazard'
  | 'countdownTick'
  | 'countdownGo'
  | 'win'
  | 'lose'
  | 'draw'
  | 'gift'
  | 'zap'
  | 'chicken'
  | 'splat'
  | 'whoosh'

/** Pitched, musical cues: played without random pitch jitter so they stay in tune. */
export const TUNED_CUES: readonly UiCue[] = ['perfectBlock', 'heal', 'countdownTick', 'countdownGo', 'win', 'lose', 'draw', 'gift']

// Note names used by the fanfares (Hz).
const G4 = 392
const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const C6 = 1046.5

/** A brassy stab: a filtered saw for bite plus a triangle body. */
const brass = (f: number, dur: number, vol: number, at: number, to?: number): Sound => [
  n('sawtooth', f, dur, vol * 0.55, { at, filter: 'lowpass', q: 1.2, to }),
  n('triangle', f, dur, vol, { at, to }),
]

export const UI_CUES: Record<UiCue, Sound> = {
  // Ink turns into an item: a bright upward magic sweep.
  cast: join(n('triangle', 320, 0.2, 0.16, { to: 960 }), n('sine', 1440, 0.14, 0.06, { at: 0.08 }), n('noise', 2400, 0.16, 0.06, { to: 5200, q: 2 })),
  // Wrong drawing: the classic two-tone "nope" buzz, falling a fourth.
  fizzle: join(
    n('square', 233, 0.13, 0.11, { filter: 'lowpass', q: 2 }),
    n('sawtooth', 236, 0.13, 0.06, { filter: 'lowpass' }),
    n('square', 175, 0.26, 0.12, { at: 0.16, to: 165, filter: 'lowpass', q: 2 }),
    n('sawtooth', 178, 0.26, 0.06, { at: 0.16, to: 168, filter: 'lowpass' })
  ),
  // A creature takes a hit: a crisp smack.
  hit: join(n('noise', 1400, 0.1, 0.3, { to: 500, filter: 'lowpass' }), n('square', 170, 0.14, 0.1, { to: 70, filter: 'lowpass' }), n('noise', 3200, 0.03, 0.14, { q: 3 })),
  // You get hit: a punchy low thump with a click on top so it reads on phone speakers.
  hurt: join(
    n('sine', 170, 0.3, 0.55, { to: 42 }),
    n('noise', 700, 0.18, 0.32, { to: 140, filter: 'lowpass' }),
    n('sawtooth', 95, 0.2, 0.1, { to: 48, filter: 'lowpass' }),
    n('noise', 3500, 0.025, 0.16, { filter: 'highpass' })
  ),
  // Shield stops a hit: metallic ping with a short ring.
  block: join(n('square', 1200, 0.12, 0.1, { to: 900 }), n('triangle', 1800, 0.22, 0.08, { to: 1500, at: 0.03 }), n('sine', 2700, 0.4, 0.04, { at: 0.03 })),
  // Bounced back: two rising pings.
  reflect: join(n('square', 600, 0.12, 0.1, { to: 1400 }), n('square', 1400, 0.15, 0.08, { to: 2200, at: 0.08 }), n('triangle', 2800, 0.25, 0.05, { at: 0.13 })),
  // Đỡ hoàn hảo: a crisp shield ping, then a bright rising bell chord (tuned, reads as a reward).
  perfectBlock: join(
    n('square', 1500, 0.08, 0.08, { to: 1100 }),
    n('sine', G5, 0.3, 0.12, { at: 0.04 }),
    n('sine', C6, 0.34, 0.12, { at: 0.1 }),
    n('triangle', C6 * 2, 0.4, 0.05, { at: 0.16 })
  ),
  // Healing: a warm major arpeggio with a sparkle on top.
  heal: join(
    n('sine', C5, 0.32, 0.14),
    n('sine', E5, 0.3, 0.13, { at: 0.08 }),
    n('sine', G5, 0.34, 0.13, { at: 0.16 }),
    n('triangle', C6 * 1.5, 0.3, 0.05, { at: 0.24 })
  ),
  // Arena hazard: falling two-tone siren over a low rumble.
  hazard: join(
    n('sawtooth', 440, 0.3, 0.11, { to: 330, filter: 'lowpass' }),
    n('sawtooth', 330, 0.42, 0.11, { to: 220, at: 0.26, filter: 'lowpass' }),
    n('noise', 220, 0.65, 0.22, { to: 90, filter: 'lowpass' })
  ),
  // 3, 2, 1: short woodblock tick.
  countdownTick: join(n('sine', 880, 0.1, 0.22), n('triangle', 1760, 0.05, 0.06), n('noise', 4200, 0.02, 0.1, { q: 3 })),
  // GO!: an octave-up chord stab, a kick and a rising swoosh — nothing like the ticks.
  countdownGo: join(
    n('sine', 150, 0.25, 0.4, { to: 48 }),
    brass(C5, 0.5, 0.11, 0),
    brass(E5, 0.5, 0.1, 0),
    brass(G5, 0.5, 0.1, 0),
    n('triangle', C6, 0.55, 0.1),
    n('noise', 800, 0.38, 0.14, { to: 4800, q: 1.4 })
  ),
  // Victory: "ta-ta-ta-TAAA" into a full C-major chord, a cymbal and sparkles.
  win: join(
    brass(G4, 0.12, 0.13, 0),
    brass(G4, 0.12, 0.13, 0.13),
    brass(G4, 0.12, 0.13, 0.26),
    brass(C5, 0.9, 0.12, 0.4),
    brass(E5, 0.9, 0.1, 0.4),
    brass(G5, 0.9, 0.1, 0.4),
    n('triangle', C6, 0.9, 0.08, { at: 0.4 }),
    n('sine', 130.81, 0.7, 0.22, { at: 0.4 }),
    n('noise', 7000, 0.8, 0.1, { at: 0.4, filter: 'highpass' }),
    n('triangle', 2093, 0.18, 0.05, { at: 0.55 }),
    n('triangle', 2637, 0.2, 0.05, { at: 0.65 }),
    n('triangle', 3136, 0.25, 0.04, { at: 0.75 })
  ),
  // Defeat: a sad trombone — "wah wah wah waaah", the last one sinking.
  lose: join(
    brass(311.13, 0.3, 0.12, 0, 300),
    brass(293.66, 0.3, 0.12, 0.32, 283),
    brass(277.18, 0.3, 0.12, 0.64, 267),
    brass(261.63, 0.52, 0.13, 0.96, 220),
    n('triangle', 130.81, 0.5, 0.08, { at: 0.96, to: 110 })
  ),
  // Draw: two even stabs and an open fifth that neither rises nor sinks — "bất phân thắng bại".
  draw: join(
    brass(G4, 0.16, 0.12, 0),
    brass(G4, 0.16, 0.12, 0.2),
    brass(C5, 0.7, 0.11, 0.42),
    brass(G5, 0.7, 0.09, 0.42),
    n('sine', 130.81, 0.6, 0.16, { at: 0.42 })
  ),
  // A gift appears: sleigh-bell sparkle.
  gift: join(
    [C6, 1318.5, 1568, 2093].map((f, i) => n('triangle', f, 0.14, 0.08, { at: i * 0.06 })),
    [0, 0.06, 0.12].map((t) => n('noise', 7500, 0.04, 0.05, { filter: 'highpass', at: t }))
  ),
  // Laser beam tick: tiny electric fizz.
  zap: join(n('sawtooth', 1500, 0.07, 0.05, { to: 1100 }), n('noise', 6000, 0.05, 0.04, { filter: 'highpass' })),
  chicken: join(cluck(1), n('sawtooth', 520, 0.16, 0.07, { to: 820, at: 0.3, filter: 'bandpass', q: 3 })),
  // Wet splat (adverts / ink blots).
  splat: join(n('noise', 900, 0.12, 0.3, { to: 280, filter: 'lowpass' }), n('sine', 210, 0.1, 0.14, { to: 80 })),
  // Ink wiped away.
  whoosh: join(whoosh(1, 0.22, 0.18), n('sine', 520, 0.2, 0.05, { to: 180 })),
}

// ── Lobby / menu cues ─────────────────────────────────────────────
// Tiny, quiet sounds for taps in the menus (never loud enough to duck music).
// Static arrays: playSound dedupes repeats by object identity.

export type LobbyCue = 'tick' | 'toggleOn' | 'toggleOff' | 'open' | 'close' | 'equip' | 'claim' | 'error'

export const LOBBY_CUES: Record<LobbyCue, Sound> = {
  // Chip / tab select: a soft woodblock tick.
  tick: join(n('sine', 1320, 0.04, 0.12, { to: 1100 }), n('noise', 5200, 0.015, 0.05, { q: 4 })),
  // Switch on: two quick rising blips.
  toggleOn: join(n('triangle', 660, 0.05, 0.14, { to: 760 }), n('triangle', 990, 0.07, 0.12, { at: 0.045 })),
  // Switch off: the same blips, falling.
  toggleOff: join(n('triangle', 880, 0.05, 0.13, { to: 760 }), n('triangle', 520, 0.08, 0.12, { at: 0.045, to: 470 })),
  // Sheet slides up: a short airy whoosh rising, with a faint glint.
  open: join(n('noise', 600, 0.16, 0.1, { to: 2600, q: 1.2 }), n('sine', 740, 0.12, 0.05, { to: 1100, at: 0.03 })),
  // Sheet goes away: the whoosh falling.
  close: join(n('noise', 2200, 0.14, 0.09, { to: 520, q: 1.2 }), n('sine', 900, 0.1, 0.04, { to: 560 })),
  // Glove equipped: a little sparkle run.
  equip: join(
    [1318.5, 1568, 2093].map((f, i) => n('triangle', f, 0.12, 0.1, { at: i * 0.05 })),
    n('noise', 7200, 0.08, 0.04, { filter: 'highpass', at: 0.1 })
  ),
  // Reward claimed: a bright two-note chime (major third) with a soft ring.
  claim: join(n('sine', E5, 0.18, 0.14), n('sine', G5 * 1.25, 0.3, 0.13, { at: 0.09 }), n('triangle', C6 * 2, 0.22, 0.04, { at: 0.12 })),
  // Disabled tap: a dull, low "bonk".
  error: join(n('triangle', 180, 0.12, 0.2, { to: 120 }), n('sine', 120, 0.1, 0.12, { to: 90 }), n('noise', 500, 0.04, 0.06, { filter: 'lowpass' })),
}

// ── Music ducking ──────────────────────────────────────────────────

/** Music level while ducked (0.6 = 40% quieter), how long, and what's "big". */
export const DUCK = {
  level: 0.6,
  ms: 400,
  /** Peak summed note volume (after the play's vol multiplier) that triggers a duck. */
  threshold: 0.9,
} as const

/** Loudest moment of a sound: the biggest sum of note peaks sounding at once. */
export function soundPeak(s: Sound): number {
  let peak = 0
  for (const a of s) {
    const t = a.at ?? 0
    let sum = 0
    for (const b of s) {
      const bt = b.at ?? 0
      if (bt <= t && t < bt + b.dur) sum += b.vol
    }
    peak = Math.max(peak, sum)
  }
  return peak
}

/** Does playing `s` at `volMul` deserve pushing the music down? */
export function shouldDuck(s: Sound, volMul = 1): boolean {
  return soundPeak(s) * volMul >= DUCK.threshold
}
