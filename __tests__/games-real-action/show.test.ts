import { countBirds, place, roundsOf, sky, SKY_H, SKY_W } from '@/lib/games/real-action/birds'
import { bestKey, award, rankAll, thickness, type GameId, type Size } from '@/lib/games/real-action/games'
import { Show, total, type Player } from '@/lib/games/real-action/show'
import type { PhoneSays, Wish } from '@/lib/games/real-action/wire'

/** A TV and some phones, with a clock that is moved by hand. */
function evening(...names: string[]) {
  const show = new Show(0, 5)
  let now = 0
  const phones = new Map<string, PhoneSays>()
  const say = (id: string, more: Partial<PhoneSays> = {}) => {
    const old = phones.get(id) ?? { t: 'phone', id, name: id, step: '', ready: false, turns: 0, shaky: false, count: 0, ms: null, wish: null }
    const next: PhoneSays = { ...old, ...more }
    phones.set(id, next)
    return show.hear(next, now)
  }
  const asleep = new Set<string>()
  const run = (ms: number, each?: () => void) => {
    for (const end = now + ms; now < end;) {
      now += 50
      each?.()
      for (const id of Array.from(phones.keys())) if (!asleep.has(id)) say(id)
      show.tick(now)
    }
  }
  const wish = (id: string, what: Wish) => say(id, { wish: { n: (phones.get(id)?.wish?.n ?? 0) + 1, what } })
  const ready = () => { for (const id of Array.from(phones.keys())) say(id, { step: show.step, ready: true, turns: 3 }) }
  const until = (phase: string, each?: () => void) => { for (let i = 0; i < 4000 && show.phase !== phase; i++) run(50, each); expect(show.phase).toBe(phase) }
  /** Everybody gets to the start of the race. */
  const start = (what: Wish) => { wish(names[0], what); ready(); until('play') }
  for (const n of names) say(n)
  run(100)
  return { show, say, run, wish, ready, until, start, asleep, phones, now: () => now, p: (id: string) => show.players.find((q) => q.id === id) as Player }
}
const PAPER: Wish = { k: 'play', game: 'quan-giay', size: 0 }
const BIRDS: Wish = { k: 'play', game: 'dem-chim', size: 0 }

