// Gôn Quanh Phòng — who plays which hole and how many strokes it took. One phone: with friends it goes from hand to hand,
// everybody finishes the hole before passing it on.
import { MOST, Roll, STEP, starsFor, type Happening, type Hole } from './golf'
import { isDay } from './golf-day'
import { HOLES } from './golf-holes'
import type { Stroke } from './golf-solve'
import { PERSON_COLORS, tidyName } from './site'

/** Metres for one tile. */
export const SIZES = { ban: 0.045, san: 0.12, phong: 0.28 } as const
export type Size = keyof typeof SIZES
export const MOST_PLAYERS = 4
export interface Player { name: string; color: string; /** Strokes, hole by hole. */ scores: number[] }
/** `pass`: the phone goes to the next one; `demo`: the machine shows how, which counts for nothing. */
export type Stage = 'aim' | 'roll' | 'done' | 'pass' | 'demo' | 'end'
/** The machine takes aim this long, for everybody to see. */
const AIMING = 0.9
const ADMIRE = 1.6

/** Somebody else's ball, as heard from their phone. */
export interface Other { id: string; name: string; color: string; x: number; z: number; vx: number; vz: number; done: boolean }
const NOBODY: readonly Other[] = []

export class Round {
  at = 0
  turn = 0
  strokes = 0
  stage: Stage
  players: Player[]
  roll: Roll
  /** What happened since somebody last asked. */
  private news: Happening[] = []
  private owed = 0
  private plan: Stroke[] = []
  private pause = 0
  /** Steps waited for a mill to turn out of the way. */
  private held = 0
  private ears = new Set<() => void>()

  constructor(readonly holes: readonly Hole[], names: readonly string[], start = 0) {
    this.at = Math.max(0, Math.min(holes.length - 1, start))
    this.players = names.map((name, i) => ({ name, color: PERSON_COLORS[i], scores: [] }))
    this.roll = new Roll(this.hole)
    this.stage = this.together ? 'pass' : 'aim'
  }

  subscribe(f: () => void) {
    this.ears.add(f)
    return () => { this.ears.delete(f) }
  }
  protected changed() { this.ears.forEach((f) => f()) }

  get hole() { return this.holes[this.at] }
  get player() { return this.players[this.turn] }
  /** From hand to hand. */
  get together(): boolean { return this.players.length > 1 }
  /** The balls of friends with phones of their own. */
  get others(): readonly Other[] { return NOBODY }
  /** Still playing this hole, on phones of their own; null when this is no such round. */
  get waiting(): readonly string[] | null { return null }
  get last() { return this.at === this.holes.length - 1 }
  /** In the cup, or given up. */
  get made() { return this.roll.done || (this.stage === 'done' && this.strokes < MOST) }
  /** Seconds the picture is ahead of the last step. */
  get ahead() { return this.owed }
  hear(): Happening[] { return this.news.splice(0) }

  /** What the machine is about to do. */
  get planned(): { angle: number; power: number } | null {
    const [next] = this.plan
    return this.stage === 'demo' && next && !this.roll.moving ? { angle: next[0], power: next[1] } : null
  }

  /** The way in, shown from the tee; afterwards one starts there oneself. */
  demo(way: readonly Stroke[]) {
    // From the moment the machine counted from, or the mills would stand elsewhere.
    this.roll = new Roll(this.hole)
    this.owed = 0
    this.strokes = 0
    this.plan = [...way]
    this.held = 0
    this.pause = AIMING
    this.stage = 'demo'
    this.changed()
  }
  stopDemo() {
    if (this.stage !== 'demo') return
    this.plan = []
    this.again()
  }
  private advanceDemo(seconds: number) {
    const { roll } = this
    if (!roll.moving && this.pause > 0) {
      this.pause -= seconds
      return
    }
    if (roll.done || (!roll.moving && !this.plan.length)) return this.stopDemo()
    if (!roll.moving) {
      const [[angle, power, wait]] = this.plan
      const until = Math.round(wait / STEP)
      if (this.held < until) {
        this.owed += Math.min(0.1, seconds)
        for (; this.owed >= STEP && this.held < until; this.held++) {
          this.owed -= STEP
          roll.step()
        }
        return
      }
      this.held = this.owed = 0
      this.plan.shift()
      roll.hit(angle, power)
    }
    this.owed += Math.min(0.1, seconds)
    while (this.owed >= STEP && roll.moving) {
      this.owed -= STEP
      roll.step()
    }
    this.news.push(...roll.happened.splice(0))
    if (!roll.moving) {
      this.owed = 0
      this.pause = roll.done ? ADMIRE : AIMING
    }
  }

  ready() {
    if (this.stage !== 'pass') return
    this.stage = 'aim'
    this.changed()
  }

  hit(angle: number, power: number) {
    if (this.stage !== 'aim' || this.roll.moving) return
    this.strokes++
    this.stage = 'roll'
    this.roll.hit(angle, power)
    this.changed()
  }

