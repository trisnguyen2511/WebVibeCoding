// Procedural background music — one theme per arena, built bar by bar from
// a seed so no audio files ship. Pure data/functions; the Web Audio player
// that sounds these notes lives in music-player.ts.

import { ArenaId } from './arenas'

export type Voice = 'lead' | 'bass' | 'pad' | 'kick' | 'snare' | 'hat'

export interface NoteEvent {
  /** 16th-note step within the bar, 0..15. */
  step: number
  voice: Voice
  /** MIDI note number (drums: 0). */
  midi: number
  /** Length in 16th steps. */
  dur: number
  /** 0..1 loudness. */
  vel: number
}

export interface MusicTheme {
  name: string
  bpm: number
  /** MIDI root of the key (the bass plays an octave below). */
  root: number
  /** Scale as semitone offsets from the root. */
  scale: number[]
  /** Chord roots per bar of the 4-bar loop, as scale degrees (0-based). */
  progression: number[]
  lead: OscillatorKind
  bass: OscillatorKind
  /** 0 = straight, up to ~0.3 = lazy swing on the off 16ths. */
  swing: number
  /** 16-char drum grids: x = hit, o = soft hit, . = rest. */
  kick: string
  snare: string
  hat: string
  /** Chance a lead step holds a note (before intensity). */
  density: number
}

/** Same names as Web Audio's OscillatorType, kept here so this file has no DOM types. */
export type OscillatorKind = 'sine' | 'triangle' | 'square' | 'sawtooth'

export const THEMES: Record<ArenaId, MusicTheme> = {
  'trung-thu': {
    name: 'Rước đèn tháng Tám',
    bpm: 100,
    root: 64, // E
    scale: [0, 2, 4, 7, 9],
    progression: [0, 3, 4, 0],
    lead: 'sine',
    bass: 'triangle',
    swing: 0.15,
    kick: 'x.......x.......',
    snare: '....x.......x..o',
    hat: 'x.o.x.o.x.o.x.o.',
    density: 0.42,
  },
  tet: {
    name: 'Xuân đã về',
    bpm: 118,
    root: 62, // D
    scale: [0, 2, 5, 7, 9], // Vietnamese-flavoured pentatonic
    progression: [0, 2, 3, 0],
    lead: 'triangle',
    bass: 'sine',
    swing: 0.1,
    kick: 'x.....x.x.......',
    snare: '....x.......x.x.',
    hat: '..x...x...x...x.',
    density: 0.48,
  },
  school: {
    name: 'Giờ ra chơi',
    bpm: 124,
    root: 60, // C
    scale: [0, 2, 4, 7, 9], // major pentatonic
    progression: [0, 3, 1, 4],
    lead: 'square',
    bass: 'triangle',
    swing: 0.08,
    kick: 'x...x...x...x...',
    snare: '....x.......x..o',
    hat: 'x.x.x.x.x.x.x.x.',
    density: 0.42,
  },
  noel: {
    name: 'Chuông ngân đêm Noel',
    bpm: 108,
    root: 67, // G
    scale: [0, 2, 4, 5, 7, 9, 11], // major
    progression: [0, 3, 4, 0],
    lead: 'sine',
    bass: 'triangle',
    swing: 0.12,
    kick: 'x.......x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    density: 0.38,
  },
  rooftop: {
    name: 'Hoàng hôn lo-fi',
    bpm: 84,
    root: 62, // D
    scale: [0, 2, 3, 5, 7, 9, 10], // dorian
    progression: [0, 3, 6, 2],
    lead: 'triangle',
    bass: 'sine',
    swing: 0.18,
    kick: 'x.......x.x.....',
    snare: '....x.......x...',
    hat: 'x.o.x.o.x.o.x.oo',
    density: 0.32,
  },
  'night-market': {
    name: 'Chợ đêm rộn ràng',
    bpm: 116,
    root: 57, // A
    scale: [0, 2, 4, 7, 9], // major pentatonic
    progression: [0, 3, 4, 0],
    lead: 'square',
    bass: 'triangle',
    swing: 0.05,
    kick: 'x...x...x...x...',
    snare: '....x.......x..o',
    hat: '..x...x...x...x.',
    density: 0.42,
  },
  beach: {
    name: 'Biển chiều chill',
    bpm: 96,
    root: 65, // F
    scale: [0, 2, 4, 5, 7, 9, 11], // major
    progression: [0, 4, 5, 3],
    lead: 'sine',
    bass: 'triangle',
    swing: 0.1,
    kick: 'x..x..x...x..x..',
    snare: '......x.......x.',
    hat: 'o.x.o.x.o.x.o.x.',
    density: 0.36,
  },
  'pine-hill': {
    name: 'Đồi thông sương sớm',
    bpm: 70,
    root: 64, // E
    scale: [0, 2, 3, 5, 7, 8, 10], // natural minor
    progression: [0, 5, 2, 6],
    lead: 'sine',
    bass: 'sine',
    swing: 0,
    kick: 'x.........x.....',
    snare: '........o.......',
    hat: '....o.......o...',
    density: 0.22,
  },
}

