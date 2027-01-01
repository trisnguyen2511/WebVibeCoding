// Pháo Hoa Quanh Phòng — rockets, what they burst into, and a show that plays by itself. One unit is how high a rocket
// goes; x to the right of the sheet, z towards its bottom edge. The sparks fly by formula, in the picture (see the
// scene): here it is only said how each of them leaves the middle.

/** Metres from the floor to where they burst. */
export const SIZES = { ban: 0.5, phong: 1.7, troi: 9 } as const
export type Size = keyof typeof SIZES
export const KINDS = [
  { id: 'cuc', icon: '🌼', name: 'Hoa cúc' },
  { id: 'lieu', icon: '🌴', name: 'Liễu rủ' },
  { id: 'vong', icon: '🪐', name: 'Sao Thổ' },
  { id: 'tim', icon: '💜', name: 'Trái tim' },
  { id: 'no', icon: '✨', name: 'Lách tách' },
  { id: 'chu', icon: '🔤', name: 'Lời chúc' },
] as const
export type Kind = (typeof KINDS)[number]['id']
export const COLORS = ['#FF5A5F', '#FFB020', '#FFE66D', '#4ADE80', '#38BDF8', '#A78BFA', '#F472B6', '#F8FAFC'] as const
/** Seconds from the ground to the burst. */
export const RISE = 1.05
/** In the air at once, of one's own and of everybody's; more would only be noise. */
export const MOST_UP = 14
export const MOST_ALL = 26
/** From the middle to the outermost spark. */
export const REACH = 0.3
export const MESSAGE_MAX = 40
/** Longest word that is still easy to read up there. */
const LINE = 8

export interface Rocket { id: number; kind: Kind; x: number; z: number; /** Height of its burst. */ y: number; color: number; second: number; at: number; word?: string; /** A friend's. */ theirs?: boolean }
export type Flash = { what: 'up' | 'burst'; rocket: Rocket }

/** A spark: which way and how far it goes (1 = REACH), seconds it glows, how long after the burst it starts, colour. */
export interface Spark { to: readonly [number, number, number]; life: number; late: number; color: number; size: number; /** How heavy. */ fall: number }

export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** Evenly all around. */
const ball = (n: number, i: number, rnd: () => number): [number, number, number] => {
  const y = 1 - ((i + 0.5) / n) * 2
  const r = Math.sqrt(1 - y * y)
  const a = i * 2.399963 + rnd() * 0.25
  return [Math.cos(a) * r, y, Math.sin(a) * r]
}

/** `dots`: for a word, where its ink is: x and y, -1..1 along its longer side. Words, hearts and rings look at the player. */
export function sparksOf({ kind, color, second }: Pick<Rocket, 'kind' | 'color' | 'second'>, rnd: () => number, dots: readonly (readonly [number, number])[] = []): Spark[] {
  const out: Spark[] = []
  /** Several behind each other on the same way look like a trail. */
  const trail = (to: Spark['to'], n: number, gap: number, s: Omit<Spark, 'to' | 'late'>) => { for (let i = 0; i < n; i++) out.push({ ...s, to, late: i * gap, size: s.size * (1 - (i / n) * 0.65) }) }
  if (kind === 'cuc') {
    for (let i = 0; i < 120; i++) trail(ball(120, i, rnd).map((v) => v * (0.9 + rnd() * 0.14)) as unknown as Spark['to'], 4, 0.035, { life: 1.5 + rnd() * 0.4, color, size: 1, fall: 0.1 })
    for (let i = 0; i < 50; i++) out.push({ to: ball(50, i, rnd).map((v) => v * 0.45) as unknown as Spark['to'], life: 1.3 + rnd() * 0.3, late: 0, color: second, size: 1, fall: 0.1 })
  } else if (kind === 'lieu') {
    for (let i = 0; i < 70; i++) {
      const [x, y, z] = ball(70, i, rnd)
      trail([x * 0.85, y * 0.7 + 0.25, z * 0.85], 9, 0.05, { life: 2.3 + rnd() * 0.7, color: 2, size: 0.85, fall: 0.34 })
    }
  } else if (kind === 'vong') {
    for (let i = 0; i < 70; i++) out.push({ to: ball(70, i, rnd).map((v) => v * 0.5) as unknown as Spark['to'], life: 1.5 + rnd() * 0.3, late: 0, color, size: 1.1, fall: 0.06 })
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * 2 * Math.PI
      trail([Math.cos(a), Math.cos(a) * 0.3 + Math.sin(a) * 0.34, Math.sin(a) * 0.7], 3, 0.045, { life: 1.9, color: second, size: 0.95, fall: 0.06 })
    }
  } else if (kind === 'tim') {
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * 2 * Math.PI
      const p: Spark['to'] = [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16, (rnd() - 0.5) * 0.05]
      trail(p, 3, 0.045, { life: 2, color: color === 7 ? 0 : color, size: 1, fall: 0.05 })
      if (i % 3 === 0) out.push({ to: [p[0] * 0.55, p[1] * 0.55, p[2]], life: 1.7, late: 0, color: second, size: 0.8, fall: 0.05 })
    }
  } else if (kind === 'no') {
    for (let i = 0; i < 46; i++) {
      const p = ball(46, i, rnd)
      out.push({ to: p, life: 0.95, late: 0, color, size: 1, fall: 0.06 })
      // Each bursts once more at the end of its way.
      for (let k = 0; k < 5; k++) { const q = ball(5, k, rnd); out.push({ to: [p[0] + q[0] * 0.28, p[1] + q[1] * 0.28, p[2] + q[2] * 0.28], life: 0.45 + rnd() * 0.3, late: 0.75 + rnd() * 0.3, color: second, size: 0.8, fall: 0.03 }) }
    }
  } else {
    for (const [x, y] of dots) out.push({ to: [x * 1.6, y * 1.6, (rnd() - 0.5) * 0.04], life: 2.7 + rnd() * 0.5, late: rnd() * 0.06, color, size: 0.85, fall: 0.015 })
    for (let i = 0; i < 40; i++) out.push({ to: ball(40, i, rnd).map((v) => v * 1.5) as unknown as Spark['to'], life: 0.8, late: 0, color: second, size: 0.7, fall: 0.1 })
  }
  return out
}

