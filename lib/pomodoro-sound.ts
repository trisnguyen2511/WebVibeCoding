/** Background sound and chimes of the Pomodoro timer, made with Web Audio: no files, no network. */
export type AmbientKind = 'rain' | 'brown' | 'white' | 'tick'
export type SoundKind = AmbientKind | 'off'
export type ChimeKind = 'focus' | 'break'

export interface SoundSettings {
  kind: SoundKind
  /** 0–100. */
  volume: number
  /** Keep playing through breaks. */
  onBreak: boolean
  /** Ring when a session ends. */
  chime: boolean
}

export const AMBIENT_KINDS: AmbientKind[] = ['rain', 'brown', 'white', 'tick']
export const DEFAULT_SOUND: SoundSettings = { kind: 'off', volume: 60, onBreak: false, chime: true }

export function restoreSound(raw: unknown): SoundSettings {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_SOUND
  const r = raw as Record<string, unknown>
  return {
    kind: AMBIENT_KINDS.find((k) => k === r.kind) ?? 'off',
    volume: typeof r.volume === 'number' && Number.isFinite(r.volume) ? Math.min(100, Math.max(0, Math.round(r.volume))) : DEFAULT_SOUND.volume,
    onBreak: r.onBreak === true,
    chime: r.chime !== false,
  }
}

/** Length of each loop. The tick is two seconds: tick, tock. */
export const LOOP_SECONDS: Record<AmbientKind, number> = { rain: 8, brown: 6, white: 4, tick: 2 }
/** How loud each loop plays at full volume: white noise is far harsher than a rumble at the same level. */
const LEVEL: Record<AmbientKind, number> = { rain: 0.55, brown: 0.8, white: 0.16, tick: 0.5 }

/** Slider position to gain: ears hear loudness on a curve, so the slider is squared. */
export const gainFor = (kind: AmbientKind, volume: number): number => LEVEL[kind] * (Math.min(100, Math.max(0, volume)) / 100) ** 2

type Random = () => number

/** Blends the samples past the end into the start, so the loop comes round without a click. */
function closeLoop(long: Float32Array, out: Float32Array): void {
  const n = out.length
  const fade = long.length - n
  for (let i = 0; i < n; i++) out[i] = long[i]
  for (let i = 0; i < fade; i++) {
    const t = i / fade
    out[i] = long[i] * t + long[n + i] * (1 - t)
  }
}

function scaleTo(out: Float32Array, peak: number): void {
  let max = 0
  for (let i = 0; i < out.length; i++) max = Math.max(max, Math.abs(out[i]))
  if (max === 0) return
  const k = peak / max
  for (let i = 0; i < out.length; i++) out[i] *= k
}

function white(out: Float32Array, random: Random): void {
  for (let i = 0; i < out.length; i++) out[i] = random() * 2 - 1
}

/** A slow random walk: deep and soft, like a far-off waterfall. */
function brown(out: Float32Array, rate: number, random: Random): void {
  const long = new Float32Array(out.length + Math.floor(rate / 4))
  let last = 0
  for (let i = 0; i < long.length; i++) {
    last = (last + 0.02 * (random() * 2 - 1)) / 1.02
    long[i] = last
  }
  closeLoop(long, out)
  scaleTo(out, 0.9)
}

/** Steady hiss of rain with single drops on top and a slow swell, as if the wind moved it. */
function rain(out: Float32Array, rate: number, random: Random): void {
  const long = new Float32Array(out.length + Math.floor(rate / 4))
  // Pink noise (Paul Kellet's filter), then the rumble taken out.
  let b0 = 0, b1 = 0, b2 = 0, low = 0
  for (let i = 0; i < long.length; i++) {
    const w = random() * 2 - 1
    b0 = 0.99765 * b0 + w * 0.099046
    b1 = 0.963 * b1 + w * 0.2965164
    b2 = 0.57 * b2 + w * 1.0526913
    const pink = (b0 + b1 + b2 + w * 0.1848) * 0.2
    low += 0.02 * (pink - low)
    long[i] = pink - low
  }
  // Drops: short bursts that die away within a few milliseconds, most of them faint.
  const drops = Math.floor((long.length / rate) * 55)
  for (let d = 0; d < drops; d++) {
    const at = Math.floor(random() * long.length)
    const loud = 0.5 * random() ** 3
    const decay = rate * (0.002 + 0.006 * random())
    const length = Math.min(long.length - at, Math.floor(decay * 6))
    let soft = 0
    for (let i = 0; i < length; i++) {
      soft += 0.35 * ((random() * 2 - 1) - soft)
      long[at + i] += soft * loud * Math.exp(-i / decay)
    }
  }
  closeLoop(long, out)
  // Two whole swells over the loop, so the end meets the start.
  for (let i = 0; i < out.length; i++) out[i] *= 1 - 0.14 * Math.sin((4 * Math.PI * i) / out.length)
  scaleTo(out, 0.9)
}

