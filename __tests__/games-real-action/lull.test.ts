import { botMove } from '@/lib/games/real-action/bots'
import { KID } from '@/lib/games/real-action/kid'
import { botLull, Cradle, feelOf, GAUGE, LULL_GOAL, LULL_LIMIT_MS, lullMost, PACES, packLull, readLull, Rocking, TRY_WANT, wantAt, wishes } from '@/lib/games/real-action/lull'
import { Show } from '@/lib/games/real-action/show'
import type { Size } from '@/lib/games/real-action/games'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
/** To and fro, so wide and so many seconds. */
const sway = (wide: number, period: number) => (ms: number) => wide * Math.sin((ms / 1000 / period) * Math.PI * 2)
const paceOf = (hand: (ms: number) => number, every = 16) => { const r = new Rocking(); for (let ms = 0; ms < 6000; ms += every) r.tick(ms, hand(ms)); return r.pace }

describe('Ru Ngủ', () => {
  it('faster and wider is more, a hand that trembles is nothing', () => {
    expect(paceOf(sway(0.35, 1.6))).toBeLessThan(paceOf(sway(0.5, 1.3)))
    expect(paceOf(sway(0.5, 1.3))).toBeLessThan(paceOf(sway(0.7, 1.1)))
    let n = 0
    expect(paceOf(() => (n++ % 2 ? 0.03 : -0.03))).toBeLessThan(PACES[0] - 0.52)
    expect(paceOf(() => 0.8)).toBe(0)
  })
  it('a slow sensor sees about the same as a quick one', () => {
    expect(Math.abs(paceOf(sway(0.5, 1.4), 16) - paceOf(sway(0.5, 1.4), 50))).toBeLessThan(0.3)
  })
  it('what the baby likes is the same for the same seed, never twice running, and glides', () => {
    for (const size of SIZES) for (let seed = 0; seed < 30; seed++) {
      const all = wishes(seed, size)
      expect(all).toEqual(wishes(seed, size))
      all.forEach((w, i) => { if (i) expect(w).not.toBe(all[i - 1]) })
      if (!size) expect(Math.max(...all)).toBe(1)
      for (let ms = 0; ms < LULL_LIMIT_MS; ms += 50) expect(Math.abs(wantAt(all, size, ms + 50).mid - wantAt(all, size, ms).mid)).toBeLessThan(0.13)
      expect(wantAt(all, size, LULL_LIMIT_MS * 2).pace).toBe(all[all.length - 1])
    }
  })
  it('good rocking puts it to sleep, none does nothing', () => {
    const good = new Cradle(1, 0), still = new Cradle(1, 0)
    // The first thing it likes is steadily.
    for (let ms = 0; ms < 7500; ms += 16) { good.tick(ms, sway(0.5, 1.25)(ms)); still.tick(ms, 0.2) }
    expect(good.feel).toBe('good')
    expect(good.sleep).toBeGreaterThan(30)
    expect(still.sleep).toBe(0)
    expect(good.cries).toBe(0)
  })
  it('too hard wakes it, and that is one cry, not one for every moment', () => {
    const c = new Cradle(1, 0, 1, 50)
    let starts = 0
    for (let ms = 0; ms < 5000; ms += 16) if (c.tick(ms, sway(1, 0.9)(ms))) starts++
    expect([starts, c.cries]).toEqual([1, 1])
    expect(c.sleep).toBeLessThan(40)
  })
  it('is kinder to a child', () => {
    const mid = new Cradle(1, 2).want(0).mid
    expect(new Cradle(1, 2, KID.hush).want(0)).toMatchObject({ mid, room: new Cradle(1, 2).want(0).room * KID.hush })
    expect([feelOf(0.2, TRY_WANT), feelOf(PACES[1], TRY_WANT), feelOf(2.6, TRY_WANT), feelOf(3.4, TRY_WANT)]).toEqual(['soft', 'good', 'hard', 'cry'])
  })
  it('survives the trip to the TV', () => {
    for (const [pace, lean] of [[0, 0], [1.6, -1], [GAUGE, 1], [0.9, 0.4]]) { const r = readLull(packLull(pace, lean)); expect(r.pace).toBeCloseTo(pace, 1); expect(r.lean).toBeCloseTo(lean, 1) }
    expect(packLull(99, 9)).toBeLessThanOrEqual(9999)
  })
  it('bots are no quicker than the TV believes, and a good one is quicker', () => {
    for (const size of SIZES) {
      const took = (skill: number) => { let sum = 0; for (let n = 0; n < 30; n++) { let ms = 0; while (ms < LULL_LIMIT_MS && botLull(n, size, skill, n, ms).ms === null) { ms += 200; expect(botLull(n, size, skill, n, ms).sleep).toBeLessThanOrEqual(lullMost(size, ms)) } sum += ms } return sum }
      expect(took(0.9)).toBeLessThan(took(0.1))
    }
  })
  it('on the TV: sleep may get less after a cry, and whoever is first wins', () => {
    const show = new Show(0, 3), now = { ms: 0 }
    const say = (id: string, more: Partial<PhoneSays> = {}) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 2, shaky: false, count: packLull(0, 0), ms: null, wish: null, ...more }, now.ms)
    for (const id of ['an', 'bi']) say(id)
    say('an', { wish: { n: 1, what: { k: 'play', game: 'ru-ngu', size: 0 } } })
    const phase = () => show.phase
    while (phase() !== 'play') { show.tick(now.ms += 20); for (const id of ['an', 'bi']) say(id) }
    const run = (ms: number) => { for (const to = now.ms + ms; now.ms < to;) { show.tick(now.ms += 20); say('an', { turns: 1, count: packLull(1.6, 0) }); say('bi', { turns: 0 }) } }
    run(6000)
    say('bi', { turns: 90 })
    const bi = show.players[1]
    expect(bi.turns).toBeLessThan(45)
    say('bi', { turns: 10, count: packLull(GAUGE, 0) })
    expect(bi.turns).toBe(10)
    expect(bi.caughtAt).toBe(now.ms)
    run(14000)
    say('an', { turns: LULL_GOAL, ms: 19000 })
    for (let i = 0; i < 2000 && phase() !== 'board'; i++) { show.tick(now.ms += 20); say('an', { turns: LULL_GOAL, ms: 19000 }); say('bi') }
    expect(show.players.map((p) => p.rank)).toEqual([1, 2])
  })
  it('the same bot says the same when asked again', () => {
    const scene = { game: 'ru-ngu' as const, size: 1 as const, luck: 5, goal: LULL_GOAL, lamps: [], cue: { pot: 0, bees: [] }, birds: 0, line: 0 }
    expect(botMove(scene, 0.5, 3, 9000)).toEqual(botMove(scene, 0.5, 3, 9000))
  })
})
