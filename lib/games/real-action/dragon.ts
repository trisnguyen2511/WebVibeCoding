// Real Action, Đua Thuyền Rồng — two crews, two boats. Every swing of the arm is a stroke, but only a crew that strokes
// together flies: nobody calls the beat, they have to find it themselves. Alone in a boat: as even as a clock.
import { Swings, type CrewSays, type Hand } from './crew'
import type { Size } from './games'

export const RACE_M: readonly [number, number, number] = [55, 70, 85]
export const DRAGON_LIMIT_MS = 75000
/** All strokes of a crew within so much are one. */
export const SYNC_MS = 190
const KID = 1.45
/** Quicker than this only splashes. */
const LEAST_MS = 340
/** A full stroke takes so long; hurrying moves the arm, not the boat. */
const FULL_MS = 760
/** Alone: so much longer or shorter than the stroke before is still even. */
const EVEN = 0.2
/** At the edge of all that a good stroke is worth so much less. */
const LOOSE = 0.5
/** Metres a second more, for a good stroke and for a poor one. */
const GOOD = 1.95
const POOR = 0.62
/** How soon the water brakes, in seconds. */
const DRAG_S = 0.95
const STEP_MS = 10

export interface Rower extends Hand { side: 0 | 1 }
export interface Boat { m: number; v: number; /** Good strokes in a row, and when the last ones were. */ row: number; goodAt: number; poorAt: number; /** When it came in. */ ms: number | null }
const boat = (): Boat => ({ m: 0, v: 0, row: 0, goodAt: -Infinity, poorAt: -Infinity, ms: null })

export class Dragon {
  boats: [Boat, Boat] = [boat(), boat()]
  over = false
  /** The last stroke of everybody, by the TV's clock: for the picture. */
  stroked = new Map<string, number>()
  private at = 0
  private swings = new Swings()
  /** By the phones' clock: the last stroke, and how long after the one before. */
  private last = new Map<string, number>()
  private gaps = new Map<string, number>()
  /** Strokes that already made a good one. */
  private used = new Map<string, number>()
  constructor(readonly size: Size) {}
  get goal() { return RACE_M[this.size] }
  /** −1 … 1: how far the right boat is ahead. */
  get lead() { return (this.boats[1].m - this.boats[0].m) / this.goal }

  tick(ms: number, crew: readonly Rower[]) {
    if (this.over) return
    for (const r of this.swings.news(crew)) this.stroke(r, ms, crew.filter((q) => q.side === r.side && q.here))
    this.at = Math.max(this.at, ms - 300)
    for (; this.at + STEP_MS <= ms; this.at += STEP_MS) for (const b of this.boats) {
      b.v *= Math.exp(-STEP_MS / 1000 / DRAG_S)
      b.m = Math.min(this.goal, b.m + (b.v * STEP_MS) / 1000)
      if (b.m >= this.goal) b.ms ??= this.at + STEP_MS
    }
    if (this.boats.some((b) => b.ms !== null) || ms >= DRAGON_LIMIT_MS) this.over = true
  }

  private stroke(r: Rower, ms: number, mates: readonly Rower[]) {
    const before = this.last.get(r.id), gap = before === undefined ? Infinity : r.at - before, b = this.boats[r.side], easy = mates.some((m) => m.kid) ? KID : 1
    if (gap < LEAST_MS) return
    const was = this.gaps.get(r.id)
    this.last.set(r.id, r.at)
    this.gaps.set(r.id, gap)
    this.stroked.set(r.id, ms)
    const others = mates.filter((m) => m.id !== r.id)
    const full = Math.min(1, gap / FULL_MS) ** 1.5
    let good: boolean
    if (others.length) {
      good = others.every((m) => { const at = this.last.get(m.id) ?? -Infinity; return Math.abs(r.at - at) <= SYNC_MS * easy && this.used.get(m.id) !== at })
      // The first of a stroke cannot know yet whether the others follow.
      if (good) for (const m of mates) this.used.set(m.id, this.last.get(m.id) ?? 0)
      else if (before !== undefined && this.used.get(r.id) !== before) { b.row = 0; b.poorAt = ms }
      const off = Math.max(0, ...others.map((m) => Math.abs(r.at - (this.last.get(m.id) ?? 0)))) / (SYNC_MS * easy)
      b.v += (good ? GOOD * (1 - LOOSE * off) - (POOR * others.length) / mates.length : POOR / mates.length) * full
    } else {
      good = was !== undefined && Number.isFinite(was) && Math.abs(gap - was) <= was * EVEN * easy
      if (!good && Number.isFinite(gap)) { b.row = 0; b.poorAt = ms }
      b.v += (good ? GOOD * (1 - (LOOSE * Math.abs(gap - (was ?? gap))) / ((was ?? gap) * EVEN * easy)) : POOR) * full
    }
    if (good) { b.row++; b.goodAt = ms }
  }

  says(side: 0 | 1): CrewSays { return { mine: [], act: null, got: Math.floor(this.boats[side].m), bad: this.boats[side].row } }

  /** With people it follows their arm; among themselves bots have a beat of their own. */
  bot(r: Rower, crew: readonly Rower[], skill: number, ms: number): boolean {
    const mates = crew.filter((q) => q.side === r.side && q.id !== r.id && q.here), lead = mates.find((m) => !m.id.startsWith('bot-')), mine = this.last.get(r.id) ?? -Infinity
    if (ms - mine < LEAST_MS + 60) return false
    const wobble = Math.sin(Math.floor(ms / 900) * 7.3 + Number(r.id.slice(4)) * 2.1) * (1 - skill) * 150
    if (lead) {
      const at = this.last.get(lead.id), gap = this.gaps.get(lead.id)
      if (at === undefined || at <= mine - 120) return false
      // Along with the next one if the beat is known, or right after this one.
      return gap && Number.isFinite(gap) && gap < 2200 && mine > at - 200 ? ms >= at + gap + wobble : ms - at > 40 && ms - at < 220
    }
    const beat = 1020 - skill * 260, n = Math.floor((ms - wobble) / beat)
    return n > Math.floor((mine + 60) / beat) && ms - mine > beat * 0.6
  }
}
