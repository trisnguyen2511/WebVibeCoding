/** @jest-environment node */
import { ARRAY, Battle, seeded, SPEC, type Fighter } from '@/lib/games/ar/war'
import { callOf, dailyOf, dayOf, goalText, isOpen, met, MISSIONS, missionOf, nextOf, numberOf, PUZZLES, starsFor, streakOf } from '@/lib/games/ar/war-campaign'
import { GuestWar, HostWar, War, type Taste, type WarMsg } from '@/lib/games/ar/war-room'
import { FakeNet } from '../helpers/fake-hub'

jest.useFakeTimers()
const wait = (ms: number) => jest.advanceTimersByTime(ms)
const TASTE: Taste = { length: 1.35, level: 'vua', map: 'dong', mode: 'quan', budget: 600 }
const open: War[] = []
afterEach(() => { open.splice(0).forEach((w) => w.close()); wait(200) })

const array = (gold: number, more = {}) => new Battle(seeded(3), { mode: 'quan', gold: [gold, gold], ...more })
const put = (b: Battle, what: Fighter, x: number, z = 0, side: 0 | 1 = 0) => b.command(side, { c: 'put', what, age: 0, x, z })
const fight = (b: Battle) => { while (b.winner === null && b.time < 200) b.step(); return b }

describe('setting up an army', () => {
  test('costs gold, only on one\'s own half, and only what the age allows', () => {
    const b = array(130)
    expect(put(b, 'kiem', 3)).toBe(false)
    expect(put(b, 'kiem', -0.5)).toBe(false)
    expect(put(b, 'ngua', -3)).toBe(false)
    expect(put(b, 'kiem', -3)).toBe(true)
    expect(put(b, 'cung', -6)).toBe(true)
    expect(put(b, 'cung', -6)).toBe(false)
    expect(b.camps[0].gold).toBe(130 - SPEC[0].kiem.cost - SPEC[0].cung.cost)
    expect(put(b, 'kiem', 3, 0, 1)).toBe(true)
  })

  test('nobody stands on top of anybody, and there is an end to it', () => {
    const b = array(9999)
    for (let i = 0; i < 40; i++) put(b, 'kiem', -4)
    expect(b.units).toHaveLength(ARRAY.most)
    for (const u of b.units) for (const o of b.units) if (u !== o) expect(Math.hypot(u.x - o.x, u.z - o.z)).toBeGreaterThan(0.1)
  })

  test('one can be moved or taken back for the full price, until all is ready', () => {
    const b = array(200)
    put(b, 'kiem', -3)
    const { id } = b.units[0]
    expect(b.command(0, { c: 'move', ids: [id], x: -7, z: 2 })).toBe(true)
    expect(b.units[0]).toMatchObject({ x: -7, z: 2 })
    expect(b.command(0, { c: 'move', ids: [id], x: 7, z: 2 })).toBe(false)
    expect(b.command(1, { c: 'lift', ids: [id] })).toBe(false)
    expect(b.command(0, { c: 'lift', ids: [id] })).toBe(true)
    expect(b.camps[0].gold).toBe(200)
    expect(b.command(0, { c: 'ready' })).toBe(false)
    put(b, 'kiem', -3)
    expect(b.command(0, { c: 'ready' })).toBe(true)
    expect(put(b, 'kiem', -4)).toBe(false)
    expect(b.command(0, { c: 'lift' })).toBe(false)
  })

  test('nobody interferes once it has begun', () => {
    const b = array(500)
    put(b, 'kiem', -3)
    put(b, 'kiem', 3, 0, 1)
    b.step()
    for (const cmd of [{ c: 'power', x: 3, z: 0 }, { c: 'fire', x: 3, z: 0 }, { c: 'buy', what: 'kiem' }, { c: 'put', what: 'kiem', age: 0, x: -3, z: 0 }, { c: 'move', ids: [1, 2], x: -3, z: 0 }] as const) expect(b.command(0, cmd)).toBe(false)
  })

  test('the machine spends its gold on its own half', () => {
    const b = array(1200)
    expect(b.command(1, { c: 'auto' })).toBe(true)
    expect(b.camps[1].gold).toBeLessThan(60)
    expect(b.units.length).toBeGreaterThan(5)
    for (const u of b.units) expect(u.x).toBeGreaterThanOrEqual(ARRAY.apart)
  })
})

