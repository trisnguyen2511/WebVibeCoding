// Synthesised sound effects (Web Audio) — no audio files to host.

import { NoiseColour, driveCurve, driveKey, envelopePoints, glideTime, impulseResponse, noiseSamples, soundVoices, voiceBudgetAllows } from './synth'
import { DUCK, Note, Sound, TUNED_CUES, UI_CUES, UiCue, shouldDuck, weaponFx } from './weapon-fx'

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
let reverbIn: AudioNode | null = null
let sfxVolume = 1
let voices = 0
const lastPlayed = new Map<Sound, number>()

/** 0..1 volume for sound effects (music has its own). */
export function setSfxVolume(v: number) {
  sfxVolume = Math.max(0, Math.min(1, v))
  if (master) master.gain.value = sfxVolume
}

/** How loud the shared room reverb comes back (per-note `space` sets how much is sent). */
const REVERB_RETURN = 0.5

export interface SfxBus {
  /** Where dry notes go: volume → compressor → speakers. */
  input: GainNode
  /** Shared room reverb (ConvolverNode with a generated impulse); returns into `input`. */
  reverb: AudioNode
}

/**
 * Every effect goes through one compressor + limiter so a big moment can't clip, plus one
 * short procedural room reverb that notes can send to (`space`). Works on any
 * BaseAudioContext so the offline checks render through the very same graph.
 */
export function buildBus(c: BaseAudioContext, volume = 1): SfxBus {
  // Glue compressor with a tight knee (the browser default 30 dB knee squashed every
  // transient from −44 dB up — hits lost their snap), then a fast safety limiter.
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -10
  comp.knee.value = 6
  comp.ratio.value = 4
  comp.attack.value = 0.003
  comp.release.value = 0.15
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -2
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.001
  limiter.release.value = 0.08
  const input = c.createGain()
  input.gain.value = volume
  input.connect(comp).connect(limiter).connect(c.destination)
  const [l, r] = impulseResponse(c.sampleRate)
  const ir = c.createBuffer(2, l.length, c.sampleRate)
  ir.getChannelData(0).set(l)
  ir.getChannelData(1).set(r)
  const conv = c.createConvolver()
  conv.buffer = ir
  const ret = c.createGain()
  ret.gain.value = REVERB_RETURN
  conv.connect(ret).connect(input)
  return { input, reverb: conv }
}

