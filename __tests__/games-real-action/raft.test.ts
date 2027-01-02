import { drawCup, GAMES, scoreText, TOGETHER, type Size } from '@/lib/games/real-action/games'
import { DAZED_MS, flowers, HULL, Raft, REACH, river, riverEnd, ROCK_COST, starsOf, type Drift, type Rower } from '@/lib/games/real-action/raft'
import { packX } from '@/lib/games/real-action/fruit'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
const rower = (x: number, more: Partial<Rower> = {}): Rower => ({ id: 'an', here: true, kid: false, x, ...more })
const at = (ms: number, x: number, rock = false): Drift => ({ at: ms, x, rock })
function run(raft: Raft, crew: readonly Rower[], from: number, to: number) { for (let ms = from; ms <= to; ms += 16) raft.tick(ms, crew) }

describe('Chèo Thuyền', () => {
  it('the same river for the same seed, all of it on the water, and always a way past the rocks', () => {
    for (const size of SIZES) for (let seed = 0; seed < 60; seed++) {
      const all = river(seed, size)
      expect(all).toEqual(river(seed, size))
      expect(flowers(all)).toBeGreaterThan(20)
      for (const d of all) expect(Math.abs(d.x)).toBeLessThanOrEqual(1)
      for (const r of all.filter((d) => d.rock)) for (const f of all.filter((d) => !d.rock && d.at === r.at)) expect(Math.abs(f.x - r.x)).toBeGreaterThan(HULL)
    }
    expect(river(3, 2).filter((d) => d.rock).length).toBeGreaterThan(river(3, 0).filter((d) => d.rock).length)
  })
  it('goes where all of them lean on the average; whoever is away does not count', () => {
    const both = new Raft([]), against = new Raft([]), away = new Raft([])
    run(both, [rower(1), rower(1)], 0, 500)
    run(against, [rower(1), rower(-1)], 0, 500)
    run(away, [rower(1), rower(-1, { here: false })], 0, 500)
    expect(both.x).toBeGreaterThan(0.3)
    expect(against.x).toBeCloseTo(0)
    expect(away.x).toBeCloseTo(both.x)
    run(both, [rower(1)], 500, 3000)
    expect(both.x).toBeLessThanOrEqual(1)
  })
  it('takes what is near, loses what is not, and every thing counts once', () => {
    const raft = new Raft([at(1000, REACH - 0.02), at(1500, REACH + 0.05), at(2000, 0)])
    run(raft, [rower(0)], 0, 4000)
    expect([raft.got, raft.lost, raft.bumps, raft.left]).toEqual([2, 1, 0, 0])
    expect(raft.taken).toEqual([0, 2])
  })
  it('a rock costs three flowers, and nobody steers for a moment', () => {
    const raft = new Raft([at(1000, 0.1, true)])
    run(raft, [rower(0)], 0, 1000)
    run(raft, [rower(1)], 1000, 1000 + DAZED_MS - 100)
    expect(raft.bad).toBe(ROCK_COST)
    // Away from the rock, however they lean.
    expect(raft.x).toBeLessThan(0)
    run(raft, [rower(1)], 1000 + DAZED_MS, 3000)
    expect(raft.x).toBeGreaterThan(0.3)
  })
  it('with a child on board the boat reaches further, rocks are as they are', () => {
    const all = [at(1000, REACH * 1.15), at(1200, HULL + 0.02, true)], kid = new Raft(all), plain = new Raft(all)
    run(kid, [rower(0, { kid: true })], 0, 2000)
    run(plain, [rower(0)], 0, 2000)
    expect([kid.got, plain.got, kid.bumps]).toEqual([1, 0, 0])
  })
  it('a TV that was asleep has lost what went by, and no more', () => {
    const all = river(4, 1), raft = new Raft(all)
    raft.tick(0, [rower(0)])
    raft.tick(20000, [rower(0)])
    expect(raft.got + raft.lost).toBe(flowers(all.filter((d) => d.at <= 20000)))
    expect(raft.left).toBe(flowers(all.filter((d) => d.at > 20000)))
  })
  it('can be done well, and not by sitting still', () => {
    for (const size of SIZES) for (let seed = 0; seed < 10; seed++) {
      const all = river(seed, size), good = new Raft(all), idle = new Raft(all)
      for (let ms = 0; ms < riverEnd(all); ms += 16) { good.tick(ms, [rower(good.lean(1, ms))]); idle.tick(ms, [rower(0)]) }
      expect(starsOf(good.bad, flowers(all))).toBe(3)
      expect(starsOf(idle.bad, flowers(all))).toBeLessThan(3)
      expect(idle.bad).toBeGreaterThan(good.bad)
    }
  })
  it('is not part of a cup, and says what was lost', () => {
    for (let i = 0; i < 50; i++) expect(drawCup(7, {}, Math.random).some((g) => TOGETHER.includes(g))).toBe(false)
    expect(GAMES.filter((g) => TOGETHER.includes(g.id))).toHaveLength(TOGETHER.length)
    expect([scoreText('cheo-thuyen', 0), scoreText('cheo-thuyen', 4)]).toEqual(['không hụt bông nào', 'hụt 4 bông'])
  })
  it('two phones steer one boat, and both get the same', () => {
    const show = new Show(0, 3), ids = ['an', 'bi']
    let now = 0
    const say = (id: string, more: Partial<PhoneSays> = {}) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 2, shaky: false, count: packX(0), ms: null, wish: null, ...more }, now)
    ids.forEach((id) => say(id))
    say('an', { wish: { n: 1, what: { k: 'play', game: 'cheo-thuyen', size: 0 } } })
    for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
      show.tick(now += 20)
      const { raft } = show
      ids.forEach((id) => say(id, raft && show.phase === 'play' ? { count: packX(raft.lean(1, now - show.startAt)) } : {}))
    }
    expect(show.phase).toBe('board')
    expect(show.racers.map((p) => [p.rank, p.won])).toEqual([[1, 3], [1, 3]])
    expect(show.racers[0].times).toEqual(show.racers[1].times)
    expect(Object.values(show.best)[0].name).toBe('cả đội')
  })
})
