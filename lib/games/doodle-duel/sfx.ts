// Synthesised sound effects (Web Audio) — no audio files to host.

import { DUCK, Sound, TUNED_CUES, UI_CUES, UiCue, shouldDuck, weaponFx } from './weapon-fx'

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

// ── Music bus + ducking ───────────────────────────────────────────
// The arena music player connects to this gain instead of the speakers, so a
// big sound effect can briefly push the music down and let it breathe back up.
let musicGain: GainNode | null = null
const DUCK_ATTACK_S = 0.03
const DUCK_RELEASE_S = 0.25

/** Where the music player sends its output (created on first use). */
export function musicBus(c: AudioContext): AudioNode {
  if (!musicGain || musicGain.context !== c) {
    musicGain = c.createGain()
    musicGain.gain.value = 1
    musicGain.connect(c.destination)
  }
  return musicGain
}

/** Lower the music to DUCK.level for `ms`, then ease it back. Repeated calls extend the dip. */
export function duckMusic(ms: number = DUCK.ms) {
  const c = ctx
  const m = musicGain
  if (!c || !m || muted) return
  const t = c.currentTime
  const g = m.gain
  const cur = Math.max(0.0001, Math.min(1, g.value))
  g.cancelScheduledValues(t)
  g.setValueAtTime(cur, t)
  g.linearRampToValueAtTime(DUCK.level, t + DUCK_ATTACK_S)
  g.setValueAtTime(DUCK.level, t + Math.max(DUCK_ATTACK_S, ms / 1000))
  g.linearRampToValueAtTime(1, t + Math.max(DUCK_ATTACK_S, ms / 1000) + DUCK_RELEASE_S)
}

export interface PlayOpts {
  /** -1 (left) .. 1 (right). */
  pan?: number
  /** Extra gain multiplier (e.g. 0.5 for the opponent's own sounds). */
  vol?: number
  /** Random ±5% pitch so repeats don't sound identical (default on). */
  jitter?: boolean
  /** Push the music down while this plays (default: only for sounds louder than DUCK.threshold). */
  duck?: boolean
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
  if (opts.duck ?? shouldDuck(sound, gainMul)) duckMusic()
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

const TUNED = new Set<UiCue>(TUNED_CUES)

/** One of the game-moment cues from weapon-fx.ts (pitched ones stay in tune). */
export function playCue(cue: UiCue, opts: PlayOpts = {}) {
  playSound(UI_CUES[cue], { jitter: !TUNED.has(cue), ...opts })
}

export const sfx = {
  unlock() {
    audio()
  },
  cast() {
    playCue('cast')
  },
  fizzle() {
    playCue('fizzle')
  },
  hit() {
    playCue('hit')
  },
  hurt() {
    playCue('hurt')
  },
  block() {
    playCue('block')
  },
  reflect() {
    playCue('reflect')
  },
  perfectBlock() {
    playCue('perfectBlock')
  },
  heal() {
    playCue('heal')
  },
  chicken() {
    playCue('chicken')
  },
  hazard() {
    playCue('hazard', { duck: true })
  },
  countdown(final: boolean) {
    playCue(final ? 'countdownGo' : 'countdownTick')
  },
  win() {
    playCue('win', { duck: true })
  },
  lose() {
    playCue('lose', { duck: true })
  },
  draw() {
    playCue('draw', { duck: true })
  },
  splat() {
    playCue('splat')
  },
  whoosh() {
    playCue('whoosh')
  },
  /** 🎁 A gift appears: a little sleigh-bell sparkle. */
  gift() {
    playCue('gift')
  },
  zap() {
    playCue('zap')
  },
}

export function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern)
}