export const tidyMessage = (raw: unknown) => (typeof raw === 'string' ? Array.from(raw.replace(/\s+/g, ' ').trimStart()).slice(0, MESSAGE_MAX).join('') : '')
/** One rocket each: short words share one, and one too long for the sky is cut. */
export function wordsOf(message: string): string[] {
  const out: string[] = []
  for (const word of tidyMessage(message).trim().toUpperCase().split(' ').filter(Boolean)) {
    const letters = Array.from(word)
    const last = out[out.length - 1]
    if (last && Array.from(last).length + 1 + letters.length <= LINE) out[out.length - 1] = `${last} ${word}`
    else for (let i = 0; i < letters.length; i += LINE + 2) out.push(letters.slice(i, i + LINE + 2).join(''))
  }
  return out
}

/** Seconds until the next word: by then the one before has gone out. */
const WORD_TAKES = 3.1

interface Cue { at: number; kind: Kind; x: number; z: number; y?: number; word?: string }
/** Just under half a minute, so that it fits in one film: a quiet beginning, the message in the middle, everything at once
 * at the end. The longer the message, the shorter the beginning. */
export function showOf(message: string, seed = 1): Cue[] {
  const rnd = dice(seed)
  const plain = KINDS.map((k) => k.id).filter((k) => k !== 'chu')
  const any = () => plain[Math.floor(rnd() * plain.length)]
  const cues: Cue[] = []
  const words = wordsOf(message)
  const until = Math.max(2.6, Math.min(10.5, 19.6 - words.length * WORD_TAKES))
  let t = 0.2
  for (let i = 0; i < 3 || t < until * 0.45; i++, t += 0.9) cues.push({ at: t, kind: plain[i % plain.length], x: (i % 2 ? 1 : -1) * (0.08 + rnd() * 0.18), z: -0.1 - rnd() * 0.3 })
  for (let i = 0; t < until; i++, t += 1.3) for (const side of [-1, 1]) cues.push({ at: t, kind: i % 2 ? 'cuc' : any(), x: side * (0.2 + (i % 5) * 0.05), z: -0.15 - (i % 5) * 0.04 })
  t += 0.4
  for (const word of words) {
    cues.push({ at: t, kind: 'chu', x: 0, z: -0.35, y: 1.05, word })
    for (const side of [-1, 1]) cues.push({ at: t + 1.3, kind: 'no', x: side * 0.38, z: -0.3, y: 0.66 })
    t += WORD_TAKES
  }
  for (let i = 0; i < 16; i++, t += 0.24) cues.push({ at: t, kind: i % 4 === 3 ? 'lieu' : any(), x: -0.6 + rnd() * 1.2, z: -0.7 + rnd() * 0.7, y: 0.75 + rnd() * 0.45 })
  cues.push({ at: t + 0.9, kind: 'tim', x: 0, z: -0.3, y: 1.1 })
  for (const x of [-0.45, 0, 0.45]) cues.push({ at: t + 1.5, kind: 'lieu', x, z: -0.5, y: 1.2 })
  return cues.sort((a, b) => a.at - b.at)
}

