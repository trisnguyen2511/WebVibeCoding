// Pure number-crunching for the sound player (sfx.ts): envelope shapes, the
// soft-clip curve, noise colours, the procedural reverb impulse and the voice
// budget. No Web Audio here, so all of it is unit-tested; sfx.ts only wires nodes.

import type { NoiseColour, Note, Sound } from './weapon-fx'

export type { NoiseColour }

/** Gain floor for exponential ramps (they can't reach 0). */
export const ENV_FLOOR = 0.0001
/** Default attack: a 12 ms click-in, never more than a third of a short note. */
export const DEFAULT_ATTACK_S = 0.012
/** Most sources (oscillators, noise loops, LFOs, FM modulators) allowed at once. */
export const VOICE_CAP = 64

export type RampKind = 'set' | 'exp' | 'lin'

export interface EnvPoint {
  /** Seconds after the note starts. */
  t: number
  /** Gain multiplier of the note's peak (0..1). */
  v: number
  /** How the gain gets to `v` by `t`. */
  kind: RampKind
}

/**
 * The gain envelope of a note as automation points (relative to its start):
 * rise over `attack`, stay at the peak for `hold`, then fall to silence by `dur`.
 * `curve: 'exp'` (default) is punchy — an exponential click-in and a natural decay;
 * `'lin'` is a smooth swell and a steady fade (hums, whooshes, beams).
 */
export function envelopePoints(nt: Pick<Note, 'dur' | 'attack' | 'hold' | 'curve'>): EnvPoint[] {
  const dur = Math.max(0.001, nt.dur)
  const a = nt.attack === undefined ? Math.min(DEFAULT_ATTACK_S, dur / 3) : Math.max(0.001, Math.min(nt.attack, dur * 0.95))
  const h = Math.max(0, Math.min(nt.hold ?? 0, dur - a - 0.002))
  const lin = nt.curve === 'lin'
  const pts: EnvPoint[] = [
    { t: 0, v: lin ? 0 : ENV_FLOOR, kind: 'set' },
    { t: a, v: 1, kind: lin ? 'lin' : 'exp' },
  ]
  if (h > 0) pts.push({ t: a + h, v: 1, kind: 'lin' })
  pts.push({ t: dur, v: lin ? 0 : ENV_FLOOR, kind: lin ? 'lin' : 'exp' })
  return pts
}

/** Linear-in-time gain at `t` for a list of points (used by tests and the offline checks). */
export function envelopeAt(pts: EnvPoint[], t: number): number {
  if (t <= pts[0].t) return pts[0].v
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (t <= b.t) {
      const k = (t - a.t) / Math.max(1e-9, b.t - a.t)
      if (b.kind === 'exp') return Math.max(ENV_FLOOR, a.v) * Math.pow(Math.max(ENV_FLOOR, b.v) / Math.max(ENV_FLOOR, a.v), k)
      return a.v + (b.v - a.v) * k
    }
  }
  return pts[pts.length - 1].v
}

/**
 * Soft-clip transfer curve for a WaveShaper: tanh(k·x) / tanh(k), k = 1 + 9·drive.
 * drive 0 is (almost) clean, 1 is gritty; output always stays within ±1.
 */
export function driveCurve(drive: number, size = 1024): Float32Array<ArrayBuffer> {
  const k = 1 + 9 * Math.max(0, Math.min(1, drive))
  const norm = Math.tanh(k)
  const out = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1
    out[i] = Math.tanh(k * x) / norm
  }
  return out
}

/** Drive amounts are bucketed so curves can be cached (a handful exist at most). */
export function driveKey(drive: number): number {
  return Math.round(Math.max(0, Math.min(1, drive)) * 20) / 20
}

/** Small seeded PRNG (mulberry32) so generated buffers are reproducible in tests. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * `length` samples of noise, normalised to the same loudness (RMS 0.5) and kept within ±1.
 * white = hiss, pink = natural (rain, wind, whoosh), brown = rumble (thunder, explosions).
 */
export function noiseSamples(colour: NoiseColour, length: number, rand: () => number = Math.random): Float32Array {
  const out = new Float32Array(length)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let last = 0
  for (let i = 0; i < length; i++) {
    const w = rand() * 2 - 1
    if (colour === 'pink') {
      // Paul Kellet's economy pink filter.
      b0 = 0.99765 * b0 + w * 0.099046
      b1 = 0.963 * b1 + w * 0.2965164
      b2 = 0.57 * b2 + w * 1.0526913
      out[i] = b0 + b1 + b2 + w * 0.1848
    } else if (colour === 'brown') {
      last = (last + 0.02 * w) / 1.02
      out[i] = last
    } else {
      out[i] = w
    }
  }
  let mean = 0
  for (let i = 0; i < length; i++) mean += out[i]
  mean /= Math.max(1, length)
  let sq = 0
  for (let i = 0; i < length; i++) {
    out[i] -= mean
    sq += out[i] * out[i]
  }
  const rms = Math.sqrt(sq / Math.max(1, length)) || 1
  const g = 0.5 / rms
  for (let i = 0; i < length; i++) out[i] = Math.max(-1, Math.min(1, out[i] * g))
  return out
}

/**
 * A short stereo room impulse response: a few early reflections, then a decaying
 * noise tail that gets darker as it fades (RT60 ≈ `seconds`). Generated once per context.
 */
export function impulseResponse(sampleRate: number, seconds = 1.3, seed = 7): [Float32Array, Float32Array] {
  const len = Math.max(1, Math.floor(sampleRate * seconds))
  const chans: [Float32Array, Float32Array] = [new Float32Array(len), new Float32Array(len)]
  const taps = [0.011, 0.019, 0.027, 0.037]
  chans.forEach((d, ch) => {
    const rand = seededRandom(seed + ch * 101)
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate
      const decay = Math.exp((-6.9 * t) / seconds)
      // One-pole low-pass that closes over time: the tail loses its highs.
      const k = 0.85 - 0.75 * Math.min(1, t / seconds)
      lp += k * (rand() * 2 - 1 - lp)
      d[i] = lp * decay
    }
    taps.forEach((tt, j) => {
      const idx = Math.floor((tt + ch * 0.003) * sampleRate)
      if (idx < len) d[idx] += (j % 2 ? -1 : 1) * 0.6 * Math.exp(-j * 0.5)
    })
  })
  return chans
}

/** How many audio sources one note uses (oscillators or noise, plus its LFO and FM modulator). */
export function noteVoices(nt: Note): number {
  const main = nt.wave === 'noise' ? 1 : nt.unison?.voices ?? 1
  return main + (nt.vibrato ? 1 : 0) + (nt.fm && nt.wave !== 'noise' ? 1 : 0)
}

export function soundVoices(s: Sound): number {
  return s.reduce((sum, nt) => sum + noteVoices(nt), 0)
}

/** May a sound costing `cost` start while `active` sources are already playing? */
export function voiceBudgetAllows(active: number, cost: number, cap = VOICE_CAP): boolean {
  return active === 0 || active + cost <= cap
}

/** Pitch-slide end time (s after start): `glide` if set, else the whole note. */
export function glideTime(nt: Pick<Note, 'dur' | 'glide'>): number {
  return Math.max(0.001, Math.min(nt.dur, nt.glide ?? nt.dur))
}
