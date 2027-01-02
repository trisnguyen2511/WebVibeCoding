import { botMove } from '@/lib/games/real-action/bots'
import { allLost, Basket, CATCH, drops, fruitEnd, isApple, land, packX, readX, Roll, WORM_COST } from '@/lib/games/real-action/fruit'
import type { Size } from '@/lib/games/real-action/games'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
const G = 9.8

describe('Hứng Quả', () => {
  it('everything stays on the screen, and somebody quick enough can have it all', () => {
    for (const size of SIZES) for (let seed = 0; seed < 120; seed++) {
      const all = drops(seed, size), fruit = all.filter((d) => !d.worm)
      for (const d of all) expect(Math.abs(d.x)).toBeLessThanOrEqual(0.94)
      // From side to side in less than 0.6 s at most.
      fruit.slice(1).forEach((d, i) => expect((Math.abs(d.x - fruit[i].x) - CATCH * 2) / (d.at - fruit[i].at)).toBeLessThan(1 / 350))
      if (size === 0) expect(fruit).toHaveLength(all.length)
    }
    expect(drops(3, 1)).toEqual(drops(3, 1))
  })
  it('worms come near but can be dodged on the way', () => {
    let worms = 0
    for (let seed = 0; seed < 60; seed++) {
      const all = drops(seed, 2)
      all.forEach((d, i) => { if (d.worm) { worms++; expect(all[i - 1].worm).toBe(false); expect(Math.abs(d.x - all[i - 1].x)).toBeLessThan(0.3) } })
    }
    expect(worms).toBeGreaterThan(100)
  })
  it('a basket under every fruit loses none, one that stays put does', () => {
    const all = drops(5, 2), good = new Basket(all), lazy = new Basket(all)
    for (let ms = 0; ms <= fruitEnd(all) + 30; ms += 30) {
      const next = all.find((d) => d.at > ms - 30)
      good.tick(ms, next ? (next.worm ? (next.x > 0 ? next.x - 0.5 : next.x + 0.5) : next.x) : 0)
      lazy.tick(ms, 1)
    }
    expect([good.lost, good.got]).toEqual([0, allLost(all)])
    expect(lazy.lost).toBeGreaterThan(allLost(all) / 2)
    expect(good.ms).not.toBeNull()
  })
  it('what falls while a phone is being reloaded is on the ground', () => {
    const all = drops(5, 0), from = all[9].at + 10, b = new Basket(all, 1, { lost: 2, down: 4, from })
    expect([b.lost, b.down]).toEqual([2 + 6, 10])
  })
  it('a worm in the basket costs three', () => {
    const b = new Basket([{ at: 10, x: 0, kind: 0, worm: true }, { at: 20, x: 0.5, kind: 0, worm: false }])
    expect(b.tick(30, 0)).toEqual(['worm', 'lost'])
    expect(b.lost).toBe(WORM_COST + 1)
    expect(land({ at: 0, x: 0, kind: 0, worm: true }, 0.25)).toBe('dodged')
    expect(land({ at: 0, x: 0, kind: 0, worm: false }, 0.25)).toBe('caught')
  })
  it('right edge down is right, flat or upright, on both kinds of phone', () => {
    const lean = (flipped: boolean, upright: boolean, degrees: number) => {
      const roll = new Roll(flipped), r = (degrees * Math.PI) / 180, way = flipped ? -1 : 1
      const a = { x: -G * Math.sin(r) * way, y: (upright ? G * Math.cos(r) : 0) * way, z: (upright ? 0 : G * Math.cos(r)) * way }
      for (let t = 1; t < 800; t += 16) roll.push(a, t)
      return roll.lean
    }
    for (const flipped of [false, true]) for (const upright of [false, true]) {
      expect(lean(flipped, upright, 15)).toBeCloseTo(0.5, 1)
      expect(lean(flipped, upright, -15)).toBeCloseTo(-0.5, 1)
      expect(lean(flipped, upright, 70)).toBe(1)
    }
  })
  it('knows an iPhone and an iPad, and takes nothing else for one', () => {
    expect(isApple('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120', 5)).toBe(true)
    expect(isApple('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.0 Safari/605', 5)).toBe(true)
    expect(isApple('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130', 0)).toBe(false)
    expect(isApple('Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/130 Mobile', 5)).toBe(false)
  })
  it('a place survives the journey', () => {
    for (const x of [-1, -0.5, 0, 0.33, 1]) expect(readX(packX(x))).toBeCloseTo(x, 1)
  })
  it('fewest lost wins; a phone that has gone loses everything', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ['an', 'bi', 'cu']) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'hung-qua', size: 0 } } })
    for (let i = 0; i < 3000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const passed = now - show.startAt, over = show.phase === 'play' && passed > fruitEnd(show.fruit)
      say('an', { turns: 4, ms: over ? passed : null })
      say('bi', { turns: 2, ms: over ? passed : null })
      if (show.phase !== 'play') say('cu', {})
    }
    expect(show.players.map((p) => p.rank)).toEqual([2, 1, 3])
    expect(show.players[2].times).toEqual([allLost(show.fruit)])
    expect(show.best['hung-qua-0']).toEqual({ ms: 2, name: 'bi' })
  })
  it('the TV knows which piece was lost', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (more: Partial<PhoneSays>) => show.hear({ t: 'phone', id: 'an', name: 'an', step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    say({})
    say({ wish: { n: 1, what: { k: 'play', game: 'hung-qua', size: 2 } } })
    while (show.phase !== 'play') { show.tick(now += 50); say({}) }
    const at = show.fruit.findIndex((d) => d.worm), cost = (n: number) => (n > at ? WORM_COST : 0) + (n > at + 2 ? 1 : 0)
    // In one go, and late.
    for (const n of [1, at, at + 1, at + 4]) say({ count: packX(0.5, n), turns: cost(n) })
    expect([show.players[0].down, show.players[0].missed]).toEqual([at + 4, [at, at + 1]])
    expect(readX(packX(0.5, 40))).toBeCloseTo(0.5, 1)
  })
  it('a better bot loses less', () => {
    const lost = (skill: number) => { let sum = 0; for (let luck = 0; luck < 30; luck++) sum += botMove({ game: 'hung-qua', size: 1, luck, goal: 0, lamps: [], cue: { bees: [], pot: 0 }, birds: 0, line: 0 }, skill, luck, 60000).turns; return sum / 30 }
    expect(lost(0.95)).toBeLessThan(lost(0.4))
    expect(lost(0.4)).toBeLessThan(lost(0.05))
  })
})
