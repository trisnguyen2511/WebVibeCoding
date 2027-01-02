import { Dancer, danceOf, DANCES, danceTime, shownAt, SLIP_MS } from '@/lib/games/real-action/dance'
import type { Size } from '@/lib/games/real-action/games'
import { MOVES, type Held, type Move } from '@/lib/games/real-action/orders'
import { Show } from '@/lib/games/real-action/show'
import type { PhoneSays } from '@/lib/games/real-action/wire'

const SIZES: readonly Size[] = [0, 1, 2]
const still: Held = { lean: 0, slope: 80, swings: 0 }
const posed = (m: Move | null, swings: number): Held => ({ lean: m === 'trai' ? -1 : m === 'phai' ? 1 : 0, slope: m === 'phang' ? 5 : 80, swings })
/** Does these moves one after another, `each` ms for one, upright for the second half of it. */
function perform(d: Dancer, moves: readonly Move[], from: number, each = 900) {
  let swings = 0
  moves.forEach((m, i) => { if (m === 'dap') swings++; for (let t = 0; t < each; t += 50) d.tick(from + i * each + t, posed(t < each / 2 ? m : null, swings)) })
}

describe('Nhớ Điệu', () => {
  it('every round is longer, nothing twice in a row, and all see the same', () => {
    for (const size of SIZES) for (let seed = 0; seed < 40; seed++) DANCES[size].forEach((many, round) => {
      const { moves, at, from, till } = danceOf(seed, size, round)
      expect(moves).toHaveLength(many)
      moves.forEach((m, i) => { expect(MOVES).toContain(m); if (i) expect(m).not.toBe(moves[i - 1]) })
      expect(from).toBeGreaterThan(at[many - 1] + 700)
      expect(till - from).toBeGreaterThan(many * 1700)
      expect(danceOf(seed, size, round).moves).toEqual(moves)
    })
  })
  it('Mochi shows one after another', () => {
    const d = danceOf(3, 1, 0)
    expect([0, d.at[0], d.at[1] + 10, d.from].map((ms) => shownAt(d, ms))).toEqual([-1, 0, 1, -1])
  })
  it('the same again, in order, is right', () => {
    for (let seed = 0; seed < 30; seed++) {
      const dance = danceOf(seed, 2, 3), d = new Dancer(dance)
      perform(d, dance.moves, dance.from + 500)
      expect([d.n, d.slips, d.ms !== null]).toEqual([dance.moves.length, 0, true])
      expect(danceTime(dance, d)).toBeLessThan(7000)
    }
  })
  it('dancing along before it is time counts for nothing', () => {
    const dance = danceOf(5, 0, 0), d = new Dancer(dance)
    perform(d, dance.moves, 500, 900)
    expect([d.n, d.slips]).toEqual([0, 0])
  })
  it('a wrong move costs, and the right one is still wanted', () => {
    const dance = danceOf(5, 0, 0), d = new Dancer(dance), wrong = MOVES.find((m) => m !== dance.moves[0] && m !== 'dap') ?? 'trai'
    perform(d, [wrong], dance.from + 300)
    expect([d.n, d.slips, d.last]).toEqual([0, 1, 'wrong'])
    perform(d, dance.moves, dance.from + 1500)
    expect([d.n, d.slips]).toEqual([dance.moves.length, 1])
    expect(danceTime(dance, d)).toBeGreaterThan(SLIP_MS)
  })
  it('passing through another move on the way is forgiven', () => {
    const dance = { ...danceOf(5, 0, 0), moves: ['phang', 'trai', 'dap'] as Move[] }, d = new Dancer(dance), t = dance.from + 300
    d.tick(t, still)
    d.tick(t + 50, posed('trai', 0))
    d.tick(t + 250, posed('phang', 0))
    for (let ms = 300; ms < 1200; ms += 50) d.tick(t + ms, still)
    // Standing it up again quickly felt like a swing.
    expect([d.n, d.slips]).toEqual([1, 0])
  })
  it('the arm coming back from a swing is no lean', () => {
    const dance = { ...danceOf(5, 0, 0), moves: ['dap', 'phai', 'trai'] as Move[] }, d = new Dancer(dance), t = dance.from + 300
    d.tick(t, still)
    d.tick(t + 50, { ...still, swings: 1 })
    for (let ms = 100; ms < 350; ms += 50) d.tick(t + ms, { ...still, swings: 1, lean: 0.9 })
    expect([d.n, d.slips]).toEqual([1, 0])
    for (let ms = 400; ms < 900; ms += 50) d.tick(t + ms, { ...still, swings: 1 })
    d.tick(t + 1000, { ...still, swings: 1, lean: 1 })
    expect([d.n, d.slips]).toEqual([2, 0])
  })
  it('who never finishes pays for what is missing, and a reloaded phone goes on', () => {
    const dance = danceOf(5, 0, 0)
    expect(danceTime(dance, { ms: null, n: 0, slips: 0 })).toBeGreaterThan(danceTime(dance, { ms: null, n: 2, slips: 0 }))
    expect(danceTime(dance, { ms: null, n: 2, slips: 0 })).toBeGreaterThan(danceTime(dance, { ms: dance.till, n: 3, slips: 0 }))
    const d = new Dancer(dance, 2, 1)
    perform(d, dance.moves.slice(2), dance.from + 300)
    expect([d.ms !== null, d.slips]).toEqual([true, 1])
  })
  it('trying is never worse than sleeping', () => {
    const dance = danceOf(5, 0, 0), asleep = danceTime(dance, { ms: null, n: 0, slips: 0 })
    expect(danceTime(dance, { ms: null, n: 0, slips: 9 })).toBe(asleep)
    expect(danceTime(dance, { ms: dance.till, n: 3, slips: 20 })).toBeLessThan(asleep)
  })
  it('over all rounds: quick and right, then quick and wrong, then asleep', () => {
    const show = new Show(0, 3)
    let now = 0
    const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, now)
    for (const id of ['an', 'bi', 'cu']) say(id, {})
    say('an', { wish: { n: 1, what: { k: 'play', game: 'nho-dieu', size: 0 } } })
    for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
      show.tick(now += 50)
      const { from, moves } = show.dance, ms = now - show.startAt, over = show.phase === 'play' && ms > from + 4000
      say('an', over ? { turns: moves.length, ms: from + 4000 } : {})
      say('bi', over ? { turns: moves.length, count: 1, ms: from + 3500 } : {})
      say('cu', {})
    }
    expect(show.players.map((p) => p.rank)).toEqual([1, 2, 3])
    expect(show.players.map((p) => p.times.length)).toEqual([3, 3, 3])
    expect(show.players[0].times).toEqual([4000, 4000, 4000])
    expect(show.players[1].slips).toBe(3)
  })
})