function bus(c: AudioContext): GainNode {
  if (!master) {
    const b = buildBus(c, sfxVolume)
    master = b.input
    reverbIn = b.reverb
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
  const cost = soundVoices(sound)
  if (!voiceBudgetAllows(voices, cost)) return
  lastPlayed.set(sound, now)
  const out = bus(c)
  const p = opts.jitter === false ? 1 : 0.95 + Math.random() * 0.1
  const gainMul = opts.vol ?? 1
  if (opts.duck ?? shouldDuck(sound, gainMul)) duckMusic()
  let dest: AudioNode = out
  let pan: StereoPannerNode | null = null
  if (opts.pan && typeof c.createStereoPanner === 'function') {
    pan = c.createStereoPanner()
    pan.pan.value = Math.max(-1, Math.min(1, opts.pan))
    pan.connect(out)
    dest = pan
  }
  voices += cost
  const ends = scheduleSound(c, sound, { dest, reverb: reverbIn, at: now, pitch: p, gain: gainMul, onNoteEnd: (n) => (voices -= n) })
  if (pan) {
    const pn = pan
    setTimeout(() => pn.disconnect(), (ends - now + 0.2) * 1000)
  }
}

export interface ScheduleOpts {
  dest: AudioNode
  /** Reverb send target (null = dry only). */
  reverb: AudioNode | null
  /** Context time the sound starts. */
  at: number
  /** Pitch multiplier (jitter). */
  pitch: number
  /** Gain multiplier. */
  gain: number
  /** Called once per note when its sources have ended, with the voices it used. */
  onNoteEnd?: (voices: number) => void
}

/** Schedules every note of a sound; returns the context time the last note ends. */
export function scheduleSound(c: BaseAudioContext, sound: Sound, o: ScheduleOpts): number {
  let last = o.at
  for (const nt of sound) last = Math.max(last, scheduleNote(c, nt, o))
  return last
}

const ramp = (prm: AudioParam, kind: 'exp' | 'lin', v: number, t: number) => {
  if (kind === 'exp') prm.exponentialRampToValueAtTime(Math.max(0.0001, v), t)
  else prm.linearRampToValueAtTime(v, t)
}

/**
 * One note: source(s) → [filter] → [drive] → envelope gain → out (+ reverb send).
 * Sources: an oscillator (or 2–3 detuned ones for `unison`) or a looped noise
 * buffer; optional LFO on detune (`vibrato`) and FM modulator on frequency (`fm`).
 * Everything is stopped at the note's end and disconnected when it has ended.
 */
function scheduleNote(c: BaseAudioContext, nt: Note, o: ScheduleOpts): number {
  const p = o.pitch
  const t0 = o.at + (nt.at ?? 0)
  const end = t0 + nt.dur
  const stopAt = end + 0.03
  const nodes: AudioNode[] = []
  const sources: AudioScheduledSourceNode[] = []
  const slide = nt.slide ?? 'exp'
  const tg = t0 + glideTime(nt)

  // Envelope.
  const g = c.createGain()
  nodes.push(g)
  const peak = Math.max(0.0002, nt.vol * o.gain)
  for (const pt of envelopePoints(nt)) {
    const v = pt.v * peak
    if (pt.kind === 'set') g.gain.setValueAtTime(pt.v === 0 ? 0 : Math.max(0.0001, v), t0 + pt.t)
    else ramp(g.gain, pt.kind, pt.kind === 'exp' ? Math.max(0.0001, v) : v, t0 + pt.t)
  }

  // Source(s) + the param the vibrato LFO wiggles.
  let head: AudioNode
  const detunes: AudioParam[] = []
  const freqs: AudioParam[] = []
  let noiseSrc: AudioBufferSourceNode | null = null
  if (nt.wave === 'noise') {
    const b = c.createBufferSource()
    noiseSrc = b
    b.buffer = noiseBuffer(c, nt.noise ?? 'white')
    b.loop = true
    const filt = c.createBiquadFilter()
    filt.type = nt.filter ?? 'bandpass'
    filt.Q.value = nt.q ?? 1
    filt.frequency.setValueAtTime(nt.f * p, t0)
    if (nt.to) ramp(filt.frequency, slide, nt.to * p, tg)
    b.connect(filt)
    sources.push(b)
    nodes.push(b, filt)
    detunes.push(filt.detune)
    head = filt
  } else {
    const count = nt.unison?.voices ?? 1
    const mix = c.createGain()
    mix.gain.value = 1 / count
    nodes.push(mix)
    for (let i = 0; i < count; i++) {
      const osc = c.createOscillator()
      osc.type = nt.wave
      osc.frequency.setValueAtTime(nt.f * p, t0)
      if (nt.to) ramp(osc.frequency, slide, nt.to * p, tg)
      if (count > 1 && nt.unison) osc.detune.value = (i - (count - 1) / 2) * (2 / (count - 1)) * nt.unison.cents
      osc.connect(mix)
      sources.push(osc)
      nodes.push(osc)
      detunes.push(osc.detune)
      freqs.push(osc.frequency)
    }
    head = mix
    if (nt.fm) {
      const modF = nt.f * nt.fm.ratio * p
      const mod = c.createOscillator()
      mod.frequency.setValueAtTime(modF, t0)
      if (nt.to) ramp(mod.frequency, slide, nt.to * nt.fm.ratio * p, tg)
      const depth = c.createGain()
      depth.gain.setValueAtTime(nt.fm.index * modF, t0)
      const endF = (nt.to ?? nt.f) * nt.fm.ratio * p
      depth.gain.linearRampToValueAtTime((nt.fm.to ?? nt.fm.index) * endF, end)
      mod.connect(depth)
      for (const f of freqs) depth.connect(f)
      sources.push(mod)
      nodes.push(mod, depth)
    }
    if (nt.filter) {
      const filt = c.createBiquadFilter()
      filt.type = nt.filter
      filt.Q.value = nt.q ?? 1
      if (nt.ff !== undefined) {
        filt.frequency.setValueAtTime(nt.ff * p, t0)
        if (nt.fto !== undefined) filt.frequency.exponentialRampToValueAtTime(nt.fto * p, end)
      } else {
        filt.frequency.value = Math.min(8000, nt.f * p * 4)
      }
      head.connect(filt)
      nodes.push(filt)
      head = filt
    }
  }

  if (nt.vibrato) {
    const lfo = c.createOscillator()
    lfo.frequency.value = nt.vibrato.rate
    const amt = c.createGain()
    amt.gain.value = nt.vibrato.depth
    lfo.connect(amt)
    for (const d of detunes) amt.connect(d)
    sources.push(lfo)
    nodes.push(lfo, amt)
  }

  if (nt.drive) {
    const sh = c.createWaveShaper()
    sh.curve = curveFor(nt.drive)
    sh.oversample = '2x'
    head.connect(sh)
    nodes.push(sh)
    head = sh
  }

  head.connect(g).connect(o.dest)
  if (nt.space && o.reverb) {
    const send = c.createGain()
    send.gain.value = nt.space
    g.connect(send).connect(o.reverb)
    nodes.push(send)
  }

  const used = sources.length
  sources[0].onended = () => {
    for (const nd of nodes) nd.disconnect()
    o.onNoteEnd?.(used)
  }
  sources.forEach((s, i) => {
    // Noise starts somewhere random in its loop so two hits never share a waveform.
    if (s === noiseSrc) noiseSrc.start(t0, Math.random() * 0.5)
    else s.start(t0)
    // The first source's onended cleans up, so it stops last.
    s.stop(i === 0 ? stopAt + 0.005 : stopAt)
  })
  return end
}

const curves = new Map<number, Float32Array<ArrayBuffer>>()
function curveFor(drive: number): Float32Array<ArrayBuffer> {
  const k = driveKey(drive)
  let cv = curves.get(k)
  if (!cv) {
    cv = driveCurve(k)
    curves.set(k, cv)
  }
  return cv
}

let noiseCtx: BaseAudioContext | null = null
const noiseBufs = new Map<NoiseColour, AudioBuffer>()
function noiseBuffer(c: BaseAudioContext, colour: NoiseColour): AudioBuffer {
  if (noiseCtx !== c) {
    noiseBufs.clear()
    noiseCtx = c
  }
  let b = noiseBufs.get(colour)
  if (!b) {
    b = c.createBuffer(1, c.sampleRate, c.sampleRate)
    b.getChannelData(0).set(noiseSamples(colour, c.sampleRate))
    noiseBufs.set(colour, b)
  }
  return b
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
