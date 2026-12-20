// Plays the procedural arena themes (music.ts) through Web Audio with a
// small look-ahead scheduler, so timing stays tight even if React is busy.

import { ArenaId } from './arenas'
import { MusicTheme, NoteEvent, OscillatorKind, THEMES, barNotes, midiToHz, stepSeconds } from './music'
import { isMuted, musicBus, sharedAudio } from './sfx'

// Big sound effects push the music down for a moment (sfx.playSound does it on its own).
export { duckMusic } from './sfx'

const LOOKAHEAD_S = 0.35
const TICK_MS = 90
const MASTER = 0.11

const VOICE_GAIN: Record<NoteEvent['voice'], number> = {
  lead: 0.32,
  bass: 0.55,
  pad: 0.09,
  kick: 0.9,
  snare: 0.35,
  hat: 0.12,
}

export class MusicPlayer {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  /** Lead echo: send → delay ⇄ feedback → master. */
  private echoIn: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  private timer: number | null = null
  private theme: MusicTheme = THEMES.rooftop
  private seed = 1
  private bar = 0
  private nextBarAt = 0
  private intensity = 0.25

  get playing(): boolean {
    return this.timer !== null
  }

  start(arena: ArenaId, seed: number) {
    this.stop(0)
    const ctx = sharedAudio()
    if (!ctx) return
    this.ctx = ctx
    this.theme = THEMES[arena]
    this.seed = seed >>> 0
    this.bar = 0
    this.master = ctx.createGain()
    this.master.gain.setValueAtTime(0.0001, ctx.currentTime)
    this.master.gain.exponentialRampToValueAtTime(MASTER, ctx.currentTime + 1.5)
    this.master.connect(musicBus(ctx))
    this.echoIn = null
    const tb = this.theme.timbre
    if (tb.echo > 0) {
      const delay = ctx.createDelay(2)
      delay.delayTime.value = stepSeconds(this.theme) * tb.echoSteps
      const fb = ctx.createGain()
      fb.gain.value = Math.min(0.45, tb.echo)
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      tone.frequency.value = 2200
      const send = ctx.createGain()
      send.gain.value = Math.min(0.45, tb.echo)
      send.connect(delay)
      delay.connect(tone).connect(fb).connect(delay)
      tone.connect(this.master)
      this.echoIn = send
    }
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.3)
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
      const d = this.noiseBuf.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    }
    this.nextBarAt = ctx.currentTime + 0.1
    this.timer = window.setInterval(() => this.tick(), TICK_MS)
    this.tick()
  }

  setIntensity(x: number) {
    this.intensity = Math.max(0, Math.min(1, x))
  }

  /** Fade out over `fadeS` seconds and stop scheduling. */
  stop(fadeS = 0.6) {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    const ctx = this.ctx
    const m = this.master
    if (ctx && m) {
      const t = ctx.currentTime
      m.gain.cancelScheduledValues(t)
      m.gain.setValueAtTime(Math.max(0.0001, m.gain.value), t)
      m.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, fadeS))
      window.setTimeout(() => m.disconnect(), (fadeS + 0.1) * 1000)
    }
    this.master = null
    this.echoIn = null
  }

  private tick() {
    const ctx = this.ctx
    if (!ctx || !this.master) return
    if (isMuted()) {
      this.stop(0.2)
      return
    }
    // Tab was hidden and we fell behind: skip ahead instead of a burst of notes.
    if (this.nextBarAt < ctx.currentTime - 0.05) this.nextBarAt = ctx.currentTime + 0.05
    const step = stepSeconds(this.theme)
    while (this.nextBarAt < ctx.currentTime + LOOKAHEAD_S) {
      for (const n of barNotes(this.theme, this.bar, this.intensity, this.seed)) {
        const swing = n.step % 2 === 1 ? this.theme.swing * step : 0
        this.play(n, this.nextBarAt + n.step * step + swing, n.dur * step)
      }
      this.bar++
      this.nextBarAt += step * 16
    }
  }

  private play(n: NoteEvent, t: number, dur: number) {
    const ctx = this.ctx
    const out = this.master
    if (!ctx || !out) return
    const g = ctx.createGain()
    const vol = VOICE_GAIN[n.voice] * n.vel
    g.connect(out)
    switch (n.voice) {
      case 'kick': {
        const o = ctx.createOscillator()
        const tb = this.theme.timbre
        o.type = 'sine'
        o.frequency.setValueAtTime(tb.kickHz, t)
        o.frequency.exponentialRampToValueAtTime(Math.max(30, tb.kickHz * 0.3), t + 0.14)
        env(g, t, vol, 0.005, 0.2)
        o.connect(g)
        o.start(t)
        o.stop(t + 0.25)
        break
      }
      case 'snare':
      case 'hat': {
        if (!this.noiseBuf) return
        const tb = this.theme.timbre
        const src = ctx.createBufferSource()
        src.buffer = this.noiseBuf
        const f = ctx.createBiquadFilter()
        f.type = n.voice === 'hat' ? 'highpass' : 'bandpass'
        f.frequency.value = n.voice === 'hat' ? 7000 : tb.snareHz
        const len = n.voice === 'hat' ? tb.hatLen : 0.14
        env(g, t, vol, 0.002, len)
        src.connect(f).connect(g)
        src.start(t)
        src.stop(t + len + 0.05)
        break
      }
      case 'lead': {
        const tb = this.theme.timbre
        const hz = midiToHz(n.midi)
        const len = Math.min(dur, tb.leadRelease)
        const f = ctx.createBiquadFilter()
        f.type = 'lowpass'
        f.frequency.value = tb.leadCutoff
        f.connect(g)
        if (this.echoIn) g.connect(this.echoIn)
        env(g, t, vol * waveTrim(this.theme.lead) * (tb.layer > 0 && tb.layer < 1.1 ? 0.75 : 1), tb.leadAttack, len)
        const oscs: OscillatorNode[] = []
        const o = ctx.createOscillator()
        o.type = this.theme.lead
        o.frequency.setValueAtTime(hz, t)
        o.connect(f)
        oscs.push(o)
        if (tb.layer > 0) {
          // A detuned twin (chorus) or a quiet overtone (bell / marimba).
          const o2 = ctx.createOscillator()
          o2.type = tb.layer < 1.1 ? this.theme.lead : 'sine'
          o2.frequency.setValueAtTime(hz * tb.layer, t)
          const g2 = ctx.createGain()
          g2.gain.value = tb.layer < 1.1 ? 0.6 : 0.3
          o2.connect(g2).connect(f)
          oscs.push(o2)
        }
        if (tb.vibrato > 0) {
          // Delayed vibrato, like a player leaning into a held note.
          const lfo = ctx.createOscillator()
          lfo.frequency.value = 5.5
          const depth = ctx.createGain()
          depth.gain.setValueAtTime(0, t)
          depth.gain.linearRampToValueAtTime(hz * (Math.pow(2, tb.vibrato / 1200) - 1), t + Math.min(0.25, len))
          lfo.connect(depth)
          for (const x of oscs) depth.connect(x.frequency)
          lfo.start(t)
          lfo.stop(t + len + 0.1)
        }
        for (const x of oscs) {
          x.start(t)
          x.stop(t + len + 0.1)
        }
        break
      }
      default: {
        const tb = this.theme.timbre
        const o = ctx.createOscillator()
        o.type = n.voice === 'bass' ? this.theme.bass : tb.pad
        o.frequency.setValueAtTime(midiToHz(n.midi), t)
        const f = ctx.createBiquadFilter()
        f.type = 'lowpass'
        f.frequency.value = n.voice === 'pad' ? tb.padCutoff : 600
        const attack = n.voice === 'pad' ? 0.4 : 0.01
        const len = n.voice === 'pad' ? dur : Math.min(dur, 0.6)
        env(g, t, n.voice === 'pad' ? vol * waveTrim(tb.pad) : vol, attack, len)
        o.connect(f).connect(g)
        o.start(t)
        o.stop(t + len + 0.1)
      }
    }
  }
}

/** Buzzy waves carry more energy than sine/triangle at the same gain — even them out. */
function waveTrim(w: OscillatorKind): number {
  return w === 'sawtooth' ? 0.6 : w === 'square' ? 0.7 : 1
}

function env(g: GainNode, t: number, vol: number, attack: number, len: number) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.02, len))
}
