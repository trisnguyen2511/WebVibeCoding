// Pháo Hoa Quanh Phòng — whistles, bangs and crackle.
import type { Flash } from './fireworks'
import { hissOf, outOf, tone, withSound } from './war-sound'

const puff = (c: AudioContext, low: number, high: number, at: number, long: number, loud: number) => {
  const s = c.createBufferSource()
  const f = c.createBiquadFilter()
  const g = c.createGain()
  s.buffer = hissOf(c)
  s.loop = true
  f.type = 'lowpass'
  f.frequency.setValueAtTime(high, at)
  f.frequency.exponentialRampToValueAtTime(low, at + long)
  g.gain.setValueAtTime(loud, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + long)
  s.connect(f).connect(g).connect(outOf(c))
  s.start(at, Math.random() * 0.8)
  s.stop(at + long)
}
let last = 0
export function heard({ what, rocket }: Flash) {
  withSound((c) => {
    const t = c.currentTime
    if (what === 'up') {
      tone(c, 'sine', 480 + Math.random() * 120, 1500 + Math.random() * 500, t, 0.95, 0.035)
      return puff(c, 900, 3200, t, 0.5, 0.06)
    }
    // A dozen at once are one big bang, not twelve on top of each other.
    const loud = t - last < 0.12 ? 0.35 : 1
    last = t
    puff(c, 90, 2600, t, 0.7, 0.55 * loud)
    tone(c, 'sine', 110, 38, t, 0.45, 0.5 * loud)
    if (rocket.kind === 'no' || rocket.kind === 'lieu') for (let i = 0; i < (loud < 1 ? 5 : 16); i++) puff(c, 2500, 9000, t + 0.65 + Math.random() * (rocket.kind === 'no' ? 0.55 : 1.4), 0.03, 0.12 + Math.random() * 0.12)
    if (rocket.kind === 'chu' || rocket.kind === 'tim') [0, 4, 7, 12].forEach((n, i) => { const f = 523.25 * 2 ** (n / 12); tone(c, 'sine', f, f, t + 0.1 + i * 0.08, 1, 0.07) })
  })
}
