// Per-weapon sound & impact effects — pure data, no Web Audio / three.js here.
// The sound player (sfx.ts) and the particle renderer (scene/effects.tsx) read it.
//
// A sound is a short list of notes: oscillator tones or filtered noise, each with
// its own start time, length, volume and pitch slide. Every weapon gets three:
//   cast   — the moment the drawing turns into the item in your hand
//   launch — thrown / fired / swung (shield raised, food eaten, creature released)
//   impact — it lands on someone (for shields: it stops a hit)

import { WEAPON_BY_ID } from './weapons'

export type Wave = 'sine' | 'square' | 'sawtooth' | 'triangle' | 'noise'
export type FilterKind = 'lowpass' | 'highpass' | 'bandpass'

export interface Note {
  wave: Wave
  /** Hz: oscillator pitch, or the filter frequency for noise. */
  f: number
  /** Slide to this Hz by the end of the note. */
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

// ── Sound building blocks (p = pitch multiplier) ───────────────────

const n = (wave: Wave, f: number, dur: number, vol: number, extra: Partial<Note> = {}): Note => ({ wave, f, dur, vol, ...extra })

const whoosh = (p = 1, dur = 0.22, vol = 0.22, at = 0): Sound => [n('noise', 500 * p, dur, vol, { to: 2400 * p, q: 1.4, at })]
const swish = (p = 1): Sound => [n('noise', 1400 * p, 0.12, 0.26, { to: 5200 * p, q: 2 }), n('triangle', 2800 * p, 0.14, 0.05, { to: 2400 * p, at: 0.03 })]
const thud = (p = 1, vol = 0.4): Sound => [n('sine', 150 * p, 0.2, vol, { to: 48 * p }), n('noise', 420 * p, 0.09, vol * 0.6, { filter: 'lowpass' })]
const boom = (p = 1): Sound => [n('noise', 360 * p, 0.6, 0.5, { to: 70, filter: 'lowpass' }), n('sine', 90 * p, 0.5, 0.45, { to: 32 })]
const crackle = (p = 1, count = 6, gap = 0.045, at = 0): Sound =>
  Array.from({ length: count }, (_, i) => n('noise', (2600 + (i % 3) * 900) * p, 0.03, 0.22, { q: 3, at: at + i * gap }))
const fire = (p = 1): Sound => [n('noise', 900 * p, 0.45, 0.28, { to: 300 * p, filter: 'lowpass' }), n('sawtooth', 95 * p, 0.4, 0.08, { to: 60 * p }), ...crackle(p, 4, 0.07, 0.05)]
const splash = (p = 1): Sound => [
  n('noise', 2200 * p, 0.32, 0.3, { to: 500 * p, q: 0.9 }),
  n('sine', 900 * p, 0.06, 0.12, { to: 1500 * p, at: 0.04 }),
  n('sine', 1200 * p, 0.05, 0.1, { to: 1900 * p, at: 0.11 }),
  n('sine', 750 * p, 0.06, 0.08, { to: 1300 * p, at: 0.18 }),
]
const sprayPsst = (p = 1): Sound => [n('noise', 3200 * p, 0.12, 0.2, { q: 1.2 }), n('noise', 1800 * p, 0.08, 0.1, { at: 0.05 })]
const pop = (p = 1, at = 0): Sound => [n('sine', 380 * p, 0.06, 0.3, { to: 1300 * p, at }), n('noise', 4000 * p, 0.03, 0.15, { filter: 'highpass', at })]
const tinkle = (p = 1, at = 0): Sound => [
  n('triangle', 2600 * p, 0.25, 0.08, { at }),
  n('triangle', 3500 * p, 0.2, 0.06, { at: at + 0.05 }),
  n('triangle', 4400 * p, 0.18, 0.05, { at: at + 0.1 }),
]
const iceCrack = (p = 1): Sound => [n('noise', 6000 * p, 0.12, 0.25, { filter: 'highpass' }), n('square', 1900 * p, 0.05, 0.06, { to: 900 * p }), ...tinkle(p, 0.04)]
const zap = (p = 1): Sound => [n('square', 1900 * p, 0.16, 0.12, { to: 220 * p }), n('sawtooth', 62 * p, 0.25, 0.14), n('noise', 5000 * p, 0.12, 0.12, { filter: 'highpass' })]
const thunder = (p = 1): Sound => [...zap(p), ...boom(p * 0.9).map((x) => ({ ...x, at: (x.at ?? 0) + 0.06 }))]
const twang = (p = 1): Sound => [n('triangle', 190 * p, 0.3, 0.26, { to: 130 * p }), n('square', 95 * p, 0.05, 0.08), ...whoosh(p * 1.4, 0.15, 0.12, 0.02)]
const rubber = (p = 1): Sound => [n('square', 220 * p, 0.12, 0.15, { to: 620 * p, filter: 'lowpass' }), n('triangle', 520 * p, 0.1, 0.1, { to: 260 * p, at: 0.06 })]
const clang = (p = 1, vol = 0.18): Sound => [
  n('square', 520 * p, 0.5, vol, { filter: 'bandpass', q: 6 }),
  n('triangle', 1310 * p, 0.45, vol * 0.7),
  n('triangle', 2090 * p, 0.35, vol * 0.5),
  n('noise', 3000 * p, 0.05, vol, { q: 1 }),
]
const tok = (p = 1): Sound => [n('triangle', 420 * p, 0.07, 0.32, { to: 300 * p }), n('noise', 1500 * p, 0.04, 0.18, { q: 4 })]
const slap = (p = 1): Sound => [n('noise', 2600 * p, 0.06, 0.45, { q: 0.8 }), n('sine', 220 * p, 0.1, 0.25, { to: 80 * p })]
const squish = (p = 1): Sound => [n('sine', 260 * p, 0.18, 0.22, { to: 90 * p }), n('noise', 700 * p, 0.16, 0.18, { to: 250 * p, filter: 'lowpass' })]
const blub = (p = 1): Sound => [n('sine', 240 * p, 0.09, 0.22, { to: 110 * p }), n('sine', 180 * p, 0.1, 0.18, { to: 80 * p, at: 0.09 }), n('sawtooth', 70 * p, 0.35, 0.06, { filter: 'lowpass', at: 0.05 })]
const bell = (p = 1, vol = 0.14, at = 0): Sound => [
  n('sine', 1046 * p, 0.6, vol, { at }),
  n('sine', 1568 * p, 0.5, vol * 0.6, { at }),
  n('sine', 2637 * p, 0.35, vol * 0.4, { at }),
]
const jingle = (p = 1): Sound => [0, 0.06, 0.12, 0.2].flatMap((at, i) => [n('triangle', (2100 + i * 260) * p, 0.1, 0.07, { at }), n('noise', 7000 * p, 0.04, 0.05, { filter: 'highpass', at })])
const shimmer = (p = 1, base = 660): Sound => [0, 0.05, 0.1, 0.15].map((at, i) => n('sine', base * p * [1, 1.25, 1.5, 2][i], 0.22, 0.1, { at }))
const sparkle = (p = 1): Sound => [n('triangle', 1760 * p, 0.12, 0.09, { to: 2640 * p }), n('triangle', 2640 * p, 0.14, 0.07, { at: 0.06 })]
const pew = (p = 1): Sound => [n('square', 1700 * p, 0.17, 0.12, { to: 260 * p }), n('sine', 3400 * p, 0.08, 0.06, { to: 900 * p })]
const roar = (p = 1): Sound => [n('sawtooth', 120 * p, 0.6, 0.18, { to: 70 * p, filter: 'lowpass', q: 2 }), n('noise', 500 * p, 0.55, 0.16, { to: 220 * p, filter: 'lowpass' })]
const buzz = (p = 1): Sound => [n('sawtooth', 210 * p, 0.55, 0.1, { to: 235 * p, filter: 'lowpass' }), n('sawtooth', 226 * p, 0.55, 0.08, { to: 205 * p, filter: 'lowpass' })]
const meow = (p = 1): Sound => [n('triangle', 620 * p, 0.12, 0.18, { to: 1050 * p }), n('triangle', 1050 * p, 0.22, 0.16, { to: 560 * p, at: 0.12 })]
const squeakCute = (p = 1): Sound => [n('sine', 1500 * p, 0.07, 0.16, { to: 2300 * p }), n('sine', 1800 * p, 0.08, 0.14, { to: 2600 * p, at: 0.09 })]
const hoHo = (p = 1): Sound => [n('sawtooth', 130 * p, 0.16, 0.14, { to: 110 * p, filter: 'lowpass' }), n('sawtooth', 120 * p, 0.2, 0.14, { to: 98 * p, filter: 'lowpass', at: 0.2 }), ...jingle(p).map((x) => ({ ...x, at: (x.at ?? 0) + 0.1 }))]
const cluck = (p = 1): Sound => [0, 0.1, 0.2].map((at, i) => n('square', (700 + i * 120) * p, 0.07, 0.1, { to: 1100 * p, at, filter: 'bandpass', q: 3 }))
const crunch = (p = 1): Sound => [0, 0.07, 0.15, 0.24].map((at, i) => n('noise', (2400 + i * 400) * p, 0.05, 0.24, { q: 2.5, at }))
const slurp = (p = 1): Sound => [n('noise', 900 * p, 0.35, 0.16, { to: 2200 * p, q: 3 }), n('sine', 300 * p, 0.3, 0.1, { to: 720 * p })]
const gulp = (p = 1): Sound => [n('sine', 420 * p, 0.09, 0.22, { to: 160 * p }), n('sine', 380 * p, 0.09, 0.18, { to: 140 * p, at: 0.16 })]
const sizzle = (p = 1): Sound => [n('noise', 5200 * p, 0.45, 0.14, { filter: 'highpass' }), ...crackle(p * 1.3, 5, 0.08)]
const paper = (p = 1): Sound => [n('noise', 3800 * p, 0.08, 0.16, { q: 1.5 }), n('noise', 2900 * p, 0.08, 0.14, { q: 1.5, at: 0.09 })]
const flutter = (p = 1): Sound => [0, 0.06, 0.12, 0.18, 0.24].map((at) => n('noise', 1700 * p, 0.04, 0.12, { q: 2, at }))
const magicCast = (p = 1): Sound => [n('triangle', 320 * p, 0.18, 0.16, { to: 900 * p }), n('sine', 960 * p, 0.12, 0.06, { at: 0.08 })]
const coins = (p = 1): Sound => [0, 0.07, 0.15].map((at, i) => n('triangle', (2900 + i * 350) * p, 0.16, 0.09, { at }))
const shieldUp = (p = 1): Sound => [n('triangle', 300 * p, 0.25, 0.14, { to: 600 * p }), n('sine', 600 * p, 0.3, 0.08, { to: 620 * p, at: 0.12 })]
const steam = (p = 1): Sound => [n('noise', 4200 * p, 0.6, 0.2, { to: 2500 * p, filter: 'highpass' })]
const wobble = (p = 1): Sound => [n('noise', 900 * p, 0.18, 0.18, { to: 2100 * p, q: 1.2 }), n('noise', 2100 * p, 0.18, 0.16, { to: 900 * p, q: 1.2, at: 0.17 })]
const firecrackers = (p = 1): Sound => [...crackle(p, 10, 0.055), ...pop(p * 0.7, 0.2), ...pop(p * 0.9, 0.35)]

const join = (...s: (Sound | Note)[]): Sound => s.flat()
const at = (s: Sound, t: number): Sound => s.map((x) => ({ ...x, at: (x.at ?? 0) + t }))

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

// ── The catalogue ───────────────────────────────────────────────────

export const WEAPON_FX: Record<string, WeaponFx> = {
  // Attack — throw
  fireball: { cast: fire(1.1), launch: join(whoosh(0.8), fire(1.3)), impact: join(boom(1.1), crackle(1, 5)), fx: { layers: [L('spark', FIRE, 30, 3.6, 3), L('puff', SMOKE, 8, 0.8, -1.2, 3, 1)], ring: '#FB923C' } },
  dart: { cast: tok(1.6), launch: whoosh(2.2, 0.12, 0.18), impact: [n('triangle', 900, 0.05, 0.28, { to: 500 }), n('noise', 3000, 0.05, 0.2, { q: 5 })], fx: { layers: [L('spark', ['#E5E7EB', '#F87171'], 14, 2.4, 2, 0.7)] } },
  'flip-flop': { cast: rubber(1), launch: wobble(1.1), impact: join(slap(1), rubber(0.8)), fx: { layers: [L('chunk', ['#FDE047', '#F59E0B'], 12, 2.6, 6, 1.1), L('spark', ['#FAFAFA'], 10, 2, 3)] } },
  durian: { cast: thud(0.8, 0.25), launch: whoosh(0.6, 0.3, 0.24), impact: join(thud(0.7, 0.5), n('noise', 6000, 0.12, 0.2, { filter: 'highpass', at: 0.02 })), fx: { layers: [L('shard', ['#84CC16', '#A3E635', '#FDE68A'], 22, 3, 6, 1.2), L('puff', ['#D9F99D', '#BEF264'], 6, 0.6, -0.6, 3, 1.1)], heavy: true } },
  fireworks: { cast: sparkle(1.2), launch: join(n('noise', 3000, 0.5, 0.18, { to: 1200, q: 2 }), n('sine', 600, 0.5, 0.08, { to: 1800 })), impact: join(boom(1.3), crackle(1.1, 12, 0.04, 0.12)), fx: { layers: [L('spark', CONFETTI, 46, 4.4, 2.5), L('confetti', CONFETTI, 22, 2.2, 3, 1.2, 1.1)], ring: '#F472B6' } },
  'non-la': { cast: paper(0.9), launch: join(wobble(0.9), wobble(1.2).map((x) => ({ ...x, at: (x.at ?? 0) + 0.3 }))), impact: join(tok(0.8), paper(1)), fx: { layers: [L('confetti', ['#FDE68A', '#D6B26F', '#A16207'], 18, 2.4, 2.5, 1.3, 0.9)] } },
  'mam-tom': { cast: blub(1), launch: join(whoosh(0.7), blub(0.8)), impact: join(squish(0.8), blub(0.6), n('sawtooth', 75, 0.5, 0.08, { filter: 'lowpass', at: 0.1 })), fx: { layers: [L('puff', ['#A16207', '#854D0E', '#CA8A04'], 14, 1, -0.8, 3.2, 1.3), L('drop', ['#A16207', '#FDE68A'], 16, 2.2, 6)] } },
  chicken: { cast: cluck(1), launch: join(whoosh(1), cluck(1.2)), impact: join(cluck(1.4), n('noise', 2400, 0.15, 0.18, { q: 1 })), fx: { layers: [L('confetti', ['#FFFFFF', '#FDE68A', '#FCA5A5'], 24, 2, 1.2, 1, 1.2), L('spark', ['#FDE047'], 10, 2, 3)] } },
  'water-balloon': { cast: rubber(1.4), launch: whoosh(0.9), impact: join(pop(1), splash(1)), fx: { layers: [L('drop', WATER, 34, 3.2, 7), L('chunk', ['#F472B6', '#EC4899'], 6, 2.4, 6, 0.8)], ring: '#7DD3FC' } },
  coconut: { cast: tok(0.9), launch: whoosh(0.6, 0.25), impact: join(tok(0.7), thud(0.8, 0.45), splash(1.3).slice(0, 1)), fx: { layers: [L('chunk', ['#78350F', '#92400E', '#FFFFFF'], 18, 2.6, 7, 1.2), L('drop', ['#FFFFFF', '#E0F2FE'], 12, 2, 6)], heavy: true } },
  kite: { cast: paper(1.2), launch: join(flutter(1), whoosh(1.6, 0.4, 0.12)), impact: join(paper(1.1), flutter(1.4)), fx: { layers: [L('confetti', ['#F87171', '#60A5FA', '#FDE047'], 20, 2, 1.5, 1.2, 1.1)] } },
  snowball: { cast: [n('noise', 1400, 0.15, 0.18, { filter: 'lowpass' })], launch: whoosh(0.9, 0.2, 0.18), impact: join([n('noise', 1100, 0.22, 0.34, { to: 300, filter: 'lowpass' })], tinkle(1.2, 0.05)), fx: { layers: [L('puff', ['#FFFFFF', '#E0F2FE'], 12, 1.6, 1.5, 2.2, 0.9), L('shard', ICE, 14, 2.6, 4, 0.8)], ring: '#A5F3FC' } },
  'den-ong-sao': { cast: bell(1.1, 0.1), launch: join(whoosh(1.1, 0.3, 0.14), sparkle(1)), impact: join(bell(0.9, 0.14), paper(1)), fx: { layers: [L('spark', GOLD, 28, 2.6, 1), L('confetti', ['#EF4444', '#FDE047'], 10, 1.8, 2, 1.1)], ring: '#FDE047' } },
  // Attack — bow / slingshot / gun / beam / slam / slash
  bow: { cast: twang(1.3).slice(0, 2), launch: twang(1), impact: join(tok(1.4), n('noise', 2000, 0.06, 0.18, { q: 3 })), fx: { layers: [L('chunk', ['#A16207', '#FDE68A'], 10, 2.2, 6, 0.7), L('spark', ['#FAFAFA'], 12, 2.6, 2)] } },
  slingshot: { cast: rubber(1.8), launch: join(rubber(1.2), whoosh(1.8, 0.1, 0.16)), impact: join(tok(1.8), tok(1.2).map((x) => ({ ...x, at: 0.06 }))), fx: { layers: [L('chunk', ['#A8A29E', '#78716C'], 14, 3, 7, 0.8), L('spark', ['#FAFAFA'], 10, 3, 3)] } },
  'water-gun': { cast: blub(1.6), launch: sprayPsst(1), impact: splash(1.4), fx: { layers: [L('drop', WATER, 20, 2.6, 6)] } },
  'laser-glasses': { cast: join(n('sine', 200, 0.3, 0.1, { to: 1200 }), sparkle(1.4)), launch: pew(1), impact: zap(1.4), fx: { layers: [L('spark', ['#F43F5E', '#FDA4AF'], 14, 2.4, 0.5)] } },
  'thunder-hammer': { cast: join(zap(0.8).slice(0, 2)), launch: whoosh(0.5, 0.3, 0.3), impact: thunder(1), fx: { layers: [L('spark', ['#FDE047', '#BAE6FD', '#FFFFFF'], 40, 4.6, 2), L('chunk', ['#78716C', '#A8A29E'], 16, 3, 8, 1.1)], ring: '#FDE047', heavy: true } },
  claws: { cast: [n('sawtooth', 140, 0.3, 0.12, { to: 90, filter: 'lowpass' })], launch: swish(0.8), impact: join(swish(0.6), [n('sawtooth', 110, 0.2, 0.12, { to: 70, filter: 'lowpass' })]), fx: { layers: [L('spark', ['#F87171', '#FCA5A5', '#FAFAFA'], 22, 3.4, 2, 0.9)] } },
  'keo-gay': { cast: jingle(1.1), launch: swish(1.3), impact: join(n('triangle', 1800, 0.08, 0.16, { to: 2600 }), jingle(0.9)), fx: { layers: [L('shard', ['#EF4444', '#FFFFFF', '#16A34A'], 18, 2.8, 4, 0.9), L('spark', ['#FFFFFF'], 10, 2, 1)] } },
  // Defense — launch = raise it, impact = it stops a hit
  'star-shield': { cast: shimmer(1, 520), launch: shieldUp(1), impact: join(n('square', 1200, 0.12, 0.1, { to: 900 }), n('triangle', 1800, 0.2, 0.08, { to: 1500, at: 0.03 })), fx: { layers: [L('spark', ['#C4B5FD', '#FDE047'], 18, 2.4, 1)], ring: '#C4B5FD' } },
  'frying-pan': { cast: clang(1.2, 0.08), launch: whoosh(0.7, 0.18, 0.18), impact: clang(1), fx: { layers: [L('spark', ['#FDBA74', '#FAFAFA'], 24, 3, 3)], ring: '#FDBA74' } },
  'magic-mirror': { cast: shimmer(1.3, 700), launch: shimmer(1.6, 700), impact: join(n('triangle', 2400, 0.3, 0.1, { to: 4800 }), tinkle(1.4)), fx: { layers: [L('shard', ['#E0E7FF', '#C7D2FE', '#FFFFFF'], 22, 2.6, 3, 0.9)], ring: '#E0E7FF' } },
  umbrella: { cast: [n('noise', 1600, 0.18, 0.2, { to: 600, q: 1 })], launch: [n('noise', 800, 0.12, 0.26, { to: 2400, q: 1 }), n('sine', 180, 0.12, 0.2, { to: 90, at: 0.08 })], impact: join(thud(1.6, 0.25), [n('noise', 1200, 0.1, 0.18, { q: 1 })]), fx: { layers: [L('drop', ['#FAFAFA', '#C7D2FE'], 12, 2, 5)], ring: '#F472B6' } },
  magnet: { cast: [n('sawtooth', 90, 0.4, 0.1, { to: 140, filter: 'lowpass' })], launch: [n('sawtooth', 60, 0.5, 0.12, { to: 120, filter: 'lowpass' }), n('sine', 400, 0.5, 0.06, { to: 700 })], impact: join(clang(1.6, 0.1), [n('sawtooth', 70, 0.3, 0.1, { filter: 'lowpass' })]), fx: { layers: [L('spark', ['#F87171', '#60A5FA'], 18, 1.6, 0)], ring: '#F87171' } },
  'palm-fan': { cast: flutter(0.8), launch: whoosh(0.6, 0.35, 0.28), impact: whoosh(1.2, 0.3, 0.3), fx: { layers: [L('confetti', ['#84CC16', '#A3E635', '#FDE68A'], 16, 2.6, 0.5, 1.3, 1)], ring: '#A3E635' } },
  'ice-wall': { cast: iceCrack(0.8), launch: join(iceCrack(0.6), [n('noise', 900, 0.3, 0.16, { filter: 'lowpass' })]), impact: iceCrack(1.1), fx: { layers: [L('shard', ICE, 26, 2.6, 4, 1)], ring: '#A5F3FC' } },
  'banh-chung': { cast: squish(1.2), launch: thud(1.2, 0.3), impact: join(squish(0.9), thud(1.4, 0.3)), fx: { layers: [L('chunk', ['#15803D', '#16A34A', '#FEF3C7'], 16, 2, 6, 1)], ring: '#16A34A' } },
  // Support — launch = eat / drink it
  'li-xi': { cast: paper(1.3), launch: join(paper(1.1), coins(1)), impact: coins(1.1), fx: { layers: [L('confetti', ['#DC2626', '#FDE047'], 20, 2, 2, 1.1)] } },
  'banh-mi': { cast: crunch(1.3).slice(0, 1), launch: crunch(1), impact: crunch(1), fx: { layers: [L('chunk', ['#D97706', '#FDE68A'], 16, 1.6, 6, 0.7)] } },
  'milk-tea': { cast: blub(1.8), launch: join(slurp(1), pop(1.4, 0.35)), impact: slurp(1), fx: { layers: [L('drop', ['#D6B48C', '#1F2937', '#FEF3C7'], 16, 1.6, 6)] } },
  cocoa: { cast: steam(1).map((x) => ({ ...x, dur: 0.3 })), launch: join(slurp(0.8), gulp(1)), impact: gulp(1), fx: { layers: [L('puff', ['#FEF3C7', '#FFFFFF'], 10, 0.6, -1.4, 2, 1.1)] } },
  'pho-bo': { cast: steam(0.9).map((x) => ({ ...x, dur: 0.3 })), launch: join(slurp(0.7), slurp(0.9).map((x) => ({ ...x, at: (x.at ?? 0) + 0.35 }))), impact: slurp(0.8), fx: { layers: [L('puff', ['#FFFFFF', '#FEF3C7'], 12, 0.6, -1.5, 2.2, 1.2)] } },
  'lau-thai': { cast: sizzle(1), launch: join(slurp(1.1), sizzle(1.2)), impact: sizzle(1), fx: { layers: [L('spark', ['#EF4444', '#F97316'], 22, 2, -0.5), L('puff', ['#FCA5A5', '#FFFFFF'], 8, 0.6, -1.3, 2, 1)] } },
  // Summons — launch = released, impact = what it throws lands
  'paper-dragon': { cast: paper(0.8), launch: join(roar(1), paper(1)), impact: join(fire(1.2), tok(1)), fx: { layers: [L('spark', ['#EF4444', '#FDE047'], 18, 2.6, 3), L('confetti', ['#DC2626', '#FACC15'], 8, 1.8, 2, 1)] } },
  hornets: { cast: buzz(1.2).map((x) => ({ ...x, dur: 0.25 })), launch: buzz(1), impact: join([n('sawtooth', 260, 0.1, 0.12, { to: 180, filter: 'lowpass' })], [n('noise', 3800, 0.04, 0.16, { q: 4 })]), fx: { layers: [L('spark', ['#FACC15', '#1F2937'], 12, 2.2, 1, 0.8)] } },
  'ong-gia-noel': { cast: jingle(1), launch: hoHo(1), impact: join(thud(1.3, 0.3), jingle(1.2)), fx: { layers: [L('chunk', ['#DC2626', '#16A34A', '#FDE047'], 14, 2.4, 6, 1), L('confetti', ['#FFFFFF', '#DC2626'], 10, 1.8, 2)] } },
  'tho-ngoc': { cast: squeakCute(1), launch: join(squeakCute(1.2), sparkle(1)), impact: join(thud(1.5, 0.22), crunch(1.4).slice(0, 2)), fx: { layers: [L('chunk', ['#D97706', '#FDE68A'], 12, 2, 6, 0.9), L('spark', ['#FEF3C7'], 10, 1.6, 1)] } },
  'lucky-cat': { cast: meow(1.1), launch: join(meow(1), coins(1).map((x) => ({ ...x, at: (x.at ?? 0) + 0.3 }))), impact: coins(1.2), fx: { layers: [L('spark', GOLD, 16, 1.6, 1)] } },
  // Fusions
  'fire-arrow': { cast: join(twang(1.3).slice(0, 2), fire(1.4).slice(0, 1)), launch: join(twang(1), fire(1.4).slice(0, 2)), impact: join(boom(1.2), crackle(1.2, 8)), fx: { layers: [L('spark', FIRE, 40, 4, 3), L('puff', SMOKE, 10, 0.9, -1.2, 3, 1)], ring: '#F97316', heavy: true } },
  'steam-bomb': { cast: steam(1).map((x) => ({ ...x, dur: 0.25 })), launch: join(whoosh(0.7), steam(1.1).map((x) => ({ ...x, dur: 0.3 }))), impact: join(pop(0.6), steam(1)), fx: { layers: [L('puff', ['#FFFFFF', '#E0F2FE', '#CBD5E1'], 18, 1.4, -1.4, 3, 1.3), L('drop', WATER, 14, 2.6, 6)], ring: '#E0F2FE' } },
  'storm-hammer': { cast: join(zap(0.9).slice(0, 2), blub(1.4)), launch: whoosh(0.45, 0.35, 0.3), impact: join(thunder(0.9), splash(0.9)), fx: { layers: [L('spark', ['#FDE047', '#BAE6FD'], 40, 4.6, 2), L('drop', WATER, 26, 3.4, 7)], ring: '#38BDF8', heavy: true } },
  'magnet-pan': { cast: join(clang(1.3, 0.07), [n('sawtooth', 80, 0.3, 0.08, { filter: 'lowpass' })]), launch: shieldUp(0.8), impact: join(clang(0.9, 0.16), [n('sawtooth', 70, 0.4, 0.1, { to: 140, filter: 'lowpass' })]), fx: { layers: [L('spark', ['#FDBA74', '#F87171', '#60A5FA'], 26, 2.8, 2)], ring: '#FDBA74' } },
  'hotpot-deluxe': { cast: join(sizzle(0.9).slice(0, 1), bell(1.3, 0.08)), launch: join(slurp(0.8), slurp(1.1).map((x) => ({ ...x, at: (x.at ?? 0) + 0.3 })), gulp(1).map((x) => ({ ...x, at: (x.at ?? 0) + 0.6 }))), impact: gulp(0.9), fx: { layers: [L('puff', ['#FFFFFF', '#FCA5A5'], 14, 0.7, -1.5, 2.4, 1.2), L('spark', ['#F97316'], 10, 1.6, -0.4)] } },
  'ice-arrow': { cast: join(twang(1.5).slice(0, 2), tinkle(1.3)), launch: join(twang(1.2), tinkle(1.6, 0.05)), impact: join(iceCrack(1), thud(1.2, 0.3)), fx: { layers: [L('shard', ICE, 30, 3.4, 4, 1.1), L('puff', ['#FFFFFF'], 6, 1, 0.5, 2, 0.8)], ring: '#A5F3FC' } },
  'ice-gun': { cast: iceCrack(1.3), launch: join(sprayPsst(1.2), tinkle(1.8)), impact: iceCrack(1.4), fx: { layers: [L('shard', ICE, 14, 2.4, 4, 0.8)] } },
  'cat-fortune': { cast: join(meow(1.2), coins(1).map((x) => ({ ...x, at: (x.at ?? 0) + 0.25 }))), launch: join(meow(0.9), bell(1.2, 0.1, 0.3)), impact: coins(1.3), fx: { layers: [L('spark', GOLD, 22, 2, 1), L('confetti', ['#DC2626', '#FDE047'], 10, 1.6, 2)] } },
  firecracker: { cast: crackle(1, 3), launch: join(whoosh(1.1), sizzle(1.4).slice(0, 1)), impact: firecrackers(1), fx: { layers: [L('spark', ['#DC2626', '#FDE047', '#FFFFFF'], 40, 4, 3), L('confetti', ['#DC2626', '#FACC15'], 24, 2.4, 3, 1.1, 1.2), L('puff', SMOKE, 8, 0.8, -1, 2.6, 1)], ring: '#DC2626', heavy: true } },
  'ruoc-den': { cast: join(bell(1, 0.1), sparkle(1.2)), launch: join(whoosh(0.9, 0.35, 0.16), bell(1.3, 0.08, 0.1)), impact: join(bell(0.8, 0.16), boom(1.6), sparkle(1)), fx: { layers: [L('spark', GOLD, 36, 3.4, 1), L('confetti', ['#EF4444', '#FDE047', '#F97316'], 18, 2.2, 2, 1.2)], ring: '#FACC15', heavy: true } },
  // Siêu Anh Hùng
  'web-shooter': {
    cast: [n('noise', 2600, 0.18, 0.16, { to: 5200, q: 6 }), n('sine', 900, 0.12, 0.06, { to: 1400 })],
    launch: [n('noise', 5200, 0.07, 0.28, { to: 2200, q: 5 }), n('triangle', 1900, 0.06, 0.08, { to: 900, at: 0.01 })],
    impact: join(squish(1.3), [n('noise', 3000, 0.18, 0.16, { to: 900, q: 4, at: 0.03 })]),
    fx: { layers: [L('drop', ['#FFFFFF', '#E5E7EB', '#D1D5DB'], 22, 2.2, 3, 0.9, 0.9), L('confetti', ['#F9FAFB'], 8, 1.4, 1, 1.4, 1.1)], ring: '#F9FAFB' },
  },
  'repulsor-glove': {
    cast: [n('sine', 180, 0.4, 0.12, { to: 1400 }), n('triangle', 2800, 0.12, 0.05, { at: 0.3 })],
    launch: join([n('sawtooth', 260, 0.32, 0.16, { to: 70, filter: 'lowpass', q: 2 })], [n('noise', 4200, 0.22, 0.24, { to: 900, q: 1.2 })], [n('sine', 1600, 0.18, 0.08, { to: 400 })]),
    impact: join(boom(1.4), [n('noise', 6500, 0.12, 0.16, { filter: 'highpass' })]),
    fx: { layers: [L('spark', ['#E0F2FE', '#7DD3FC', '#FFFFFF'], 36, 4.2, 1), L('puff', ['#BAE6FD', '#FFFFFF'], 8, 1, -0.8, 2.4, 0.8)], ring: '#7DD3FC', heavy: true },
  },
  'rage-fist': {
    cast: join(roar(0.8), [n('sine', 70, 0.3, 0.2, { to: 50 })]),
    launch: join(whoosh(0.4, 0.3, 0.32), [n('sine', 110, 0.2, 0.3, { to: 40, at: 0.12 })]),
    impact: join(boom(0.8), crunch(0.7), thud(0.6, 0.5)),
    fx: { layers: [L('chunk', ['#57534E', '#78716C', '#A8A29E'], 26, 3.6, 9, 1.4), L('puff', ['#D6D3D1', '#A8A29E'], 10, 1.4, -0.6, 3, 1), L('spark', ['#FB923C', '#FDE047'], 14, 3, 3)], ring: '#FB923C', heavy: true },
  },
  'six-gem-gauntlet': {
    cast: join(bell(0.8, 0.12), shimmer(1.1, 520)),
    launch: join([n('noise', 4500, 0.025, 0.4, { q: 2 }), n('square', 2200, 0.02, 0.12, { filter: 'bandpass', q: 5 })], bell(1.2, 0.1, 0.05)),
    impact: join(bell(0.6, 0.18), [n('noise', 1800, 0.6, 0.14, { to: 300, filter: 'lowpass', at: 0.05 })], tinkle(0.9, 0.1)),
    fx: { layers: [L('shard', ['#34D399', '#A7F3D0', '#F0FDFA', '#0D9488'], 30, 3.2, 1.5, 1), L('spark', ['#6EE7B7', '#FFFFFF'], 20, 2.4, -0.4)], ring: '#34D399', heavy: true },
  },
  'boomerang-shield': {
    cast: shieldUp(1.15),
    launch: join(wobble(1.4), wobble(1.8).map((x) => ({ ...x, at: (x.at ?? 0) + 0.2 }))),
    impact: join(clang(1.1, 0.16), [n('triangle', 900, 0.2, 0.08, { to: 1300, at: 0.05 })]),
    fx: { layers: [L('spark', ['#FDE68A', '#60A5FA', '#FFFFFF'], 24, 3, 2.5)], ring: '#60A5FA' },
  },
  'portal-ring': {
    cast: join(sparkle(0.8), [n('noise', 900, 0.4, 0.12, { to: 3000, q: 3 })]),
    launch: join(shimmer(0.9, 440), [n('noise', 600, 0.5, 0.1, { to: 2400, q: 2 })]),
    impact: join([n('noise', 3200, 0.35, 0.2, { to: 400, q: 2 })], sparkle(1.3), [n('sine', 880, 0.3, 0.08, { to: 220 })]),
    fx: { layers: [L('spark', ['#22D3EE', '#E879F9', '#FFFFFF'], 30, 2.2, 0), L('confetti', ['#67E8F9', '#F0ABFC'], 12, 1.6, 0.5, 1, 1)], ring: '#22D3EE' },
  },
  'ong-gia-tuyet': { cast: join(jingle(0.9), tinkle(1.1)), launch: join(hoHo(0.85), tinkle(1.3, 0.3)), impact: join([n('noise', 1100, 0.22, 0.3, { to: 300, filter: 'lowpass' })], tinkle(1.1, 0.04)), fx: { layers: [L('puff', ['#FFFFFF', '#E0F2FE'], 12, 1.6, 1.5, 2.2, 0.9), L('shard', ICE, 12, 2.4, 4, 0.8)], ring: '#A5F3FC' } },
}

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