describe('two armies', () => {
  test('fight to the last man, without gold or castles', () => {
    const b = array(600)
    for (const z of [-2, -1, 0, 1]) put(b, 'kiem', -4, z)
    for (const z of [-1, 1]) put(b, 'kiem', 4, z, 1)
    fight(b)
    expect(b.winner).toBe(0)
    expect(b.units.some((u) => u.side === 1)).toBe(false)
    expect(b.left(0)).toBeGreaterThan(0.2)
    expect(b.left(1)).toBe(0)
    expect(b.camps.map((c) => c.hp)).toEqual(b.whole)
  })

  test('what beats whom still holds', () => {
    const duel = (a: Fighter, c: Fighter, na: number, nc: number) => {
      const b = array(2000)
      for (let i = 0; i < na; i++) put(b, a, -4, i - na / 2)
      for (let i = 0; i < nc; i++) put(b, c, 4, i - nc / 2, 1)
      return fight(b).winner
    }
    expect(duel('giao', 'lon', 4, 1)).toBe(0)
    expect(duel('cung', 'giao', 4, 4)).toBe(0)
    expect(duel('kiem', 'cung', 4, 4)).toBe(0)
  })

  test('the same set-up ends the same way', () => {
    const run = () => {
      const b = array(1500)
      b.command(0, { c: 'auto' })
      b.command(1, { c: 'auto' })
      fight(b)
      return [b.winner, b.time, b.units.length]
    }
    expect(run()).toEqual(run())
  })
})

describe('puzzles', () => {
  test('are a list of their own, one opening the next', () => {
    expect(nextOf('12')?.id).toBe('13')
    expect(nextOf('16')).toBeNull()
    expect(nextOf(PUZZLES[0].id)).toBe(PUZZLES[1])
    expect(nextOf(PUZZLES[PUZZLES.length - 1].id)).toBeNull()
    expect(missionOf('q3')).toBe(PUZZLES[2])
    expect(numberOf(PUZZLES[2])).toBe(3)
    expect(isOpen('q1', {})).toBe(true)
    expect(isOpen('q2', { 1: 3 })).toBe(false)
    expect(isOpen('q2', { q1: 1 })).toBe(true)
    expect(new Set([...MISSIONS, ...PUZZLES].map((m) => m.id)).size).toBe(MISSIONS.length + PUZZLES.length)
  })

  test.each(PUZZLES.map((m) => [m.id, m] as const))('%s can be set up: enemies on their own half, stars within the gold', (_, m) => {
    const b = new Battle(seeded(1), m.setup)
    expect(b.units.length).toBeGreaterThan(0)
    for (const u of b.units) { expect(u.side).toBe(1); expect(u.x).toBeGreaterThanOrEqual(ARRAY.apart) }
    const [two, three] = m.goals.map((g) => (g.k === 'spent' ? g.most : NaN))
    expect(three).toBeLessThan(two)
    expect(two).toBeLessThan(m.setup.gold![0])
  })

  test('alone it can go twice as fast, but not with a soldier in hand', () => {
    const w = new War(TASTE)
    open.push(w)
    w.choose(PUZZLES[0])
    w.fast = true
    w.see('build')
    wait(300)
    w.do({ c: 'put', what: 'cung', age: 0, x: -5, z: 0 })
    w.do({ c: 'ready' })
    wait(200)
    while (w.snap.stage === 'count') wait(100)
    const from = w.snap.time
    wait(1000)
    expect(w.snap.rate).toBe(2)
    expect(w.snap.time - from).toBeCloseTo(2, 0)
    const free = new War({ ...TASTE, mode: 'thanh' })
    open.push(free)
    free.fast = true
    free.see('build')
    wait(8000)
    expect(free.snap.stage).toBe('play')
    expect(free.snap.rate).toBe(2)
    // With a soldier in hand it is the usual speed again.
    free.do({ c: 'buy', what: 'kiem' })
    wait(3000)
    const { id } = free.snap.units.find((u) => u.side === 0)!
    free.do({ c: 'lead', id })
    wait(200)
    const at = free.snap.time
    wait(1000)
    expect(free.snap.rate).toBeUndefined()
    expect(free.snap.time - at).toBeCloseTo(1, 0)
  })

  test('the first: four archers are enough for all three stars, and they are still there for the next try', () => {
    const w = new War(TASTE)
    open.push(w)
    w.choose(PUZZLES[0])
    w.see('build')
    wait(300)
    expect(w.snap.stage).toBe('place')
    for (const z of [-3, -2, -1, 0]) w.do({ c: 'put', what: 'cung', age: 0, x: -5, z })
    wait(5000)
    expect(w.snap.stage).toBe('place')
    w.do({ c: 'ready' })
    wait(200)
    expect(w.snap.stage).toBe('count')
    wait(40000)
    expect(w.snap).toMatchObject({ stage: 'over', winner: 0 })
    expect(met({ k: 'spent', most: 240 }, w.snap, PUZZLES[0])).toBe(true)
    expect(met({ k: 'spent', most: 239 }, w.snap, PUZZLES[0])).toBe(false)
    expect(starsFor(PUZZLES[0], w.snap)).toBe(3)
    expect(goalText({ k: 'spent', most: 240 })).toMatch(/240 vàng/)
    w.again()
    expect(w.snap.units.filter((u) => u.side === 0)).toHaveLength(4)
    w.choose(PUZZLES[1])
    expect(w.snap.units.filter((u) => u.side === 0)).toHaveLength(0)
  })
})

