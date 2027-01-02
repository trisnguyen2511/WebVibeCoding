// Real Action — a little tune of our own, written down as numbers. What is heard when, no sound here.
import type { Show } from './show'

export interface Note { freq: number; length: number; loud: number; type: OscillatorType }
export interface Tune { /** Milliseconds of one step, half a beat. */ step: number; /** How much of it is there: 1 the chords, 2 the melody too, 3 and a shaker. */ full: 1 | 2 | 3 }

const CALM: Tune = { step: 290, full: 2 }
const SOFT: Tune = { step: 290, full: 1 }
const QUICK: Tune = { step: 215, full: 3 }
/** After the fanfare. */
const REST_MS = 2600

/** What belongs to this moment; null is silence. On a red light the music stops, and at the two ropes only the beat counts. */
export function tuneOf(show: Show, now: number): Tune | null {
  if (show.phase === 'lobby') return CALM
  if (show.phase === 'try') return SOFT
  if (show.phase === 'board') return now - show.since > REST_MS ? CALM : null
  if (show.phase !== 'play') return null
  // A lullaby.
  if (show.game === 'ru-ngu') return CALM
  // The saw has its own beat.
  if (show.saw || (show.band && show.phase === 'play')) return null
  if (show.crew || show.dragon || show.volley || show.soccer) return QUICK
  // Gõ Trống has its own, booked with the buns (`sound.ts`).
  if (show.game === 'den-do') return show.light.light === 'do' ? null : QUICK
  if (show.game === 'quan-giay' || show.game === 'cau-ca' || show.game === 'hung-qua' || show.game === 'nem-vong' || show.game === 'huc-vang' || show.game === 'cheo-thuyen' || show.game === 'bung-pho' || show.game === 'di-day') return QUICK
  // At Mochi Bảo one has to hear the orders.
  return show.game === 'dem-chim' || show.game === 'rot-tra' || show.game === 'mochi-bao' || show.game === 'bom-bong' ? SOFT : null
}

/** Half tones above C4. */
const hz = (n: number) => 261.63 * Math.pow(2, n / 12)
const CHORDS = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]] as const
const _ = null
const A = [
  16, _, 19, 16, _, 14, 12, _, 12, _, 16, _, 21, 19, _, 16,
  17, _, 21, 17, _, 16, 14, _, 14, _, 16, 14, _, 11, 7, _,
] as const
const B = [
  19, 19, _, 16, _, 12, _, 16, 21, _, 19, 16, _, _, 12, _,
  9, _, 12, 17, _, 16, _, 12, 14, _, 11, 14, _, _, _, _,
] as const
const SONG = [A, A, B, A] as const
export const STEPS = SONG.length * 32

/** Everything that starts with step `i`. */
export function notesAt(i: number, full: Tune['full']): Note[] {
  const at = ((i % STEPS) + STEPS) % STEPS, beat = at % 8, chord = CHORDS[Math.floor(at / 8) % 4], out: Note[] = []
  if (beat === 0 || beat === 4) out.push({ freq: hz(chord[0] - 12 + (beat ? 7 : 0)), length: 0.34, loud: 0.16, type: 'sine' })
  if (beat === 2 || beat === 3 || beat === 6) for (const n of chord) out.push({ freq: hz(n), length: 0.16, loud: 0.035, type: 'triangle' })
  const tone = SONG[Math.floor(at / 32)][at % 32]
  if (full > 1 && tone !== null) out.push({ freq: hz(tone), length: 0.3, loud: 0.075, type: 'triangle' })
  return out
}
export const shakes = (i: number, full: Tune['full']) => full === 3 && i % 2 === 1