/** A clock: tick on the first second, a slightly lower tock on the next. */
function tick(out: Float32Array, rate: number, random: Random): void {
  out.fill(0)
  const beat = Math.floor(out.length / 2)
  ;[2100, 1650].forEach((pitch, n) => {
    const length = Math.min(beat, Math.floor(rate * 0.06))
    for (let i = 0; i < length; i++) {
      const t = i / rate
      const click = i < rate * 0.002 ? (random() * 2 - 1) * 0.4 : 0
      out[n * beat + i] = (Math.sin(2 * Math.PI * pitch * t) * 0.8 + click) * Math.exp(-t / 0.009)
    }
  })
  scaleTo(out, 0.9)
}

/** Fills one channel of a loop. `random` gives numbers in [0, 1). */
export function fillSound(kind: AmbientKind, out: Float32Array, rate: number, random: Random = Math.random): void {
  if (kind === 'white') white(out, random)
  else if (kind === 'brown') brown(out, rate, random)
  else if (kind === 'rain') rain(out, rate, random)
  else tick(out, rate, random)
}

export interface ChimeNote { pitch: number; at: number; length: number }

/** End of focus: three notes going up, time to rest. End of a break: two notes going down, back to work. */
export const chimeNotes = (kind: ChimeKind): ChimeNote[] =>
  (kind === 'focus'
    ? [{ pitch: 523.25, at: 0, length: 0.9 }, { pitch: 659.25, at: 0.22, length: 0.9 }, { pitch: 783.99, at: 0.44, length: 1.4 }]
    : [{ pitch: 783.99, at: 0, length: 0.7 }, { pitch: 587.33, at: 0.3, length: 1.2 }])

const FADE = 0.35

interface Voice { kind: AmbientKind; source: AudioBufferSourceNode; volume: GainNode; fade: GainNode }
interface Plan { at: number; chime: boolean; notes: OscillatorNode[] }

/**
 * One AudioContext for the page. Nothing sounds before `unlock()` has been
 * called from a tap or key press: browsers refuse it, and so should a timer.
 */
export class PomodoroAudio {
  private ctx: AudioContext | null = null
  private voice: Voice | null = null
  private plan: Plan | null = null
  private buffers = new Map<AmbientKind, AudioBuffer>()
  /** Called when the context starts or stops running (first tap, phone locked, tab back in front). */
  onChange: (() => void) | null = null

