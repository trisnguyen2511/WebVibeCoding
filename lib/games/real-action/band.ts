// Real Action, Ban Nhạc — one tune for the whole crew: every note belongs to somebody, and who sleeps leaves a hole in it.
// Long notes are for everybody at once. What nobody has the time for the TV plays itself.
import { dice } from './birds'
import { Lag, NEWS_MS, Swings, type Crew, type CrewSays, type Hand, type Stars } from './crew'
import type { Size } from './games'

/** Old tunes that belong to everybody: half tones above C, and how many beats. */
export const TUNES: readonly { name: string; notes: readonly (readonly [number, number])[] }[] = [
  { name: 'Kìa con bướm vàng', notes: [[0, 1], [2, 1], [4, 1], [0, 1], [0, 1], [2, 1], [4, 1], [0, 1], [4, 1], [5, 1], [7, 2], [4, 1], [5, 1], [7, 2], [7, 0.5], [9, 0.5], [7, 0.5], [5, 0.5], [4, 1], [0, 1], [7, 0.5], [9, 0.5], [7, 0.5], [5, 0.5], [4, 1], [0, 1], [0, 1], [-5, 1], [0, 2], [0, 1], [-5, 1], [0, 2]] },
  { name: 'Ngôi sao lấp lánh', notes: [[0, 1], [0, 1], [7, 1], [7, 1], [9, 1], [9, 1], [7, 2], [5, 1], [5, 1], [4, 1], [4, 1], [2, 1], [2, 1], [0, 2], [7, 1], [7, 1], [5, 1], [5, 1], [4, 1], [4, 1], [2, 2], [0, 1], [0, 1], [7, 1], [7, 1], [9, 1], [9, 1], [7, 2], [5, 1], [5, 1], [4, 1], [4, 1], [2, 1], [2, 1], [0, 2]] },
  { name: 'Bài ca niềm vui', notes: [[4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 1], [0, 1], [2, 1], [4, 1], [4, 1.5], [2, 0.5], [2, 2], [4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 1], [0, 1], [2, 1], [4, 1], [2, 1.5], [0, 0.5], [0, 2]] },
  { name: 'Chuông ngân vang', notes: [[4, 1], [4, 1], [4, 2], [4, 1], [4, 1], [4, 2], [4, 1], [7, 1], [0, 1.5], [2, 0.5], [4, 4], [5, 1], [5, 1], [5, 1.5], [5, 0.5], [5, 1], [4, 1], [4, 1], [4, 0.5], [4, 0.5], [7, 1], [7, 1], [5, 1], [2, 1], [0, 4]] },
]
/** `gap`: nobody gets two notes closer to each other than that. */
const LEVELS: readonly { beat: number; gap: number }[] = [{ beat: 680, gap: 1250 }, { beat: 570, gap: 1000 }, { beat: 480, gap: 760 }]
const THREE = 0.78
const TWO = 0.5
const FIRST_MS = 3000
/** So long before it is played a note is to be seen. */
export const BAND_LEAD_MS = 2400
const NEAR_MS = 210
const FINE_MS = 105
const KID = 1.4
const OK = 0.7
/** A wave of the arm with no note near it. */
const STRAY = 0.35

export interface BandNote { n: number; pitch: number; beats: number; due: number; /** Nobody: the TV plays it. */ who: string[]; got: Record<string, 'fine' | 'ok'>; done: boolean }
/** Something to be heard. */
export interface Heard { n: number; id: string | null; pitch: number; beats: number; at: number; fine: boolean }

export class Band implements Crew {
  /** The two tunes of this evening. */
  readonly tunes: readonly [number, number]
  readonly end: number
  /** When the second one begins. */
  second = 0
  readonly beat: number
  /** On their way, or just over. */
  notes: BandNote[] = []
  heard: Heard[] = []
  /** When somebody let one pass. */
  missed: { id: string; at: number }[] = []
  hits = 0
  row = 0
  longest = 0
  strays = 0
  over = false
  private all: { pitch: number; beats: number; due: number }[] = []
  private next = 0
  private worth = 0
  private parts = 0
  private said = 0
  private last = new Map<string, number>()
  private had = new Map<string, number>()
  private lags = new Map<string, Lag>()
  private swings = new Swings()
  private rnd: () => number
  constructor(private seed: number, readonly size: Size) {
    this.rnd = dice(seed * 1187 + size * 71 + 5)
    const a = Math.floor(this.rnd() * TUNES.length), b = (a + 1 + Math.floor(this.rnd() * (TUNES.length - 1))) % TUNES.length
    this.tunes = [a, b]
    this.beat = LEVELS[size].beat
    let at = FIRST_MS
    this.tunes.forEach((t, i) => { if (i) { at += this.beat * 3; this.second = at } for (const [pitch, beats] of TUNES[t].notes) { this.all.push({ pitch, beats, due: at }); at += beats * this.beat } })
    this.end = at + 900
  }
  get score() { return this.parts ? Math.max(0, Math.min(1, (this.worth - this.strays * STRAY) / this.parts)) : 0 }
  get cost() { return -Math.round(this.score * 100) }
  get stars(): Stars { return this.score >= THREE ? 3 : this.score >= TWO ? 2 : 1 }
  tuneAt(ms: number) { return TUNES[this.tunes[this.second && ms > this.second - this.beat * 2 ? 1 : 0]].name }
  private lag(id: string) { let l = this.lags.get(id); if (!l) this.lags.set(id, l = new Lag()); return l }