describe('the room', () => {
  it('seats four, each with their own animal, and no more', () => {
    const e = evening('an', 'bi', 'cu', 'do')
    expect(e.show.players.map((p) => p.face)).toEqual([0, 1, 2, 3])
    expect(e.say('ba')).toBe(false)
    e.say('bi', { bye: true })
    expect(e.say('ba')).toBe(true)
    expect(e.p('ba').face).toBe(1)
  })
  it('everybody gets the animal they ask for, unless it is taken', () => {
    const e = evening()
    e.say('an', { face: 6 })
    e.say('bi', { face: 6 })
    expect([e.p('an').face, e.p('bi').face]).toEqual([6, 0])
    e.say('bi', { face: 4 })
    expect(e.p('bi').face).toBe(4)
    for (const bad of [8, -1, 1.5]) e.say('bi', { face: bad })
    expect(e.p('bi').face).toBe(4)
    e.wish('an', PAPER)
    e.say('bi', { face: 2 })
    expect(e.p('bi').face).toBe(4)
  })
  it('only the captain chooses, and a wish is granted once', () => {
    const e = evening('an', 'bi')
    e.wish('bi', PAPER)
    expect(e.show.phase).toBe('lobby')
    e.wish('an', PAPER)
    expect(e.show.phase).toBe('try')
    e.run(500)
    expect(e.show.run).toBe(1)
  })
  it('an old wish of a phone that the TV has just met does nothing', () => {
    const e = evening()
    e.say('an', { wish: { n: 7, what: PAPER } })
    e.run(500)
    expect(e.show.phase).toBe('lobby')
  })
  it('hands the lead on when the captain is away, and frees the seat later', () => {
    const e = evening('an', 'bi')
    e.asleep.add('an')
    e.run(6000)
    expect(e.show.captain?.id).toBe('bi')
    expect(e.show.players).toHaveLength(2)
    e.run(30000)
    expect(e.show.players).toHaveLength(1)
  })
  it('anybody can say what would be nice, and that is over once it is played', () => {
    const e = evening('an', 'bi')
    e.wish('bi', { k: 'like', game: 'nem-vong' })
    expect(e.show.phase).toBe('lobby')
    expect(e.show.says(0).people.map((p) => p.like)).toEqual([null, 'nem-vong'])
    e.wish('an', PAPER)
    expect(e.p('bi').like).toBe('nem-vong')
    e.wish('an', { k: 'menu' })
    e.wish('an', { k: 'play', game: 'nem-vong', size: 0 })
    expect(e.p('bi').like).toBeNull()
    e.wish('bi', { k: 'like', game: 'dem-chim' })
    e.wish('bi', { k: 'like', game: null })
    expect(e.p('bi').like).toBeNull()
    e.wish('bi', { k: 'like', game: 'gi-do' as GameId })
    expect(e.p('bi').like).toBeNull()
  })
  it('the captain can hand the choice to somebody who is there, and nobody can take it', () => {
    const e = evening('an', 'bi', 'cu')
    e.wish('bi', { k: 'lead', id: 'bi' })
    expect(e.show.captain?.id).toBe('an')
    e.wish('an', { k: 'lead', id: 'nobody' })
    expect(e.show.captain?.id).toBe('an')
    e.wish('an', { k: 'lead', id: 'cu' })
    expect(e.show.captain?.id).toBe('cu')
    e.wish('an', PAPER)
    expect(e.show.phase).toBe('lobby')
    // Whoever has it may go away: somebody else has to choose then.
    e.asleep.add('cu')
    e.run(6000)
    expect(e.show.captain?.id).toBe('an')
  })
  it('keeps seats and points over a reload of the TV', () => {
    const e = evening('an')
    e.p('an').points = 4
    const again = new Show(0, 5, e.show.kept)
    expect(again.players[0]).toMatchObject({ id: 'an', points: 4, face: 0 })
  })
})

describe('Quấn Giấy', () => {
  it('waits until everybody has shown the move', () => {
    const e = evening('an', 'bi')
    e.wish('an', PAPER)
    e.say('an', { step: e.show.step, ready: true })
    e.run(5000)
    expect(e.show.phase).toBe('try')
    e.say('bi', { step: e.show.step, ready: true })
    // The last one gets to see that it was right, too.
    e.run(700)
    expect(e.show.phase).toBe('try')
    e.run(800)
    expect(e.show.phase).toBe('count')
  })
  it('or until the captain is tired of waiting', () => {
    const e = evening('an', 'bi')
    e.wish('an', PAPER)
    e.wish('an', { k: 'now' })
    expect(e.show.phase).toBe('count')
  })
  it('the first empty roll ends it; the rest are ranked by what they have', () => {
    const e = evening('an', 'bi', 'cu')
    e.start(PAPER)
    const t0 = e.show.startAt, step = e.show.step
    e.until('reveal', () => {
      const s = (e.now() - t0) / 1000
      e.say('an', { step, turns: Math.min(15, s * 2) })
      e.say('bi', { step, turns: Math.min(15, s * 3), ms: s >= 5 ? 5000 : null })
      e.say('cu', { step, turns: Math.min(15, s * 1) })
    })
    expect(e.now() - t0).toBeLessThan(6500)
    expect(['an', 'bi', 'cu'].map((n) => e.p(n).rank)).toEqual([2, 1, 3])
    expect(['an', 'bi', 'cu'].map((n) => e.p(n).points)).toEqual([1, 3, 0])
    // The phones must not give the result away before the TV does.
    expect(e.show.says(e.now()).people.every((s) => s.rank === 0 && s.points === 0)).toBe(true)
    e.until('board')
    expect(e.show.says(e.now()).people.map((s) => s.rank)).toEqual([2, 1, 3])
    expect(e.show.best[bestKey('quan-giay', 0)]).toEqual({ ms: 5000, name: 'bi' })
    e.wish('an', { k: 'again' })
    expect(e.show.phase).toBe('count')
    expect(e.p('bi').turns).toBe(0)
  })
  it('does not believe an arm faster than an arm, nor what was done before the start', () => {
    const e = evening('an')
    e.wish('an', PAPER)
    e.ready()
    e.until('count')
    e.say('an', { step: e.show.step, turns: 15, ms: 10 })
    expect(e.p('an').turns).toBe(0)
    e.until('play')
    e.run(500)
    expect(e.p('an').turns).toBeLessThan(6)
    expect(e.p('an').ms).toBe(null)
  })
  it('ends after a minute even if nobody moves', () => {
    const e = evening('an', 'bi')
    e.start(PAPER)
    e.run(61000)
    expect(e.show.phase).toBe('reveal')
    expect(e.p('an').rank).toBe(1)
    expect(e.p('bi').rank).toBe(1)
    expect(e.p('an').points).toBe(0)
    expect(e.show.best).toEqual({})
  })
  it('only a finished roll reads 30.0 mm', () => {
    expect(thickness(15, 15)).toBe(30)
    expect(thickness(14.99, 15)).toBe(29.9)
    expect(thickness(7.5, 15)).toBe(15)
    expect(thickness(-1, 15)).toBe(0)
  })
})

