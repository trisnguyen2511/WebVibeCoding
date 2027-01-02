import { botMove } from '@/lib/games/real-action/bots'
import type { Size } from '@/lib/games/real-action/games'
import { Show } from '@/lib/games/real-action/show'
import { Hop, Jumper, jumperOf, packSkip, readSkip, ropeAt, ropeTurns, skipEnd } from '@/lib/games/real-action/skip'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
/** Jumps at the moments of `when`. */
function play(all: readonly number[], when: readonly number[], kid = false, { by = () => null, late = 0 }: { by?: (n: number) => 'finger' | 'knees' | null; late?: number } = {}) {
  const j = jumperOf(all, kid)
  for (let ms = 0; ms <= skipEnd(all) + 20; ms += 16) { const done = when.filter((t) => t + late <= ms); j.tick(ms, done.length, done[done.length - 1] ?? 0, by(done.length)) }
  return j
}
/** Standing, off the floor at `up` for `air` ms, and a hard landing. */
function jumps(h: Hop, ups: readonly number[], air: number) {
  let n = 0, late = 0
  for (let t = 0; t < 6000; t += 16) {
    const up = ups.find((u) => t >= u - 180 && t < u + air + 120), s = up === undefined ? 1e9 : t - up
    const g = up === undefined ? 9.8 : s < 0 ? 18 : s < air ? 1.5 : 32
    const said = h.push({ x: 0.3, y: g * 0.8, z: g * 0.6 }, t)
    if (said !== null) { n++; late = said }
  }
  return { n, late }
}

describe('Nhảy Dây', () => {
  it('a bend of the knees is known from a jump by how short it is', () => {
    const fall = (long: number) => { const h = new Hop(); for (let t = 0; t < 1500; t += 10) h.push({ x: 0, y: t >= 300 && t < 300 + long ? 2 : t >= 800 && t < 1050 ? 1 : 9.8, z: 0 }, t); return h.knees }
    expect([fall(90), fall(110), fall(160), fall(250)]).toEqual([true, true, false, false])
  })
  it('a phone feels every jump once, small ones too, and not a waving hand', () => {
    expect(jumps(new Hop(), [1000, 2000, 3000], 300)).toMatchObject({ n: 3 })
    expect(jumps(new Hop(), [1000, 2000, 3000], 150).n).toBe(3)
    expect(jumps(new Hop(), [1000, 2000], 300).late).toBeLessThan(100)
    const h = new Hop()
    let n = 0
    for (let t = 0; t < 8000; t += 16) if (h.push({ x: 7 * Math.sin(t / 110), y: 9.3, z: 4 * Math.cos(t / 90) }, t) !== null) n++
    expect(n).toBe(0)
  })
  it('the rope gets faster, with a slow turn now and then that never comes first', () => {
    for (const size of SIZES) for (let seed = 0; seed < 60; seed++) {
      const all = ropeTurns(seed, size), gaps = all.slice(1).map((t, i) => t - all[i])
      expect(Math.min(...gaps)).toBeGreaterThan(600)
      expect(all[all.length - 1]).toBeLessThan(40000)
      expect(gaps.slice(0, 5).every((g, i) => !i || g <= gaps[i - 1])).toBe(true)
      expect(ropeAt(all, all[3])).toBeCloseTo(0, 5)
      expect(ropeAt(all, (all[3] + all[4]) / 2)).toBeCloseTo(0.5, 5)
    }
    expect(ropeTurns(5, 2)).toEqual(ropeTurns(5, 2))
  })
  it('whoever jumps with the rope never trips, whoever stands trips every time', () => {
    for (const size of SIZES) {
      const all = ropeTurns(7, size)
      for (const off of [-340, -200, 0, 90]) expect(play(all, all.map((t) => t + off)).trips).toBe(0)
      expect(play(all, []).trips).toBe(all.length)
      expect(play(all, all.map((t) => t - 480)).trips).toBe(all.length)
      expect(play(all, []).ms).not.toBeNull()
    }
  })
  it('hammering the button without looking is no way through, for a child neither', () => {
    for (const size of SIZES) for (const every of [100, 170, 300]) for (const kid of [false, true]) { const all = ropeTurns(7, size); expect(play(all, Array.from({ length: 40000 / every }, (_, i) => i * every), kid, { by: () => 'finger' }).trips).toBeGreaterThan(1) }
  })
  it('hopping on and on without looking at the rope trips too', () => {
    for (const size of SIZES) for (const every of [420, 480, 600]) { const all = ropeTurns(7, size); expect(play(all, Array.from({ length: 40000 / every }, (_, i) => i * every), false, { late: 70 }).trips).toBeGreaterThan(all.length * 0.1) }
  })
  it('the sensor needs a moment to tell, and that is nobody\'s fault', () => {
    for (const size of SIZES) { const all = ropeTurns(7, size); expect(play(all, all.map((t) => t + 100), false, { late: 130 }).trips).toBe(0) }
  })
  it('bending the knees first, or hopping once more after it, does not spoil the jump', () => {
    for (const size of SIZES) {
      const all = ropeTurns(7, size)
      for (const dip of [420, 300]) expect(play(all, all.flatMap((t) => [t - 150 - dip, t - 150]), false, { late: 70, by: (n) => (n % 2 ? null : 'knees') }).trips).toBe(0)
      if (size === 0) for (const again of [300, 500, 620]) expect(play(all, all.flatMap((t) => [t - 200, t - 200 + again]), false, { late: 70, by: (n) => (n % 2 ? 'knees' : null) }).trips).toBe(0)
    }
  })
  it('a child may be a little further off', () => {
    const all = ropeTurns(7, 0), early = all.map((t) => t - 410)
    expect(play(all, early).trips).toBe(all.length)
    expect(play(all, early, true).trips).toBe(0)
  })
  it('a phone that was reloaded tripped over what it missed', () => {
    const all = ropeTurns(7, 0), j = new Jumper(all, 1, { trips: 1, n: 4, from: all[6] + 10 })
    expect([j.trips, j.n]).toEqual([4, 7])
  })
  it('the count survives the journey', () => { expect(readSkip(packSkip({ n: 31, jumps: 42 }))).toEqual({ n: 31, jumps: 42 }) })
  it('the fewest trips win, and who has gone trips over the rest', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ['an', 'bi', 'cu']) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'nhay-day', size: 0 } } })
    for (let i = 0; i < 3000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const passed = now - show.startAt, all = show.turning, n = show.phase === 'play' ? all.filter((t) => t < passed - 130).length : 0, over = show.phase === 'play' && passed > skipEnd(all)
      say('an', { turns: Math.min(3, n), count: packSkip({ n, jumps: n }), ms: over ? passed : null })
      say('bi', { turns: Math.min(1, n), count: packSkip({ n, jumps: n }), ms: over ? passed : null })
      if (show.phase !== 'play') say('cu', {})
    }
    expect(show.players.map((p) => p.rank)).toEqual([2, 1, 3])
    expect(show.players[2].times).toEqual([show.turning.length])
    expect(show.best['nhay-day-0']).toEqual({ ms: 1, name: 'bi' })
  })
  it('a better bot trips less', () => {
    const trips = (skill: number) => { let sum = 0; for (let luck = 0; luck < 30; luck++) sum += botMove({ game: 'nhay-day', size: 1, luck, goal: 0, lamps: [], cue: { bees: [], pot: 0 }, birds: 0, line: 0 }, skill, luck, 60000).turns; return sum / 30 }
    expect(trips(0.95)).toBeLessThan(trips(0.5))
    expect(trips(0.5)).toBeLessThan(trips(0.05))
  })
})
