import { Angler, castOf, windowOf } from '@/lib/games/real-action/fishing'
import { CATCH, land } from '@/lib/games/real-action/fruit'
import { KID } from '@/lib/games/real-action/kid'
import { beats, judgePull } from '@/lib/games/real-action/rope'
import { bestKey, type GameId } from '@/lib/games/real-action/games'
import { Show } from '@/lib/games/real-action/show'
import { SOFT_PUSH, Stride } from '@/lib/games/real-action/stride'
import { Waiter } from '@/lib/games/real-action/tray'
import type { PhoneSays } from '@/lib/games/real-action/wire'

/** One game with a grown-up and a child who do exactly the same. */
function same(game: GameId, play: (show: Show, passed: number) => Partial<PhoneSays>) {
  const show = new Show(0, 3)
  let now = 0
  const say = (id: string, more: Partial<PhoneSays>) => show.hear({ t: 'phone', id, name: id, step: show.step, ready: show.phase === 'try', turns: 0, shaky: false, count: 0, ms: null, wish: null, kid: id === 'be', ...more }, now)
  say('lon', {}); say('be', {})
  say('lon', { wish: { n: 1, what: { k: 'play', game, size: 0 } } })
  for (let i = 0; i < 9000 && show.phase !== 'board'; i++) {
    show.tick(now += 25)
    for (const id of ['lon', 'be']) say(id, show.phase === 'play' ? play(show, now - show.startAt) : {})
  }
  const [big, small] = show.players
  return { show, big, small }
}

describe('Chế độ bé', () => {
  it('one bird more or less is still right, two are not', () => {
    const near = same('dem-chim', (show, t) => (t > 3000 ? { count: show.birds + 1, ms: 3000 } : {}))
    expect([near.big.wrong, near.small.wrong, near.small.rank]).toEqual([near.show.rounds, 0, 1])
    const far = same('dem-chim', (show, t) => (t > 3000 ? { count: show.birds + 2, ms: 3000 } : {}))
    expect(far.small.wrong).toBe(far.show.rounds)
  })
  it('the same blow and the same glass count for less', () => {
    const blow = same('dap-nieu', (show, t) => (t > show.cue.pot + 400 ? { ms: show.cue.pot + 400 } : {}))
    expect(blow.small.times).toEqual(blow.big.times.map((t) => Math.round(t * KID.time)))
    const tea = same('rot-tra', (show, t) => ({ turns: show.line + 10, ms: t > 3000 ? 3000 : null }))
    expect(tea.small.times).toEqual(tea.big.times.map((t) => Math.round(t * KID.ml)))
    expect([tea.small.rank, tea.big.rank]).toEqual([1, 2])
    // But the record is the one that was measured like everybody's.
    expect(tea.show.best[bestKey('rot-tra', 0)]?.name).toBe('lon')
  })
  it('sleeping through a pot is no better for a child', () => {
    const both = same('dap-nieu', () => ({}))
    expect(both.small.times).toEqual(both.big.times)
  })
  it('cannot be switched in the middle of a game', () => {
    const show = new Show(0, 3)
    const say = (more: Partial<PhoneSays>) => show.hear({ t: 'phone', id: 'a', name: 'a', step: show.step, ready: false, turns: 0, shaky: false, count: 0, ms: null, wish: null, ...more }, 10)
    say({ kid: true })
    expect(show.players[0].kid).toBe(true)
    say({ kid: true, wish: { n: 1, what: { k: 'play', game: 'quan-giay', size: 0 } } })
    say({ kid: false })
    expect(show.players[0].kid).toBe(true)
  })
  it('a wider basket, a longer bite, a wider beat, a steadier tray', () => {
    const d = { at: 0, x: 0, kind: 0, worm: false }
    expect([land(d, CATCH * 1.2), land(d, CATCH * 1.2, KID.basket)]).toEqual(['lost', 'caught'])
    expect(land({ ...d, worm: true }, CATCH * 0.9, KID.basket)).toBe('dodged')
    const late = castOf(4, 0, 0, 0).bite + windowOf(0) + 200
    expect([1, KID.bite].map((more) => { const a = new Angler(4, 0, 0, 0, more); for (let t = 0; t <= late; t += 20) a.tick(t, 0, 0); return a.line })).toEqual(['gone', 'bite'])
    expect([1, KID.beat].map((wide) => judgePull(0, beats(0)[2] + 230, wide).pull)).toEqual(['soft', 'clean'])
    expect([1, KID.slip].map((slip) => { const w = new Waiter(2, 0, slip); for (let t = 0; t < 2000; t += 50) w.tick(t, 0, 20); return w.spills })).toEqual([1, 0])
  })
})

it('soft steps count with a tray, and a hand that only trembles does not walk', () => {
  const steps = (amp: number, hz: number) => { const s = new Stride(SOFT_PUSH); for (let t = 1; t < 10000; t += 16) s.push({ x: 0, y: 0, z: 9.8 + amp * Math.sin((t / 1000) * hz * 2 * Math.PI) }, t); return s.steps }
  expect(steps(2.6, 1.6)).toBeGreaterThan(28)
  expect(steps(0.8, 7)).toBe(0)
})
