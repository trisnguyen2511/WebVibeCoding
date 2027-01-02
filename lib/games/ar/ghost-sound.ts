// Săn Ma Quanh Phòng — sounds that come from where the ghost is. `pan` is -1 on the left, 1 on the right; `near` 0..1.
import { hissOf, outOf, tone, withSound } from './war-sound'

function side(c: AudioContext, pan: number): AudioNode {
  // Old iPhones have no panner; then it sounds from everywhere.
  if (!c.createStereoPanner) return outOf(c)
  const p = c.createStereoPanner()
  p.pan.value = Math.max(-1, Math.min(1, pan))
  p.connect(outOf(c))
  return p
}
export type Noise = 'giggle' | 'boo' | 'charge' | 'throw' | 'caught' | 'big' | 'splat' | 'pop' | 'poof' | 'jam' | 'gifts' | 'got'

export function haunt(what: Noise, pan = 0, near = 1) {
  withSound((c) => {
    const t = c.currentTime
    const out = side(c, pan)
    const loud = 0.35 + 0.65 * near
    if (what === 'giggle') {
      const f = 480 + Math.random() * 220
      for (let i = 0; i < 4; i++) tone(c, 'triangle', f * (1 - i * 0.06), f * (0.82 - i * 0.05), t + i * 0.13, 0.12, 0.1 * loud, out)
    } else if (what === 'boo') tone(c, 'sine', 330 + Math.random() * 60, 190, t, 0.7, 0.13 * loud, out)
    else if (what === 'charge') tone(c, 'sawtooth', 120, 520, t, 1.2, 0.045 * loud, out)
    else if (what === 'throw') tone(c, 'sine', 420, 110, t, 0.28, 0.2 * loud, out)
    else if (what === 'caught') {
      tone(c, 'sine', 300, 1500, t, 0.26, 0.16, out)
      tone(c, 'triangle', 1047, 1047, t + 0.24, 0.2, 0.12)
    } else if (what === 'big') [220, 330, 440, 660, 880].forEach((f, i) => tone(c, 'triangle', f, f * 1.5, t + i * 0.09, 0.35, 0.13))
    else if (what === 'gifts') [784, 988, 1175].forEach((f, i) => tone(c, 'sine', f, f, t + i * 0.11, 0.3, 0.1))
    else if (what === 'got') [523, 659, 784, 1047].forEach((f, i) => tone(c, 'triangle', f, f, t + i * 0.08, 0.28, 0.13))
    else if (what === 'splat') {
      tone(c, 'sine', 190, 45, t, 0.35, 0.4)
      tone(c, 'square', 90, 50, t, 0.2, 0.08)
    } else if (what === 'pop') tone(c, 'sine', 700, 1300, t, 0.08, 0.12, out)
    else if (what === 'poof') tone(c, 'sine', 900, 250, t, 0.3, 0.07 * loud, out)
    else tone(c, 'square', 150, 80, t, 0.5, 0.07)
  })
}

/** The hum of the machine while one holds. `load` 0..1: something is in the beam. */
export class Hum {
  private nodes: { stop(): void; filter: BiquadFilterNode; gain: GainNode } | null = null
  set(on: boolean, load: number) {
    if (!on) return this.stop()
    withSound((c) => {
      if (!this.nodes) {
        const s = c.createBufferSource()
        const filter = c.createBiquadFilter()
        const gain = c.createGain()
        s.buffer = hissOf(c)
        s.loop = true
        filter.type = 'bandpass'
        filter.Q.value = 2.5
        gain.gain.value = 0.0001
        s.connect(filter).connect(gain).connect(outOf(c))
        s.start()
        this.nodes = { stop: () => { gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.05); s.stop(c.currentTime + 0.3) }, filter, gain }
      }
      this.nodes.gain.gain.setTargetAtTime(0.1 + load * 0.12, c.currentTime, 0.06)
      this.nodes.filter.frequency.setTargetAtTime(600 + load * 1500, c.currentTime, 0.1)
    })
  }
  stop() {
    this.nodes?.stop()
    this.nodes = null
  }
}
