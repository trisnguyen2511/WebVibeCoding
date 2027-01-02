import { botMove } from '@/lib/games/real-action/bots'
import type { Size } from '@/lib/games/real-action/games'
import { Buttons, Listener, MISS_MS, MOVES, orderAt, orders, ordersEnd, packOrder, readOrder, type Held, type Order } from '@/lib/games/real-action/orders'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
const UP: Held = { lean: 0, slope: 75, swings: 0 }
const DO = { trai: { lean: -1 }, phai: { lean: 1 }, phang: { slope: 8 }, dap: {} } as const

/** Somebody who does `what` with each order, `after` ms, and holds the phone upright again. */
function play(all: readonly Order[], after: number, heeds: (o: Order) => boolean, kid = false) {
  const l = new Listener(all, kid)
  let swings = 0, swung = -1
  for (let ms = 0; ms <= ordersEnd(all) + 50; ms += 20) {
    const i = orderAt(all, ms), o = all[i], t = o ? ms - o.at : -1, now = o && heeds(o) && t >= after && t < after + 500
    if (now && o.move === 'dap' && swung !== i) { swung = i; swings++ }
    l.tick(ms, { ...UP, ...(now ? DO[o.move] : {}), swings })
  }
  return l
}

describe('Mochi Bảo', () => {
  it('honest orders first, traps later, and never the same move twice running', () => {
    for (const size of SIZES) for (let seed = 0; seed < 80; seed++) {
      const all = orders(seed, size)
      expect(all.slice(0, 2).some((o) => o.trap)).toBe(false)
      all.slice(1).forEach((o, i) => { expect(o.move).not.toBe(all[i].move); expect(all[i].at + all[i].time).toBeLessThan(o.at) })
      expect(all.some((_, i) => i >= 4 && !all.slice(i - 4, i + 1).some((o) => o.trap))).toBe(false)
      expect(all.some((o, i) => i > 1 && o.trap && all[i - 1].trap && all[i - 2].trap)).toBe(false)
    }
    expect(orders(9, 1)).toEqual(orders(9, 1))
    const share = (size: Size) => { const all = Array.from({ length: 60 }, (_, s) => orders(s, size)).flat(); return all.filter((o) => o.trap).length / all.length }
    expect(share(0)).toBeGreaterThan(0.08)
    expect(share(2)).toBeGreaterThan(share(0))
  })
  it('whoever does what Mochi says pays only the time it took', () => {
    for (const size of SIZES) {
      const all = orders(4, size), honest = all.filter((o) => !o.trap).length, l = play(all, 600, (o) => !o.trap)
      expect(l.n).toBe(all.length)
      expect(l.ms).not.toBeNull()
      expect(Math.abs(l.total - honest * 610)).toBeLessThan(honest * 15)
    }
  })
  it('traps cost whoever follows them, and so does sleeping', () => {
    const all = orders(4, 2), traps = all.filter((o) => o.trap).length, honest = all.length - traps
    expect(traps).toBeGreaterThan(0)
    expect(play(all, 600, () => true).total - play(all, 600, (o) => !o.trap).total).toBe(traps * MISS_MS)
    expect(play(all, 600, () => false).total).toBe(honest * MISS_MS)
  })
  it('a phone that is still leaning from before is not a new answer', () => {
    const all: Order[] = [{ at: 1000, move: 'trai', trap: false, time: 1500 }, { at: 3000, move: 'phai', trap: true, time: 1500 }]
    const l = new Listener(all)
    for (let ms = 0; ms < 5000; ms += 20) l.tick(ms, { ...UP, lean: ms > 1400 ? -1 : 0 })
    expect([l.last, l.total]).toEqual(['held', 420])
  })
  it('a swing may go as far sideways as it likes', () => {
    const l = new Listener([{ at: 1000, move: 'dap', trap: false, time: 1500 }])
    for (let ms = 0; ms < 2600; ms += 50) l.tick(ms, { lean: ms < 1500 ? -0.6 : 0.95, slope: 70, swings: ms >= 1500 ? 1 : 0 })
    expect(l.last).toBe('done')
  })
  it('the right button after a wrong one counts', () => {
    const b = new Buttons(), l = new Listener([{ at: 1000, move: 'dap', trap: false, time: 1500 }])
    for (let ms = 0; ms < 2600; ms += 20) { if (ms === 1500) b.press('phang', ms); if (ms === 1640) b.press('dap', ms); l.tick(ms, b.held(ms)) }
    expect(l.last).toBe('done')
  })
  it('standing the phone up again, late and fast, is not a swing', () => {
    const l = new Listener([{ at: 1000, move: 'phang', trap: false, time: 1500 }, { at: 3000, move: 'dap', trap: true, time: 1500 }])
    // The swing comes with the first jerk, when the phone still seems to lie flat.
    for (let ms = 0; ms < 5000; ms += 20) l.tick(ms, { lean: 0, slope: ms < 1400 ? 75 : ms < 3400 ? 6 : Math.min(75, 6 + (ms - 3340) / 5), swings: ms >= 3400 ? 1 : 0 })
    expect(l.last).toBe('held')
  })
  it('a wrong move is no answer, and the right one may still follow', () => {
    const l = new Listener([{ at: 1000, move: 'phai', trap: false, time: 2000 }])
    for (let ms = 0; ms < 2600; ms += 20) l.tick(ms, { ...UP, lean: ms > 1400 && ms < 1700 ? -1 : ms > 2000 ? 1 : 0 })
    expect(l.last).toBe('done')
    expect(l.took).toBeGreaterThan(1000)
  })
  it('a child pays less for the same time', () => {
    const all = orders(4, 0), slow = (o: Order) => !o.trap
    expect(play(all, 900, slow, true).total).toBeLessThan(play(all, 900, slow).total * 0.75)
  })
  it('buttons are as good as moving', () => {
    for (const m of MOVES) {
      const b = new Buttons(), l = new Listener([{ at: 1000, move: m, trap: false, time: 1500 }])
      for (let ms = 0; ms < 2000; ms += 20) { if (ms === 1500) b.press(m, ms); l.tick(ms, b.held(ms)) }
      expect(l.last).toBe('done')
    }
  })
  it('the answer survives the journey', () => {
    for (const last of ['held', 'done', 'late', 'fooled'] as const) expect(readOrder(packOrder({ n: 7, last }))).toEqual({ n: 7, last })
    expect(readOrder(0)).toEqual({ n: 0, last: null })
  })
  it('the least time wins; who has gone pays for every order that is left', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ['an', 'bi', 'cu']) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'mochi-bao', size: 0 } } })
    for (let i = 0; i < 3000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const passed = now - show.startAt, all = show.orders, over = show.phase === 'play' && passed > ordersEnd(all), count = packOrder({ n: all.length, last: 'done' })
      say('an', { turns: 9000, count, ms: over ? passed : null })
      say('bi', { turns: 7000, count, ms: over ? passed : null })
      if (show.phase !== 'play') say('cu', {})
    }
    expect(show.players.map((p) => p.rank)).toEqual([2, 1, 3])
    expect(show.players[2].times).toEqual([show.orders.filter((o) => !o.trap).length * MISS_MS])
    expect(show.best['mochi-bao-0']).toEqual({ ms: 7000, name: 'bi' })
  })
  it('a better bot needs less', () => {
    const took = (skill: number) => { let sum = 0; for (let luck = 0; luck < 30; luck++) sum += botMove({ game: 'mochi-bao', size: 1, luck, goal: 0, lamps: [], cue: { bees: [], pot: 0 }, birds: 0, line: 0 }, skill, luck, 60000).turns; return sum / 30 }
    expect(took(0.95)).toBeLessThan(took(0.5))
    expect(took(0.5)).toBeLessThan(took(0.05))
  })
})
