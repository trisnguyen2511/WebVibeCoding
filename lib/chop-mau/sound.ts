// Chộp Màu — a few synthesised blips. No files to load, nothing to cache.

let ctx: AudioContext | null = null

/** Browsers keep audio locked until a finger touches the page: call this from any tap. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
  }
}

function tone(freq: number, ms: number, opts: { type?: OscillatorType; gain?: number; to?: number; at?: number } = {}) {
  if (!ctx || ctx.state !== 'running') return
  const t0 = ctx.currentTime + (opts.at ?? 0) / 1000
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = opts.type ?? 'sine'
  osc.frequency.setValueAtTime(freq, t0)
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + ms / 1000)
  g.gain.setValueAtTime(opts.gain ?? 0.18, t0)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000)
  osc.connect(g).connect(ctx.destination)
  osc.start(t0)
  osc.stop(t0 + ms / 1000 + 0.02)
}

/** One note per colour, so a table of phones sounds like a tune and not like an alarm. */
const SCALE = [523, 587, 659, 698, 784, 880, 988, 1047]

export const sounds = {
  tap: (color: number, double: boolean) => {
    tone(SCALE[color % SCALE.length], 110, { type: 'triangle', gain: 0.22, to: SCALE[color % SCALE.length] * 1.5 })
    if (double) tone(SCALE[color % SCALE.length] * 2, 140, { type: 'triangle', gain: 0.16, at: 70 })
  },
  miss: () => tone(140, 120, { type: 'square', gain: 0.07, to: 90 }),
  tick: () => tone(660, 90, { type: 'square', gain: 0.08 }),
  go: () => {
    tone(784, 120, { type: 'square', gain: 0.1 })
    tone(1175, 260, { type: 'square', gain: 0.1, at: 110 })
  },
  hurry: () => tone(990, 60, { type: 'square', gain: 0.05 }),
  end: () => {
    tone(880, 180, { type: 'sawtooth', gain: 0.12 })
    tone(660, 180, { type: 'sawtooth', gain: 0.12, at: 170 })
    tone(440, 420, { type: 'sawtooth', gain: 0.12, at: 340 })
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 220, { type: 'triangle', gain: 0.16, at: i * 110 })),
}

export const buzz = (ms: number) => {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* not every browser has it */
  }
}