describe('Đếm Chim', () => {
  it('adds the times up, plus six seconds for a wrong answer', () => {
    const e = evening('an', 'bi')
    e.start(BIRDS)
    for (let r = 0; r < roundsOf(0); r++) {
      e.until('play')
      expect(e.show.round).toBe(r)
      const step = e.show.step
      e.run(2000)
      e.say('an', { step, count: e.show.birds, ms: 2000 })
      e.run(1000)
      expect(e.show.phase).toBe('play')
      e.say('bi', { step, count: e.show.birds + (r === 1 ? 1 : 0), ms: 3000 })
      e.run(100)
      expect(e.show.phase).toBe('reveal')
      for (const id of ['an', 'bi']) e.say(id, { count: 0, ms: null })
      if (r + 1 < roundsOf(0)) e.until('count')
    }
    expect(total(e.p('an'))).toBe(10000)
    expect(total(e.p('bi'))).toBe(21000)
    expect([e.p('an').rank, e.p('bi').rank]).toEqual([1, 2])
    e.until('board')
  })
  it('guessing is never quicker than counting', () => {
    const e = evening('an')
    e.start(BIRDS)
    e.run(300)
    e.say('an', { step: e.show.step, count: 99, ms: 300 })
    e.run(100)
    expect(total(e.p('an'))).toBe(700 + e.show.birds * 450 + 6000)
  })
  it('does not wait for a phone that is gone', () => {
    const e = evening('an', 'bi')
    e.start(BIRDS)
    e.asleep.add('bi')
    e.run(6000)
    e.say('an', { step: e.show.step, count: e.show.birds, ms: 6000 })
    e.run(200)
    expect(e.show.phase).toBe('reveal')
    expect(e.p('bi').wrong).toBe(1)
  })
  it('a phone cannot claim to have been much faster than the TV saw', () => {
    const e = evening('an')
    e.start(BIRDS)
    e.run(5000)
    e.say('an', { step: e.show.step, count: 1, ms: 10 })
    expect(e.p('an').ms).toBeGreaterThan(3000)
  })
  it.each([0, 1, 2] as Size[])('every sky of size %p is fair: all inside, nothing hidden, always the same', (size) => {
    for (let seed = 1; seed < 40; seed++)
      for (let r = 0; r < roundsOf(size); r++) {
        const list = sky(seed, size, r)
        expect(sky(seed, size, r)).toEqual(list)
        expect(countBirds(list)).toBeGreaterThanOrEqual(2)
        for (const f of list) {
          for (const t of [0, 1, 2, 3]) {
            const { x, y } = place(f, t)
            expect(x - f.size / 2).toBeGreaterThan(-0.1)
            expect(x + f.size / 2).toBeLessThan(SKY_W + 0.1)
            expect(y).toBeGreaterThan(0)
            expect(y).toBeLessThan(SKY_H)
          }
          for (const g of list) if (f !== g) expect(Math.hypot(f.x - g.x, f.y - g.y)).toBeGreaterThan(f.size * 0.7)
        }
      }
  })
})