describe('the puzzle of the day', () => {
  const days = Array.from({ length: 40 }, (_, i) => dayOf(new Date(2027, 0, 1 + i)))

  test('is the same all day for everybody, and another one tomorrow', () => {
    expect(dailyOf(days[3])).toEqual(dailyOf(days[3]))
    expect(new Set(days.map((d) => JSON.stringify(dailyOf(d).setup))).size).toBe(days.length)
    expect(callOf(dailyOf(days[0]))).toBe('Câu đố hôm nay')
    expect(dailyOf('2027-01-02').name).toBe('Thứ bảy, 2/1')
    expect(nextOf(dailyOf(days[0]).id)).toBeNull()
    expect(isOpen(dailyOf(days[0]).id, {})).toBe(true)
  })

  test('has an army to beat, and something missing from mine', () => {
    for (const d of days) {
      const m = dailyOf(d)
      const b = new Battle(seeded(1), m.setup)
      expect(b.units.length).toBeGreaterThan(3)
      for (const u of b.units) expect(u.x).toBeGreaterThanOrEqual(ARRAY.apart)
      expect(m.setup.only![0]).toHaveLength(6)
    }
  })

  test('days in a row: today may still come, a gap ends it', () => {
    const on = (...ds: number[]) => Object.fromEntries(ds.map((d) => [`ngay-2027-01-${String(d).padStart(2, '0')}`, 1]))
    const today = new Date(2027, 0, 9, 23, 30)
    expect(streakOf({}, today)).toBe(0)
    expect(streakOf(on(9), today)).toBe(1)
    expect(streakOf(on(6, 7, 8), today)).toBe(3)
    expect(streakOf(on(5, 7, 8, 9), today)).toBe(3)
    expect(streakOf(on(7), today)).toBe(0)
  })
})

describe('in a room', () => {
  const playing = () => {
    const net = new FakeNet<WarMsg>()
    const host = new HostWar(TASTE, { id: 'h', name: 'Tí', code: 'ABCDE' }, net.hub())
    const guest = new GuestWar({ ...TASTE, mode: 'thanh' }, { id: 'g', name: 'Sửu', code: 'ABCDE' }, () => net.dial())
    open.push(host, guest)
    wait(300)
    host.see('build')
    guest.see('build')
    wait(500)
    return { host, guest }
  }

  test('both set up with the same gold, and it begins once both are done', () => {
    const { host, guest } = playing()
    expect(guest.snap).toMatchObject({ stage: 'place', mode: 'quan' })
    expect(guest.snap.camps.map((c) => c.gold)).toEqual([600, 600])
    guest.do({ c: 'put', what: 'giao', age: 1, x: 4, z: 1 })
    wait(300)
    expect(host.snap.units).toMatchObject([{ side: 1, kind: 'giao', age: 1 }])
    guest.do({ c: 'lift' })
    wait(300)
    expect(host.snap.units).toHaveLength(0)
    guest.do({ c: 'auto' })
    guest.do({ c: 'ready' })
    wait(300)
    expect(host.snap.stage).toBe('place')
    expect(host.snap.camps.map((c) => c.ready)).toEqual([false, true])
    host.do({ c: 'put', what: 'kiem', age: 0, x: -4, z: 0 })
    host.do({ c: 'ready' })
    wait(300)
    expect(guest.snap.stage).toBe('count')
    wait(40000)
    expect(guest.snap).toMatchObject({ stage: 'over', winner: 1 })
  })

  test('whoever takes too long gets what is there, or an army from the machine', () => {
    const { host, guest } = playing()
    host.do({ c: 'put', what: 'kiem', age: 0, x: -4, z: 0 })
    wait(91000)
    expect(host.snap.stage).not.toBe('place')
    expect(guest.snap.units.filter((u) => u.side === 0).length).toBeLessThanOrEqual(1)
    expect(guest.snap.camps[1].ready).toBe(true)
  })
})
