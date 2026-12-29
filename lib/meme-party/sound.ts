// Sounds made on the fly, so there is nothing to download or license. Silent until someone taps the page.

let ctx: AudioContext | null = null
/** Everything goes through here, so one cut silences it, including notes that are still to come. */
let bus: GainNode | null = null
const timers = new Set<ReturnType<typeof setTimeout>>()
let finale: (() => void) | null = null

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
  if (!bus) {
    bus = ctx.createGain()
    bus.connect(ctx.destination)
  }
  osc.connect(gain).connect(bus)
  osc.start(t)
  osc.stop(t + length + 0.05)
}

export const sounds = {
  /** Three beeps and a slide up: cards in the air. */
  countdown() {
    for (let i = 0; i < 3; i++) note(520, i, 0.16, 'square', 0.08)
    note(300, 3, 0.45, 'sawtooth', 0.1, 1200)
  },
  join() { note(587, 0, 0.12, 'triangle', 0.16); note(880, 0.12, 0.22, 'triangle', 0.16) },
  locked: () => note(660, 0, 0.09, 'triangle', 0.16, 880),
  deal() { for (let i = 0; i < 6; i++) note(900 - i * 40, i * 0.08, 0.05, 'triangle', 0.1) },
  question() { note(392, 0, 0.18, 'triangle', 0.18); note(330, 0.2, 0.18, 'triangle', 0.18); note(262, 0.4, 0.5, 'triangle', 0.2) },
  drumroll(ms: number) { const n = Math.round(ms / 52); for (let i = 0; i < n; i++) note(85 + (i % 2) * 14, i * 0.052, 0.05, 'square', 0.02 + (i / n) * 0.06) },
  /** A ballot lands. Higher each time. */
  ballot: (i: number) => note(420 + i * 45, 0, 0.1, 'triangle', 0.2, 520 + i * 45),
  /** Something is different this round. */
  twist() { [440, 554, 440, 659, 880].forEach((f, i) => note(f, i * 0.09, 0.12, 'square', 0.07)) },
  tick: () => note(1100, 0, 0.05, 'square', 0.07),
  win() { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.12, i === 3 ? 0.7 : 0.16, 'triangle', 0.22)) },
  /** Wah wah waaah. */
  sad() { [311, 294, 277, 262].forEach((f, i) => note(f, i * 0.32, i === 3 ? 0.9 : 0.3, 'sawtooth', 0.08, i === 3 ? 220 : f * 0.97)) },
}
/** Every emoji people throw at the screen has its own noise. */
const REACTION_SOUNDS: Record<string, () => void> = {
  // Ha ha ha ha
  '😂': () => { for (let i = 0; i < 4; i++) note(480 - i * 45, i * 0.13, 0.1, 'sawtooth', 0.07, 300 - i * 25) },
  // The deep boom every meme video has
  '💀': () => { note(110, 0, 0.9, 'sine', 0.4, 38); note(220, 0, 0.12, 'triangle', 0.15, 60) },
  '🔥': () => note(180, 0, 0.45, 'sawtooth', 0.08, 1500),
  // Honk honk
  '🤡': () => { for (let i = 0; i < 2; i++) { note(233, i * 0.26, 0.16, 'square', 0.08, 196); note(294, i * 0.26, 0.16, 'square', 0.06, 247) } },
  '😭': () => { note(720, 0, 0.35, 'sine', 0.14, 480); note(620, 0.36, 0.6, 'sine', 0.14, 300) },
}
export const reactionSound = (emoji: string) => REACTION_SOUNDS[emoji]?.()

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
/** A line from the table: waits for nothing, and never cuts off what is being read. */
export function heckle(text: string) {
  if (typeof speechSynthesis !== 'undefined' && !speechSynthesis.speaking) speak(text)
}
/** Plays something in a moment, unless hush() comes first. */
export function later(ms: number, play: () => void) {
  const t = setTimeout(() => { timers.delete(t); play() }, Math.max(0, ms))
  timers.add(t)
}
/** The sound at the end of a build-up. skipToFinale() plays it at once and drops the rest. */
export function finaleIn(ms: number, play: () => void) {
  finale = play
  later(ms, () => { finale = null; play() })
}
export function skipToFinale() {
  const play = finale
  if (!play) return
  hush()
  play()
}
export function hush() {
  timers.forEach(clearTimeout)
  timers.clear()
  finale = null
  bus?.disconnect()
  bus = null
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
}