/** The sky over this room. */
export class Sky {
  time = 0
  up: Rocket[] = []
  /** Burst so far, and how many of them were one's own. */
  count = 0
  mine = 0
  /** Told of every rocket of one's own. */
  onLaunch: ((r: Rocket) => void) | null = null
  /** Seconds into the show. */
  show: number | null = null
  private cues: Cue[] = []
  private ids = 0
  private nextWord = 0
  private done: Flash[] = []
  private rnd: () => number
  private ears = new Set<() => void>()

  constructor(public message: string, seed = Date.now()) { this.rnd = dice(seed) }
  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  /** An empty sky, as one comes in. */
  clear() {
    this.up = []
    this.done = []
    this.count = 0
    this.play(false)
  }
  private changed() { this.ears.forEach((f) => f()) }

  /** False: too many in the air already. */
  launch(kind: Kind, x: number, z: number, o: { y?: number; word?: string } = {}): boolean {
    if (this.up.length >= MOST_ALL || this.up.filter((r) => !r.theirs).length >= MOST_UP) return false
    const color = Math.floor(this.rnd() * COLORS.length)
    const words = kind === 'chu' && o.word === undefined ? wordsOf(this.message) : []
    const word = kind === 'chu' ? o.word ?? words[this.nextWord++ % Math.max(1, words.length)] ?? '2027' : undefined
    const rocket: Rocket = { id: ++this.ids, kind, x, z, y: o.y ?? 0.88 + this.rnd() * 0.26, color, second: (color + 1 + Math.floor(this.rnd() * (COLORS.length - 1))) % COLORS.length, at: this.time, word }
    this.up.push(rocket)
    this.done.push({ what: 'up', rocket })
    this.onLaunch?.(rocket)
    return true
  }
  /** One that a friend has launched. */
  join(r: Omit<Rocket, 'id' | 'at' | 'theirs'>) {
    if (this.up.length >= MOST_ALL) return
    const rocket: Rocket = { ...r, id: ++this.ids, at: this.time, theirs: true }
    this.up.push(rocket)
    this.done.push({ what: 'up', rocket })
  }
  /** Plays the show from its beginning, or ends it. It stands at `from`, its far side where `yaw` looks (0: away from the
   * bottom edge of the sheet). */
  play(on: boolean, { x, z, yaw } = { x: 0, z: 0, yaw: 0 }) {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
    this.cues = on ? showOf(this.message, Math.floor(this.rnd() * 1e9)).map((q) => ({ ...q, x: x + q.x * c - q.z * s, z: z + q.x * s + q.z * c })) : []
    this.show = on ? 0 : null
    this.changed()
  }
  get long() { return this.cues.length ? this.cues[this.cues.length - 1].at + RISE + 2.3 : 0 }

  advance(dt: number): Flash[] {
    this.time += dt
    if (this.show !== null) {
      const from = this.show
      this.show += dt
      for (const c of this.cues) if (c.at >= from && c.at < this.show) this.launch(c.kind, c.x, c.z, { y: c.y, word: c.word })
      if (this.show > this.long) { this.show = null; this.cues = []; this.changed() }
    }
    const burst = this.up.filter((r) => this.time - r.at >= RISE)
    if (burst.length) {
      this.up = this.up.filter((r) => !burst.includes(r))
      for (const rocket of burst) { this.count++; if (!rocket.theirs) this.mine++; this.done.push({ what: 'burst', rocket }) }
      this.changed()
    }
    return this.done.splice(0)
  }
}

const MESSAGE = 'wv-ar-phao-hoa-loi'
const COUNT = 'wv-ar-phao-hoa'
export const loadMessage = () => { try { return tidyMessage(localStorage.getItem(MESSAGE)) } catch { return '' } }
export const saveMessage = (m: string) => { try { localStorage.setItem(MESSAGE, m) } catch { /* only until the page is closed */ } }
export const loadCount = () => { try { return Math.max(0, Math.floor(Number(localStorage.getItem(COUNT))) || 0) } catch { return 0 } }
export const addCount = (n: number) => { if (n > 0) try { localStorage.setItem(COUNT, String(loadCount() + n)) } catch { /* as above */ } }