  /** Real seconds; nothing moves while somebody reads the score. */
  advance(seconds: number) {
    if (this.stage === 'end') return
    if (this.stage === 'demo') return this.advanceDemo(seconds)
    this.owed += Math.min(0.1, seconds)
    while (this.owed >= STEP) {
      this.owed -= STEP
      this.roll.step()
      for (const h of this.roll.happened.splice(0)) {
        this.news.push(h)
        if (h === 'water') this.strokes++
        if (h === 'cup') this.finish(Math.min(MOST, this.strokes))
      }
      // Bumped by something while it lay there.
      if (this.stage === 'aim' && this.roll.moving) { this.stage = 'roll'; this.changed() }
      if (this.stage === 'roll' && !this.roll.moving) {
        if (this.strokes >= MOST) this.finish(MOST)
        else { this.stage = 'aim'; this.changed() }
      }
    }
  }

  protected finish(strokes: number) {
    this.strokes = strokes
    this.player.scores[this.at] = strokes
    this.stage = 'done'
    this.changed()
  }

  /** The same hole once more. */
  again() {
    this.fresh()
    this.stage = 'aim'
    this.changed()
  }

  next() {
    if (this.stage !== 'done') return
    if (this.turn < this.players.length - 1) this.turn++
    else if (this.last) {
      this.stage = 'end'
      return this.changed()
    } else {
      this.turn = 0
      this.at++
    }
    this.fresh()
    this.stage = this.together ? 'pass' : 'aim'
    this.changed()
  }

  protected fresh() {
    this.strokes = 0
    // The mill goes on turning.
    this.roll = new Roll(this.hole, this.roll.time)
  }

  total(p: Player) { return p.scores.reduce((n, s) => n + (s ?? 0), 0) }
  /** Against par, over the holes played. */
  against(p: Player) { return p.scores.reduce((n, s, i) => n + (s === undefined ? 0 : s - this.holes[i].par), 0) }
  /** The best first. */
  get table(): Player[] { return [...this.players].sort((a, b) => this.total(a) - this.total(b)) }
}

/** What one says about it. */
export function verdict(strokes: number, par: number, made = true): string {
  if (!made) return 'Hết gậy'
  if (strokes === 1) return 'Một gậy vào lỗ!'
  const d = strokes - par
  return d <= -2 ? `Xuất sắc, dưới chuẩn ${-d}` : d === -1 ? 'Dưới chuẩn 1 gậy!' : d === 0 ? 'Đúng chuẩn' : `Hơn chuẩn ${d} gậy`
}
export const signed = (n: number) => (n > 0 ? `+${n}` : n === 0 ? 'E' : `${n}`.replace('-', '−'))

// ── What this phone remembers ─────────────────────────────────

const BEST = 'wv-ar-gon-gay'
export type Best = Record<string, number>
export function loadBest(): Best {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BEST) ?? '{}')
    if (!raw || typeof raw !== 'object') return {}
    return Object.fromEntries(Object.entries(raw).filter(([id, n]) => (id.startsWith('own-') || isDay(id) || HOLES.some((h) => h.id === id)) && Number.isInteger(n) && n > 0 && n <= MOST))
  } catch { return {} }
}
/** A hole of one's own was drawn anew or thrown away. */
export function forgetBest(id: string) {
  const { [id]: _, ...rest } = loadBest()
  try { localStorage.setItem(BEST, JSON.stringify(rest)) } catch { /* private mode */ }
}
/** True when it is better than ever before. */
export function saveBest(id: string, strokes: number): boolean {
  const now = loadBest()
  if (strokes >= (now[id] ?? MOST + 1)) return false
  // Of the holes of the day only today's are kept.
  const kept = isDay(id) ? Object.fromEntries(Object.entries(now).filter(([k]) => !isDay(k) || k.slice(0, -1) === id.slice(0, -1))) : now
  try { localStorage.setItem(BEST, JSON.stringify({ ...kept, [id]: strokes })) } catch { /* private mode */ }
  return true
}
export const starsOf = (h: Hole, best: Best) => (best[h.id] ? starsFor(best[h.id], h.par) : 0)
/** The first hole of every course is open, the others once the one before has been played to the end. */
export const openHole = (holes: readonly Hole[], i: number, best: Best) => i === 0 || holes[i].id.startsWith('own-') || isDay(holes[i].id) || !!best[holes[i - 1].id]

export interface Taste { size: Size; names: string[] }
const TASTE = 'wv-ar-gon'
export function loadTaste(): Taste {
  try {
    const raw = JSON.parse(localStorage.getItem(TASTE) ?? 'null') as Partial<Taste> | null
    const names = Array.isArray(raw?.names) ? raw.names.filter((n): n is string => typeof n === 'string').slice(0, MOST_PLAYERS).map(tidyName) : []
    return { size: raw?.size && raw.size in SIZES ? raw.size : 'ban', names: names.length > 1 ? names : ['', ''] }
  } catch { return { size: 'ban', names: ['', ''] } }
}
export function saveTaste(t: Taste) { try { localStorage.setItem(TASTE, JSON.stringify(t)) } catch { /* private mode */ } }
