import { botMove } from '@/lib/games/real-action/bots'
import type { GameId, Size } from '@/lib/games/real-action/games'
import { beatAt, beats, judgePull, Puller, pullOf, ROPE_LIMIT_MS, ropeAt, sidesOf } from '@/lib/games/real-action/rope'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]

describe('Kéo Co', () => {
  it('the beat gets faster, but never faster than an arm', () => {
    for (const size of SIZES) {
      const all = beats(size), gaps = all.slice(1).map((b, i) => b - all[i])
      expect(gaps[gaps.length - 1]).toBeLessThan(gaps[0])
      expect(Math.min(...gaps)).toBeGreaterThan(650)
      expect(all[all.length - 1]).toBeLessThan(ROPE_LIMIT_MS)
    }
  })
  it('knows which beat is next and how long ago the last one was', () => {
    const [a, b] = beats(1)
    expect(beatAt(1, 0)).toMatchObject({ n: 0, left: a, since: Infinity })
    expect(beatAt(1, a + 10)).toMatchObject({ n: 1, left: b - a - 10, since: 10 })
  })
  it('judges by the beat, and forgives late a little more than early', () => {
    const at = beats(0)[3]
    expect([-300, -200, -100, 0, 170, 300, 400].map((d) => judgePull(0, at + d).pull)).toEqual(['miss', 'soft', 'clean', 'clean', 'clean', 'soft', 'miss'])
  })
  it('wild shaking is worth far less than pulling on the beat', () => {
    for (const size of SIZES) {
      const wild = new Puller(size), good = new Puller(size)
      let n = 0
      for (let ms = 100; ms < ROPE_LIMIT_MS; ms += 400) wild.tick(++n, ms)
      beats(size).forEach((b, i) => good.tick(i + 1, b + 60))
      expect(good.power).toBe(beats(size).length)
      expect(wild.power).toBeLessThan(good.power * 0.6)
    }
  })
  it('one pull counts once, and the TV can read how it was', () => {
    const p = new Puller(1), [a] = beats(1)
    expect(p.tick(1, a)).toBe(true)
    expect(p.tick(1, a)).toBe(false)
    expect(p.tick(2, a + 90)).toBe(false)
    expect(p.power).toBe(1)
    expect(pullOf(p.code)).toBe('clean')
  })
  it('sides change, are as even as can be, and the rope counts by the head', () => {
    for (const n of [2, 3, 4]) for (let run = 1; run < 7; run++) expect(Math.abs(sidesOf(n, run).filter((s) => s === 0).length - n / 2)).toBeLessThanOrEqual(0.5)
    expect(new Set([1, 2, 3].map((run) => sidesOf(4, run).join())).size).toBe(3)
    expect(ropeAt([{ side: 0, turns: 2 }, { side: 0, turns: 2 }, { side: 1, turns: 2 }])).toBe(0)
    expect(ropeAt([{ side: 0, turns: 0 }, { side: 1, turns: 9 }])).toBe(1)
  })

  const evening = (names: string[]) => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    names.forEach((id) => say(id, {}))
    say(names[0], { wish: { n: 1, what: { k: 'play', game: 'keo-co', size: 0 } } })
    const play = (power: (id: string, passed: number) => number) => {
      for (let i = 0; i < 3000 && show.phase !== 'board'; i++) {
        show.tick(now += 50)
        names.forEach((id) => say(id, show.phase === 'play' ? { turns: power(id, now - show.startAt), count: 7 } : {}))
      }
      expect(show.phase).toBe('board')
    }
    return { show, play }
  }
  it('a side wins together, and its time can be a record', () => {
    const { show, play } = evening(['an', 'bi', 'cu', 'du'])
    play((id, passed) => (show.players.find((p) => p.id === id)?.side === 1 ? passed / 1600 : 0))
    for (const p of show.players) expect([p.rank, p.won]).toEqual(p.side === 1 ? [1, 3] : [3, 0])
    expect(show.best['keo-co-0'].ms).toBeLessThan(15000)
  })
  it('nobody better: a draw when the time is up, and no record', () => {
    const { show, play } = evening(['an', 'bi'])
    play(() => 1)
    expect(show.players.map((p) => [p.rank, p.won])).toEqual([[1, 0], [1, 0]])
    expect(show.best['keo-co-0']).toBeUndefined()
  })
  it('alone one gets somebody to pull against, and no phone can invent pulls', () => {
    const { show, play } = evening(['an'])
    expect(show.racers.map((p) => p.bot)).toEqual([false, true])
    let most = 0
    play((_, passed) => { most = Math.max(most, show.players[0].turns - beats(0).filter((b) => b <= passed + 450).length); return 99 })
    expect(most).toBeLessThanOrEqual(0)
  })
  it('a better bot pulls better', () => {
    const power = (skill: number) => { let sum = 0; for (let luck = 0; luck < 40; luck++) sum += botMove({ game: 'keo-co' as GameId, size: 1, luck, goal: 3, lamps: [], cue: { bees: [], pot: 0 }, birds: 0, line: 0 }, skill, luck, 30000).turns; return sum }
    expect(power(0.9)).toBeGreaterThan(power(0.5))
    expect(power(0.5)).toBeGreaterThan(power(0.1))
  })
})