describe('Đèn Xanh Đèn Đỏ', () => {
  const RUN: Wish = { k: 'play', game: 'den-do', size: 0 }
  it('goes by steps less what being caught costs, and the first home wins', () => {
    const e = evening('an', 'bi')
    e.start(RUN)
    const t0 = e.show.startAt, step = e.show.step
    e.until('reveal', () => {
      const s = (e.now() - t0) / 1000
      e.say('an', { step, turns: s * 4, ms: s >= 8 ? 8000 : null })
      e.say('bi', { step, turns: s * 4, count: s > 3 ? 1 : 0 })
    })
    expect(e.p('an')).toMatchObject({ rank: 1, turns: 30 })
    expect(e.p('bi').rank).toBe(2)
    expect(e.p('bi').turns).toBeLessThan(28)
    expect(e.p('bi').caughtAt).toBeGreaterThan(t0 + 2900)
    e.until('board')
    expect(e.show.best[bestKey('den-do', 0)]).toEqual({ ms: 8000, name: 'an' })
  })
  it('does not believe legs faster than legs, nor a finish before the line', () => {
    const e = evening('an')
    e.start(RUN)
    e.run(1000)
    e.say('an', { step: e.show.step, turns: 30, ms: 900 })
    expect(e.p('an').turns).toBeLessThan(8)
    expect(e.p('an').ms).toBe(null)
  })
})

describe('Đập Niêu', () => {
  const POTS: Wish = { k: 'play', game: 'dap-nieu', size: 2 }
  it('adds up the reactions; a blow too early or at the bees costs more than sleeping', () => {
    const e = evening('an', 'bi', 'cu')
    e.start(POTS)
    for (let r = 0; r < 5; r++) {
      e.until('play')
      expect(e.show.round).toBe(r)
      const { pot, bees } = e.show.cue, step = e.show.step, t0 = e.show.startAt
      e.until('reveal', () => {
        const t = e.now() - t0
        if (t >= pot + 300) e.say('an', { step, ms: pot + 300 })
        if (t >= (bees[0] ?? 0) + 200) e.say('bi', { step, ms: (bees[0] ?? 0) + 200 })
      })
      expect([e.p('an').blow, e.p('bi').blow, e.p('cu').blow]).toEqual(['hit', bees.length ? 'bee' : 'early', 'asleep'])
      for (const id of ['an', 'bi', 'cu']) e.say(id, { ms: null })
      if (r < 4) e.until('count')
    }
    expect(['an', 'bi', 'cu'].map((n) => total(e.p(n)))).toEqual([1500, 13000, 10000])
    expect(['an', 'bi', 'cu'].map((n) => e.p(n).rank)).toEqual([1, 3, 2])
    expect(e.p('bi').slips).toBe(5)
    e.until('board')
  })
})

it('ranks and rewards', () => {
  const ranks = rankAll([30, 10, 30, 20], (a, b) => b - a)
  expect(ranks).toEqual([1, 4, 1, 3])
  expect(ranks.map((r) => award(r, ranks))).toEqual([3, 0, 3, 1])
  expect([1, 2].map((r) => award(r, [1, 2]))).toEqual([2, 0])
  expect(award(1, [1])).toBe(0)
})