export const BARS_PER_LOOP = 4

/** Seconds per 16th step. */
export function stepSeconds(theme: MusicTheme): number {
  return 60 / theme.bpm / 4
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/** Pitch of scale degree `deg` (may run past the octave either way). */
export function degreeToMidi(theme: MusicTheme, deg: number): number {
  const n = theme.scale.length
  const oct = Math.floor(deg / n)
  const idx = ((deg % n) + n) % n
  return theme.root + oct * 12 + theme.scale[idx]
}

/** Small deterministic hash → 0..1, so bar N of a seed always sounds the same. */
function rand01(seed: number, a: number, b: number): number {
  let h = (seed ^ Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x7f4a, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0x45d9f3b) >>> 0
  h = (h ^ (h >>> 16)) >>> 0
  return h / 4294967296
}

/**
 * How hard the music should drive, 0..1: calm at the start, rising as either
 * fighter gets low, full when someone is about to fall.
 */
export function intensityFor(myHpFrac: number, oppHpFrac: number): number {
  const low = 1 - Math.min(clamp01(myHpFrac), clamp01(oppHpFrac))
  return clamp01(0.25 + low * 0.9)
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x))
}

/**
 * Every note of bar `bar` (counting from 0) at the given intensity.
 * The lead motif is picked per 4-bar loop from the seed and repeats, with
 * the last bar of each loop varied, so it sounds like a tune rather than noise.
 */
export function barNotes(theme: MusicTheme, bar: number, intensity: number, seed: number): NoteEvent[] {
  const out: NoteEvent[] = []
  const inten = clamp01(intensity)
  const pos = ((bar % BARS_PER_LOOP) + BARS_PER_LOOP) % BARS_PER_LOOP
  const loop = Math.floor(bar / BARS_PER_LOOP)
  const chord = theme.progression[pos % theme.progression.length]

  // Pad: the bar's chord (root, third, fifth by scale steps), held all bar.
  for (const d of [0, 2, 4]) out.push({ step: 0, voice: 'pad', midi: degreeToMidi(theme, chord + d) - 12, dur: 16, vel: 0.5 })

  // Bass: root on 1, plus a fifth/octave pickup when things heat up.
  const bassRoot = degreeToMidi(theme, chord) - 24
  out.push({ step: 0, voice: 'bass', midi: bassRoot, dur: 6, vel: 0.9 })
  out.push({ step: 8, voice: 'bass', midi: bassRoot + (inten > 0.5 ? 12 : 7), dur: 4, vel: 0.7 })
  if (inten > 0.65) out.push({ step: 14, voice: 'bass', midi: bassRoot + 7, dur: 2, vel: 0.6 })

  // Drums: hats always (soft at low intensity), kick/snare join as it rises.
  const grid = (pattern: string, voice: Voice, from: number, softFrom: number) => {
    if (inten < from) return
    for (let s = 0; s < 16; s++) {
      const c = pattern[s]
      if (c === 'x' || (c === 'o' && inten >= softFrom)) out.push({ step: s, voice, midi: 0, dur: 1, vel: c === 'x' ? 0.9 : 0.5 })
    }
  }
  grid(theme.hat, 'hat', 0, 0.45)
  grid(theme.kick, 'kick', 0.3, 0.6)
  grid(theme.snare, 'snare', 0.45, 0.7)
  // Double-time hats when the fight is on a knife's edge.
  if (inten > 0.85) for (let s = 1; s < 16; s += 2) if (theme.hat[s] === '.') out.push({ step: s, voice: 'hat', midi: 0, dur: 1, vel: 0.35 })

  // Lead: a seeded walk on chord tones, same rhythm for bars 0-2 of a loop.
  const motifBar = pos === BARS_PER_LOOP - 1 ? 1 : 0
  const density = theme.density * (0.6 + inten * 0.8)
  let deg = chord + 7 // start an octave above the chord root
  for (let s = 0; s < 16; s += 2) {
    const r = rand01(seed, loop * 7 + motifBar, s)
    if (r > density && s !== 0) continue
    const move = Math.floor(rand01(seed, loop * 13 + motifBar, s + 100) * 5) - 2 // -2..2 scale steps, same shape each bar
    deg += move
    // Keep the melody in a singable two-octave window.
    deg = Math.max(chord + 3, Math.min(chord + 13, deg))
    // Land on a chord tone on strong beats.
    if (s % 8 === 0) deg -= ((deg - chord) % 2 + 2) % 2
    const dur = rand01(seed, loop, s + 200) < 0.35 ? 4 : 2
    out.push({ step: s, voice: 'lead', midi: degreeToMidi(theme, deg), dur, vel: 0.55 + 0.35 * inten })
  }
  return out
}