  /** Whose note it is: everybody's when it is long, or whoever has had the fewest and the time. */
  private share(beats: number, due: number, here: readonly Hand[]) {
    const { gap } = LEVELS[this.size], free = here.filter((h) => due - (this.last.get(h.id) ?? -Infinity) >= gap * (h.kid ? KID : 1))
    // Shortly before a long one all arms rest, or somebody would miss it.
    const soon = this.all.find((q) => q.due > due && q.beats >= 2)
    if (!free.length || (beats < 2 && soon && soon.due - due < gap * (here.some((h) => h.kid) ? KID : 1))) return []
    const who = beats >= 2 && free.length === here.length ? free : [free.map((h) => ({ h, at: (this.had.get(h.id) ?? 0) + this.rnd() * 0.9 })).sort((a, b) => a.at - b.at)[0].h]
    for (const h of who) { this.last.set(h.id, due); this.had.set(h.id, (this.had.get(h.id) ?? 0) + 1) }
    return who.map((h) => h.id)
  }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const here = hands.filter((h) => h.here), easy = (id: string) => (hands.find((h) => h.id === id)?.kid ? KID : 1)
    for (; this.next < this.all.length && this.all[this.next].due - BAND_LEAD_MS <= ms; this.next++) { const q = this.all[this.next]; this.notes.push({ n: this.next, ...q, who: this.share(q.beats, q.due, here), got: {}, done: false }) }
    for (const h of this.swings.news(hands)) {
      const late = this.lag(h.id).ms, off = (q: BandNote) => h.at - q.due - late
      const note = this.notes.filter((q) => q.who.includes(h.id) && !q.got[h.id] && Math.abs(off(q)) < NEAR_MS * easy(h.id)).sort((a, b) => Math.abs(off(a)) - Math.abs(off(b)))[0]
      // Right after a good one the arm comes back; that is no second try.
      if (!note) { if (!this.notes.some((q) => q.got[h.id] && h.at - q.due < 480) && h.at > FIRST_MS - 1500) { this.strays++; this.row = 0 } continue }
      const fine = Math.abs(off(note)) < FINE_MS * easy(h.id)
      this.lag(h.id).add(h.at - note.due)
      note.got[h.id] = fine ? 'fine' : 'ok'
      this.hits++
      this.worth += fine ? 1 : OK
      this.row++
      this.longest = Math.max(this.longest, this.row)
      this.say(h.id, note, ms, fine)
    }
    for (const q of this.notes) {
      if (q.done || ms < q.due) continue
      if (!q.who.length) { q.done = true; this.say(null, q, ms, false); continue }
      const room = Math.max(...q.who.map((id) => NEAR_MS * easy(id) + this.lag(id).ms))
      if (!q.who.every((id) => q.got[id]) && ms < q.due + room + NEWS_MS * 0.4) continue
      q.done = true
      this.parts += q.who.length
      for (const id of q.who) if (!q.got[id]) { this.row = 0; this.missed = [...this.missed.slice(-5), { id, at: ms }] }
    }
    this.notes = this.notes.filter((q) => !q.done || ms < q.due + 900)
    if (ms >= this.end) this.over = true
  }
  private say(id: string | null, { pitch, beats }: BandNote, at: number, fine: boolean) { this.heard = [...this.heard.slice(-11), { n: ++this.said, id, pitch, beats, at, fine }] }

  says(ms: number): CrewSays { return { mine: Array.from(new Set(this.notes.filter((q) => q.due - ms < 420 && !q.done).flatMap((q) => q.who.filter((id) => !q.got[id])))), act: null, got: this.hits, bad: this.strays } }

  bot(id: string, skill: number, ms: number) {
    const q = this.notes.find((a) => !a.done && a.who.includes(id) && !a.got[id]), luck = q ? dice(this.seed + q.n * 97 + (Number(id.slice(4)) || 0) * 13) : null
    return { x: 0, swing: !!q && !!luck && luck() > (1 - skill) * 0.3 && ms >= q.due + 50 + (luck() - 0.5) * (1 - skill * 0.8) * 420 && ms < q.due + 200 }
  }
}
