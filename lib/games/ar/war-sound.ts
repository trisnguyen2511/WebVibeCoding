// Chiến Tranh Trên Bàn — sounds made on the spot, no files. Silent until `wake` was called from inside a tap.
const KEY = 'wv-ar-chien-tranh-tieng'
let ctx: AudioContext | null = null
let hiss: AudioBuffer | null = null
let on = true
let minding = false
const last = new Map<string, number>()

export type Sound = 'clash' | 'fall' | 'shoot' | 'boom' | 'stone' | 'buy' | 'no' | 'tick' | 'start' | 'win' | 'lose' | 'blast' | 'horn' | 'plane' | 'age' | 'flag'

export function soundOn(): boolean {
  try { on = localStorage.getItem(KEY) !== '0' } catch { /* private mode */ }
  return on
}
export function setSound(next: boolean) {
  on = next
  try { localStorage.setItem(KEY, next ? '1' : '0') } catch { /* private mode */ }
}
export function wake() {
  soundOn()
  if (typeof AudioContext === 'undefined') return
  ctx ??= new AudioContext()
  void ctx.resume().catch(() => undefined)
  if (minding) return
  minding = true
  // A phone call or a look at another app silences it, and some phones leave it so until they are touched again.
  const back = () => { if (ctx && ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => undefined) }
  document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend().catch(() => undefined); else back() })
  document.addEventListener('pointerdown', back, { capture: true, passive: true })
}

/** For games with sounds of their own; nothing happens while it is silent. */
export function withSound(f: (c: AudioContext) => void) {
  if (on && ctx?.state === 'running') f(ctx)
}

/** Where every sound leaves: the loudspeaker, and the film if one is being made. */
let mouth: GainNode | null = null
export function outOf(c: AudioContext): AudioNode {
  if (!mouth || mouth.context !== c) {
    mouth = c.createGain()
    mouth.connect(c.destination)
  }
  return mouth
}
/** The game's sounds, to put under a film. `end` takes the ear away again. */
export function listen(): { track: MediaStreamTrack; end: () => void } | null {
  if (!ctx || typeof ctx.createMediaStreamDestination !== 'function') return null
  const ear = ctx.createMediaStreamDestination()
  const from = outOf(ctx)
  from.connect(ear)
  const [track] = ear.stream.getAudioTracks()
  return track ? { track, end: () => { from.disconnect(ear); track.stop() } } : null
}

export function tone(c: AudioContext, type: OscillatorType, from: number, to: number, at: number, long: number, loud: number, out: AudioNode = outOf(c)) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + long)
  g.gain.setValueAtTime(loud, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + long)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + long)
}
/** One second of hiss. */
export function hissOf(c: AudioContext): AudioBuffer {
  if (!hiss) {
    hiss = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return hiss
}
function noise(c: AudioContext, low: number, at: number, long: number, loud: number) {
  const s = c.createBufferSource()
  const f = c.createBiquadFilter()
  const g = c.createGain()
  s.buffer = hissOf(c)
  f.type = 'bandpass'
  f.frequency.value = low
  g.gain.setValueAtTime(loud, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + long)
  s.connect(f).connect(g).connect(outOf(c))
  s.start(at, Math.random() * 0.5, long)
}

/** A whole crowd clashes at once: the same sound again within `rest` seconds is left out. */
const REST: Partial<Record<Sound, number>> = { clash: 0.09, fall: 0.1, stone: 0.12, horn: 3, blast: 0.08, boom: 0.06 }

export function play(s: Sound) {
  const c = ctx
  if (!on || !c || c.state !== 'running') return
  const t = c.currentTime
  if (t - (last.get(s) ?? -1) < (REST[s] ?? 0.03)) return
  last.set(s, t)
  if (s === 'clash') {
    tone(c, 'triangle', 1500 + Math.random() * 900, 900, t, 0.07, 0.05)
    noise(c, 3800, t, 0.05, 0.05)
  } else if (s === 'fall') tone(c, 'sawtooth', 260 + Math.random() * 80, 70, t, 0.22, 0.05)
  else if (s === 'shoot') {
    tone(c, 'square', 220, 90, t, 0.1, 0.06)
    noise(c, 1800, t, 0.16, 0.12)
  } else if (s === 'boom') {
    tone(c, 'sine', 130, 40, t, 0.3, 0.3)
    noise(c, 420, t, 0.25, 0.25)
  } else if (s === 'stone') noise(c, 300, t, 0.3, 0.2)
  else if (s === 'buy') [880, 1320].forEach((f, i) => tone(c, 'sine', f, f, t + i * 0.07, 0.12, 0.1))
  else if (s === 'no') tone(c, 'square', 160, 120, t, 0.14, 0.05)
  else if (s === 'tick') tone(c, 'sine', 520, 520, t, 0.12, 0.15)
  else if (s === 'start') [392, 523, 659].forEach((f, i) => tone(c, 'sawtooth', f, f, t + i * 0.12, 0.3, 0.07))
  else if (s === 'blast') {
    tone(c, 'sine', 100, 28, t, 0.55, 0.45)
    noise(c, 260, t, 0.5, 0.4)
  } else if (s === 'horn') {
    tone(c, 'sawtooth', 233, 233, t, 0.55, 0.09)
    tone(c, 'sawtooth', 311, 311, t + 0.28, 0.7, 0.09)
  } else if (s === 'plane') {
    tone(c, 'sawtooth', 150, 240, t, 1.1, 0.07)
    tone(c, 'sawtooth', 240, 90, t + 1.1, 1.3, 0.08)
  } else if (s === 'age') [262, 330, 392, 523, 784].forEach((f, i) => tone(c, 'triangle', f, f, t + i * 0.09, 0.5, 0.13))
  else if (s === 'flag') [587, 880].forEach((f, i) => tone(c, 'triangle', f, f, t + i * 0.1, 0.25, 0.1))
  else if (s === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(c, 'triangle', f, f, t + i * 0.14, 0.4, 0.16))
  else [392, 330, 262].forEach((f, i) => tone(c, 'triangle', f, f * 0.97, t + i * 0.22, 0.45, 0.14))
}