  /** True once sound can play. Call from a tap or key press. */
  unlock(): boolean {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.ctx.onstatechange = () => this.onChange?.()
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined)
      return true
    } catch {
      return false // no Web Audio
    }
  }

  get unlocked(): boolean { return this.ctx !== null }

  /** After the tab was in the background or the phone locked. Never opens a context by itself. */
  wake(): void {
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => undefined)
  }

  private buffer(ctx: AudioContext, kind: AmbientKind): AudioBuffer {
    let buffer = this.buffers.get(kind)
    if (!buffer) {
      const length = Math.floor(ctx.sampleRate * LOOP_SECONDS[kind])
      // The clock is the same in both ears; noise is wider when each ear gets its own.
      buffer = ctx.createBuffer(kind === 'tick' ? 1 : 2, length, ctx.sampleRate)
      for (let c = 0; c < buffer.numberOfChannels; c++) fillSound(kind, buffer.getChannelData(c), ctx.sampleRate)
      this.buffers.set(kind, buffer)
    }
    return buffer
  }

  /** Starts the loop, or only changes its volume when it is already the one playing. */
  play(kind: AmbientKind, volume: number): void {
    const ctx = this.ctx
    if (!ctx) return
    try {
      if (this.voice?.kind === kind) { this.setVolume(volume); return }
      this.silence()
      const source = ctx.createBufferSource()
      source.buffer = this.buffer(ctx, kind)
      source.loop = true
      const level = ctx.createGain()
      const fade = ctx.createGain()
      level.gain.value = gainFor(kind, volume)
      fade.gain.setValueAtTime(0, ctx.currentTime)
      fade.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE)
      source.connect(level).connect(fade).connect(ctx.destination)
      source.start()
      this.voice = { kind, source, volume: level, fade }
    } catch { /* the context was closed under us */ }
  }

  setVolume(volume: number): void {
    if (!this.ctx || !this.voice) return
    this.voice.volume.gain.setTargetAtTime(gainFor(this.voice.kind, volume), this.ctx.currentTime, 0.05)
  }

  get playing(): AmbientKind | null { return this.voice?.kind ?? null }

  /** Fades the loop out and lets go of it. */
  silence(): void {
    const { ctx, voice } = this
    if (!ctx || !voice) return
    this.voice = null
    try {
      const now = ctx.currentTime
      voice.fade.gain.cancelScheduledValues(now)
      voice.fade.gain.setTargetAtTime(0, now, FADE / 4)
      voice.source.stop(now + FADE * 2)
      voice.source.onended = () => { voice.source.disconnect(); voice.volume.disconnect(); voice.fade.disconnect() }
    } catch { /* already stopped */ }
  }

  private ring(ctx: AudioContext, kind: ChimeKind, at: number): OscillatorNode[] {
    return chimeNotes(kind).map((note) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const from = at + note.at
      osc.type = 'sine'
      osc.frequency.value = note.pitch
      gain.gain.setValueAtTime(0, from)
      gain.gain.linearRampToValueAtTime(0.22, from + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0005, from + note.length)
      osc.connect(gain).connect(ctx.destination)
      osc.start(from)
      osc.stop(from + note.length + 0.05)
      osc.onended = () => { osc.disconnect(); gain.disconnect() }
      return osc
    })
  }

  /**
   * Books the end of the running session on the audio clock, which keeps time
   * in a background tab where page timers are slowed down: the chime rings and
   * the loop fades at the right second even if the page notices late.
   */
  planEnd(seconds: number, chime: ChimeKind | null, fadeLoop: boolean): void {
    this.cancelPlan()
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running' || seconds <= 0) return
    try {
      const at = ctx.currentTime + seconds
      this.plan = { at, chime: chime !== null, notes: chime ? this.ring(ctx, chime, at) : [] }
      if (fadeLoop && this.voice) {
        this.voice.fade.gain.setValueAtTime(1, at)
        this.voice.fade.gain.linearRampToValueAtTime(0, at + FADE * 2)
      }
    } catch { /* the context was closed under us */ }
  }

  /** Takes back what `planEnd` booked; a chime that already started rings out. */
  cancelPlan(): void {
    const { ctx, plan, voice } = this
    this.plan = null
    if (!ctx) return
    try {
      const now = ctx.currentTime
      if (plan && plan.at > now) for (const osc of plan.notes) { osc.onended = null; osc.stop(); osc.disconnect() }
      if (voice) {
        voice.fade.gain.cancelScheduledValues(now)
        voice.fade.gain.setTargetAtTime(1, now, FADE / 4)
      }
    } catch { /* already stopped */ }
  }

  /** The session ended: ring now, unless the booked chime has just done so. */
  ringEnd(kind: ChimeKind): void {
    const ctx = this.ctx
    if (!ctx) return
    this.wake()
    const rang = this.plan !== null && this.plan.chime && ctx.currentTime >= this.plan.at - 0.3
    if (rang) { this.plan = null; return }
    this.cancelPlan()
    try { this.ring(ctx, kind, ctx.currentTime + 0.03) } catch { /* the context was closed under us */ }
  }

  /** Rings at once, for trying the sound. */
  chime(kind: ChimeKind): void {
    if (!this.ctx) return
    try { this.ring(this.ctx, kind, this.ctx.currentTime + 0.03) } catch { /* the context was closed under us */ }
  }

  /** Leaving the page: stop everything and give the audio device back. */
  close(): void {
    this.cancelPlan()
    this.silence()
    const ctx = this.ctx
    this.ctx = null
    this.voice = null
    this.onChange = null
    this.buffers.clear()
    if (ctx) ctx.onstatechange = null
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined)
  }
}
