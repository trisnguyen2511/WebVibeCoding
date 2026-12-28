// Sounds made on the fly, so there is nothing to download or license. Silent until someone taps the page.

let ctx: AudioContext | null = null

export function unlockSound(): boolean {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    return true
  } catch {
    return false
  }
}

function note(freq: number, at: number, length: number, type: OscillatorType = 'sine', volume = 0.2, slideTo?: number) {
  if (!ctx || ctx.state !== 'running') return
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length + 0.05)
}

export const sounds = {
  /** Three beeps and a slide up: cards in the air. */
  countdown() {
    for (let i = 0; i < 3; i++) note(520, i, 0.16, 'square', 0.08)
    note(300, 3, 0.45, 'sawtooth', 0.1, 1200)
  },
  locked: () => note(660, 0, 0.09, 'triangle', 0.16, 880),
  deal() { for (let i = 0; i < 6; i++) note(900 - i * 40, i * 0.08, 0.05, 'triangle', 0.1) },
  question() { note(392, 0, 0.18, 'triangle', 0.18); note(330, 0.2, 0.18, 'triangle', 0.18); note(262, 0.4, 0.5, 'triangle', 0.2) },
  drumroll() { for (let i = 0; i < 44; i++) note(85 + (i % 2) * 14, i * 0.052, 0.05, 'square', 0.03 + i * 0.0016) },
  win() { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.12, i === 3 ? 0.7 : 0.16, 'triangle', 0.22)) },
  /** Wah wah waaah. */
  sad() { [311, 294, 277, 262].forEach((f, i) => note(f, i * 0.32, i === 3 ? 0.9 : 0.3, 'sawtooth', 0.08, i === 3 ? 220 : f * 0.97)) },
}
export type SoundName = keyof typeof sounds

/** Reads the situation aloud when the device has a Vietnamese voice. */
export function speak(text: string) {
  if (typeof speechSynthesis === 'undefined') return
  speechSynthesis.cancel()
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'))
  if (!voice) return
  const u = new SpeechSynthesisUtterance(text)
  u.voice = voice
  u.lang = voice.lang
  speechSynthesis.speak(u)
}
export const hush = () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel() }
