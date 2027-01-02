// Domino Quanh Phòng — wood on wood, a music box, bells and a cannon.
import type { Kind } from './domino'
import { hissOf, outOf, tone, withSound } from './war-sound'

const click = (c: AudioContext, low: number, long: number, loud: number) => {
  const s = c.createBufferSource()
  const f = c.createBiquadFilter()
  const g = c.createGain()
  s.buffer = hissOf(c)
  f.type = 'bandpass'
  f.frequency.value = low
  f.Q.value = 2.5
  g.gain.setValueAtTime(loud, c.currentTime)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + long)
  s.connect(f).connect(g).connect(outOf(c))
  s.start(c.currentTime, Math.random() * 0.8, long)
}
/** `note`: semitones above middle C. */
export function clack(loud: number, note: number | null) {
  withSound((c) => {
    click(c, 1900 + Math.random() * 900, 0.035, 0.1 + loud * 0.16)
    if (note === null) return
    const f = 261.63 * 2 ** ((note + 12) / 12)
    tone(c, 'sine', f, f, c.currentTime, 0.9, 0.16)
    tone(c, 'sine', f * 4, f * 4, c.currentTime, 0.18, 0.045)
  })
}
export function struck(kind: Exclude<Kind, 'quan'>) {
  withSound((c) => {
    const t = c.currentTime
    if (kind === 'chuong') for (const [k, loud, long] of [[1, 0.2, 1.6], [2.76, 0.09, 1], [5.4, 0.05, 0.5]]) tone(c, 'sine', 1174 * k, 1174 * k, t, long, loud)
    else if (kind === 'bong') { tone(c, 'sine', 240, 110, t, 0.12, 0.25); click(c, 500, 0.06, 0.2) }
    else if (kind === 'phao') { click(c, 900, 0.25, 0.7); tone(c, 'triangle', 320, 60, t, 0.2, 0.3); for (let i = 0; i < 5; i++) tone(c, 'sine', 900 + i * 260, 1200 + i * 300, t + 0.08 + i * 0.06, 0.16, 0.05) }
    else { click(c, 4200, 0.3, 0.6); for (const f of [2100, 2900, 3700]) tone(c, 'triangle', f, f * 0.8, t + Math.random() * 0.05, 0.25, 0.07) }
  })
}
/** A piece put down. */
export const set = () => withSound((c) => click(c, 1500 + Math.random() * 500, 0.03, 0.09))
