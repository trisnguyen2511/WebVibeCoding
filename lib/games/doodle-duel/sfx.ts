// Synthesised sound effects (Web Audio) — no audio files to host.

import { Sound, weaponFx } from './weapon-fx'

let ctx: AudioContext | null = null
let muted = false

export function setMuted(m: boolean) {
  muted = m
}

function audio(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** The shared AudioContext (null while muted / on the server) — the music player uses it too. */
export function sharedAudio(): AudioContext | null {
  return audio()
}

export function isMuted(): boolean {
  return muted
}

function tone(freq: number, dur: number, type: OscillatorType, vol = 0.2, slideTo?: number, delay = 0) {
  const c = audio()
  if (!c) return
  const t0 = c.currentTime + delay
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain).connect(c.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

function noise(dur: number, vol = 0.2, delay = 0) {
  const c = audio()
  if (!c) return
  const t0 = c.currentTime + delay
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const src = c.createBufferSource()
  const gain = c.createGain()
  gain.gain.value = vol
  src.buffer = buf
  src.connect(gain).connect(c.destination)
  src.start(t0)
}

let master: GainNode | null = null
let sfxVolume = 1
let voices = 0
const lastPlayed = new Map<Sound, number>()

/** 0..1 volume for sound effects (music has its own). */
export function setSfxVolume(v: number) {
  sfxVolume = Math.max(0, Math.min(1, v))
  if (master) master.gain.value = sfxVolume
}

/** Every effect goes through one compressor so a big moment can't clip. */
function bus(c: AudioContext): AudioNode {
  if (!master) {
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 6
    comp.attack.value = 0.003
    comp.release.value = 0.15
    master = c.createGain()
    master.gain.value = sfxVolume
    master.connect(comp).connect(c.destination)
  }
  return master
}

export interface PlayOpts {
  /** -1 (left) .. 1 (right). */
  pan?: number
  /** Extra gain multiplier (e.g. 0.5 for the opponent's own sounds). */
  vol?: number
  /** Random ±5% pitch so repeats don't sound identical (default on). */
  jitter?: boolean
}

/** Plays a recipe from weapon-fx.ts. Silently skips when muted or too many sounds are already playing. */
export function playSound(sound: Sound, opts: PlayOpts = {}) {
  const c = audio()
  if (!c || !sound.length) return
  const now = c.currentTime
  // Same sound twice within 40 ms (a volley) → once.
  if ((lastPlayed.get(sound) ?? -1) > now - 0.04) return
  lastPlayed.set(sound, now)
  if (voices > 40) return
  const out = bus(c)
  const p = opts.jitter === false ? 1 : 0.95 + Math.random() * 0.1
  const gainMul = opts.vol ?? 1
  let dest: AudioNode = out
  if (opts.pan && typeof c.createStereoPanner === 'function') {
    const pan = c.createStereoPanner()
    pan.pan.value = Math.max(-1, Math.min(1, opts.pan))
    pan.connect(out)
    dest = pan
  }
  for (const nt of sound) {
    const t0 = now + (nt.at ?? 0)
    const end = t0 + nt.dur
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, nt.vol * gainMul), t0 + Math.min(0.012, nt.dur / 3))
    g.gain.exponentialRampToValueAtTime(0.0001, end)
    let src: AudioScheduledSourceNode
    let head: AudioNode
    if (nt.wave === 'noise') {
      const b = c.createBufferSource()
      b.buffer = noiseBuffer(c)
      b.loop = true
      src = b
      const filt = c.createBiquadFilter()
      filt.type = nt.filter ?? 'bandpass'
      filt.Q.value = nt.q ?? 1
      filt.frequency.setValueAtTime(nt.f * p, t0)
      if (nt.to) filt.frequency.exponentialRampToValueAtTime(nt.to * p, end)
      b.connect(filt)
      head = filt
    } else {
      const o = c.createOscillator()
      o.type = nt.wave
      o.frequency.setValueAtTime(nt.f * p, t0)
      if (nt.to) o.frequency.exponentialRampToValueAtTime(nt.to * p, end)
      src = o
      head = o
      if (nt.filter) {
        const filt = c.createBiquadFilter()
        filt.type = nt.filter
        filt.Q.value = nt.q ?? 1
        filt.frequency.value = Math.min(8000, nt.f * p * 4)
        o.connect(filt)
        head = filt
      }
    }
    head.connect(g).connect(dest)
    voices++
    src.onended = () => {
      voices--
    }
    src.start(t0)
    src.stop(end + 0.03)
  }
}

let noiseBuf: AudioBuffer | null = null
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}

/** A weapon's own sound for one moment of its life. */
export function playWeapon(weaponId: string, part: 'cast' | 'launch' | 'impact', opts: PlayOpts = {}) {
  playSound(weaponFx(weaponId)[part], opts)
}

export const sfx = {
  unlock() {
    audio()
  },
  cast() {
    tone(320, 0.18, 'triangle', 0.18, 900)
  },
  fizzle() {
    tone(220, 0.25, 'sawtooth', 0.08, 110)
  },
  hit() {
    noise(0.18, 0.35)
    tone(140, 0.2, 'square', 0.12, 60)
  },
  hurt() {
    noise(0.25, 0.45)
    tone(110, 0.3, 'sawtooth', 0.15, 50)
  },
  block() {
    tone(1200, 0.12, 'square', 0.1, 900)
    tone(1800, 0.2, 'triangle', 0.08, 1500, 0.03)
  },
  reflect() {
    tone(600, 0.12, 'square', 0.12, 1400)
    tone(1400, 0.15, 'square', 0.1, 2200, 0.08)
  },
  heal() {
    tone(523, 0.15, 'sine', 0.15)
    tone(784, 0.25, 'sine', 0.15, undefined, 0.1)
  },
  chicken() {
    for (let i = 0; i < 3; i++) tone(700 + i * 120, 0.08, 'square', 0.1, 1100, i * 0.1)
  },
  hazard() {
    tone(440, 0.3, 'sawtooth', 0.1, 330)
    tone(330, 0.4, 'sawtooth', 0.1, 220, 0.25)
  },
  countdown(final: boolean) {
    tone(final ? 880 : 440, final ? 0.4 : 0.15, 'sine', 0.2)
  },
  win() {
    ;[523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.18, undefined, i * 0.12))
  },
  lose() {
    ;[392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.1, undefined, i * 0.18))
  },
  splat() {
    noise(0.08, 0.25)
  },
  whoosh() {
    noise(0.22, 0.16)
    tone(520, 0.2, 'sine', 0.06, 180)
  },
  /** 🎁 A gift appears: a little sleigh-bell sparkle. */
  gift() {
    ;[1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.12, 'triangle', 0.08, undefined, i * 0.06))
  },
  zap() {
    tone(1500, 0.07, 'sawtooth', 0.05, 1100)
  },
}

export function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern)
}
