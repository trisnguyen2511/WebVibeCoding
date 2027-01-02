// Real Action, Phi Thuyền Hô Hào — everybody has a lever on the ship, but what to do with it stands on somebody else's
// phone. So they have to shout. Nobody there to shout: the order stands on the TV.
import { dice } from './birds'
import { Swings, type Crew, type CrewSays, type Hand, type Stars } from './crew'
import type { Size } from './games'

export type Knob = 'vung' | 'vung3' | 'trai' | 'phai'
export const KNOBS: Record<Knob, string> = { vung: 'Vung tay 1 cái', vung3: 'Vung tay 3 cái', trai: 'Nghiêng trái', phai: 'Nghiêng phải' }
/** `from`: on whose phone it stands; null: on the TV. */
export interface Order { n: number; to: string; from: string | null; act: Knob; at: number; ends: number }
export type News = { id: string; at: number; what: 'done' | 'late' | 'wrong' }

const LEVELS: readonly { ms: number; long: number; three: number; two: number }[] = [
  { ms: 50000, long: 8500, three: 11, two: 6 },
  { ms: 55000, long: 7000, three: 12.5, two: 7 },
  { ms: 60000, long: 5600, three: 14, two: 8 },
]
const FIRST_MS = 1500
/** A breath between two orders. */
const REST_MS = 700
const HOLD_MS = 450
const LEAN = 0.5
/** Leaning the wrong way for so long is no accident any more. */
const WRONG_MS = 550
/** A wrong move jams the lever: trying everything in turn does not pay. */
export const JAM_MS = 1500
/** The next order waits for a quiet hand. */
const CALM_MS = 450
const COST = 0.5
const KID = 1.4
const SWINGS = { vung: 1, vung3: 3, trai: 0, phai: 0 } as const

interface Lever { swings: number; way: -1 | 0 | 1; since: number; free: number; /** Until then the lever is jammed. */ jam: number; /** Latest swing. */ swung: number; last: Knob | null }

export class Ship implements Crew {
  orders: Order[] = []
  done = 0
  late = 0
  wrong = 0
  /** Orders a head, the bad ones taken off. */
  far = 0
  news: News[] = []
  over = false
  private n = 0
  private swings = new Swings()
  private levers = new Map<string, Lever>()
  private rnd: () => number
  constructor(readonly seed: number, readonly size: Size) { this.rnd = dice(seed * 733 + size * 29 + 7) }
  get ms() { return LEVELS[this.size].ms }
  get goal() { return LEVELS[this.size].three }
  get cost() { return -Math.round(Math.max(0, this.far) * 10) }
  get stars(): Stars { const { three, two } = LEVELS[this.size]; return this.far >= three ? 3 : this.far >= two ? 2 : 1 }
  jammed(id: string, ms: number) { return ms < (this.levers.get(id)?.jam ?? 0) }
  orderFor(id: string) { return this.orders.find((o) => o.to === id) }
  private lever(id: string) {
    const l = this.levers.get(id) ?? { swings: 0, way: 0, since: 0, free: FIRST_MS, jam: 0, swung: -Infinity, last: null }
    this.levers.set(id, l)
    return l
  }
  private tell(h: Hand, here: readonly Hand[], ms: number) {
    const l = this.lever(h.id), acts = (Object.keys(KNOBS) as Knob[]).filter((k) => k !== l.last), act = acts[Math.floor(this.rnd() * acts.length)]
    // Only people can shout, and a player without a phone does not hear them.
    const mates = h.id.startsWith('bot-') ? [] : here.filter((o) => o.id !== h.id && !o.id.startsWith('bot-')), idle = mates.filter((o) => !this.orders.some((q) => q.from === o.id))
    const from = mates.length ? (idle[Math.floor(this.rnd() * idle.length)] ?? null) : null
    // All of them have something to shout already: wait for one.
    if (mates.length && !from) return
    Object.assign(l, { swings: 0, last: act })
    this.orders = [...this.orders, { n: this.n++, to: h.id, from: from?.id ?? null, act, at: ms, ends: ms + LEVELS[this.size].long * (h.kid ? KID : 1) }]
  }
  private close(o: Order, ms: number, what: 'done' | 'late', share: number) {
    this.orders = this.orders.filter((q) => q !== o)
    Object.assign(this.lever(o.to), { free: ms + REST_MS, swings: 0 })
    this.say(o.to, ms, what, share)
  }
  private say(id: string, at: number, what: News['what'], share: number) {
    this[what]++
    this.far = Math.max(0, this.far + (what === 'done' ? share : -share * COST))
    this.news = [...this.news.slice(-7), { id, at, what }]
  }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const here = hands.filter((h) => h.here), share = 1 / Math.max(1, here.length), fresh = this.swings.news(hands)
    for (const h of here) {
      const l = this.lever(h.id), way = h.x < -LEAN ? -1 : h.x > LEAN ? 1 : 0, o = this.orderFor(h.id), swung = fresh.some((f) => f.id === h.id)
      if (way !== l.way) { l.way = way; l.since = ms }
      if (swung) l.swung = ms
      if (ms < l.jam) { l.since = ms; continue }
      const wants = o?.act === 'trai' ? -1 : o?.act === 'phai' ? 1 : 0, held = ms - Math.max(l.since, o?.at ?? 0)
      if (o) {
        if (swung) l.swings++
        if (wants ? way === wants && held >= HOLD_MS : l.swings >= SWINGS[o.act]) { this.close(o, ms, 'done', share); continue }
      }
      if (o && ((swung && wants !== 0) || (way !== 0 && way !== wants && held > WRONG_MS))) { Object.assign(l, { jam: ms + JAM_MS, swings: 0 }); this.say(h.id, ms, 'wrong', share) }
      if (!o && way === 0 && ms - l.swung > CALM_MS && ms >= l.free && ms < this.ms - 2500) this.tell(h, here, ms)
    }
    for (const o of this.orders) {
      // Whoever should have shouted or listened is gone.
      if (!here.some((h) => h.id === o.to) || (o.from && !here.some((h) => h.id === o.from))) { this.orders = this.orders.filter((q) => q !== o); this.lever(o.to).free = ms + REST_MS }
      else if (ms >= o.ends) this.close(o, ms, 'late', share)
    }
    if (ms >= this.ms) { this.over = true; this.orders = [] }
  }

  says(): CrewSays { return { mine: this.orders.map((o) => o.to), act: null, got: this.done, bad: this.late + this.wrong, orders: this.orders.flatMap(({ from, to, act }) => (from ? [{ from, to, act }] : [])) } }

  bot(id: string, skill: number, ms: number) {
    const o = this.orderFor(id), l = this.lever(id)
    if (!o || ms < o.at + 900 + (1 - skill) * 2400) return { x: 0, swing: false }
    if (o.act === 'trai' || o.act === 'phai') return { x: o.act === 'trai' ? -0.9 : 0.9, swing: false }
    return { x: 0, swing: Math.floor((ms - o.at) / 380) > Math.floor((ms - 30 - o.at) / 380) && l.swings < SWINGS[o.act] }
  }
}
