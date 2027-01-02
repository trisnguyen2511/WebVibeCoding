// Real Action, Diễn Đi Đoán Nào — one phone shows a word, and whoever holds it acts it without a sound. The others see four
// words on their phones and take one each. Alone, a Mochi describes on the TV what it would do.
import { dice } from './birds'
import type { Crew, CrewSays, Hand, Stars } from './crew'
import type { Size } from './games'
import { WORDS, type Word } from './words'

const LEVELS: readonly { ms: number; each: number; /** So many of the three others are of the same kind. */ alike: number; three: number; two: number }[] = [
  { ms: 90000, each: 30000, alike: 1, three: 6, two: 3.6 },
  { ms: 100000, each: 25000, alike: 2, three: 6.5, two: 4 },
  { ms: 110000, each: 20000, alike: 3, three: 7.5, two: 4.4 },
]
const FIRST_MS = 1200
/** First somebody acts, then there is something to choose. */
export const LOOK_MS = 2600
/** What it was; longer after wrong guesses, so that guessing blindly does not pay. */
const SHOW_MS = 2400
const WRONG_MS = 5000
const SKIP_MS = 1600
export const SKIP = 4

export interface Riddle { n: number; actor: string | null; word: Word; options: readonly Word[]; answer: number; at: number; ends: number }
/** What a phone is told. */
export interface MimeSays { n: number; actor: string | null; /** So many seconds, and the words to choose from are there. */ open: boolean; options: { icon: string; name: string }[]; answer: number; act: string; /** Over: that was it. */ shown: boolean; taken: Record<string, number> }

/** A choice and the riddle it is for, in one number. */
export const packPick = (n: number, pick: number) => (n + 1) * 10 + pick
export const readPick = (code: number) => ({ n: Math.floor(code / 10) - 1, pick: code % 10 })

export class Mime implements Crew {
  now: Riddle | null = null
  /** Words, with a part of one where only some had it right. */
  right = 0
  words = 0
  missed = 0
  /** Who has chosen what. */
  taken = new Map<string, number>()
  /** When this one was over, and how well it went. */
  shown: { at: number; share: number; skipped: boolean; until: number } | null = null
  over = false
  private n = 0
  private turn = 0
  private deck: { kind: number; i: number }[] = []
  private rnd: () => number
  constructor(readonly seed: number, readonly size: Size) {
    this.rnd = dice(seed * 877 + size * 31 + 9)
    this.deck = this.mix(WORDS.flatMap((all, kind) => all.map((_, i) => ({ kind, i }))))
  }
  get ms() { return LEVELS[this.size].ms }
  get cost() { return -Math.round(this.right * 10) }
  get stars(): Stars { const { three, two } = LEVELS[this.size]; return this.right >= three ? 3 : this.right >= two ? 2 : 1 }
  private mix<T>(all: readonly T[]): T[] { return all.map((v) => ({ v, at: this.rnd() })).sort((a, b) => a.at - b.at).map((q) => q.v) }

  private deal(ms: number, hands: readonly Hand[]) {
    const people = hands.filter((h) => h.here && !h.id.startsWith('bot-')), { each, alike } = LEVELS[this.size], { kind, i } = this.deck[this.n % this.deck.length]
    const actor = people.length > 1 ? people[this.turn++ % people.length].id : null, word = WORDS[kind][i]
    const near = this.mix(WORDS[kind].filter((w) => w !== word)).slice(0, alike), far = this.mix(WORDS.filter((_, k) => k !== kind).map((all) => all[Math.floor(this.rnd() * all.length)])).slice(0, 3 - alike)
    const options = this.mix([word, ...near, ...far])
    this.now = { n: this.n++, actor, word, options, answer: options.indexOf(word), at: ms, ends: ms + each }
    this.taken.clear()
    this.shown = null
  }
  private end(ms: number, guessers: readonly Hand[], skipped: boolean) {
    if (!this.now) return
    const good = guessers.filter((h) => this.taken.get(h.id) === this.now?.answer).length, share = skipped || !guessers.length ? 0 : good / guessers.length
    this.right += share
    if (share > 0) this.words++; else if (!skipped) this.missed++
    this.shown = { at: ms, share, skipped, until: ms + (skipped ? SKIP_MS : SHOW_MS + (1 - share) * WRONG_MS) }
  }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    if (!this.now) { if (ms >= FIRST_MS) this.deal(ms, hands); return }
    const { now } = this, here = hands.filter((h) => h.here), guessers = here.filter((h) => h.id !== now.actor)
    if (this.shown) {
      if (ms < this.shown.until) return
      if (ms >= this.ms) { this.over = true; return }
      return this.deal(ms, hands)
    }
    // Who acts has left: another one, and nothing is lost.
    if (now.actor && !here.some((h) => h.id === now.actor)) return this.deal(ms, hands)
    for (const h of here) {
      const { n, pick } = readPick(h.code ?? 0)
      if (n !== now.n) continue
      if (pick === SKIP && (h.id === now.actor || !now.actor)) return this.end(ms, guessers, true)
      if (h.id !== now.actor && pick < SKIP && ms >= now.at + LOOK_MS && !this.taken.has(h.id)) this.taken.set(h.id, pick)
    }
    if ((guessers.length > 0 && guessers.every((h) => this.taken.has(h.id))) || ms >= now.ends || ms >= this.ms) this.end(ms, guessers, false)
  }

  says(ms: number): CrewSays {
    const { now, shown } = this
    return {
      mine: [], act: null, got: Math.floor(this.right * 10) / 10, bad: this.missed,
      mime: now && { n: now.n, actor: now.actor, open: ms >= now.at + LOOK_MS, options: now.options.map(({ icon, name }) => ({ icon, name })), answer: now.answer, act: now.word.act, shown: !!shown, taken: Object.fromEntries(Array.from(this.taken)) },
    }
  }

  bot(id: string, skill: number, ms: number) {
    const { now } = this, quiet = { x: 0, swing: false }
    if (!now || this.shown || id === now.actor) return quiet
    const luck = dice(this.seed + now.n * 71 + id.charCodeAt(id.length - 1) * 977), late = luck() * 4000 + (1 - skill) * 3000, knows = luck() < 0.5 + skill * 0.5
    return ms < now.at + LOOK_MS + 1200 + late ? quiet : { ...quiet, code: packPick(now.n, knows ? now.answer : Math.floor(luck() * 4)) }
  }
}
