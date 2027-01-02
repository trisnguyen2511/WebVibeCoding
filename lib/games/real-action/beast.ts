// Real Action, Đánh Quái — a big jelly monster, and the whole family against it. All strike at the same moment: the closer
// together, the harder it hurts. In between it swipes at them, and everybody has to lean out of the way.
import { dice } from './birds'
import { NEWS_MS, Swings, type Crew, type CrewSays, type Hand, type Stars } from './crew'
import type { Size } from './games'

export type Act = 'dap' | 'trai' | 'phai'
/** `at`: the moment it is about, ms after the start. */
export interface Turn { act: Act; at: number }
const LEVELS: readonly { gap: number; lead: number; hp: number; swipes: number }[] = [
  { gap: 2900, lead: 1900, hp: 16, swipes: 0.3 },
  { gap: 2450, lead: 1600, hp: 21, swipes: 0.42 },
  { gap: 2050, lead: 1350, hp: 26, swipes: 0.5 },
]
export const BEAST_LIMIT_MS = 72000
const FIRST_MS = 3000
const HURRY = 0.988
/** So far from the moment a blow still lands. */
const SOON_MS = 300
const LATE_MS = 380
/** All of them within so much: twice the harm. Alone: so near to the moment. */
export const UNITED_MS = 240
const SHARP_MS = 150
const DODGE = 0.42
const KID = 1.4

export function turnsOf(seed: number, size: Size): Turn[] {
  const rnd = dice(seed * 521 + size * 67 + 11), { gap, swipes } = LEVELS[size], all: Turn[] = []
  for (let at = FIRST_MS, g = gap; at < BEAST_LIMIT_MS - 1500; at += g, g *= HURRY) {
    // The first is a blow, and never more than two swipes in a row.
    const calm = all.length > 0 && !(all.length > 1 && all.slice(-2).every((t) => t.act !== 'dap')), swipe = calm && rnd() < swipes, left = rnd() < 0.5
    all.push({ act: swipe ? (left ? 'trai' : 'phai') : 'dap', at: Math.round(at) })
  }
  return all
}
export const leadOf = (size: Size) => LEVELS[size].lead
/** What came of a turn: who did it right, and whether all together. */
export interface Done { turn: Turn; at: number; good: string[]; bad: string[]; united: boolean; harm: number }

export class Beast implements Crew {
  readonly all: Turn[]
  readonly full: number
  hp: number
  hurts = 0
  /** Dizzy from a swipe: the next blow does not count. */
  dizzy: string[] = []
  last: Done | null = null
  /** Blows that are on their way, for the picture. */
  fists: { id: string; at: number }[] = []
  beaten: number | null = null
  over = false
  private next = 0
  private swings = new Swings()
  private struck = new Map<string, number>()
  private leaned = new Map<string, number>()
  constructor(private seed: number, readonly size: Size) { this.all = turnsOf(seed, size); this.full = this.hp = LEVELS[size].hp }

  get cost() { return this.beaten ?? BEAST_LIMIT_MS + Math.ceil(this.hp) * 1000 }
  /** As quick as it can be done: always all together. */
  get ideal() { let hp = this.full; return this.all.find((t) => t.act === 'dap' && (hp -= 2) <= 0)?.at ?? BEAST_LIMIT_MS }
  get stars(): Stars { const slow = this.cost / this.ideal; return this.beaten === null ? 1 : slow < 1.4 ? 3 : slow < 1.9 ? 2 : 1 }
  /** What is coming, from the moment it is announced. */
  turn(ms: number): Turn | null { const t = this.all[this.next]; return t && !this.over && t.at - ms < LEVELS[this.size].lead ? t : null }

  tick(ms: number, hands: readonly Hand[]) {
    if (this.over) return
    const t = this.all[this.next], fresh = this.swings.news(hands)
    for (const h of fresh) { this.fists = [...this.fists.slice(-7), { id: h.id, at: ms }]; if (t?.act === 'dap' && !this.struck.has(h.id) && h.at > t.at - 900) this.struck.set(h.id, h.at) }
    if (t && t.act !== 'dap') for (const h of hands) if (ms > t.at - 320) {
      const way = h.x * (t.act === 'trai' ? -1 : 1) * (h.kid ? KID : 1)
      this.leaned.set(h.id, Math.max(way, this.leaned.get(h.id) ?? -1))
    }
    if (t && ms >= t.at + NEWS_MS) this.settle(t, ms, hands.filter((h) => h.here))
    if (this.hp <= 0.001 || ms >= BEAST_LIMIT_MS || (!this.all[this.next] && !t)) this.over = true
  }

  private settle(t: Turn, ms: number, here: readonly Hand[]) {
    const off = (h: Hand) => (this.struck.get(h.id) ?? Infinity) - t.at, easy = (h: Hand) => (h.kid ? KID : 1)
    const well = (h: Hand) => (t.act === 'dap' ? !this.dizzy.includes(h.id) && off(h) > -SOON_MS * easy(h) && off(h) < LATE_MS * easy(h) : (this.leaned.get(h.id) ?? 0) >= DODGE)
    const good = here.filter(well), bad = here.filter((h) => !well(h)), offs = good.map(off)
    const united = t.act === 'dap' && good.length > 0 && !bad.length && (good.length > 1 ? Math.max(...offs) - Math.min(...offs) <= UNITED_MS : Math.abs(offs[0] - 50) <= SHARP_MS)
    const harm = t.act === 'dap' && here.length ? (good.length / here.length) * (united ? 2 : 1) : 0
    this.hp = Math.max(0, this.hp - harm)
    if (this.hp <= 0.001) this.beaten = t.at
    this.dizzy = t.act === 'dap' ? [] : bad.map((h) => h.id)
    if (t.act !== 'dap') this.hurts += bad.length
    this.last = { turn: t, at: ms, good: good.map((h) => h.id), bad: bad.map((h) => h.id), united, harm }
    this.next++
    this.struck.clear()
    this.leaned.clear()
  }

  says(ms: number): CrewSays { const t = this.turn(ms); return { mine: [], act: t?.act ?? null, got: Math.round((1 - this.hp / this.full) * 100), bad: this.hurts } }

  bot(id: string, skill: number, ms: number) {
    const t = this.all[this.next]
    if (!t) return { x: 0, swing: false }
    const luck = dice(this.seed + this.next * 137 + (Number(id.slice(4)) + 1) * 1009), sleeps = luck() < (1 - skill) * 0.3, off = (luck() - 0.4) * (1 - skill) * 420
    if (t.act === 'dap') return { x: 0, swing: !sleeps && ms >= t.at + off && !this.struck.has(id) }
    return { x: !sleeps && ms > t.at - 420 + off ? (t.act === 'trai' ? -0.9 : 0.9) : 0, swing: false }
  }
}
