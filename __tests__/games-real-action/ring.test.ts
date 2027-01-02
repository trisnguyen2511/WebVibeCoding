import { botMove } from '@/lib/games/real-action/bots'
import { Roll } from '@/lib/games/real-action/fruit'
import type { Size } from '@/lib/games/real-action/games'
import { Aim, duckAt, ducksOf, duckX, FLY_MS, pondEnd, reachOf, RELOAD_MS, Thrower, type Duck } from '@/lib/games/real-action/ring'
import { Show } from '@/lib/games/real-action/show'
import { Flick } from '@/lib/games/real-action/stride'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
/** Throws whenever it can at the first duck in reach, where it will be. */
function play(all: readonly Duck[], d: Thrower, reach: number, lead = FLY_MS, from = 0) {
  const had: number[] = []
  let swings = 0
  for (let ms = from; d.ms === null; ms += 20) {
    const i = ms % 900 ? -1 : all.findIndex((x, n) => !had.includes(n) && Math.abs(duckX(x, ms + lead) ?? 9) < 0.9 && Math.abs(duckX(x, ms) ?? 9) < 1)
    if (i >= 0) { had.push(i); swings++ }
    d.tick(ms, swings, i < 0 ? 0 : duckX(all[i], ms + lead) ?? 0)
  }
  return { thrown: swings, reach }
}

describe('Ném Vòng', () => {
  it('the same ducks for all, from both sides, never three from one', () => {
    for (const size of SIZES) for (let seed = 0; seed < 50; seed++) {
      const all = ducksOf(seed, size)
      expect(all.length).toBeGreaterThan(11)
      expect(ducksOf(seed, size)).toEqual(all)
      all.slice(2).forEach((d, i) => expect(d.side === all[i].side && d.side === all[i + 1].side).toBe(false))
      // Time for one throw at each.
      all.slice(1).forEach((d, i) => expect(d.at - all[i].at).toBeGreaterThan(RELOAD_MS))
      expect(pondEnd(all)).toBeLessThan(45000)
    }
  })
  it('a duck swims right across', () => {
    const d: Duck = { at: 1000, side: -1, cross: 4000 }
    expect([900, 1000, 3000, 5000, 5100].map((ms) => duckX(d, ms))).toEqual([null, -1.3, expect.closeTo(0), 1.3, null])
  })
  it('throwing ahead of every duck rings them all, throwing at it where it is does not', () => {
    for (const size of SIZES) for (let seed = 0; seed < 15; seed++) {
      const all = ducksOf(seed, size), good = new Thrower(all, reachOf(size)), lazy = new Thrower(all, 0.1)
      play(all, good, reachOf(size))
      expect(good.hits).toBe(all.length)
      play(all, lazy, 0.1, 0)
      expect(lazy.hits).toBeLessThan(all.length / 2)
    }
  })
  it('one duck only once, the nearest first, and nothing far away', () => {
    const all: Duck[] = [{ at: 0, side: -1, cross: 4000 }, { at: 0, side: 1, cross: 4000 }]
    expect(duckAt(all, 1600, duckX(all[1], 1600) ?? 0, [], 0.3)).toBe(1)
    expect(duckAt(all, 2000, 0, [0], 0.3)).toBe(1)
    expect(duckAt(all, 2000, 0, [0, 1], 0.3)).toBe(-1)
    expect(duckAt(all, 2000, 0.8, [], 0.3)).toBe(-1)
  })
  it('shaking wildly throws no faster than the hand can reach for the next ring', () => {
    const d = new Thrower(ducksOf(1, 0), reachOf(0))
    for (let ms = 0; ms < 8500; ms += 50) d.tick(ms, ms / 50, 0)
    expect(d.throws).toBeLessThanOrEqual(10)
  })
  it('a ring in the air can not be steered, and a reloaded phone keeps its ducks', () => {
    const d = new Thrower(ducksOf(1, 0), reachOf(0), 4, 9)
    expect([d.hits, d.throws]).toEqual([4, 9])
    d.tick(1000, 1, 0.5)
    expect(d.aim(-1)).toBe(0.5)
    d.tick(1000 + FLY_MS, 1, 0.5)
    expect(d.aim(-1)).toBe(-1)
  })
  it('a swing counts where the phone pointed before the arm threw it about', () => {
    for (const want of [-0.7, 0, 0.5]) for (const hz of [30, 60]) {
      const roll = new Roll(), flick = new Flick(), aim = new Aim(), lean = (want * 30 * Math.PI) / 180
      let got: number | null = null
      for (let t = 0; t < 2000 && got === null; t += 1000 / hz) {
        // Forward, and a good part of it sideways.
        const c = t - 1200, a = c > 0 && c < 160 ? 22 * Math.sin((Math.PI * c) / 160) : 0
        const v = { x: -9.8 * Math.sin(lean) + a * 0.4, y: 9.8 * Math.cos(lean) * 0.8, z: 9.8 * Math.cos(lean) * 0.6 - a }
        roll.push(v, t)
        aim.push(roll.lean, t)
        if (flick.push(v, t)) got = aim.before(t)
      }
      expect(got).not.toBeNull()
      expect(Math.abs((got ?? 9) - want)).toBeLessThan(0.12)
    }
  })
  it('bots ring some, better ones more', () => {
    for (const size of SIZES) {
      const all = ducksOf(4, size), end = (skill: number) => { let sum = 0; for (let form = 1; form < 30; form++) sum += botMove({ game: 'nem-vong', size, luck: 4, goal: 1, birds: 0, round: 0 } as unknown as Parameters<typeof botMove>[0], skill, form, pondEnd(all) + 10).turns; return sum / 29 / all.length }
      expect(end(0.1)).toBeGreaterThan(0.2)
      expect(end(0.95)).toBeGreaterThan(end(0.1) + 0.15)
      expect(end(0.95)).toBeLessThanOrEqual(1)
    }
  })
  it('on the TV: the rings hang on ducks, and fewest missed wins', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ['an', 'bi']) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'nem-vong', size: 0 } } })
    const phones: Record<string, Thrower> = {}
    let swings = 0
    for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
      show.tick(now += 20)
      const ms = now - show.startAt
      if (show.phase !== 'play') { say('an', {}); say('bi', {}); continue }
      if (!phones.an) for (const id of ['an', 'bi']) phones[id] = new Thrower(show.ducks, reachOf(0))
      const next = show.ducks.findIndex((d, n) => !show.players[0].ringed.includes(n) && Math.abs(duckX(d, ms + FLY_MS) ?? 9) < 0.5)
      if (next >= 0 && ms % 1000 < 20) swings++
      phones.an.tick(ms, swings, next < 0 ? 0 : duckX(show.ducks[next], ms + FLY_MS) ?? 0)
      phones.bi.tick(ms, 0, 0)
      for (const id of ['an', 'bi']) say(id, { turns: phones[id].hits, count: 49 + phones[id].throws * 100, ms: phones[id].ms })
    }
    const [an, bi] = show.players
    expect([an.rank, bi.rank]).toEqual([1, 2])
    expect(an.times[0]).toBeLessThan(show.ducks.length / 2)
    expect(bi.times[0]).toBe(show.ducks.length)
    expect(new Set(an.ringed).size).toBe(an.ringed.length)
  })
})
