import { dice } from '@/lib/games/real-action/birds'
import { Drummer, DRUM_LEAD_MS, DRUM_STEP, isLoaf, missedOf, packBlow, readBlow, songEnd, songOf, worth, type Bun } from '@/lib/games/real-action/drum'
import { anyGame, CUP_GAMES, drawCup, GAMES, LONG_CUP_GAMES, KINDS, scoreText, type Size } from '@/lib/games/real-action/games'
import { Show } from '@/lib/games/real-action/show'

const SIZES: readonly Size[] = [0, 1, 2]
/** Plays the whole song: blows at these times, and shakes so many a second during the loaves. */
function play(song: readonly Bun[], blows: readonly number[], rate = 0, wide = 1) {
  const d = new Drummer(song, wide), at = [...blows].sort((a, b) => a - b)
  let n = 0, shakes = 0
  for (let ms = 0; ms <= songEnd(song); ms += 16) {
    if (at[n] <= ms) n++
    if (song.some((b) => isLoaf(b) && ms > b.at && ms < b.till)) shakes += (rate * 16) / 1000
    d.tick(ms, n, at[n - 1] ?? 0, Math.floor(shakes))
  }
  return d
}
const buns = (song: readonly Bun[]) => song.filter((b) => !isLoaf(b)).map((b) => b.at)

describe('Gõ Trống', () => {
  it('a song an arm can follow: on the step, never too close, and it ends with a loaf', () => {
    for (const size of SIZES) for (let seed = 0; seed < 50; seed++) {
      const song = songOf(seed, size), step = DRUM_STEP[size]
      song.forEach((b, i) => { expect((b.at - DRUM_LEAD_MS) % step).toBe(0); if (i) expect(b.at - song[i - 1].till).toBeGreaterThanOrEqual(2 * step) })
      expect(step * 2).toBeGreaterThan(500)
      expect(isLoaf(song[song.length - 1])).toBe(true)
      expect(songEnd(song)).toBeLessThan(42000)
    }
  })
  it('everything right is everything', () => {
    for (const size of SIZES) { const song = songOf(4, size), d = play(song, buns(song), 4); expect(d.points).toBeCloseTo(worth(song)); expect(missedOf(d.points, song)).toBe(0); expect(d.streak).toBe(buns(song).length) }
  })
  it('nothing at all is nothing', () => {
    const song = songOf(4, 1), d = play(song, [])
    expect([d.points, missedOf(d.points, song), d.last]).toEqual([0, 1000, 'miss'])
  })
  it('waving like a windmill is worse than listening', () => {
    for (const size of SIZES) { const song = songOf(7, size), wild = play(song, Array.from({ length: 100 }, (_, i) => i * 400), 4), late = play(song, buns(song).map((b, i) => b + 60 + (i % 3) * 45), 3); expect(missedOf(late.points, song)).toBeLessThan(missedOf(wild.points, song) - 100) }
  })
  it('late is forgiven more than early, and a child more than both', () => {
    const song: Bun[] = [{ at: 1000, till: 1000, need: 0 }, { at: 5000, till: 5000, need: 0 }], first = (ms: number, wide = 1) => { const d = new Drummer(song, wide); d.tick(ms, 1, ms, 0); return d.last }
    expect([first(1140), first(860), first(1240), first(780), first(1300), first(1300, 1.45)]).toEqual(['great', 'fair', 'fair', 'miss', 'miss', 'fair'])
  })
  it('the arm coming back up is no blow', () => {
    const song: Bun[] = [{ at: 1000, till: 1000, need: 0 }, { at: 1600, till: 1600, need: 0 }], d = new Drummer(song)
    d.tick(1000, 1, 1000, 0)
    d.tick(1390, 2, 1390, 0)
    expect([d.points, d.streak]).toEqual([2, 1])
    d.tick(1610, 3, 1610, 0)
    expect([d.points, d.streak]).toEqual([4, 2])
  })
  it('a blow at nothing costs a point and the row, but never below zero', () => {
    const song: Bun[] = [{ at: 1000, till: 1000, need: 0 }, { at: 5000, till: 5000, need: 0 }], d = new Drummer(song)
    d.tick(300, 1, 300, 0)
    expect(d.points).toBe(0)
    d.tick(1000, 2, 1000, 0)
    d.tick(2500, 3, 2500, 0)
    expect([d.points, d.streak, d.last]).toEqual([1, 0, 'miss'])
  })
  it('a reloaded phone goes on with its points, and is not blamed for what it slept through', () => {
    const song = songOf(4, 0), from = song[3].at + 300, d = new Drummer(song, 1, 5, from)
    d.tick(from, 0, 0, 0)
    expect([d.points, d.last]).toEqual([5, 'none'])
  })
  it('the blow survives the journey', () => {
    for (const last of ['miss', 'fair', 'great', 'roll'] as const) expect(readBlow(packBlow(37, last, 12))).toEqual({ last, streak: 12 })
    expect(readBlow(0)).toEqual({ last: 'none', streak: 0 })
    expect(packBlow(3, 'great', 200)).toBeLessThan(10000)
  })
  it('reads as a percentage', () => expect([scoreText('go-trong', 0), scoreText('go-trong', 165)]).toEqual(['đúng 100%', 'đúng 84%']))
})

describe('the list of games', () => {
  it('every kind has some', () => { for (const k of KINDS) expect(GAMES.filter((g) => g.kind === k.id).length).toBeGreaterThan(2) })
  it('"Chọn đại" brings something new first, and never the same twice in a row', () => {
    expect(anyGame(['quan-giay', 'dem-chim', 'den-do'], ['quan-giay', 'den-do'], 0.99)).toBe('dem-chim')
    for (const at of [0, 0.5, 0.99, 1]) expect(anyGame(['quan-giay', 'dem-chim'], ['dem-chim', 'quan-giay'], at)).toBe('dem-chim')
    expect(anyGame(['quan-giay'], ['quan-giay'], 0.5)).toBe('quan-giay')
  })
  it('a cup is all different, prefers what was not played, and lets the arms rest', () => {
    const strong = (id: string) => GAMES.find((g) => g.id === id)?.kind === 'manh'
    for (const many of [CUP_GAMES, LONG_CUP_GAMES]) for (let seed = 0; seed < 200; seed++) {
      const cup = drawCup(many, {}, dice(seed)), arms = cup.filter(strong).length
      expect(new Set(cup).size).toBe(many)
      if (arms <= Math.ceil(many / 2)) cup.forEach((id, i) => expect(i > 0 && strong(id) && strong(cup[i - 1])).toBe(false))
    }
    const played = Object.fromEntries(GAMES.slice(0, 9).map((g) => [g.id, 1]))
    expect(drawCup(LONG_CUP_GAMES, played, dice(3)).some((id) => id in played)).toBe(false)
  })
  it('the long cup really has seven', () => {
    const show = new Show(0, 3)
    const say = (n: number) => show.hear({ t: 'phone', id: 'an', name: 'an', step: show.step, ready: false, turns: 0, shaky: false, count: 0, ms: null, wish: n ? { n, what: { k: 'cup', size: 0, long: true } } : null }, 0)
    say(0); say(1)
    expect(show.cup?.games).toHaveLength(LONG_CUP_GAMES)
  })
})
