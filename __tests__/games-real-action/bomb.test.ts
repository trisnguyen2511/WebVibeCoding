import { Bomb, BOMBS, BOOM_MS, DROP_MS, FLY_MS, packShakes, readShakes, SHAKES, type Hand } from '@/lib/games/real-action/bomb'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const hands = (...ids: string[]): Hand[] => ids.map((id) => ({ id, here: true, kid: false }))
/** The first bomb has landed. */
function begun(seed = 1, who = hands('an', 'bi', 'cu')) { const b = new Bomb(seed, 0); b.tick(0, who); return b }
/** Shakes until it flies. */
const off = (b: Bomb, ms: number, who: readonly Hand[]) => b.shake(b.who, b.n, 50, ms, who)

describe('Chuyền Bom', () => {
  it('falls on somebody, and flies on once shaken off', () => {
    const all = hands('an', 'bi', 'cu'), b = begun(), first = b.who
    expect(all.map((h) => h.id)).toContain(first)
    expect([b.landed(DROP_MS - 1), b.landed(DROP_MS)]).toEqual([false, true])
    b.shake(first, 1, SHAKES[0] - 1, DROP_MS + 2000, all)
    expect(b.who).toBe(first)
    b.shake(first, 1, SHAKES[0], DROP_MS + 2100, all)
    expect([b.who === first, b.from, b.n, b.shakes]).toEqual([false, first, 2, 0])
    expect(b.landed(DROP_MS + 2100 + FLY_MS)).toBe(true)
  })
  it('only the one who has it can shake it off, and only while it is there', () => {
    const all = hands('an', 'bi', 'cu'), b = begun(), { who } = b
    b.shake(who, 1, 50, DROP_MS - 100, all)
    b.shake(all.find((h) => h.id !== who)!.id, 1, 50, 5000, all)
    b.shake(who, 0, 50, 5000, all)
    expect([b.who, b.n, b.shakes]).toEqual([who, 1, 0])
  })
  it('a phone that claims a hundred shakes at once is not believed', () => {
    const all = hands('an', 'bi', 'cu'), b = begun()
    off(b, DROP_MS + 50, all)
    expect(b.n).toBe(1)
  })
  it('with three or more it does not come straight back', () => {
    const all = hands('an', 'bi', 'cu')
    for (let seed = 0; seed < 40; seed++) {
      const b = begun(seed)
      for (let ms = DROP_MS + 1500, n = 0; n < 4; n++, ms += 2000) { const { from } = b; off(b, ms, all); expect(b.who).not.toBe(from); expect(b.who).not.toBe(b.from) }
    }
  })
  it('two play it back and forth; alone one cannot be rid of it', () => {
    const two = hands('an', 'bi'), b = begun(2, two), first = b.who
    off(b, 3000, two)
    off(b, 5000, two)
    expect([b.who, b.n]).toEqual([first, 3])
    const one = hands('an'), c = begun(2, one)
    off(c, 3000, one)
    expect([c.who, c.n]).toEqual(['an', 1])
  })
  it('goes off in a hand, never in the air, as often as it should, with a pause after each', () => {
    for (const size of [0, 1, 2] as const) for (let seed = 0; seed < 20; seed++) {
      const all = hands('an', 'bi', 'cu', 'du'), b = new Bomb(seed, size)
      let booms = 0, last = -Infinity
      for (let ms = 0; ms < 240000 && !b.over; ms += 50) {
        const { who } = b, there = b.landed(ms), hit = b.tick(ms, all)
        if (hit) { expect([hit, there]).toEqual([who, true]); expect(ms - last).toBeGreaterThan(BOOM_MS + 5000); last = ms; booms++ }
        if (ms % 700 === 0) off(b, ms, all)
      }
      expect(booms).toBe(BOMBS[size])
    }
  })
  it('flies on when its owner has gone', () => {
    const all = hands('an', 'bi', 'cu'), b = begun(), { who } = b
    b.tick(3000, all.map((h) => ({ ...h, here: h.id !== who })))
    expect([b.who === who, b.n]).toEqual([false, 2])
  })
  it('a child has to shake less', () => {
    const b = new Bomb(1, 2)
    expect(b.needs(true)).toBeLessThan(b.needs(false))
  })
  it('the shakes survive the journey', () => {
    expect(readShakes(packShakes(12, 7.8))).toEqual({ n: 12, shakes: 7 })
    expect(readShakes(packShakes(3, 400))).toEqual({ n: 3, shakes: 99 })
  })
  it('the TV counts every bang, for whoever had it, and the phones hear where it is', () => {
    const show = new Show(0, 3), ids = ['an', 'bi', 'cu']
    let now = 0, flights = 0, known = true
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ids) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'chuyen-bom', size: 1 } } })
    for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const { bomb } = show.says(now)
      if (show.phase === 'play' && bomb) { flights = Math.max(flights, bomb.n); if (bomb.who) known = known && ids.includes(bomb.who) }
      // Cu never shakes; the others do as soon as it is theirs.
      for (const id of ids) say(id, bomb && bomb.who === id && bomb.landed && id !== 'cu' ? { count: packShakes(bomb.n, 20) } : {})
    }
    expect(show.phase).toBe('board')
    expect(show.racers.reduce((sum, p) => sum + p.turns, 0)).toBe(BOMBS[1])
    expect(show.racers.find((p) => p.id === 'cu')?.rank).toBe(3)
    expect(flights).toBeGreaterThan(BOMBS[1])
    expect(known).toBe(true)
  })
  it('alone, two friends from the TV come to help, and go home afterwards', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (more: Partial<PhoneSays>) => show.hear({ t: 'phone', id: 'an', name: 'an', step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    say({})
    say({ wish: { n: 1, what: { k: 'play', game: 'chuyen-bom', size: 0 } } })
    expect(show.racers).toHaveLength(3)
    for (let i = 0; i < 9000 && show.phase !== 'board'; i++) { show.tick(now += 50); say({}) }
    say({ wish: { n: 2, what: { k: 'menu' } } })
    show.tick(now += 50)
    expect(show.players).toHaveLength(1)
  })
})
